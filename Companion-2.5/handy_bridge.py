"""Loopback adapter for the bundled, unmodified Handy Adaptive browser runtime."""
import threading, time, json, re, ssl
import vault

BASES={'v2':'https://www.handyfeeling.com/api/handy/v2',
       'v3':'https://www.handyfeeling.com/api/handy-rest/v3',
       'script':'https://scripts01.handyfeeling.com/api/script/v0/temp/upload'}
ROUTES={
 'v2':{'GET':{'/info','/connected','/slider/state','/servertime'},
       'PUT':{'/mode','/hamp/start','/hamp/stop','/hamp/velocity','/slide','/hdsp/xpt','/hssp/setup','/hssp/play','/hssp/stop'}},
 'v3':{'GET':{'/connected','/slider/state','/servertime'},
       'PUT':{'/mode2','/mode','/slider/stroke','/hdsp/xpt','/hsp/setup','/hsp/add','/hsp/play','/hsp/resume','/hsp/stop'}},
 'script':{'POST':{''}}}
SECRET=('connectionKey','appId','veniceKey','apiBase','apiV3Base','uploadUrl')
# A lost reply to a movement request is ambiguous. Disarm before accepting another cue.
# Mode2 fallback, firmware discovery and optional slider probes remain with Adaptive.
MOTION={'/hsp/add','/hsp/play','/hsp/resume','/hsp/stop','/hdsp/xpt',
        '/hssp/play','/hssp/stop','/hamp/start','/hamp/velocity','/hamp/stop'}
TIMEOUT=6.0
MAX_SETTINGS=48*1024*1024

class Refused(Exception):pass
def need(condition,msg):
    if not condition:raise Refused(msg)
def credentials(d):
    key,app=d.get('device',''),d.get('application','')
    need(isinstance(key,str) and re.fullmatch(r'[!-~]{1,256}',key),'Check the connection key.')
    need(isinstance(app,str) and re.fullmatch(r'[!-~]{0,512}',app),'Check the Application ID.')
    return key,app

class Wire:
    """No redirects, proxy inheritance, vendor text logs or retries of movement commands."""
    def __init__(self):
        import urllib3
        self.http=urllib3.PoolManager(num_pools=3,maxsize=8,ssl_context=ssl.create_default_context())
    def __call__(self,creds,version,method,path,data=None,urgent=False):
        import urllib3
        key,app=creds
        headers={'Accept':'application/json'}
        opts={}
        if version=='script':
            opts['fields']={'file':('synth.funscript',json.dumps(data).encode(),'application/json')}
        else:
            headers['X-Connection-Key']=key
            if version=='v3':
                need(app,'API v3 needs an Application ID.')
                headers['X-Api-Key']=app
            headers['Content-Type']='application/json'
            if data is not None:opts['body']=json.dumps(data,allow_nan=False).encode()
        reply=self.http.request(method,BASES[version]+path,headers=headers,redirect=False,retries=False,
            timeout=urllib3.Timeout(connect=2.5,read=2.5 if urgent else 5),**opts)
        need(200<=reply.status<300,'Handy returned HTTP '+str(reply.status)+'.')
        body=json.loads(reply.data or b'{}')
        need(isinstance(body,dict) and not body.get('error'),'Handy rejected the request.')
        return body

class Lease:
    def __init__(self,ticket,creds,mode,transport,now):
        self.ticket,self.creds,self.mode,self.transport=ticket,creds,mode,transport
        self.armed=False
        self.last=now
        self.inflight=0
        self.drained=threading.Event()
        self.drained.set()
        self.used=set()
        self.upload=''

class Gateway:
    def __init__(self,folder,wire=None,clock=time.monotonic):
        self.file=folder/'handy-adaptive.dat'
        self.settings_lock=threading.Lock()
        self.lock=threading.RLock()
        self.clock=clock
        self.wire=wire
        self.owner=None
        self.closing=None
        self.failure=False
        self.finished=threading.Event()
        self.finished.set()
        self.dead=threading.Event()
        self.watch=None
        self.retired=set()
        self.settingsRev=0
    def network(self,*a):
        if not self.wire:self.wire=Wire()
        try:return self.wire(*a)
        except Refused:raise
        except Exception:raise Refused('Handy network error. Check the device directly.') from None
    def start_watch(self):
        if self.watch is None:
            self.watch=threading.Thread(target=self.watchdog,daemon=True)
            self.watch.start()
    def watchdog(self):
        while not self.dead.wait(.25):self.expire()
    def expire(self):
        with self.lock:
            if self.owner and self.clock()-self.owner.last>TIMEOUT:
                self.retire(self.owner)
    def allowed(self,ticket,ai=False):
        self.expire()
        with self.lock:
            l=self.owner
            return bool(l and ticket==l.ticket and l.armed and (not ai or l.mode=='glimmer'))
    def release(self,ticket=None):
        with self.lock:
            if ticket and ticket not in self.retired:
                self.retired.add(ticket)
            l=self.owner
            if l and (not ticket or ticket==l.ticket):self.retire(l)
            return self.finished
    def retire(self,l):
        # Revoke under lock before STOP. Neither Glimmer's lock nor a network round trip can hold this lock.
        if self.owner is not l:return
        self.owner=None
        self.retired.add(l.ticket)
        if not l.armed:return
        self.closing=l
        self.finished.clear()
        threading.Thread(target=self.halt,args=(l,),daemon=True).start()
    def halt(self,l):
        def send(v,p,data=None):
            try:
                self.network(l.creds,v,'PUT',p,data,True)
                return True
            except Exception:return False
        def wave():
            checks=[]
            if 'hsp' in l.used:checks.append(send('v3','/hsp/stop'))
            if 'v3cal' in l.used:
                checks.append(send('v3','/mode2',{'mode':0}) or send('v3','/mode',{'mode':0}))
            if 'hssp' in l.used:checks.append(send('v2','/hssp/stop'))
            if l.used & {'hdsp','hamp'}:
                # Same mode reset as the extension unload path, followed by HAMP stop.
                switched=send('v2','/mode',{'mode':0})
                off=send('v2','/hamp/stop')
                checks.append(switched and off)
            return all(checks)
        pending=not l.drained.is_set()
        ok=wave()
        # An already dispatched start may arrive *after* the first stop.
        if pending or not ok:
            l.drained.wait()
            ok=wave()
        with self.lock:
            self.failure=not ok
            self.closing=None
            self.finished.set()
    def close(self):
        self.dead.set()
        self.release().wait()
        if self.watch:self.watch.join(1)
        if self.failure:print('Handy STOP unconfirmed. Stop the device directly.',flush=True)
    def settings(self,op,d):
        with self.settings_lock:
            if op=='load':
                s=None
                if self.file.exists():
                    need(self.file.resolve()==self.file.absolute(),'Unexpected settings path.')
                    s=json.loads(vault.read(self.file.read_bytes()))
                    for k in SECRET:s.pop(k,None)
                return dict(settings=s,revision=self.settingsRev)
            need(d.get('revision')==self.settingsRev,'Settings changed in another tab. Reopen the panel.')
            if op=='forget':
                self.file.unlink(missing_ok=True)
            else:
                s=d['settings']
                need(isinstance(s,dict) and isinstance(s.get('profile'),dict),'Incomplete settings.')
                s={k:v for k,v in s.items() if k not in SECRET}
                raw=vault.encode(s)
                need(len(raw)<=MAX_SETTINGS,'Settings exceed 48 MiB. Export your library separately.')
                vault.write(self.file,vault.protect(raw))
            self.settingsRev+=1
            return dict(revision=self.settingsRev)
    def arm(self,d,ticket):
        creds=credentials(d)
        kind=d.get('mode')
        transport=d.get('transport')
        need(d.get('adult') is True and kind in ('manual','glimmer') and transport in ('hsp','hssp','hdsp'),'Choose a control mode.')
        ver='v3' if transport=='hsp' else 'v2'
        need(ver=='v2' or creds[1],'Enter your v3 Application ID first.')
        with self.lock:
            need(not self.dead.is_set() and not self.owner and not self.closing,'Another session is armed or stopping.')
            need(not self.failure,'Previous STOP unconfirmed. Check the device directly and acknowledge first.')
            need(ticket not in self.retired,'Expired arm request.')
            l=self.owner=Lease(ticket,creds,kind,transport,self.clock())
            self.start_watch()
        try:
            check=self.network(creds,ver,'GET','/connected')
            info=check.get('result',check) if ver=='v3' else check
            need(isinstance(info,dict) and info.get('connected') is True,'Handy is offline.')
            with self.lock:
                need(self.owner is l and self.clock()-l.last<=TIMEOUT,'Connection check expired. Retry.')
                l.armed=True
                l.last=self.clock()
                return dict(armed=True)
        except Exception:
            with self.lock:self.retire(l)
            raise
    def call(self,d):
        op=d.get('op')
        if op in ('load','save','forget'):return self.settings(op,d)
        ticket=d.get('ticket','')
        need(isinstance(ticket,str) and re.fullmatch(r'[a-f0-9-]{36}',ticket),'Invalid control session.')
        self.expire()
        if op=='arm':return self.arm(d,ticket)
        if op=='release':
            self.release(ticket)
            return self.status()
        if op=='status':return self.status()
        if op=='ack':
            with self.lock:
                need(not self.closing and not self.owner,'Still stopping.')
                self.failure=False
            return self.status()
        if op=='heartbeat':
            with self.lock:
                need(self.allowed(ticket),'Control expired. Check the physical device.')
                self.owner.last=self.clock()
                return dict(armed=True)
        need(op=='wire','Unknown action.')
        version,method,path=[d.get(k) for k in ('version','method','path')]
        need(path in ROUTES.get(version,{}).get(method,set()),'Unsupported device request.')
        if method=='GET' and path in ('/connected','/info') and not self.allowed(ticket):
            return dict(response=self.network(credentials(d),version,method,path))
        with self.lock:
            need(self.allowed(ticket),'Movement locked. Arm this room first.')
            l=self.owner
            payload=d.get('data')
            if version=='script':
                need(l.transport=='hssp','Script upload needs a session armed for HSSP.')
                actions=payload['actions']
                need(isinstance(actions,list) and 1<=len(actions)<=40000 and all(isinstance(p,dict) and
                    type(p.get('pos')) in (int,float) and 0<=p['pos']<=100 and type(p.get('at')) in (int,float)
                    and 0<=p['at']<86400000 for p in actions),'Invalid motion file.')
                payload=dict(version='1.0',inverted=False,range=100,actions=[dict(at=p['at'],pos=p['pos']) for p in actions])
            if path=='/hssp/setup':need(l.upload and payload.get('url')==l.upload,'Unexpected script URL.')
            if method=='PUT':
                if path.startswith('/hsp/') or (version=='v3' and path in ('/mode','/mode2') and payload.get('mode')==4):l.used.add('hsp')
                elif version=='v3' and path in ('/hdsp/xpt','/mode2','/mode'):l.used.add('v3cal')
                elif path.startswith('/hssp/'):l.used.add('hssp')
                elif path.startswith('/hdsp/'):l.used.add('hdsp')
                elif path.startswith('/hamp/') or path in ('/slide','/mode','/mode2'):l.used.add('hamp')
            l.inflight+=1
            l.drained.clear()
        try:
            try:response=self.network(l.creds,version,method,path,payload)
            except Refused:
                if path in MOTION:
                    with self.lock:self.retire(l)
                raise
            with self.lock:
                need(self.owner is l,'Session ended.')
                if version=='script':
                    url=response.get('url','')
                    need(isinstance(url,str) and url.startswith('https://'),'Invalid script service response.')
                    l.upload=url
            return dict(response=response)
        finally:
            with self.lock:
                l.inflight-=1
                if not l.inflight:l.drained.set()
    def status(self):
        with self.lock:return dict(stopping=bool(self.closing),uncertain=self.failure,busy=self.owner is not None)

def handle(handler):
    try:
        size=int(handler.headers.get('Content-Length',0))
        need(0<size<=MAX_SETTINGS+65536,'Invalid request size.')
        d=json.loads(handler.rfile.read(size))
        result=handler.server.handy.call(d)
    except Refused as exc:result=dict(error=str(exc))
    except Exception:result=dict(error='Control request failed. Check the device and the local connection.')
    handler.send(200)
    handler.wfile.write(json.dumps(result,ensure_ascii=False).encode())


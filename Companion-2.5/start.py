from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import os, threading, sys, webbrowser, json, secrets, re
sys.path.insert(0,str(Path(__file__).resolve().parent))
from model import Local,Problem
import session,pilot,handy_bridge,atelier,chat_tools
import initiative,retrieval,core,life,time,vault,recall
try:import workshop_link
except ImportError:workshop_link=None
ROOT=Path(__file__).resolve().parent
DATA=ROOT.parent/'GlimmerCompanion-v2'/'state.json'

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def send(self,status,ct='application/json'):
        self.send_response(status)
        self.send_header('Content-Type',ct+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        panel=self.path.startswith('/adaptive/')
        extras="style-src 'self' 'unsafe-inline'; frame-ancestors 'self'" if panel else "style-src 'self'; frame-src 'self'; frame-ancestors 'none'"
        if self.path=='/avatar/photo-worker.js':
            self.send_header('Content-Security-Policy',"default-src 'none'; connect-src blob:; script-src blob: 'wasm-unsafe-eval'; base-uri 'none'")
        else:
            self.send_header('Content-Security-Policy',"default-src 'none'; connect-src 'self' blob:; img-src 'self' data: blob:; script-src 'self'; base-uri 'none'; form-action 'none'; "+extras)
        self.end_headers()
    def do_GET(self):
        if self.headers.get('Host')!=self.server.addr:return self.send(403)
        avatar={'/avatar/'+x for x in ('studio.js','studio.css','fit.js','rebuild.js','envelope.js','posed.js','glb-fit.js','body-fit.js','body-data.js','native-body.js','facemap.js','scan.js','inspector.js','living.js','dress.js','seam.js','foundation.js','sections.js','bust.js','tissue.js','sweep.js','contact.js','knit.js','garment.js','cowl.js','coupling.js','nedo.js','neural-worker.js','nedo-weights.js','cloth.js','dermis.js','embroidery.js','couture.js','lace-panel.js','complexion.js','fibers.js','tresses.js','head-data.js','head-fit.js','full-fit.js','studio-head.js','anatomy.js','binding.js','proportions.js','hand.js','hand-data.js','selene-studio.png','selene-studio.json','fit.css','fitting.js','photo-worker.js','view.js','skin.js','eyes.js','hair.js','motion.js','walk-data.js','three.js','loader.js','geometry.js','selene.vrm','design.js','tailor.js','portrait.js','inspiration.js','form.js','panels.js','workbench.js')}
        if self.path=='/avatar/GNM-Body.pack':
            # Generated population response only. Never serve a fitting
            # directory, model weights, identity, scan or arbitrary path.
            path=Path(os.environ.get('SELENE_GNM_HOME',Path.home()/'.selene-gnm-v4'))/'GNM-Body.pack'
            try:
                if path.is_symlink() or not path.is_file() or path.stat().st_size!=15988570:
                    return self.send(204)
                with path.open('rb') as f:
                    data=f.read(15988571)
            except OSError:
                return self.send(204)
            if len(data)!=15988570 or not data.startswith(b'GNMBODY1'):
                return self.send(204)
            self.send(200,'application/octet-stream')
            self.wfile.write(data)
            return
        if self.path=='/avatar/Selene-Vision.pack':
            name='Selene-Vision.pack'
            for path in (ROOT/'avatar'/name,ROOT.parent/name):
                if path.is_file() and not path.is_symlink() and path.stat().st_size<=12580000:
                    self.send(200,'application/octet-stream')
                    self.wfile.write(path.read_bytes())
                    return
            return self.send(404)
        if self.path in avatar:
            path=ROOT/self.path[1:]
            if not path.is_file():return self.send(404)
            self.send(200,{'.js':'text/javascript','.vrm':'application/octet-stream','.css':'text/css','.png':'image/png','.json':'application/json'}[path.suffix])
            self.wfile.write(path.read_bytes())
            return
        adaptive={'/adaptive/'+name for name in ('host.html','host.css','host.js','style.css','jquery-3.6.1.min.js','synth.js','charstyle.js','index.js')}
        if self.path in adaptive or self.path=='/control.js':
            file=ROOT/self.path[1:]
            if not file.is_file():return self.send(404)
            self.send(200,{'.html':'text/html','.css':'text/css','.js':'text/javascript'}[file.suffix])
            self.wfile.write(file.read_bytes())
            return
        if self.path not in ['/','/style.css','/client.js','/media.js','/synth.js']:return self.send(404)
        filename,ct={'/':('index.html','text/html'),'/style.css':('style.css','text/css'),'/client.js':('client.js','text/javascript'),'/media.js':('media.js','text/javascript'),'/synth.js':('synth.js','text/javascript')}[self.path]
        self.send(200,ct)
        self.wfile.write((ROOT/filename).read_bytes())
    def do_POST(self):
        srv=self.server
        if (self.headers.get('Host')!=srv.addr or self.path not in ('/api','/handy','/wardrobe') or self.headers.get('Origin')!='http://'+srv.addr
            or self.headers.get('X-Key')!=srv.secret):return self.send(403)
        if self.path=='/wardrobe':
            try:atelier.handle(self)
            except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):pass
            return
        if self.path=='/handy':
            try:handy_bridge.handle(self)
            except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):pass
            return
        cancel_id=self.headers.get('X-Cancel')
        if cancel_id:
            with srv.guard:
                if cancel_id!=srv.active:return self.send(409)
                srv.cancelled.set()
            return self.send(204)
        # Consume a bounded request before returning Busy. Closing with unread data
        # can turn a concurrent-tab response into a Windows connection reset.
        try:size=int(self.headers.get('Content-Length',0))
        except ValueError:return self.send(400)
        if not 0<size<=(1100000 if self.headers.get('X-Media')=='1' else 180000 if self.headers.get('X-Room')=='1' else 50000):return self.send(400)
        try:d=json.loads(self.rfile.read(size))
        except (ValueError,UnicodeError):return self.send(400)
        if not isinstance(d,dict) or not isinstance(d.get('op'),str):return self.send(400)
        if d['op'] in ('stop','purge','restore','profile','restore_identity'):
            srv.handy.release()
        if not srv.lock.acquire(False):return self.send(409)
        def event(**kv):
            self.wfile.write(json.dumps(kv).encode()+b'\n');self.wfile.flush()
        try:
            self.send(200,'application/x-ndjson')
            s=core.load(srv.path)
            op=d['op']
            if op=='sync':
                if s['rev']==d.get('rev'):
                    event(nochange=True)
                    return
                op='state'
            if op not in ('state','stop') and s['rev']!=d.get('rev'):
                raise Problem('Another tab changed this session. Refresh before continuing.')
            if op in ('tool','plan'):
                core.require(workshop_link and not s.get('toolsOff'),'Workshop disabled or not installed.')
            if op=='transcribe':
                import read_aloud
                event(transcript=read_aloud.transcribe(d['wav']),nochange=True)
                return
            if op=='style_plan':
                event(design=atelier.plan(s,srv.model,d),nochange=True)
                return
            if op=='device_traits':
                import closeness
                event(traits=closeness.traits(srv.model,d),nochange=True)
                return
            if op=='room_read':
                core.require(d.get('adult') is True,'Open the room first.')
                event(roomPrefs=s.get('roomPrefs',dict(style='',limits='')),nochange=True)
                return
            if op=='tempo':
                import closeness
                event(tempo=closeness.tempo(s,srv.model,d),nochange=True)
                return
            if op in ('private','compare'):
                import closeness
                if op=='compare':event(compare=closeness.preview(s,srv.model,d),nochange=True)
                else:
                    with srv.guard:
                        srv.active=core.clean(d['requestId'],60)
                        srv.cancelled.clear()
                    ticket=d.get('lease')
                    if ticket:core.require(srv.handy.allowed(ticket,True),'Handy session ended. Send again for conversation only.')
                    answer=closeness.private(s,srv.model,d,srv.cancelled)
                    if ticket:core.require(srv.handy.allowed(ticket,True),'Control stopped. Discarded the late response.')
                    event(whisper=answer,nochange=True)
                return
            if op=='impact':
                import provenance
                event(impact=provenance.impact(s,core.check_note(s,d['id'])),nochange=True)
                return
            if op=='status':
                if not getattr(srv.model,'direct',True):
                    srv.model.verify_studio()
                event(report=session.info(srv),free=session.gpu(),nochange=True)
                return
            if op=='talk':
                session.check(s,d)
                with srv.guard:
                    srv.cancelled.clear()
                    srv.active=d.get('requestId')
                def check_cancel():
                    if srv.cancelled.is_set():raise Problem('Reply stopped. Your draft is ready to edit.')
                start=time.monotonic()
                latency=[]
                def emit(c):
                    check_cancel()
                    if not latency:latency.append(time.monotonic()-start)
                    event(part=c)
                def restart():
                    check_cancel()
                    event(retrying=True)
                last_activity=s.get('last_activity')
                mode=d.get('mode')
                text=core.clean(d.get('text'),12000)
                plan=None
                if 'approval' in d:
                    plan=chat_tools.approve(srv,s,d)
                elif mode=='chat' and not d.get('chatOnly'):
                    kind=chat_tools.intent(text)
                    if kind:
                        plan=chat_tools.propose(s,srv.model,text,kind,core.now(),workshop_link)
                        check_cancel()
                        if plan['tool']!='calculate' or not re.fullmatch(
                                r"(?i)(?:calculate|compute|what is|what's|how much is) "+re.escape(plan['text'])+r"\??",text):
                            event(review=chat_tools.review(srv,s,text,plan),nochange=True)
                            return
                if plan:
                    reply,result=chat_tools.execute(s,srv.model,plan,core.now(),workshop_link,
                                                   srv.path.parent/'Workshop',check_cancel)
                    emit(reply)
                    stamp=core.now()
                    s['history'].append(dict(id=core.uid(),mode='chat',epoch=s['epoch'],at=stamp,
                        speaker=s['profile']['name'],user=text,reply=reply,toolResult=result,
                        receipt=False,sources=[],grounding='',truncated=False,outside=True,learnable=False))
                    s.update(last_activity=stamp,skips=0)
                else:
                    visual=atelier.description(d)
                    if visual:s['_visual']=visual
                    try:core.turn(s,srv.model,text,mode,emit,restart)
                    finally:s.pop('_visual',None)
                with srv.guard:
                    srv.active=None
                    check_cancel()
                s['history'][-1].update(requestId=d.get('requestId'),first=round(latency[0],2),elapsed=round(time.monotonic()-start,2))
                if not plan:pilot.record(s,s['history'][-1],last_activity)
            elif op=='pilot':pilot.update(s,d,core.now())
            elif op=='speak':
                import read_aloud
                row=next((h for h in reversed(s['history']) if h['id']==d.get('id')),None)
                core.require(row,'This message is no longer available.')
                event(audio=read_aloud.render(core.clean(row['reply'],20000)),nochange=True)
                return
            elif op=='draft':
                event(draft=life.create(srv.model,core.profile(d['profile']),core.clean(d['brief'],1000)))
                event(nochange=True)
                return
            elif op=='project_idea':
                initiative.propose(s,srv.model,core.now(),d.get('id'))
                event(notice='A project idea is ready for review in Journal.')
            elif op=='goal':
                event(goal=life.aspiration(srv.model,s['profile'],core.clean(d['text'])),nochange=True)
                return
            elif op=='opinion':
                event(opinion=life.opinion(srv.model,s['profile'],core.clean(d['text'])))
                event(nochange=True)
                return
            elif op=='checkin':
                life.checkin(s,srv.model,core.now(),core.uid,True)
            elif op=='idle':
                note=None if s.get('backgroundMode') else idle(s,srv)
                if not note:
                    event(nochange=True)
                    return
                event(notice=note)
            elif op=='together':
                import bond
                event(together=bond.panel(s,core.now()),nochange=True)
                return
            elif op=='digest':
                import continuity
                event(digest=continuity.digest(s,d,core.now(),srv.model),nochange=True)
                return
            elif op=='timeline':
                import continuity
                event(timeline=continuity.timeline(s,d,core.now()),nochange=True)
                return
            elif op in ('search','sources'):
                event(cards=retrieval.inspect(s,d,core.now()),engine=retrieval.index.status(),nochange=True)
                return
            elif op=='history':
                mode=d['mode']
                needle=core.clean(d['text'],120,True).casefold()
                start=max(0,int(d.get('offset',0)))
                items=[h for h in reversed(s['history']) if h['mode']==mode and needle in (h['user']+' '+h['reply']).casefold()]
                event(matches=items[start:start+40],total=len(items),nochange=True)
                return
            elif op=='plan':
                event(plan=workshop_link.plan(srv.model,core.clean(d['text'],1000)),nochange=True)
                return
            elif op=='tool':event(result=workshop_link.call(d['tool'],d['text'],srv.path.parent/'Workshop'))
            elif op=='reflect':event(notice=core.reflect(s,srv.model))
            elif op=='backup':
                name='backup-'+core.uid()[:8]+'.json'
                dest=srv.path.with_name(name)
                core.save(s,dest)
                core.require(core.load(dest,strict=True)==s,'Backup validation failed. The active profile was not changed.')
                event(notice='Saved '+name+' in '+str(srv.path.parent))
            elif op=='export':
                name='recovery-'+core.uid()[:12]+'.gc4'
                dest=srv.path.with_name(name)
                payload=vault.seal(s,d['password'])
                core.require(json.loads(vault.unseal(payload,d['password']))==s,'Could not verify the recovery copy.')
                vault.write(dest,payload)
                event(notice='Saved '+name+' in '+str(dest.parent))
            elif op=='restore':
                name=d.get('name','')
                portable=bool(re.fullmatch(r'recovery-[a-f0-9]{12}\.gc4',name))
                core.require(portable or re.fullmatch(r'backup-[a-f0-9]{8}\.json',name),'Choose a local backup.')
                source=srv.path.with_name(name)
                core.require(source.is_file() and source.resolve()==source and not source.is_symlink(),'Backup unavailable.')
                previous=core.load(source,strict=True,password=d.get('password','') if portable else None)
                previous['profile']=core.profile(previous['profile'])
                core.require(all(isinstance(previous[k],list) for k in ('history','changes','notes')),'Invalid backup.')
                core.emotion(previous,core.now())
                for n in previous['notes']:core.current(n,core.now())
                previous['rev']=s['rev']
                saved='backup-'+core.uid()[:8]+'.json'
                core.save(s,srv.path.with_name(saved))
                s=previous
                event(notice='Restored '+name+'. Previous state saved as '+saved)
            elif op=='stop':
                event(stopped=True)
                threading.Thread(target=srv.shutdown,daemon=True).start()
                return
            elif op!='state':core.adjust(s,d)
            if op not in ('state','tool','backup','export'):
                if op in ('quiet_record','lifetime','purge','restore','forget','trim','clear','note','nickname','remove_entry','semantic','profile','complete','journal','recaps','hide_excerpt','new','feeling'):
                    retrieval.index.clear()
                s['rev']+=1
                core.save(s,srv.path)
            if op=='talk':session.record(srv,d['mode'],'saved',s['history'][-1]['first'],d.get('requestId'))
            stamp=core.now()
            view=dict(s,history=[h for mode in ('chat','scene') for h in [x for x in s['history'] if x['mode']==mode][-125:]],notes=[dict(n,active=core.current(n,stamp)) for n in s['notes']])
            view.pop('roomPrefs',None)
            view['responseFit']=core.growth.feedback(s)
            backups=[dict(name=f.name,at=f.stat().st_mtime) for f in srv.path.parent.glob('backup-????????.json') if not f.is_symlink() and f.is_file()]
            backups.extend(dict(name=f.name,at=f.stat().st_mtime) for f in srv.path.parent.glob('recovery-????????????.gc4') if not f.is_symlink() and f.is_file())
            event(state=view,pilotCounts=pilot.counts(s['pilot'],stamp[:10]) if s.get('pilot') else None,session=session.info(srv),engine=retrieval.index.status(),nickname=recall.nickname(s),day=stamp[:10],review_count=len(life.candidates(s)),backups=sorted(backups,key=lambda b:-b['at']),model=srv.model.name,context=srv.model.context,
                  inbox=str(srv.path.parent/'Workshop/Inbox'),tone=core.emotion(s,stamp).dominant or 'open',workshop=str((workshop_link.root() or 'Not installed') if workshop_link and not s.get('toolsOff') else 'Disabled'))
        except Problem as e:
            if srv.active:session.record(srv,d.get('mode'),'stopped' if srv.cancelled.is_set() else 'failed')
            event(error=str(e))
        except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):pass
        except Exception as e:event(error=type(e).__name__+' · No new result. Check local configuration.')
        finally:
            with srv.guard:srv.active=None
            srv.lock.release()

def idle(s,srv):
    if s.get('pauseAll'):return
    stamp=core.now()
    now=core.datetime.fromisoformat(stamp)
    if life.quiet(s['profile'],now):return
    if not s['last_activity'] or (now-core.datetime.fromisoformat(s['last_activity'])).total_seconds()<90:
        return
    if life.eligible(s,stamp):
        life.checkin(s,srv.model,stamp,core.uid)
        return 'New check-in.'
    else:
        try:note=life.background(s,srv.model,stamp,core.save_note)
        except Exception:
            rows=life.candidates(s)
            if rows:s['last_review']=rows[-1]['id']
            note='Reflection failed. No memory added. You can retry in Memories.'
            s['reflection']=dict(at=stamp,status=note)
        if not note and initiative.due(s,stamp):
            try:
                initiative.propose(s,srv.model,stamp)
                note='A project idea is ready for review in Journal.'
            except Exception:
                s['last_project']=stamp[:10]
                note='No project idea this week. You can retry in Journal.'
        return note

def ticker(srv,stop):
    # A single replaceable timer. Re-evaluate from disk after waking, never catch up missed slots.
    while not stop.wait(30):
        if not srv.lock.acquire(False):continue
        try:
            s=core.load(srv.path)
            if not s.get('backgroundMode'):continue
            if idle(s,srv):
                if stop.is_set() or life.quiet(s['profile'],core.datetime.fromisoformat(core.now())):continue
                s['rev']+=1
                core.save(s,srv.path)
        except Exception:session.record(srv,'local','timer failed')
        finally:srv.lock.release()

class CompanionServer(ThreadingHTTPServer):
    request_queue_size=40
    def server_close(self):
        if hasattr(self,'handy'):self.handy.close()
        super().server_close()

def build(model,path=DATA):
    http=CompanionServer(('127.0.0.1',0),Handler)
    session.init(http)
    http.addr='127.0.0.1:'+str(http.server_port)
    http.model=model
    http.secret=secrets.token_urlsafe()
    http.lock=threading.Lock()
    http.active=None
    http.guard=threading.Lock()
    http.cancelled=threading.Event()
    http.path=path
    http.closet=atelier.Closet(path.parent)
    http.handy=handy_bridge.Gateway(path.parent)
    http.link='http://'+http.addr+'/#'+http.secret
    return http

def migrate(path):
    if path.exists():return
    for folder in ('GlimmerCompanion-v1','GlimmerCompanion-v04','GlimmerCompanion-v03','GlimmerCompanion'):
        legacy=path.parent.parent/folder/'state.json'
        if legacy.is_file() and not legacy.is_symlink():
            state=core.load(legacy,strict=True,legacy=folder not in ('GlimmerCompanion-v1','GlimmerCompanion-v04'))
            core.save(state,path)
            core.require(core.load(path,strict=True)==state,'Could not verify migrated profile.')
            print('Copied profile from '+folder+' into the separate candidate folder.')
            return

def recover(path):
    from getpass import getpass
    choices=sorted([f for pattern in ('recovery-????????????.gc4','backup-????????.json') for f in path.parent.glob(pattern)
                    if f.is_file() and f.resolve()==f and not f.is_symlink()],key=lambda f:-f.stat().st_mtime)
    core.require(choices,'No local recovery copies found in '+str(path.parent))
    for i,f in enumerate(choices,1):print(i, f.name, time.ctime(f.stat().st_mtime))
    pick=input('Number to restore, or press Enter to cancel: ').strip()
    if not pick:return
    core.require(pick.isdecimal() and 0<int(pick)<=len(choices),'Select a listed number.')
    src=choices[int(pick)-1]
    pw=getpass('Recovery passphrase: ') if src.suffix=='.gc4' else None
    data=core.load(src,strict=True,password=pw)
    if input('Type RESTORE to replace active data and preserve the current file: ')!='RESTORE':return
    if path.exists():
        copy=path.with_name('before-recovery-'+core.uid()+'.bak')
        vault.write(copy,path.read_bytes())
        print('Previous file preserved as',copy.name)
    core.save(data,path)
    core.require(core.load(path,strict=True)==data,'Check the recovered file.')
    print('Verified. Launch Companion normally.')

def profile_path(label,base=DATA):
    if not label:return base
    core.require(re.fullmatch(r'[a-zA-Z0-9_-]{1,32}',label),'Profile names use 1 to 32 letters, digits, underscore or dash.')
    candidate=base.parent.parent/('Companion-Profile-'+label.lower())/'state.json'
    core.require(candidate.resolve()==candidate,'Select an ordinary local profile directory.')
    return candidate

def migrate_primary(path):
    if path.exists():return
    folders=('GlimmerCompanion-v1','GlimmerCompanion-v04','GlimmerCompanion-v03','GlimmerCompanion')
    choices=[]
    for parent in (path.parent.parent,Path.home()/'AppData/Local',Path.home()/'AppData/Roaming'):
        for folder in folders:
            src=parent/folder/'state.json'
            if src in choices or not src.is_file() or src.resolve()!=src:continue
            choices.append(src)
    if not choices:return
    for i,f in enumerate(choices,1):print(i,f)
    if len(choices)>1 or choices[0].parent.parent!=path.parent.parent:
        pick=input('Copy which earlier profile? Type its number or NEW for an empty profile. ').strip()
        if pick=='NEW':
            core.save(core.fresh(),path)
            return
        core.require(pick.isdecimal() and 1<=int(pick)<=len(choices),'No selection. Stopped before migration.')
        src=choices[int(pick)-1]
    else:src=choices[0]
    state=core.load(src,strict=True,legacy=src.parent.name in folders[2:])
    core.save(state,path)
    core.require(core.load(path,strict=True)==state,'Could not verify migration.')
    print('Verified the separate profile copy. Original left intact.')

def main():
    global DATA
    import tempfile
    temp=None
    if '--neutral' in sys.argv:
        temp=tempfile.TemporaryDirectory(prefix='companion-test-')
        DATA=Path(temp.name)/'state.json'
    elif '--profile' in sys.argv:
        name=input('Enter the name for a separate profile: ').strip()
        if not name:return
        DATA=profile_path(name)
    print('Companion',session.VERSION,' | Windows profile',DATA)
    print('Glimmer file',__import__('model').WEIGHTS,' | free GPU MiB',session.gpu())
    model=Local('--cpu' in sys.argv,'--gpu' in sys.argv)
    try:
        import msvcrt
        DATA.parent.mkdir(parents=True,exist_ok=True)
        lock=DATA.with_suffix('.lock').open('a+b')
        try:msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
        except OSError:raise Problem('Companion is already running. Open its original window.')
        if '--recover' in sys.argv:return recover(DATA)
        if not temp and '--profile' not in sys.argv:migrate_primary(DATA)
        if DATA.exists():core.load(DATA,strict=True)
        print('Connecting to Glimmer locally ...')
        model.connect()
        with build(model,DATA) as http:
            print('Open this private link on this computer only. Ctrl+C stops Companion.\n'+http.link,flush=True)
            webbrowser.open(http.link)
            stop=threading.Event()
            worker=threading.Thread(target=ticker,args=(http,stop),daemon=True)
            worker.start()
            try:http.serve_forever()
            finally:
                http.handy.release()
                stop.set()
                worker.join()
    except KeyboardInterrupt:pass
    except Exception as e:print(str(e) if isinstance(e,Problem) else type(e).__name__,'\nTry the CPU launcher or check that Studio is running with Glimmer loaded.')
    finally:
        retrieval.index.shutdown()
        model.close()
        if 'lock' in locals():lock.close()
        if temp:temp.cleanup()
if __name__=='__main__':main()

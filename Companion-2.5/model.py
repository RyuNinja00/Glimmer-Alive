"""Local inference only. No URL inputs, HTTP redirects, environment proxies or cloud fallback."""
import os, http.client, json, subprocess, time, secrets, socket
from pathlib import Path

HOME=Path.home()
STUDIO=HOME/'.unsloth/studio/unsloth_studio/Scripts/python.exe'
SERVER=HOME/'.unsloth/llama.cpp/build/bin/Release/llama-server.exe'
WEIGHTS=Path(os.getenv('GLIMMER_GGUF','R:/LocalAI/Models/Muse-Glimmer-1.5-30B-Uncensored-IQ3_XXS.gguf'))
class Problem(Exception): pass

def gguf(path):
    try:
        if not path.is_absolute() or path.suffix.lower() != '.gguf':
            return False
        with path.open('rb') as f:
            return f.read(4) == b'GGUF'
    except (OSError, ValueError):
        return False

def check_weights():
    if not gguf(WEIGHTS):
        raise Problem('Missing or invalid Glimmer GGUF. Use Configure model.cmd in setup, or load Glimmer in Studio and use Start Studio.cmd.')

def studio_identity(info):
    # Use the same Studio field aliases at connect, status and generation.
    name=info.get('active_model',info.get('model_name'))
    context=int(info.get('context_length') or info.get('requested_context_length') or 8192)
    return name,min(49152,context)


class Local:
    def __init__(self,cpu=False,gpu=False):
        self.gpu=gpu
        self.direct=cpu or gpu
        self.job=None
        self.child=None
        self.cpu=cpu
        self.port=8888
        self.key=''
        self.name='Glimmer'
        self.context=8192
        self.truncated=False
    def connect(self):
        if self.direct:
            check_weights()
            if not SERVER.is_file(): raise Problem('Missing Unsloth llama-server. Run Doctor.cmd in setup or use Start Studio.cmd.')
            with socket.socket() as s:
                s.bind(('127.0.0.1',0))
                self.port=s.getsockname()[1]
            self.key=secrets.token_hex(32)
            self.name=WEIGHTS.stem+' · CPU'
            cmd=[SERVER,'-m',WEIGHTS,'--host','127.0.0.1','--port',str(self.port),'-t','6','-tb','6','-ngl','0','--device','none','--fit','off','--prio','-1','-c','8192','-np','1','--no-warmup']
            if self.gpu:
                try:
                    sample=subprocess.check_output(['nvidia-smi','--query-gpu=memory.free,utilization.gpu','--format=csv,noheader,nounits','-i','0'],text=True,timeout=6)
                    free,busy=map(int,sample.split(','))
                except Exception as exc:
                    raise Problem('Cannot query NVIDIA GPU. Use the CPU or Studio launcher.') from exc
                if free<10600 or busy>60:
                    raise Problem('GPU in use or low on memory. Use Start Studio if Glimmer is already loaded, or Start CPU.')
                self.name=WEIGHTS.stem+' · GPU'
                self.context=24576
                layers=53 if free>=11250 else 48
                cmd=cmd[:cmd.index('-ngl')]+['-ngl',str(layers),'-fa','on','-ctk','q8_0','-ctv','q8_0','-ub','256','-b','512','--fit','off','-c',str(self.context),'-np','1','--no-warmup']
            childenv={k:v for k,v in os.environ.items() if not k.upper().startswith(('LLAMA_','UNSLOTH_API_KEY','HF_TOKEN'))}
            if self.gpu:
                lib=STUDIO.parent.parent/'Lib/site-packages/torch/lib'
                childenv['PATH']=str(lib)+os.pathsep+childenv.get('PATH','')
                devices=subprocess.check_output([SERVER,'--list-devices'],env=childenv,stderr=subprocess.STDOUT,timeout=15)
                if b'CUDA0:' not in devices:raise Problem('Unsloth cannot find CUDA. Start Studio or use the CPU launcher.')
                cmd.extend(['--device','CUDA0'])
            self.child=subprocess.Popen(cmd,env={**childenv,'LLAMA_API_KEY':self.key},
                  stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,stdin=subprocess.DEVNULL)
            if os.name=='nt':
                try:
                    import win32job,win32api,win32con
                    job=win32job.CreateJobObject(None,'GlimmerCompanion-'+secrets.token_hex(12))
                    cls=win32job.JobObjectExtendedLimitInformation
                    limits=win32job.QueryInformationJobObject(job,cls)
                    limits['BasicLimitInformation']['LimitFlags']|=win32job.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
                    win32job.SetInformationJobObject(job,cls,limits)
                    handle=win32api.OpenProcess(win32con.PROCESS_SET_QUOTA|win32con.PROCESS_TERMINATE,False,self.child.pid)
                    win32job.AssignProcessToJobObject(job,handle)
                    self.job=job
                except Exception as ex:
                    print(str(ex))
                    print('Close Companion with Quit or Ctrl+C to release the model.')
            for _ in range(120):
                if self.child.poll()!=None:break
                try:
                    if self.get('/health').get('status')=='ok':
                        # Confirm that the server on this port is ours and enforces a key.
                        self.get('/v1/models')
                        invalid=http.client.HTTPConnection('127.0.0.1',self.port,timeout=4)
                        try:
                            invalid.request('GET','/v1/models')
                            if invalid.getresponse().status not in (401,403):
                                self.close()
                                raise Problem('Anonymous local model access is enabled. Update llama-server.')
                        finally:invalid.close()
                        return
                except (OSError,Problem):pass
                time.sleep(.5)
            self.close()
            raise Problem('Local model could not start. Check free memory, server authorization and GGUF path.')
        self.key=os.getenv('UNSLOTH_API_KEY','')
        if not self.key:
            from unsloth_cli.commands import start
            if not start.verify_studio_identity('http://127.0.0.1:8888'):
                raise Problem('Could not verify the local Studio process. Check Studio or use CPU.')
            for kind in ['saved','minted']:
                for key in start._cached_keys(start._key_cache_path(),'http://127.0.0.1:8888',kind):
                    self.key=key
                    try:self.get('/api/inference/status')
                    except Problem:self.key='';continue
                    break
                if self.key:break
        info=self.get('/api/inference/status')
        name,context=studio_identity(info)
        if not isinstance(name,str) or 'glimmer' not in name.lower():
            raise Problem('Load the local Muse Glimmer model in Studio and retry.')
        if not info.get('is_gguf'):
            raise Problem('Load a local Glimmer GGUF in Studio.')
        self.name=name
        self.context=context
    def verify_studio(self):
        status=self.get('/api/inference/status')
        name,context=studio_identity(status)
        if name!=self.name or not status.get('is_gguf') or context<self.context:
            raise Problem('Local GGUF changed. Restart Companion with Glimmer loaded.')
    def close(self):
        if self.child and self.child.poll() is None:
            self.child.terminate()
            self.child.wait(timeout=10)
    def request(self,path,body=None):
        c=http.client.HTTPConnection('127.0.0.1',self.port,timeout=600 if body else 5)
        headers={'Content-Type':'application/json'}
        if self.key:headers['Authorization']='Bearer '+self.key
        c.request('POST' if body else 'GET',path,json.dumps(body).encode() if body else None,headers)
        r=c.getresponse()
        if r.status!=200:
            r.close()
            raise Problem(f'Local inference HTTP {r.status}. Check Studio authorization and loaded model.')
        return r
    def get(self,path):
        with self.request(path) as r:return json.load(r)
    def stream(self,messages,limit=None,temp=.85):
        if self.direct:
            # Muse Glimmer 1.5 chat format, starting directly at the visible reply.
            prompt=''
            for m in messages:
                role='assistant to=user' if m['role']=='assistant' else m['role']
                prompt+='<|start|>'+role+'<|message|>'+m['content'].replace('<|','< |')+'<|eot|>'
            prompt+='<|start|>assistant to=user<|message|>'
            path='/completion'
            body=dict(prompt=prompt,n_predict=limit or (440 if self.gpu else 180),stop=['<|eot|>','<|eom|>','<|start|>'],cache_prompt=True)
            # Conversational sampling only. Leave extraction, exact quotes and tools alone.
            if not limit and temp>=.6:
                body.update(repeat_penalty=1.05,repeat_last_n=128,frequency_penalty=.03,
                            dry_multiplier=1.25,dry_base=1.75,dry_allowed_length=4,dry_penalty_last_n=192)
        else:
            path='/v1/chat/completions'
            body=dict(model=self.name,messages=messages,enable_tools=False,mcp_enabled=False,
                      max_tokens=limit or 1600,reasoning_effort='low')
        if not self.direct:self.verify_studio()
        emitted=False
        completed=False
        self.truncated=False
        with self.request(path,dict(**body,stream=True,temperature=temp)) as r:
            for line in r:
                if not line.startswith(b'data:'):continue
                data=line[5:].strip()
                if data==b'[DONE]':
                    completed=True
                    break
                event=json.loads(data)
                if event.get('error'):raise Problem('Local model returned an error.')
                choices=event.get('choices') or [{}]
                part=event.get('content') if self.direct else choices[0].get('delta',{}).get('content')
                if self.direct and event.get('stop'):
                    completed=True
                    self.truncated=bool(event.get('stopped_limit') or event.get('stop_type')=='limit')
                if not self.direct and choices[0].get('finish_reason'):
                    completed=True
                    self.truncated=choices[0]['finish_reason']=='length'
                if part:
                    yield part
                    emitted=True
        if not completed:raise Problem('Generation interrupted. Retry the message.')
        if not emitted:raise Problem('Empty response. Check the loaded model and reasoning settings.')

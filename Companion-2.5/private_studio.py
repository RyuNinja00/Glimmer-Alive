"""Launch the installed Unsloth Studio backend for this Companion session only."""
import os, sys, json, secrets, socket, time, tempfile, subprocess, http.client
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import start, model

class PrivateStudio(model.Local):
    def __init__(self,*args):
        super().__init__()
        self.home=None
        self.password=None
        self.loaded=False
        self.stage='checking Studio'
    def post(self,path,data,authenticated=True):
        conn=http.client.HTTPConnection('127.0.0.1',self.port,timeout=180 if path=='inference/load' else 30)
        headers={'Content-Type':'application/json'}
        if authenticated:headers['Authorization']='Bearer '+self.key
        try:
            conn.request('POST','/api/'+path,json.dumps(data),headers)
            res=conn.getresponse()
            b=res.read()
            if res.status!=200:raise model.Problem('Studio '+path+' failed (HTTP '+str(res.status)+').')
            return json.loads(b)
        finally:conn.close()
    def login(self):
        self.key=self.post('auth/login',dict(username='unsloth',password=self.password),False)['access_token']
    def request(self,path,body=None):
        if not self.child or self.child.poll() is not None:
            raise model.Problem('This Studio session ended. Restart Companion.')
        try:return super().request(path,body)
        except model.Problem as exc:
            if 'HTTP 401.' not in str(exc):raise
            self.login()
            return super().request(path,body)
    def connect(self):
        import win32job,win32api,win32con
        hub=Path.home()/'.unsloth'
        backend=hub/'studio/unsloth_studio/Lib/site-packages/studio/backend/run.py'
        model.check_weights()
        if not (backend.is_file() and model.SERVER.is_file()):
            raise model.Problem('Studio, llama.cpp or the Glimmer GGUF is missing. See README.md.')
        free,busy=map(int,subprocess.check_output(['nvidia-smi','--query-gpu=memory.free,utilization.gpu','--format=csv,noheader,nounits','-i','0'],text=True,timeout=8).split(','))
        if free<10600 or busy>60:
            raise model.Problem('GPU is busy. To share a running Glimmer session, use Start Studio.cmd.')
        layers=53 if free>=11250 else 48
        self.home=tempfile.TemporaryDirectory(prefix='CompanionStudio-',ignore_cleanup_errors=True)
        root=Path(self.home.name)
        self.password=secrets.token_urlsafe(30)+'!A7b'
        env={k:v for k,v in os.environ.items() if not k.upper().startswith(('UNSLOTH_','LLAMA_','HF_TOKEN','HUGGING_FACE_HUB_TOKEN','OPENAI_API_KEY','ANTHROPIC_API_KEY'))}
        env.update(UNSLOTH_STUDIO_HOME=str(root/'studio'),UNSLOTH_HOME=str(root),UNSLOTH_LLAMA_CPP_PATH=str(hub/'llama.cpp'),
            UNSLOTH_STUDIO_PASSWORD=self.password,HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1',HF_HUB_DISABLE_TELEMETRY='1',
            HF_HOME=str(root/'hf'),USERPROFILE=str(root),HOME=str(root),LOCALAPPDATA=str(root/'local'),APPDATA=str(root/'roaming'))
        with socket.socket() as sock:
            sock.bind(('127.0.0.1',0))
            self.port=sock.getsockname()[1]
        self.job=win32job.CreateJobObject(None,'GlimmerPrivateStudio-'+secrets.token_hex(12))
        job_type=win32job.JobObjectExtendedLimitInformation
        spec=win32job.QueryInformationJobObject(self.job,job_type)
        spec['BasicLimitInformation']['LimitFlags']|=win32job.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        win32job.SetInformationJobObject(self.job,job_type,spec)
        self.stage='starting the private Studio backend'
        print('Starting Unsloth Studio for this session on localhost ...',flush=True)
        self.child=subprocess.Popen([model.STUDIO,'-B',backend,'--host','127.0.0.1','--port',str(self.port),'--api-only'],
            env=env,cwd=root,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW)
        handle=win32api.OpenProcess(win32con.PROCESS_SET_QUOTA|win32con.PROCESS_TERMINATE,False,self.child.pid)
        try:win32job.AssignProcessToJobObject(self.job,handle)
        finally:handle.Close()
        for _ in range(150):
            if self.child.poll() is not None:raise model.Problem('Studio could not start its local server.')
            time.sleep(1)
            c=http.client.HTTPConnection('127.0.0.1',self.port,timeout=3)
            try:
                c.request('GET','/api/health')
                if c.getresponse().status in (200,404):break
            except OSError:pass
            finally:c.close()
        else:raise model.Problem('Studio did not start in time.')
        self.stage='signing in to the local session'
        self.login()
        print('Loading Glimmer 1.5 through Studio ...',flush=True)
        self.stage='loading Glimmer'
        self.post('inference/load',dict(model_path=str(model.WEIGHTS),max_seq_length=24576,context_length=24576,
                  disable_vision=True,gpu_memory_mode='manual',gpu_layers=layers,cache_type_kv='q8_0',n_ubatch=256))
        self.loaded=True
        # Use Companion's standard Studio verification and streaming path.
        saved=os.environ.get('UNSLOTH_API_KEY')
        try:
            os.environ['UNSLOTH_API_KEY']=self.key
            super().connect()
        finally:
            if saved is None:os.environ.pop('UNSLOTH_API_KEY',None)
            else:os.environ['UNSLOTH_API_KEY']=saved
        self.stage='connected'
        print('Studio ready.', self.name, self.context,'tokens',flush=True)
    def close(self):
        if self.loaded and self.child and self.child.poll() is None:
            try:self.post('inference/unload',dict(model_path=str(model.WEIGHTS)))
            except Exception:pass
        try:super().close()
        finally:
            if self.job:
                self.job.Close()
                self.job=None
            self.key=self.password=''
            self.loaded=False
            # Closing the job starts worker shutdown. On Windows the auth
            # database and CUDA cache may remain locked for a short time.
            if self.home:
                for delay in (0,.05,.1,.2,.4,.8,1.6,2):
                    if delay:time.sleep(delay)
                    self.home.cleanup()
                    if not Path(self.home.name).exists():
                        self.home=None
                        break
                else:
                    print('Warning: temporary Studio files remain after shutdown.',flush=True)

if __name__=='__main__':
    start.Local=PrivateStudio
    start.main()



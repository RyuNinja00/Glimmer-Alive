"""Run from an extracted preview. Test a disposable installation, never a real profile."""
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import install

TESTS = ('test_release','test_life','test_roadmap','check','test_handy','test_avatar','test_style','test_psychology','test_tools')
STEPS = {
    'start':'Open Companion', 'chat':'Send and save Chat', 'webgl':'WebGL 2 context',
    'software':'Software rendering detected', '4070ti':'RTX 4070 Ti family renderer',
    'unknown':'Renderer identity unavailable', 'graphics':'Other hardware renderer',
    'selene':'Selene body and sleeve drawing', 'rejection':'Crossed pattern rejected',
    'import':'Skinned VRM and separate fabric', 'transfer':'Pattern transfer and undo',
    'imported-design':'Second drawing on import', 'anatomy':'Nose, waist and pinned eyes',
    'poses':'Five poses without WebGL errors', 'save':'Save closet',
    'reload':'Reload and compare', 'complete':'Browser sequence'
}

class Report:
    def __init__(self, file):
        self.file=file
        self.failed=False
        self.skipped=False
        self.lock=threading.Lock()

    def __call__(self, status, text):
        # All callers supply fixed labels or numeric counts. Child process output
        # can contain temporary paths or session identifiers and stays off disk.
        with self.lock:
            self.failed |= status=='FAIL'
            self.skipped |= status=='SKIP'
            line=f'{status:<5}  {text}'
            print(line,flush=True)
            self.file.write(line+'\n')
            self.file.flush()


class Sample:
    name='Synthetic test'
    context=24576
    direct=True
    truncated=False
    def stream(self,messages,**options):
        if 'patternSurfaces' not in messages[-1]['content']:
            yield 'Hello, welcome back.'
            return
        yield json.dumps(dict(panels=[
            ['body','fabric',6,[[0,7,1],[44,11,1],[100,7,1],[100,72,12],[0,72,12]]],
            ['leftarm','thread',0,[[0,0,1],[100,0,1],[100,43,3],[0,52,4]]]],
            waist='fitted',nose='smaller',eyes='violet'))


def check_server(folder,model,report):
    # These three test-only paths exist solely in the disposable server.
    import start,core
    saved=folder/'state.json'
    core.save(core.fresh(),saved)
    server=start.build(model,saved)
    server.done=threading.Event()
    server.passed=False
    server.steps=[]
    html=(start.ROOT/'index.html').read_bytes().replace(
        b'</body>',b'<script src="/check-pc.js"></script></body>')
    rig=(ROOT/'tests/rig.mjs').read_bytes().replace(b'../Companion-2.5/avatar/three.js',b'/avatar/three.js')
    assets={'/':('text/html',html),'/check-pc.js':('text/javascript',(ROOT/'tools/check_pc.js').read_bytes()),
            '/check-rig.mjs':('text/javascript',rig)}

    class Handler(start.Handler):
        def do_GET(self):
            if self.path not in assets:return super().do_GET()
            if self.headers.get('Host')!=server.addr:return self.send(403)
            kind,payload=assets[self.path]
            self.send(200,kind)
            self.wfile.write(payload)

        def do_POST(self):
            if self.path!='/check-result':return super().do_POST()
            if (self.headers.get('Host')!=server.addr or self.headers.get('Origin')!='http://'+server.addr
                    or self.headers.get('X-Key')!=server.secret):return self.send(403)
            try:
                n=int(self.headers.get('Content-Length',0))
                if not 0<n<120:return self.send(400)
                result=json.loads(self.rfile.read(n))
                step,status=result['step'],result['status']
                if step not in STEPS or status not in ('pass','fail','done'):return self.send(400)
            except (TypeError,ValueError,KeyError):return self.send(400)
            if status=='pass':
                server.steps.append(step)
                report('SKIP' if step in ('software','unknown') else 'PASS',STEPS[step])
            elif status=='fail':
                report('FAIL',STEPS[step])
            else:
                expected=['chat','webgl','selene','rejection','import','transfer','imported-design','anatomy','poses','save','reload']
                server.passed=step=='complete' and server.steps[:2]+server.steps[3:]==expected
            self.send(204)
            if status!='pass':server.done.set()

    server.RequestHandlerClass=Handler
    return server


def browser(folder,model,launch,report,timeout):
    import start,core
    started=time.monotonic()
    with patch.object(start.handy_bridge,'Wire',side_effect=AssertionError('No devices')), \
            patch.object(start,'workshop_link',None),check_server(folder,model,report) as srv:
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        process=None
        try:
            process=launch(srv.link,folder/'browser')
            while not srv.done.wait(.5):
                if process.poll() is not None:
                    report('FAIL','Test browser closed early')
                    return
                if time.monotonic()-started>timeout:
                    report('FAIL','Browser timeout after '+(STEPS[srv.steps[-1]] if srv.steps else 'launch'))
                    return
            if not srv.passed:
                report('FAIL','Browser sequence incomplete')
                return
            state=core.load(srv.path,strict=True)
            closet=srv.closet.read()
            look=closet['looks'][closet['id']]
            ok=(len(state['history'])==1 and '_visual' not in state and not srv.handy.owner
                and closet['id']!='mira' and look['nose']=='smaller' and look['eyes']=='amber'
                and look['waist']=='fitted' and len(json.loads(look['panels']))>=2)
            report('PASS' if ok else 'FAIL','Stored profile, appearance separation and device isolation')
        finally:
            srv.shutdown()
            if process is not None:
                process.close()
            report('INFO',f'Browser run took {round(time.monotonic()-started)} seconds')


def desktop_browser():
    for sub in ('Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe'):
        for key in ('ProgramFiles(x86)','ProgramFiles','LOCALAPPDATA'):
            if not os.getenv(key):continue
            exe=Path(os.environ[key])/sub
            if exe.is_absolute() and exe.is_file():return exe


class BrowserJob:
    """Track the disposable browser tree even if Edge relaunches itself."""
    def __init__(self,command):
        import win32api,win32job,win32process
        import secrets
        self.job=win32job.CreateJobObject(None,'GlimmerCheck-'+secrets.token_hex(16))
        kind=win32job.JobObjectExtendedLimitInformation
        info=win32job.QueryInformationJobObject(self.job,kind)
        info['BasicLimitInformation']['LimitFlags'] |= win32job.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        win32job.SetInformationJobObject(self.job,kind,info)
        # Assign before the launcher can spawn a replacement and exit.
        process,thread,_,_=win32process.CreateProcess(
            None,subprocess.list2cmdline(command),None,None,False,
            win32process.CREATE_SUSPENDED | subprocess.CREATE_NO_WINDOW,
            None,None,win32process.STARTUPINFO())
        try:
            win32job.AssignProcessToJobObject(self.job,process)
            win32process.ResumeThread(thread)
        except BaseException:
            win32api.TerminateProcess(process,1)
            self.job.Close()
            raise
        finally:
            thread.Close()
            process.Close()

    def poll(self):
        import win32job
        info=win32job.QueryInformationJobObject(self.job,win32job.JobObjectBasicAccountingInformation)
        return None if info['ActiveProcesses'] else 0

    def close(self):
        import win32job
        try:
            win32job.TerminateJobObject(self.job,0)
            end=time.monotonic()+8
            while self.poll() is None:
                if time.monotonic()>end:raise TimeoutError('Browser job did not exit')
                time.sleep(.05)
        finally:
            self.job.Close()


def windows_launch(exe):
    def launch(link,profile):
        # A dedicated temporary browser profile prevents reuse of an open window.
        return BrowserJob([str(exe),'--headless=new','--no-first-run','--no-default-browser-check',
            '--disable-sync','--disable-background-networking','--enable-gpu','--use-angle=d3d11',
            '--window-size=1300,900','--user-data-dir='+str(profile),link])
    return launch


def smoke(folder,report):
    with redirect_stdout(StringIO()):
        install.install(folder)
        sentinel=folder/'GlimmerCompanion-v2'/'state.json'
        sentinel.parent.mkdir()
        sentinel.write_bytes(b'generated sentinel')
        install.install(folder)
        if sentinel.read_bytes()!=b'generated sentinel':raise ValueError('Profile changed')
    count=len(install.inventory(folder))
    report('PASS',f'Fresh and repeat install, preserved generated profile, {count} verified files')


def offline(app,report):
    for name in TESTS:
        try:
            run=subprocess.run([sys.executable,'-I','-B','-X','utf8',str(app/(name+'.py'))],
                               cwd=app,capture_output=True,timeout=240)
        except subprocess.TimeoutExpired:
            report('FAIL',name+' timed out')
            continue
        data=run.stderr.decode('utf-8','replace')
        count=re.search(r'Ran (\d+) tests?',data)
        skipped=re.search(r'skipped=(\d+)',data)
        if run.returncode or not count:
            report('FAIL',name+' failed. See the corresponding unit test with Check.cmd.')
            for label in re.findall(r'^(?:ERROR|FAIL): (test_\w+)',data,re.M):
                report('INFO',label)
        else:
            n=int(skipped[1]) if skipped else 0
            report('PASS',f'{name}   {int(count[1])-n} passed, {n} skipped')


def gpu():
    try:
        row=subprocess.check_output(['nvidia-smi','--query-gpu=memory.free,utilization.gpu',
            '--format=csv,noheader,nounits','-i','0'],text=True,stderr=subprocess.DEVNULL,timeout=8)
        free,usage=map(int,row.split(','))
        return free,usage
    except (OSError,ValueError,subprocess.SubprocessError):
        return None


def live_ready(report):
    import model
    backend=model.STUDIO.parent.parent/'Lib/site-packages/studio/backend/run.py'
    if not backend.is_file() or not model.SERVER.is_file():
        report('SKIP','Live inference requires private Studio and llama-server. Run Doctor.cmd.')
        return False
    if not model.gguf(model.WEIGHTS):
        report('SKIP','No configured local GGUF. See Configure model.cmd.')
        return False
    stat=gpu()
    if not stat:
        report('SKIP','NVIDIA GPU 0 status unavailable')
        return False
    free,used=stat
    report('INFO',f'GPU 0 has {free} MiB free at {used}% utilization')
    if free<10600 or used>60:
        report('SKIP','Insufficient GPU headroom. Other workloads were left running.')
        return False
    return True


def exercise(folder,report,live):
    app=folder/install.APP
    sys.path.insert(0,str(app))
    import vault
    if vault.read(vault.protect(b'disposable'))!=b'disposable':raise ValueError('Storage')
    report('PASS','Windows account protection round trip')
    offline(app,report)
    exe=desktop_browser()
    if not exe:
        report('SKIP','Edge or Chrome missing. No graphics or live run.')
        return
    report('INFO','Temporary browser with scripted replies')
    launch=windows_launch(exe)
    browser(folder/'offline',Sample(),launch,report,300)
    if not live:
        report('SKIP','Private Studio inference was not requested')
        return
    if report.failed:
        report('SKIP','Resolve offline failures before loading a model')
        return
    if not live_ready(report):return
    from private_studio import PrivateStudio
    session=PrivateStudio()
    try:
        report('INFO','Starting a temporary private Studio session for the live run')
        session.connect()
        report('PASS',f'Connected to local Glimmer GGUF at {session.context} tokens')
        browser(folder/'live',session,launch,report,2100)
    except Exception as error:
        report('FAIL',f'Private Studio while {session.stage} ({type(error).__name__})')
    finally:
        session.close()
        if session.home is not None:
            report('FAIL','Temporary Studio home still present after shutdown')
        elif session.stage=='connected':
            report('PASS','Temporary Studio home removed')


def main():
    if os.name!='nt':
        print('Windows only. No check was performed.')
        return 2
    live='--live-if-idle' in sys.argv
    with tempfile.NamedTemporaryFile(mode='w',prefix='Glimmer-PC-',suffix='.txt',
                                     encoding='utf-8',dir=ROOT,delete=False) as output:
        report=Report(output)
        report('INFO','Glimmer Alive 3.1 preview PC verification')
        import hashlib
        if (ROOT/'SHA256.json').is_file():
            report('INFO','Manifest '+hashlib.sha256((ROOT/'SHA256.json').read_bytes()).hexdigest()[:16])
        report('INFO','Windows build '+str(sys.getwindowsversion().build)+' / Python '+sys.version.split()[0])
        print('Local report',output.name)
        stage='package integrity'
        try:
            install.inventory(ROOT)
            with tempfile.TemporaryDirectory(prefix='GlimmerCheck-') as root:
                folder=Path(root).resolve()/'Fresh verification'
                stage='temporary installation'
                smoke(folder,report)
                stage='account, application and browser checks'
                exercise(folder,report,live)
                stage='temporary folder cleanup'
        except Exception as error:
            report('FAIL',stage+' ('+type(error).__name__+')')
        result='FAIL' if report.failed else 'SKIP' if report.skipped else 'PASS'
        report(result,'Complete' if result!='SKIP' else 'Incomplete. See skipped steps above.')
        return {'PASS':0,'FAIL':1,'SKIP':2}[result]


if __name__=='__main__':
    sys.exit(main())

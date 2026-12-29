"""Explicit, structured calls to the local Glimmer Workshop library."""
import sys, subprocess, os, json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from model import STUDIO, Problem
TOOLS={'inspect_cad':'file','tray_report':'','calculate':'expression','summarize_csv':'file','list_files':'folder','project_map':'folder'}
def root():
    base=Path.home()/'Documents/ChatGPT'
    options=[Path(os.environ['GLIMMER_HOME'])] if os.getenv('GLIMMER_HOME') else [
        base/'Glimmer 1.5 Assistant 2/glimmer-dev',base/'Glimmer 1.5 Assistant',Path('R:/LocalAI/Glimmer Setup/Glimmer-Assistant')]
    return next((p for p in options if (p/'outputs/Glimmer-Studio/workshop.py').is_file()),None)
def prepare(base):
    box=base/'Inbox'
    if not box.exists():
        box.mkdir(parents=True)
        (box/'WorkshopDemo.csv').write_text('hour,humidity\n0,45\n1,32\n2,19\n',encoding='utf8')
        demo=box/'RateDemo'
        demo.mkdir()
        (demo/'calc.py').write_text('def daily(grams,hours):\n    return grams*24/hours\n',encoding='utf8')
        (demo/'README.md').write_text('Practice folder for project mapping. calc.py computes grams per day.\n',encoding='utf8')
    (base/'Results').mkdir(exist_ok=True)
    return box

def plan(model,request):
    import life
    system="""Select a single tool for the request. Output ONLY JSON with tool and value string keys. Tools:
inspect_cad takes the original sample tray_lid, tray_body, tray_assembly, bracket, plate or a named STL/STEP.
tray_report takes an empty string to read saved tray design checks.
calculate takes only a math expression, e.g. (2+3)*5.
summarize_csv takes the exact CSV filename.
list_files takes Inbox or Results or a named subfolder.
project_map takes Inbox/<project>.
If unsupported or ambiguous, tool is none. Never invent a filename. Do not execute."""
    value=life.generate(model,system,request,150,.05)
    try:
        obj=json.loads(value[value.index('{'):value.rindex('}')+1])
        tool=obj['tool']
        arg=obj['value']
        if tool not in TOOLS or not isinstance(arg,str) or len(arg)>400:raise ValueError
        if tool!='tray_report' and not arg.strip():raise ValueError
        if tool in ('summarize_csv','inspect_cad','project_map','list_files'):
            if ':' in arg or '..' in arg or arg.startswith(('/','\\')):raise ValueError
            if tool=='summarize_csv' and arg.split('/')[-1].lower() not in request.lower():raise ValueError
        return dict(tool=tool,text=arg if tool!='tray_report' else '')
    except (ValueError,TypeError,KeyError):
        raise Problem('No clear Workshop match. Choose a tool and check the input below.')

def call(tool,value,base=None):
    if tool not in TOOLS:raise Problem('Choose a Workshop tool.')
    folder=root()
    if not folder: raise Problem('Set GLIMMER_HOME to your trusted Workshop checkout.')
    if not isinstance(value,str) or len(value)>2000:raise Problem('Check the Workshop input.')
    payload=json.dumps([tool,value]).encode()
    location=base or Path(os.getenv('LOCALAPPDATA',Path.home()))/'GlimmerCompanion-v1/Workshop'
    prepare(location)
    r=subprocess.run([STUDIO,'-I','-B',str(Path(__file__).resolve()),str(folder),str(location)],input=payload,capture_output=True,timeout=140)
    if r.returncode:raise Problem('Workshop failed. Check the input, Inbox, CAD environment and installation. No result.')
    return json.loads(r.stdout)
if __name__=='__main__':
    sys.path.insert(0,str(Path(sys.argv[1])/'outputs/Glimmer-Studio'))
    import workshop
    workshop.BOX=Path(sys.argv[2])/'Inbox'
    workshop.OUT=Path(sys.argv[2])/'Results'
    tool,value=json.loads(sys.stdin.buffer.read())
    arg=TOOLS[tool]
    out=getattr(workshop,tool)(**({arg:value} if arg else {}))
    sys.stdout.buffer.write(json.dumps(json.loads(out)).encode())

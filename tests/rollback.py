"""Native Windows rollback check with a generated v4 profile and the shipped Freeform reader."""
from pathlib import Path
import hashlib,subprocess,sys,tempfile,zipfile
BASE=Path(__file__).resolve().parents[1]
old=BASE/'downloads/Glimmer-Alive-Freeform-Windows.zip'
assert hashlib.sha256(old.read_bytes()).hexdigest()=='35fc5a97f6434a9e47593c44946aa3a697eb068708dcad83211ab9f42f8dc7f5'
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    with zipfile.ZipFile(old) as z:z.extractall(root)
    profile=root/'generated.dat'
    def stage(app,body):
        subprocess.run([sys.executable,'-I','-B','-X','utf8','-c',
            "import sys,pathlib;sys.path.insert(0,sys.argv[1]);import core as c;from test_life import Stub;p=pathlib.Path(sys.argv[2])\n"+body,
            str(app/'Companion-2.5'),str(profile)],check=True,cwd=root)
    stage(root,"""
s=c.fresh()
assert 'dialogue' not in s
c.adjust(s,dict(op='style',key='stress',value='listen'))
c.turn(s,Stub(),'I am stressed. Just listen.','chat',print)
c.save(s,p)
""")
    stage(BASE,"""
s=c.load(p,strict=True)
assert s['styles']['stress']=='listen' and len(s['signals']['stress']['events'])==1
c.adjust(s,dict(op='auto_style',enabled=True))
c.adjust(s,dict(op='style',key='project',value='start'))
c.turn(s,Stub(),'I am proud but exhausted.','chat',print)
c.turn(s,Stub(),'I feel lonely. Distract me.','chat',print)
assert s['mood']['undertones']['delighted']
c.save(s,p)
""")
    stage(root,"""
s=c.load(p,strict=True)
assert len(s['history'])==3
c.turn(s,Stub(),'I have a new idea.','chat',print)
c.save(s,p)
""")
    stage(BASE,"""
s=c.load(p,strict=True)
assert len(s['history'])==4 and s['styles']['stress']=='listen'
assert s['dialogue']['styles']['project']=='start'
""")
    print('PASS shipped Freeform -> 3.0 -> Freeform new turn -> 3.0, strict reload and saved choices')

"""Native Windows rollback check with a generated v4 profile and the shipped 3.0 reader."""
from pathlib import Path
import hashlib,subprocess,sys,tempfile,zipfile
BASE=Path(__file__).resolve().parents[1]
old=BASE/'downloads/Glimmer-Alive-3.0-Preview-Windows.zip'
assert hashlib.sha256(old.read_bytes()).hexdigest()=='38a12e7364924cbea80a5543722cd992c9c4f9b16143e33bcac363e66b8a7295'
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
c.adjust(s,dict(op='style',key='stress',value='listen'))
c.turn(s,Stub(),'I am stressed. Just listen.','chat',print)
c.save(s,p)
""")
    stage(BASE,"""
s=c.load(p,strict=True)
assert s['styles']['stress']=='listen'
link=dict(url='https://example.org/puzzle',title='Mechanical puzzles',provider='Bing')
result=dict(tool='recommend',links=[link],query='mechanical puzzles')
s['history'].append(dict(id=c.uid(),mode='chat',epoch=s['epoch'],at=c.now(),user='/recommend',
    reply='This is a generated example.',toolResult=result,learnable=False,outside=True))
c.adjust(s,dict(op='topic_vote',value='more',id=s['history'][-1]['id']))
c.adjust(s,dict(op='webOff',enabled=True))
c.save(s,p)
""")
    stage(root,"""
s=c.load(p,strict=True)
assert len(s['history'])==2 and 'generated example' not in str(c.messages(s,'Hi','chat',8192))
c.turn(s,Stub(),'How are you?','chat',print)
c.save(s,p)
""")
    stage(BASE,"""
s=c.load(p,strict=True)
assert len(s['history'])==3 and s['webOff'] and s['history'][1]['topicVote']=='more'
assert s['history'][1]['toolResult']['links'][0]['url']=='https://example.org/puzzle'
""")
    print('PASS 3.0 -> 3.1 -> 3.0 -> 3.1 protected profile with link, vote and disabled web')

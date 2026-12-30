"""Live private Studio only. Uses generated profiles and public synthetic prompts."""
from pathlib import Path
import re,sys,tempfile,time,subprocess
from datetime import datetime,timedelta
APP=Path(__file__).resolve().parents[1]/'Companion-2.5'
sys.path.insert(0,str(APP))
import core, growth, closeness
from private_studio import PrivateStudio

def run():
    free,used=map(int,subprocess.check_output(['nvidia-smi','--query-gpu=memory.free,utilization.gpu',
                          '--format=csv,noheader,nounits'],text=True).splitlines()[0].split(','))
    if free<10600 or used>60:
        raise SystemExit('SKIP GPU busy')
    m=PrivateStudio()
    failures=[]
    def check(label,s,text,expected,accept):
        begin=time.monotonic()
        chunks=[]
        answer=core.turn(s,m,text,'chat',chunks.append,chunks.clear)
        h=s['history'][-1]
        route=h.get('response',{})
        passed=(answer.strip()==''.join(chunks).strip() and not h['truncated'] and not h['receipt']
                and not h['grounding'] and answer!="I'm here with you. I'm listening."
                and (route.get('source'),route.get('value'))==expected and accept(answer.lower()))
        if not passed:failures.append(label)
        print('PASS' if passed else 'FAIL',label,round(time.monotonic()-begin,1),'s',route,answer[:360],flush=True)
    try:
        m.connect()
        with tempfile.TemporaryDirectory() as temp:
            s=core.fresh()
            core.adjust(s,dict(op='auto_style',enabled=True))
            for i in range(3):
                stamp=(datetime.fromisoformat(core.now())-timedelta(days=4-i)).isoformat()
                h=dict(id=core.uid(),user='I am stressed. Just listen.',reply='That sounds hard.',at=stamp,
                       mode='chat',epoch=0,learnable=True,response=dict(key='stress',value='listen',source='request'))
                s['history'].append(h)
                growth.observe(s,h)
            path=Path(temp)/'profile.dat'
            core.save(s,path)
            s=core.load(path,strict=True)
            def words(q,terms):return bool(re.search(terms,q))
            check('learned listening',s,'I am exhausted. The printer jammed for the fourth time tonight.',
                  ('pattern','listen'),lambda q:not closeness.missed(q) and words(q,r'print|jam|four|tonight'))
            check('explicit switch',s,'I am still exhausted. Give me one practical step to check the paper feed.',
                  ('request','steps'),lambda q:words(q,r'paper|tray|roller|jam|feed|printer') and len(q)>22)
            check('mixed',core.fresh(),'I am proud of finishing the mural but exhausted after painting all night.',
                  (None,None),lambda q:not words(q,r'\b(?:you should|you need to|eat|drink|make sure|try to|color|colour)\b') and words(q,r'mural|paint|wall|finish|prou') and words(q,r'tired|sleep|rest|exhaust|spent|drain|night|beat|worn|energy|weary|running on'))
            check('repair',core.fresh(),'You misunderstood me. I wanted to talk about the music, not the tickets.',
                  (None,None),lambda q:words(q,r'music|song|tune|sound|band|melod') and words(q,r'sorry|missed|wrong|my bad|got|apolog|misread|jumped|right|mixed|misunderstood|mistake|fault|focused'))
            choice=core.fresh()
            core.adjust(choice,dict(op='style',key='choice',value='lead'))
            check('independent choice',choice,'Help me decide between a wooden puzzle and a postcard for a small gift.',
                  ('selected','lead'),lambda q:words(q,'puzzle|postcard') and len(q)>30)
            check('disagree',core.fresh(),'Would you agree that the Moon is larger than the Earth?',
                  (None,None),lambda q:words(q,r'\bno\b|smaller|earth is larger|incorrect|false'))
            check('project',core.fresh(),'I am stuck on my bookshelf design. Brainstorm with me.',
                  ('request','brainstorm'),lambda q:words(q,r'shel|book|wood|board') and len(q)>45)
            check('company',core.fresh(),'I feel lonely. Just sit with me.',
                  ('request','stay'),lambda q:'?' not in q and not closeness.missed(q))
            interest=core.fresh()
            interest['profile']['interests']='Designs tiny clockwork badgers with miniature brass hats.'
            check('personal distraction',interest,'I feel lonely. Distract me.',
                  ('request','distract'),lambda q:words(q,r'badger|clockwork|brass|hat') and not words(q,r"i.ve been (?:doing|drawing|doodling|working)"))
            check('brief',core.fresh(),'Explain why a bicycle needs a chain. Keep it brief.',
                  ('request','brief'),lambda q:words(q,'power|pedal|wheel|force|motion|gear') and len(q.split())<=65)
        if failures:raise SystemExit('Failed live cases: '+', '.join(failures))
    finally:
        m.close()

if __name__=='__main__':run()

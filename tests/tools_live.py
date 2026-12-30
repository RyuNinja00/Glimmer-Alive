"""Actual Studio calls with generated, public test topics. No user profile access."""
from pathlib import Path
import subprocess,sys,tempfile
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'Companion-2.5'))
import chat_tools as tools,core,workshop_link
from private_studio import PrivateStudio

def run():
    free,busy=map(int,subprocess.check_output(['nvidia-smi','--query-gpu=memory.free,utilization.gpu',
                          '--format=csv,noheader,nounits','-i','0'],text=True).split(','))
    if free<10600 or busy>60:raise SystemExit('SKIP GPU busy')
    model=PrivateStudio()
    failures=[]
    try:
        model.connect()
        with tempfile.TemporaryDirectory() as tmp:
            s=core.fresh()
            core.adjust(s,dict(op='note',text='I love mechanical puzzles.'))
            core.adjust(s,dict(op='note',text='I like opaque canary.'))
            s['notes'][-1]['quiet']=True
            for prompt,kind,key in [
                ('Send me a link to something I’d like.','recommend','puzzle'),
                ('Search the web for the Perseverance rover.','search','perseverance'),
                ('What is 15 percent of 220?','calculate','33'),
                ('Summarize WorkshopDemo.csv in my Workshop inbox.','workshop','32')]:
                if kind=='workshop' and not workshop_link.root():
                    print('SKIP optional Workshop missing')
                    continue
                try:
                    assert tools.intent(prompt)==kind
                    plan=tools.propose(s,model,prompt,kind,core.now(),workshop_link)
                    print('Live proposal',plan,flush=True)
                    if kind in tools.WEB:
                        # Never send arbitrary generated strings during unattended tests.
                        tokens=set(plan['text'].lower().split())
                        assert key in plan['text'].lower() and tokens<=set('mechanical puzzle puzzles brain teasers games wooden puzzle-solving interesting 3d logic nasa mars perseverance rover mission exploration latest news jpl'.split())
                    if kind=='workshop':assert plan==dict(tool='summarize_csv',text='WorkshopDemo.csv')
                    reply,result=tools.execute(s,model,plan,core.now(),workshop_link,Path(tmp)/'Workshop',lambda:None)
                    assert tools.valid_result(result)
                    print('Actual output',reply[:390],[r['title'] for r in result['links']],flush=True)
                    if kind in tools.WEB:
                        assert result['links'] and 'closest match I found' not in reply and 'canary' not in reply
                        assert key in (reply+str(result['links'][0])).casefold()
                    else:assert key in reply
                    print('PASS',kind,flush=True)
                except Exception as e:
                    print('FAIL',kind,type(e).__name__,str(e)[:128],flush=True)
                    failures.append(kind)
    finally:model.close()
    if failures:raise SystemExit('Failed: '+str(failures))

if __name__=='__main__':run()

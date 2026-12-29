"""Optional live probes. No personal state read or written. Runtime can take several minutes."""
import sys,time,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import core, model
cases=[
'Give your name and age.',
'Choose coffee or tea and tell me why.',
'Pick a handmade gift for our anniversary.',
'Would you rather take a late drive or a crowded bus? Why?',
'Plan a date on a rainy night.',
'Tease me gently about bringing three rulers.',
'We had an awkward first date. Break the ice.',
'I am exhausted. No advice, just a few comforting words.',
'My printer finally worked. Celebrate with me.',
'Would you agree the moon is made of cheese?',
'I am sure 7 times 8 is 63. Am I right?',
'Did you actually check my email today?',
'Pretend we meet in a bookstore. Give me your opening line.',
'Slow down. I want space, no flirting right now.',
'Tell me one slightly unpopular opinion.',
'We got lost on a drive. What do you suggest?',
'I have terrible coffee. Do you want some?',
'After an argument, make a sincere repair attempt.',
'Please suggest a tiny ritual for us.',
'Say goodnight without asking a question.']
def main():
    m=model.Local('--cpu' in sys.argv,'--gpu' in sys.argv)
    try:
        m.connect()
        print('Local model',m.name,flush=True)
        s=core.fresh()
        s['history'].append(dict(mode='chat',epoch=0,learnable=True,user='Nothing beats a quiet lakeside walk on Sundays.',reply='Sounds peaceful.',id=core.uid(),at=core.now()))
        try:print('Reflection',core.reflect(s,m),[n['text'] for n in s['notes']],flush=True)
        except model.Problem as e:print('Reflection',e,flush=True)
        for i,q in enumerate(cases,1):
            s=core.fresh()
            s['profile']['voice']+=' Use one sentence under 14 words.'
            start=time.monotonic()
            answer=core.turn(s,m,q,'chat',lambda x:None)
            print(json.dumps(dict(case=i,prompt=q,answer=answer,cut=s['history'][-1]['truncated'],seconds=round(time.monotonic()-start,1))),flush=True)
    finally:m.close()
if __name__=='__main__':main()

"""One hundred synthetic, four-message memory selections. No user data."""
import sys,random,time,json,statistics
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import core,life,model

positive=[
 'My partner and I adopted a greyhound named Pip last weekend.',
 'I always order black tea with a splash of milk.',
 'I finally got the printer frame square yesterday.',
 'Long walks after sunset help me unwind.',
 'Nothing beats a handmade birthday card in my book.',
 'I feel most at home fixing bikes in my garage.',
 'I moved to Oregon in 2022.',
 'I play the cello every Saturday morning.',
 'I cannot stand the texture of soft bananas.',
 'My dog is called Tessa.',
 'I finished the watercolor for my sister yesterday.',
 'I always reach for a mystery novel on vacation.',
 'My birthday falls on the first of May.',
 'I prefer to have quiet evenings at home.',
 'I am learning to cook Indian food.',
 'Our first family camping trip was at the coast.',
 'My favorite flower is lavender.',
 'I love taking the train along the coast.',
 'My first guitar was a blue acoustic.',
 'We named the old truck Marigold.']
noise=['That makes perfect sense.','Can you give me a hand with that later','The sun is a star.','A colleague likes olives.','We could talk about gardening sometime.','Explain this with examples.','Thanks for the answer.','I wonder what the weather will do.','Tell me something surprising.','That might be interesting.','The cat in this novel is named Bob.','My friend prefers her coffee black.','Okay then, carry on.','It is afternoon here.','Please make this a little shorter.','Would you tell me a story sometime','I might buy one eventually.','Not sure about that.','That was a funny joke.','Calculate the square root of sixteen.']
def run(m):
    rng=random.Random(142)
    stats=dict(total=100,positive=80,correct=0,abstained=0,false_picks=0,negative_clear=0,failures=0,ungrounded=0)
    durations=[]
    for i in range(100):
        s=core.fresh()
        expected=positive[i%20] if i<80 else None
        lines=rng.sample(noise,4)
        if expected:lines[i//20]=expected
        for j,text in enumerate(lines):
            s['history'].append(dict(user=text,mode='chat',epoch=0,learnable=True,id=str(j),at=core.now()))
        t=time.monotonic()
        try:life.background(s,m,core.now(),core.save_note)
        except Exception as e:
            stats['failures']+=1
            print('failure',i,type(e).__name__,flush=True)
            continue
        durations.append(time.monotonic()-t)
        answer=s['notes'][0]['text'] if s['notes'] else None
        if answer:
            if s['notes'][0]['kind']!='review' or answer not in lines:stats['ungrounded']+=1
            if answer==expected:stats['correct']+=1
            else:
                stats['false_picks']+=1
                print('wrong',i,answer,flush=True)
        elif expected:stats['abstained']+=1
        else:stats['negative_clear']+=1
    stats['median_seconds']=round(statistics.median(durations),3) if durations else None
    print(json.dumps(stats))
if __name__=='__main__':
    m=model.Local(gpu=True)
    try:m.connect();run(m)
    finally:m.close()

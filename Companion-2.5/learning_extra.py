import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import learn_check as test,model
test.positive=[
 'I never leave for work without a thermos of mint tea.',
 'The old green Subaru was my first car.',
 'Most evenings you will find me playing chess with Dad.',
 'I find loud restaurants exhausting.',
 'After six months of lessons I finally swam a full length.',
 'I relax by carving birds from driftwood.',
 'Growing up, my grandmother taught me to bake bread.',
 'I am allergic to kiwi.',
 'I always take the back roads home.',
 'I have been collecting vintage slide rules since college.',
 'We picked up our new camper on Friday.',
 'I can spend hours reading about marine biology.',
 'My morning ritual is a cup of coffee on the balcony.',
 'We call our garden shed the observatory.',
 'These days I keep a sketchbook beside my bed.',
 'I finally passed my driving test!',
 'We met at a board game night in March.',
 'Rain tapping on the window helps me sleep.',
 'I volunteered at the food bank every weekend last summer.',
 'My very first published photo was of a lighthouse.']
test.noise=[
 'Aunt Tess makes pasta every Sunday.','It is raining outside right now.',
 'My colleague wrote a novel about a dog.','List all the days of the week.',
 'Sorry, wrong chat.','Okay, let us start over.','The character in this story is called Miranda.',
 'My friend loves hiking.','Check your answer again.','We can discuss that later.',
 'Not much to report.','The cake in that show looked amazing.',
 'I am considering a number of possibilities.','The number is forty two.',
 'Translate the next line to French.','I have no idea what you mean.',
 'A passenger on the train was eating a pear.','You sound a bit confused.',
 'The sky looks grey today.','I am still waiting for the answer.']
if __name__=='__main__':
    m=model.Local(gpu=True)
    try:m.connect();test.run(m)
    finally:m.close()

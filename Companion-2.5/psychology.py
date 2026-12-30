"""Local character affect. No transcripts, model calls or user diagnoses."""
import re
from datetime import datetime
from emotion import EmotionalState

# Half-lives in hours. Keep the first five in the original v4 vocabulary.
HALF = dict(quiet=4, playful=1, tender=5, curious=2, reflective=4,
            delighted=2, concerned=2, relieved=1.5, contrite=1)
LEGACY = {'quiet','playful','tender','curious','reflective'}
CUES = {
    'quiet': r'tired(?! of)|exhausted|drained|overwhelmed|rough day|long day|sad|stressed|upset|hard day|burn(?:t|ed) out',
    'playful': r'haha+|tease me|flirt|joke|laugh|playful',
    'tender': r'love you|kiss|cuddle|hug|miss(?:ed)? you|lonely|hold me|keep me company',
    'curious': r'how does|how do|why does|explore|idea|curious|figured out',
    'reflective': r'remember|yesterday|think back|looking back|reminds me',
    'delighted': r'proud|excited|thrilled|celebrate|it worked|i (?:finally )?(?:passed|won|finished|got it working|succeeded)',
    'concerned': r'anxious|worried|nervous|scared|overwhelmed|discouraged|struggling',
    'relieved': r'relieved|what a relief|worked out|feeling better|feel better now|we made up',
    'contrite': r'you (?:hurt me|misunderstood me|missed the point|got that wrong)|that hurt my feelings|you weren.t listening',
}
EXCLUDE = re.compile(r'["“”<>*]|(?<!\w)‘|(?:^|\s)\x27[^\n]+\x27|\b(?:pretend|hypothetical|roleplay|imagine|joking|kidding|quote|said|script|story|if|unless|suppose|translate|the word|the phrase)\b')
OTHER = re.compile(r"\b(?:he|she|they|someone|my (?:friend|boss|sister|brother|partner|colleague|coworker|dad|mom))\b")
NEGATED = re.compile(r"\b(?:never|not|no longer|isn't|wasn't|aren't|don't|was|used to|might be|maybe)\b")
MATCH = {key:re.compile(r'\b(?:'+pattern+r')\b') for key,pattern in CUES.items()}

def clauses(text):
    text=text.casefold().replace('’',"'").strip()
    if len(text)>900 or EXCLUDE.search(text):
        return []
    parts=re.split(r'[.!?;\n]+|,\s+|\b(?:but|although|however)\b',text)
    return [p.strip() for p in parts if p.strip() and not OTHER.search(p) and not NEGATED.search(p)]

def cues(text):
    parts=clauses(text)
    return {k for k,pattern in MATCH.items() if any(pattern.search(p) for p in parts)}

def state(s,stamp,text=None):
    if not s['profile']['learn'] or not s['adapt']:
        return EmotionalState()
    old=s['mood']
    elapsed=max(0,(datetime.fromisoformat(stamp)-datetime.fromisoformat(old.get('at',stamp))).total_seconds()/3600)
    levels={}
    current=cues(text) if text else set()
    for k,hours in HALF.items():
        v=old.get('emotions' if k in LEGACY else 'undertones',{}).get(k,0)*.5**(elapsed/hours)
        if k in current:
            # Repeated cues build gradually. Temperament changes the intensity.
            dial={'playful':'teasing','curious':'initiative','tender':'warmth'}.get(k)
            impulse=.62 if not dial else .4+.045*s['profile'][dial]
            v+=impulse*(1-v)
        elif current:
            v*=.22 if ('relieved' in current and k in ('concerned','quiet','contrite')) or (
                current & {'contrite','concerned','quiet'} and k=='playful') else .78
        if v>.09:
            levels[k]=min(1,round(v,5))
    return EmotionalState(levels)

def update(s,text,stamp):
    mood=state(s,stamp,text)
    data=mood.to_dict()
    data['undertones']={k:data['emotions'].pop(k) for k in HALF if k not in LEGACY and k in data['emotions']}
    data['dominant']=max(data['emotions'],key=data['emotions'].get,default=None)
    s['mood']=dict(data,at=stamp)

def blend(s,stamp,text=None):
    levels=state(s,stamp,text).emotions
    return sorted(levels,key=levels.get,reverse=True)[:3]

def tone(s,stamp,text):
    current=cues(text)
    if not s['adapt'] or not s['profile']['learn']:
        return ''
    if 'contrite' in current:
        return 'Acknowledge the misunderstanding specifically. Repair it without teasing, defensiveness or asking for reassurance.'
    if 'delighted' in current and current & {'quiet','concerned'}:
        return 'Recognize both the achievement and the strain. Reflect only a detail they explicitly gave. Do not invent sensory details or offer unsolicited advice. Keep it warm and brief.'
    if 'relieved' in current:
        return 'Let the tension ease. Follow what changed without assuming everything is resolved.'
    moods=blend(s,stamp,text)
    if not moods or (not current and (not clauses(text) or '?' in text)):
        return ''
    return 'Your tone can be '+' and '.join(moods[:2])+'. Let it color your phrasing subtly. Never label their mood or invent a cause.'

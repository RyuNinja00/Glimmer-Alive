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
    'playful': r'haha+|tease me|joke|laugh|playful',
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

# These cues steer tone only. Never reject a message, change a setting or authorize an action.
ROMANTIC = re.compile(r"\b(?:flirt\w*|teas(?:e|ing)|seduc\w*|intimacy|intimate|sex(?:ual\w*)?|sensual|"
                      r"making love|turn me on|turns you on|kiss(?:ing)?|romanc\w*|romantic)\b")
WITHDRAW = re.compile(r"\b(?:stop|pause|skip|avoid|no|never|don't|didn't|do not|not|quit|enough|cut out|"
                      r"hold off|dial (?:it|that) back|tone (?:it|that) down)\b")
BOUNDARY = re.compile(r"\b(?:keep (?:it|things|this) (?:professional|platonic|friendly)|"
                      r"i (?:want|need) (?:some )?space$|not (?:now|tonight|in the mood)|"
                      r"change (?:the )?subject|let's talk about something else)\b|"
                      r"^(?:please )?(?:stop|pause|enough|slow down|back off|cut it out|no thanks|no thank you)"
                      r"(?: please| that| this| it)?$")
REQUEST = r"(?:(?:can|could|would|will) you |i (?:want|need) you to |i'd (?:like|love) you to )?(?:please )?"
SHARED = r"(?:let's|(?:can|could|shall) we|i(?:'d like| want) to) "
INVITE = re.compile(
    rf"{REQUEST}(?:flirt(?: with me|(?=$| (?:please|again|now|a little|more|tonight)))|keep flirting|"
    r"seduce me|turn me on|tell me what turns you on)\b|"
    rf"(?:{REQUEST}|{SHARED})(?:(?:be|get) (?:a little |more )?(?:flirty|seductive|sensual|intimate)|"
    r"(?:talk (?:to me )?about|explore|discuss) (?:our |your |my )?(?:sex|sexual needs|intimacy|desires?|making love))\b|"
    rf"{SHARED}(?:flirt|make love)\b|what (?:turns you on|do you desire)\b")
TEASING = re.compile(REQUEST+r"tease me\b")
PRACTICAL = re.compile(REQUEST+r"(?:help me (?:fix|with|debug|repair|troubleshoot|solve|plan|install|build)|"
                       r"debug|troubleshoot|explain|calculate|diagnose|fix|summari[sz]e|install|review|focus on)\b|"
                       r"(?:how (?:do|can|should) (?:i|we)|back to (?:work|the project)|let's get back to)\b")

def romantic_intent(text):
    """Give an explicit change of pace priority over a lingering mood."""
    line=' '.join(text.casefold().replace('’',"'").replace('\n','. ').split())
    topic=ROMANTIC.search(line)
    if EXCLUDE.search(line) or '`' in line:
        return 'focus' if topic or PRACTICAL.match(line) else ''
    intent=''
    for part in re.split(r'[.!?;,]+|\b(?:but|however)\b',line):
        part=part.strip()
        if not part or OTHER.search(part):continue
        if re.fullmatch(r"(?:please )?(?:don't|do not) stop flirting(?: with me)?",part):
            intent='invite'
        elif BOUNDARY.search(part) or (ROMANTIC.search(part) and WITHDRAW.search(part)):
            return 'withdraw'
        elif INVITE.match(part) and not NEGATED.search(part):
            intent='invite'
        elif TEASING.match(part):
            intent='tease'
        elif PRACTICAL.match(part):
            intent='focus'
    return intent or ('focus' if topic else '')

def clauses(text):
    text=text.casefold().replace('’',"'").strip()
    if len(text)>900 or EXCLUDE.search(text):
        return []
    parts=re.split(r'[.!?;\n]+|,\s+|\b(?:but|although|however)\b',text)
    return [p.strip() for p in parts if p.strip() and not OTHER.search(p) and not NEGATED.search(p)]

def clear_playful(intent,current):
    return intent in ('withdraw','focus') or 'contrite' in current

def cues(text,intent=None):
    parts=clauses(text)
    current={k for k,pattern in MATCH.items() if any(pattern.search(p) for p in parts)}
    if intent is None:intent=romantic_intent(text)
    if intent=='invite' and 'flirt' in text.casefold():current.add('playful')
    if clear_playful(intent,current):current.discard('playful')
    return current

def state(s,stamp,text=None):
    if not s['profile']['learn'] or not s['adapt']:
        return EmotionalState()
    old=s['mood']
    elapsed=max(0,(datetime.fromisoformat(stamp)-datetime.fromisoformat(old.get('at',stamp))).total_seconds()/3600)
    levels={}
    intent=romantic_intent(text) if text else ''
    current=cues(text,intent) if text else set()
    for k,hours in HALF.items():
        # Clear both next-reply guidance and the face the viewer gets after a successful Chat.
        if k=='playful' and clear_playful(intent,current):continue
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

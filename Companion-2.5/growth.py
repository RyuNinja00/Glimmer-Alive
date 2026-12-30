"""Owner-labelled significance and situation-specific response preferences."""
import re,psychology
from datetime import datetime,timedelta
from model import Problem

FEELINGS={'':'Unmarked','pride':'Proud','comfort':'Comforting','joy':'Joyful','tender':'Tender','hard':'Difficult','private':'Direct recall only'}
STYLES={
 'stress':{'listen':'Listen first. Mention one concrete detail they just shared. Offer warmth without advice, questions or invitations to elaborate.',
           'steps':'Acknowledge the feeling and offer one small practical next step.'},
 'success':{'cheer':'Celebrate with enthusiasm and name the specific effort.',
            'quiet':'Recognize the effort quietly, without a big fuss.'},
 'choice':{'lead':'Recommend one option and briefly explain the tradeoff.',
           'weigh':'Offer a short comparison and let the user decide.'}}
SIGNALS={
    'success':{'cheer':r'celebrate with me|hype me up|make a big deal of it',
               'quiet':r'keep it low.key|no big fuss|keep it understated'},
    'choice':{'lead':r'pick for me|choose for me|make the call|just pick one',
              'weigh':r'let me decide|show the tradeoffs|(?:give|show) me options|show me both sides'}}

LABELS = dict(stress='After a hard day', success='Celebrating a win', choice='Making a decision',
              project='When a project stalls', connection='Wanting company', explanation='Learning something')
STYLES.update(
    project=dict(start='Offer one manageable way to restart. Leave room to stop.',
                 brainstorm='Explore two different possibilities without taking over.'),
    connection=dict(stay='Offer quiet companionship. Avoid questions, tasks or pressure.',
                    distract='Make up a playful scene inspired by one of your interests. Frame it as imagination, never a claim of past activity.'),
    explanation=dict(brief='Give the short answer first. Keep it to two sentences.',
                     detail='Walk through the reasoning with a concrete example.'))
SIGNALS.update(
    project=dict(start=r'help me get started|just the first step|one small task',
                 brainstorm=r'brainstorm with me|give me (?:two|some) ideas'),
    connection=dict(stay=r'just sit with me|quiet company|stay with me|no questions',
                    distract=r'distract me|tell me something funny|take my mind off it'),
    explanation=dict(brief=r'keep it brief|short version|keep it short|in a nutshell|briefly',
                     detail=r'walk me through it|show me an example|step by step|in detail'))
SIGNALS['stress']=dict(listen=r'just listen|no advice|listen first|no solutions|skip the advice|let me vent|hear me out|no suggestions',
                         steps=r'give me (?:a|one) (?:practical )?(?:step|solution)|help me solve it|one practical step|what should i do|give me advice|i need advice')
SITUATIONS = {
    'stress':r'rough day|hard day|tired(?! of)|long day|exhausted|drained|overwhelmed|sad|stressed|upset|burnt out|burned out|anxious|nervous|worried',
    'success':r"proud|succeeded|i (?:finally )?(?:finished|won|achieved|passed|got it working)|it worked|celebrate|good news",
    'choice':r'help me decide|choose|choice|which one|pick one|what would you pick|recommend|torn between|deciding between',
    'project':r"stuck on|stalled|project is stuck|hit a wall|where to start|can.t get started",
    'connection':r'lonely|keep me company|miss you|could use some company|feeling alone',
    'explanation':r'explain|teach me|how does|how do|how can|why does|help me understand',
}
# Existing v4 readers only accept their original three styles and signals.
ORIGINAL={'stress','success','choice'}

def defaults(s):
    s.setdefault('adapt',True)
    s.setdefault('styles',{})
    s.setdefault('signals',{})
    s.setdefault('dialogue',dict(auto=False,styles={},signals={}))
    import initiative
    return initiative.defaults(s)

def store(s,key):
    return s if key in ORIGINAL else s['dialogue']

def reset(s):
    s['mood']={}
    s['signals']={}
    s['dialogue']['signals']={}

def valid_read(x):
    return (isinstance(x,dict) and set(x)=={'key','value','source'} and x['key'] in STYLES
            and (x['value'] in STYLES[x['key']] or x['value']=='')
            and x['source'] in ('request','selected','pattern','open','follow-up'))

def validate(s,check):
    import initiative
    initiative.validate(s,check)
    d=s['dialogue']
    check(type(s['adapt']) is bool and isinstance(d,dict) and type(d.get('auto')) is bool)
    for bucket in (s,d):
        check(isinstance(bucket['styles'],dict) and isinstance(bucket['signals'],dict))
        for k,v in bucket['styles'].items():
            check(k in STYLES and bucket is store(s,k) and v in STYLES[k])
        for k,x in bucket['signals'].items():
            check(k in STYLES and bucket is store(s,k) and x['value'] in STYLES[k] and isinstance(x['events'],list) and len(x['events'])<=12)
            ids=set()
            for e in x['events']:
                check(isinstance(e['id'],str) and e['id'] not in ids and datetime.fromisoformat(e['at']).tzinfo is not None)
                ids.add(e['id'])
    for n in s['notes']+s['journal']:
        check(n.get('feeling','') in FEELINGS and type(n.get('quiet',False)) is bool)

def evidence(s,key,stamp):
    row=store(s,key)['signals'].get(key,{})
    now=datetime.fromisoformat(stamp)
    events=[e for e in row.get('events',[]) if now-timedelta(days=45)<=datetime.fromisoformat(e['at'])<=now]
    days=len({e['at'][:10] for e in events})
    value=row.get('value','') if len(events)>=3 and days>=2 and s['adapt'] and s['profile']['learn'] else ''
    return value,events,days

def record(s,h,key,value):
    bucket=store(s,key)['signals']
    _,events,_=evidence(s,key,h['at'])
    if bucket.get(key,{}).get('value')!=value:
        events=[]
    events=[e for e in events if e['id']!=h['id']]
    events.append(dict(id=h['id'],at=h['at']))
    bucket[key]=dict(value=value,events=events[-12:])

def eligible(s,h):
    return (s['adapt'] and s['profile']['learn'] and h.get('learnable') and h['mode']=='chat'
            and h['epoch']==s['epoch'] and not any(h.get(k) for k in ('receipt','grounding','outside','truncated')))

def observe(s,h):
    if not eligible(s,h):
        return
    read=h.get('response')
    if read and read['source']=='request':
        record(s,h,read['key'],read['value'])

def view(s,stamp):
    out=[]
    for k,options in STYLES.items():
        value,events,days=evidence(s,k,stamp)
        current=store(s,k)['styles'].get(k,'')
        out.append(dict(key=k,label=LABELS[k],candidate=options.get(value,'') if value!=current else '',
                        current=options.get(current,''),seen=len(events),days=days,options=options,selected=current,
                        using=bool(value and not current and s['dialogue']['auto'])))
    return out

def plan(s,t,stamp):
    if not s['adapt']:return
    parts=psychology.clauses(t)
    if not parts or 'contrite' in psychology.cues(t):return
    text=' '.join(parts)
    def match(pattern):
        return re.search(r'\b(?:'+pattern+r')\b',text)
    situations=[k for k,pattern in SITUATIONS.items() if match(pattern)]
    direct=[(k,v) for k,options in SIGNALS.items() for v,pattern in options.items() if match(pattern)]
    if direct:
        if len(direct)!=1 or direct[0][0] not in situations:return
        key,value=direct[0]
        return dict(key=key,value=value,source='request')
    if not situations and re.fullmatch(r"(?:and |it.s )?(?:still (?:is|am|do|the same)|the same thing|same as before|it happened again|that.s still how i feel)[.! ]*",t.strip(),re.I):
        # One adjacent Chat turn only. Never carry advice across a topic switch.
        if s['history']:
            h=s['history'][-1]
            prev=h.get('response')
            if (eligible(s,h) and prev and prev['source']!='follow-up' and prev['value']
                    and timedelta()<=datetime.fromisoformat(stamp)-datetime.fromisoformat(h['at'])<timedelta(minutes=20)):
                if prev['source']=='pattern' and not s['dialogue']['auto']:return
                vote=feedback(s)['vote']
                if vote and vote!=prev['value']:return
                return dict(prev,source='follow-up')
    if len(situations)!=1:return
    key=situations[0]
    selected=store(s,key)['styles'].get(key)
    # A concrete new question outranks an earlier prediction.
    if re.search(r"\b(?:not|don.t|never|instead|no more|stop|rather than)\b",t,re.I):return
    if key in ('stress','success','connection','project') and ('?' in t or match(r'help me|tell me|show me|please|i need (?:a|an|your)|can you|could you|give me')):
        return
    if selected:return dict(key=key,value=selected,source='selected')
    value=evidence(s,key,stamp)[0] if s['dialogue']['auto'] else ''
    return dict(key=key,value=value,source='pattern' if value else 'open')

def instruction(read):
    if not read or not read['value']:return ''
    return '\nFor this reply, defer to their explicit request. '+STYLES[read['key']][read['value']]

def guidance(s,t):
    return instruction(plan(s,t,datetime.now().astimezone().isoformat()))

def latest(s):
    h=next((h for h in reversed(s['history']) if h['mode']=='chat'),None)
    if h and eligible(s,h) and h.get('response'):
        return h

def feedback(s):
    h=latest(s)
    if not h:return
    read=h['response']
    key=read['key']
    entry=store(s,key)['signals'].get(key,{})
    vote=entry.get('value','') if any(e['id']==h['id'] for e in entry.get('events',[])) else ''
    return dict(id=h['id'],label=LABELS[key],options=STYLES[key],vote=vote,**read)

def quiet_support(s,stamp):
    """Only postpone opt-in check-ins. Never enable or accelerate them."""
    if not s['dialogue']['auto'] or not s['adapt'] or not s['profile']['learn']:return False
    h=latest(s)
    if not h:return False
    read=h['response']
    if read['value'] not in ('listen','stay'):return False
    vote=feedback(s)['vote']
    if vote and vote!=read['value']:return False
    elapsed=datetime.fromisoformat(stamp)-datetime.fromisoformat(h['at'])
    return timedelta()<=elapsed<timedelta(hours=2)


def adjust(s,d,stamp):
    if d['op']=='auto_style':
        if type(d.get('enabled')) is not bool or not s['adapt'] or not s['profile']['learn']:
            raise Problem('Enable learning and adaptation first.')
        s['dialogue']['auto']=d['enabled']
    elif d['op']=='reset_tone':
        reset(s)
        for h in s['history']:
            h.pop('response',None)
    elif d['op']=='response_feedback':
        h=latest(s)
        if not h or h['id']!=d.get('id'):raise Problem('The conversation changed. Check the latest reply.')
        k=h['response']['key']
        if d.get('value')=='':
            store(s,k)['signals'].pop(k,None)
            h.pop('response',None)
        elif d.get('value') in STYLES[k]:
            record(s,h,k,d['value'])
        else:raise Problem('Select a response preference.')
    elif d['op']=='feeling':
        import bond
        n=bond.nodes(s,stamp).get(d['key'])
        if not n or d['value'] not in FEELINGS or n.get('slot')=='nickname':raise Problem('Choose an active memory and a feeling.')
        if d['value']=='private' and n.get('feeling')!='private':s['epoch']+=1
        n['feeling']=d['value']
    elif d['op']=='adapt':
        if type(d['enabled']) is not bool:raise Problem('Choose an adaptation setting.')
        s['adapt']=d['enabled']
        if not s['adapt']:
            reset(s)
            s['dialogue']['auto']=False
            for h in s['history']:h.pop('response',None)
    else:
        k=d['key']
        if k not in STYLES:raise Problem('Choose a situation.')
        if d['op']=='style':
            v=d['value']
            if v and v not in STYLES[k]:raise Problem('Choose a response style.')
            if v:store(s,k)['styles'][k]=v
            else:store(s,k)['styles'].pop(k,None)
        store(s,k)['signals'].pop(k,None)
        h=latest(s)
        if h and h['response']['key']==k:h.pop('response',None)

def describe(n):
    return (' ['+FEELINGS[n['feeling']]+'] ') if n.get('feeling') else ''

def allow(n):
    return n.get('feeling')!='private' and not n.get('quiet')

def priority(n):
    return .13 if n.get('feeling') and allow(n) else 0


"""Owner-labelled significance and situation-specific response preferences."""
import re
from datetime import datetime,timedelta
from model import Problem

FEELINGS={'':'Unmarked','pride':'Proud','comfort':'Comforting','joy':'Joyful','tender':'Tender','hard':'Difficult','private':'Direct recall only'}
SITUATIONS={
    'stress':r"\b(?:tired|exhausted|overwhelmed|rough day|sad|stressed|upset|hard day|burnt out|burned out)\b",
    'success':r"\b(?:proud|succeeded|finally|finished|achieved|passed|it worked|celebrate)\b",
    'choice':r"\b(?:help me decide|choose|choice|which one|pick one|what would you pick|recommend)\b"}
STYLES={
 'stress':{'listen':'Listen first. Name the feeling gently and offer company. Avoid suggestions, instructions and orders.',
           'steps':'Acknowledge the feeling and offer one small practical next step.'},
 'success':{'cheer':'Celebrate with enthusiasm and name the specific effort.',
            'quiet':'Recognize the effort quietly, without a big fuss.'},
 'choice':{'lead':'Recommend one option and briefly explain the tradeoff.',
           'weigh':'Offer a short comparison and let the user decide.'}}
SIGNALS={
    'stress':{'listen':r'just listen|no advice|listen first|no solutions|skip the advice',
              'steps':r'give me a practical step|help me solve it|one practical step|give me a solution'},
    'success':{'cheer':r'celebrate with me|hype me up|make a big deal of it',
               'quiet':r'keep it low.key|no big fuss|keep it understated'},
    'choice':{'lead':r'pick for me|choose for me|make the call|just pick one',
              'weigh':r'let me decide|show the tradeoffs|give me options|show me both sides'}}

def defaults(s):
    s.setdefault('adapt',True)
    s.setdefault('styles',{})
    s.setdefault('signals',{})
    import initiative
    return initiative.defaults(s)

def validate(s,check):
    import initiative
    initiative.validate(s,check)
    check(type(s['adapt']) is bool and isinstance(s['styles'],dict) and isinstance(s['signals'],dict))
    for k,v in s['styles'].items():
        check(k in STYLES and v in STYLES[k])
    for k,x in s['signals'].items():
        check(k in STYLES and x['value'] in STYLES[k] and isinstance(x['events'],list) and len(x['events'])<=12)
        for e in x['events']:
            check(isinstance(e['id'],str) and datetime.fromisoformat(e['at']).tzinfo is not None)
    for n in s['notes']+s['journal']:
        check(n.get('feeling','') in FEELINGS and type(n.get('quiet',False)) is bool)

def observe(s,h):
    if not s['adapt'] or not h.get('learnable') or h['mode']!='chat':return
    text=h['user'].casefold().replace('’',"'")
    if len(text)>360 or re.search(r'[<>*"“”]|\b(?:if|pretend|joking|fiction|roleplay|imagine|maybe|never|not|don.t|would|might|said|quote|unless|but|kidding)\b',text):return
    for key,pattern in SITUATIONS.items():
        if not re.search(pattern,text):continue
        matches=[value for value,pat in SIGNALS[key].items() if re.search(r'\b(?:'+pat+r')\b',text)]
        if len(matches)!=1:continue
        value=matches[0]
        record=s['signals'].get(key)
        if not record or record['value']!=value:
            record=s['signals'][key]=dict(value=value,events=[])
        cutoff=datetime.fromisoformat(h['at'])-timedelta(days=45)
        seen=[e for e in record['events'] if datetime.fromisoformat(e['at'])>=cutoff]
        if not any(e['id']==h['id'] for e in seen):seen.append(dict(at=h['at'],id=h['id']))
        record['events']=seen[-12:]

def view(s,stamp):
    out=[]
    cutoff=datetime.fromisoformat(stamp)-timedelta(days=45)
    for k in SITUATIONS:
        row=s['signals'].get(k,{})
        events=[e for e in row.get('events',[]) if datetime.fromisoformat(e['at'])>=cutoff]
        days=len({e['at'][:10] for e in events})
        current=s['styles'].get(k)
        proposed=row.get('value')
        options=STYLES[k]
        ready=len(events)>=3 and days>=2 and proposed!=current and s['adapt'] and s['profile']['learn']
        out.append(dict(key=k,current=options.get(current,''),candidate=options.get(proposed,'') if ready else '',
                        seen=len(events),days=days,options=options,selected=current or ''))
    return out

def guidance(s,t):
    if not s['adapt']:return ''
    parts=[]
    for k,v in s['styles'].items():
        if re.search(SITUATIONS[k],t,re.I):parts.append(STYLES[k][v])
    return '\nUsual style, yield to the current request. '+' '.join(parts) if parts else ''

def adjust(s,d,stamp):
    if d['op']=='feeling':
        import bond
        n=bond.nodes(s,stamp).get(d['key'])
        if not n or d['value'] not in FEELINGS or n.get('slot')=='nickname':raise Problem('Choose an active memory and a feeling.')
        if d['value']=='private' and n.get('feeling')!='private':s['epoch']+=1
        n['feeling']=d['value']
    elif d['op']=='adapt':
        if type(d['enabled']) is not bool:raise Problem('Choose an adaptation setting.')
        s['adapt']=d['enabled']
        if not s['adapt']:s['signals']={}
    else:
        k=d['key']
        if k not in STYLES:raise Problem('Choose a situation.')
        if d['op']=='style':
            v=d['value']
            if v and v not in STYLES[k]:raise Problem('Choose a response style.')
            if v:s['styles'][k]=v
            else:s['styles'].pop(k,None)
        s['signals'].pop(k,None)

def describe(n):
    return (' ['+FEELINGS[n['feeling']]+'] ') if n.get('feeling') else ''

def allow(n):
    return n.get('feeling')!='private' and not n.get('quiet')

def priority(n):
    return .13 if n.get('feeling') and allow(n) else 0


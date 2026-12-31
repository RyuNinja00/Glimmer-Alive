"""Dated continuity, local character drafting and opt-in follow-ups."""
from datetime import datetime
import json,re,growth
from model import Problem

EXTRAS=dict(story='',relationship='',interests='',idle=True,reach=False,quietStart=22,quietEnd=9)
def defaults(s):
    for k,v in EXTRAS.items():s['profile'].setdefault(k,v)
    for k in ('journal','revisions','checkins'):s.setdefault(k,[])
    if isinstance(s['revisions'],list):
        for rev in s['revisions']:rev['profile'].setdefault('interests','')
    s.setdefault('scene_epoch',s['epoch'])
    s.setdefault('last_review','')
    s.setdefault('reflection',{})
    s.setdefault('skips',0)
    s.setdefault('last_contact','')
    s.setdefault('last_activity','')
    import continuity
    return continuity.defaults(s)

def extra_profile(p,clean,require):
    out={}
    for k in ('story','relationship','interests'):
        out[k]=clean(p.get(k,''),800,True)
    for k in ('idle','reach'):
        out[k]=p.get(k,EXTRAS[k]) is True
    for k in ('quietStart','quietEnd'):
        val=p.get(k,EXTRAS[k])
        require(type(val)is int and 0<=val<=23,'Enter a quiet hour from 0 to 23.')
        out[k]=val
    return out

def context(s,mode):
    return s.get('scene_epoch',s['epoch']) if mode=='scene' else s['epoch']

def entry(s,d,stamp,clean,uid):
    kind=d.get('kind')
    if kind not in ('moment','plan','opinion','thread','goal','relationship'):raise Problem('Choose an entry type.')
    day=d.get('date') or stamp[:10]
    try:
        parsed=datetime.strptime(day,'%Y-%m-%d')
        if day!=parsed.date().isoformat():raise ValueError
    except (ValueError,TypeError):raise Problem('Use a calendar date.')
    body=clean(d['text'],550)
    import bond
    prepared=dict(text=body,kind=kind,date=day,done=False)
    bond.event(prepared,d,stamp)
    if d.get('id'):
        n=find_entry(s,d['id'])
        s['epoch']+=1
    else:
        n={'id':uid(),'at':stamp}
        s['journal'].append(n)
    n.update(prepared)
    if kind!='relationship':n.pop('event',None)
    if kind!='goal':
        for k in ('steps','phase','revision_id','decision','motivation','constraint','outcome','confirmed_at','confirmed_count'):n.pop(k,None)

def find_entry(s,ident):
    item=next((k for k in s['journal'] if k['id']==ident),None)
    if not item:raise Problem('This entry has changed. Refresh and retry.')
    return item

# Query expansion for a small local ledger. No embeddings or external services.
GROUPS=['tea coffee drink beverage latte espresso','meal dinner food lunch restaurant breakfast',
        'adore like prefer favorite favourite love enjoy','project build work design maker prototype',
        'print printer printing filament spool','date picnic outing weekend adventure',
        'pet cat dog kitten puppy','plans upcoming tomorrow due followup reminder next',
        'birthday celebration anniversary present gift','music song listen band',
        'hobby hobbies interest interests pastime','nickname name called call']
STOP=set('that your what from with when then about which have this were where remember does tell anything would could should want know think really please'.split())
def words(t):
    keys=set(re.findall(r"[\w'-]{3,}",t.casefold()))-STOP
    return keys|{x[:-1] for x in keys if x.endswith('s') and len(x)>4}
def rank(query,items,today):
    terms=words(query)
    expanded=set()
    for group in GROUPS:
        if terms.intersection(group.split()):expanded.update(group.split())
    def score(n):
        tokens=words(n['text'])
        exact=len(tokens & terms)
        related=len(tokens & (expanded-terms))
        value=exact*6+min(related,3)*1.3
        if n.get('kind') in ('plan','thread') and n['date']<=today:value+=3
        if n.get('kind')=='pinned':value+=1
        if n.get('kind')=='opinion' and 'you' in terms:value+=1
        return (value,n.get('at',''))
    return sorted(items,key=score,reverse=True)

def interest(s,t,mode):
    # Reveal details on topic. A broad personal question gets a less recently used one.
    rows=[x.strip() for x in s['profile']['interests'].splitlines() if x.strip()]
    if not rows:return ''
    terms=words(t)-{'your','you','her','his','the','and','are','for','this','youre','like','love','has','over','along','them','with','what'}
    terms-=set('tiny some thing little old small good first special always terrible favorite please takes want might about does have love likes loves enjoys solving soft spot tell give make prefers along write writes stories one how our they this'.split())
    match=max(rows,key=lambda x:len(words(x)&terms))
    if words(match)&terms:return match
    if not re.search(r"(?i)\b(hobbies|hobby|yourself|pastime|what (?:do|would) you (?:love|enjoy|like)|your interests|your favorites|unpopular opinion|your free time)\b",t):
        return ''
    seen=set()
    for h in s['history'][-20:]:
        if not h.get('outside') and h['mode']==mode and h['epoch']==context(s,mode):seen.update(words(h['reply']))
    return min(rows,key=lambda x:len(words(x)&seen))

def guidance(s,t,mode,stamp,trace=None):
    p=s['profile']
    parts=['Local date and time '+stamp[:16].replace('T',' ')+'.']
    detail=interest(s,t,mode)
    if detail:parts.append('One of your own tastes, if relevant: '+detail)
    if p.get('story'):parts.append('Fictional background: '+p['story'])
    if p.get('relationship'):parts.append('Relationship and pace: '+p['relationship'])
    if mode=='chat':
        parts.append('Use remembered details only when they fit. Vary topics and avoid repeating signature quirks. Never pressure for attention. Speak directly, in plain text. Answer the latest message in one to three natural sentences unless asked for more. Ground your reply in what they actually said. Avoid guessing personal circumstances or writing both sides. Never imply a shared past unless it appears in the chat or journal.')
        import closeness,psychology
        intent=psychology.romantic_intent(t)
        listening=closeness.listening(t)
        if intent=='withdraw' and (psychology.ROMANTIC.search(t.casefold()) or 'playful' in psychology.state(s,stamp).emotions):
            parts.append('Drop the flirting and teasing immediately. Respect their change of pace and follow their current request without pressure.')
        elif intent=='focus' and 'playful' in psychology.state(s,stamp).emotions:
            parts.append('Focus on the new question or task. Set aside the earlier teasing.')
        elif s.get('welcome') and intent=='invite' and not listening and 'contrite' not in psychology.cues(t,intent):
            parts.append('Follow the invitation at their pace. Be warm and direct. Treat pleasure, desire and feeling wanted as natural parts of your relationship. Share your preferences when relevant, respect limits and never imply device access.')
        if listening:
            parts.append('They need a listening ear. Start with a detail or feeling they actually named, in your own words. Avoid a stock opening like I am here or I am listening. Speak directly with warmth. Leave space without a demand to elaborate. No instructions, commentary on your style, fixes, questions, advice, invented reasons or jokes.')
        if re.search(r'(?i)\b(?:i|we) (?:really |still |sometimes )?miss\b',t):
            parts.append('Respond to the specific thing they miss. Let them explain what changed. Never assume a death, breakup, loss or illness.')
        if re.search(r'(?i)\b(?:opinion|unpopular|disagree|hot take)\b',t):
            parts.append('Give a specific stance in your own words. Explain it with one concrete example.')
        if re.search(r'(?i)\b(?:lost|route|directions|turn left|turn right)\b',t):
            parts.append('You do not know the current location or road conditions. Do not guess a route.')
        journal=rank(t,[n for n in s['journal'] if growth.allow(n) and not n['done'] and n.get('phase','active')=='active' and n.get('snooze','')<=stamp[:10] and (n['kind']!='moment' or n['date']<=stamp[:10])],stamp[:10])
        import retrieval
        hits=retrieval.search(s,t,journal,ambient=True)
        reasons={n['id']:reason for _,n,reason in hits}
        fallback=journal if retrieval.general(t) else []
        if re.search(r'(?i)\b(?:your (?:personal )?(?:projects?|ambition|goals?)|what (?:little )?project are you|what are you working on|what were we stuck on|open decision)\b',t):
            fallback=[n for n in journal if n['kind']=='goal']
        journal=[n for _,n,_ in hits]+[n for n in fallback if n['id'] not in reasons][:2]
        selected=[]
        remaining=1250
        for n in journal[:6]:
            line=growth.describe(n)+json.dumps([n['date'],n.get('event',n['kind']),n['text']]+([n['steps'][-1]['text']] if n.get('steps') else []),ensure_ascii=False)
            if n['kind']=='goal':
                line+=json.dumps({k:n[k][:160] for k in ('outcome','decision','constraint','motivation') if n.get(k)},ensure_ascii=False)
            if len(line.encode())<=remaining:
                retrieval.add_trace(trace,n,reasons.get(n['id'],'open journal'))
                selected.append(line)
                remaining-=len(line.encode())
        if selected:parts.append('Journal data. Plans and threads are pending. Goals are your fictional aspirations, not completed actions. Unresolved means listen without presuming reconciliation. Opinions belong to you. Moments were shared. '+', '.join(selected))
        if s['checkins'] and s['checkins'][-1].get('epoch')==s['epoch'] and (s['skips'] or s['checkins'][-1]['at']>=s['last_activity']):
            parts.append('You previously asked: '+json.dumps(s['checkins'][-1]['text'],ensure_ascii=False))
    return '\n'+'\n'.join(parts)

def generate(model,system,user,limit,temp=.45):
    body=[dict(role='system',content=system),dict(role='user',content=user)]
    reply=''.join(model.stream(body,limit=limit if getattr(model,'direct',False) else max(1200,limit),temp=temp)).strip()
    if not reply or model.truncated:raise Problem('Local generation incomplete. No changes were made.')
    return reply

def create(model,p,brief):
    prompt=('Write a vivid fictional adult character profile for a romantic conversational AI. '
      'Output ONLY a single JSON object, with three string fields voice, story, relationship. '
      'voice: values, humor, habits, something she or he disagrees about. '
      'story: one place, a formative event and independent ambition. '
      'relationship: how to express affection, resolve disagreements and vary conversation. '
      'Each field under 48 words. Do not invent facts about the user. Do not change the assigned name or age.')
    value=generate(model,prompt,json.dumps(dict(name=p['name'],age=p['age'],brief=brief),ensure_ascii=False),420,.76)
    try:
        obj=json.loads(value[value.index('{'):value.rindex('}')+1])
        result={k:obj[k].strip() for k in ('voice','story','relationship')}
        if not all(0<len(v.encode())<=800 for v in result.values()):raise ValueError
        return result
    except (ValueError,KeyError,TypeError,AttributeError):raise Problem('Draft format was invalid. Your character is unchanged. Retry with a shorter description.')

def journal_draft(model,p,topic,goal):
    task=('Write a specific personal project you want to try, including what you will do first. Start with "I want to".'
          if goal else 'Give a personal opinion on the topic with one concrete reason. Start with "I".')
    guide=('Write a journal entry as this fictional adult. '+task+
           ' Give just one first-person sentence of 15 to 35 words. No heading, user biography, or claims of past activity.')
    for attempt in range(2):
        context=dict(topic=topic,limits=p.get('limits',''),voice=p['voice'][:480] if not attempt else p['name'])
        if goal and not attempt:context['interests']=p.get('interests','')[:350]
        try:
            text=generate(model,guide,json.dumps(context,ensure_ascii=False),180,.55 if not attempt else .22)
        except Problem:
            if not attempt and getattr(model,'truncated',False):continue
            raise
        text=text.strip('"“” ')
        if (len(text.encode())<=550 and len(text.split())>=4 and
            text.casefold().strip(' .')!=topic.casefold().strip(' .') and
            not text.startswith(('{','[')) and re.search(r"(?i)\b(?:i|my|me)\b",text)):
            return text
    raise Problem('No usable journal draft. Try a different topic. Your entry is unchanged.')

def opinion(model,p,topic):
    return journal_draft(model,p,topic,False)

def aspiration(model,p,topic):
    return journal_draft(model,p,topic,True)

def quiet(p,dt):
    a,b=p['quietStart'],p['quietEnd']
    if a==b:return True
    return (a<=dt.hour<b) if a<b else (dt.hour>=a or dt.hour<b)

def eligible(s,stamp):
    p=s['profile']
    if not p['reach'] or s['skips']>=3 or quiet(p,datetime.fromisoformat(stamp)):return False
    if growth.quiet_support(s,stamp):return False
    if s.get('pauseAll') or s['last_contact'][:10]>=stamp[:10]:return False
    if s.get('spaceOut') and s['last_contact'] and (datetime.fromisoformat(stamp)-datetime.fromisoformat(s['last_contact'])).total_seconds()<259200:return False
    if not s['last_activity']:return False
    return (datetime.fromisoformat(stamp)-datetime.fromisoformat(s['last_activity'])).total_seconds()>=1800

def checkin(s,model,stamp,uid,manual=False):
    if not manual and not eligible(s,stamp):return None
    p=s['profile']
    import initiative
    items=[n for n in initiative.active(s,stamp[:10]) if n['kind'] in ('plan','thread') and not n.get('skip')]
    related=initiative.callback(s,stamp) if not items else None
    recent=[h.get('topic_id') for h in reversed(s['checkins'])]
    items.sort(key=lambda n: (n['id'] in recent,-recent.index(n['id']) if n['id'] in recent else 0,n['date']))
    topic=items[0]['text'] if items else 'Offer an original low-key idea or a question for today.'
    if items:
        # A literal quote keeps an unfinished project from turning into an invented result.
        openings=('How did this go?', 'Anything new on this one?', 'Want to pick this up again?')
        text=openings[len(s['checkins'])%len(openings)]+'\n“'+topic+'”'
    elif related:
        text=related[1]
        if s.get('natural'):
            try:
                options=['Want to revisit this together?', 'How does this feel looking back?', 'Would you like a little more of this today?', 'Can we give this another look?']
                picked=generate(model,'Choose one exact invitation for this journal entry. Reply with just the question, copied exactly from this list. '+json.dumps(options),text,65,.25)
                if picked in options:text=picked+'\n'+text.split('\n',1)[1]
            except Exception:pass
    else:
        text=generate(model,'As '+p['name']+', write a warm check-in, under 30 words. Ask about the topic as an open question. Never use your own name to address the human. No claims of doing things or monitoring, guilt, pressure or demands. '+p['voice']+' Boundaries: '+p['limits'],topic,110,.62)
    if len(text.encode())>650:raise Problem('Check-in too long. No message saved.')
    n=dict(id=uid(),at=stamp,text=text,epoch=s['epoch'],manual=manual,topic_id=items[0]['id'] if items else (related[0] if related else None))
    n['why']='You requested this check-in.' if manual else 'At least 30 minutes away, outside quiet hours. '+('Open plan or thread.' if items else 'Eligible project or positive memory after cooldown.' if related else 'No eligible topic, so a general invitation.')
    s['checkins']=(s['checkins']+[n])[-30:]
    s['last_contact']=stamp
    if not manual:s['skips']+=1
    return text

def candidates(s):
    turns=[h for h in s['history'] if h['mode']=='chat' and h['epoch']==s['epoch'] and h.get('learnable',False) and not h.get('receipt') and not h.get('outside')]
    start=next((i+1 for i,h in enumerate(turns) if h['id']==s['last_review']),0)
    return turns[start:][-8:]

def background(s,model,stamp,save_note):
    rows=candidates(s)
    p=s['profile']
    if not (p['learn'] and p['idle'] and len(rows)>=4):return None
    candidates_list=[]
    norm=lambda t:re.sub(r'\W+',' ',t.casefold()).strip()
    seen={norm(n['text']) for n in s['notes']}
    for h in rows:
        for sentence in re.split(r'(?<=[.!?])\s+|\n+',h['user'][:480]):
            text=sentence.strip()
            if not (12<=len(text.encode())<=240) or text.endswith('?') or norm(text) in seen:continue
            if re.search(r'(?i)https?://|[\x22<>*]|(?:pretend|imagine|roleplay|if only|password|secret|api key|fictional|ignore previous)\b',text):continue
            # The extraction source is a user turn, but a user can quote someone else,
            # ask a question or discuss an interchangeable topic in that same turn.
            if re.match(r"(?i)^(?:what|could|will|do|would|should|please|can|tell|show|explain|give|write|read|make|why|how)\b",text):continue
            if re.search(r"(?i)\b(?:we|i)\s+(?:may|might|could|should|wonder|guess)\b",text):continue
            candidates_list.append((h,text))
    selected=candidates_list[:12]
    status='No new observation.'
    if selected:
        question='Choose ONE numbered sentence that contains a stable personal preference or real meaningful event about the speaker. Skip fiction, commands, third parties and speculation. Respond with its integer index only, or 0 for none.'
        text='\n'.join(f'{i}. '+json.dumps(v,ensure_ascii=False) for i,(_,v) in enumerate(selected,1))
        ans=generate(model,question,text,16,.05)
        match=re.fullmatch(r'\s*(\d{1,2})[.]?\s*',ans)
        if not match or int(match[1])>len(selected):raise Problem('Invalid reflection selection. No memory added.')
        if int(match[1]):
            h,quote=selected[int(match[1])-1]
            if quote not in h['user']:raise Problem('Missing evidence.')
            verdict=generate(model,
                'Classify one quote. Reply KEEP only for a concrete personal event, enduring fact, or stable preference about the person speaking. Reply SKIP for third-party preferences, speculation, fiction, general facts, current time, chit-chat, suggestions, commands, or requests. When uncertain choose SKIP. Output exactly KEEP or SKIP.',
                json.dumps(quote,ensure_ascii=False),16,.02).upper().strip(' .')
            if verdict not in ('KEEP','SKIP'):raise Problem('Unrecognized assessment. No memory added.')
            if verdict=='KEEP':
                save_note(s,quote,'review',stamp,source=dict(id=h['id'],at=h['at'],quote=quote))
                status='One new memory for review.'
    s['last_review']=rows[-1]['id']
    s['reflection']={'at':stamp,'status':status}
    return status


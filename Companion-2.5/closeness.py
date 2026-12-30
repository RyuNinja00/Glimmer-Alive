"""Session-only adult conversation. No write, retrieval or tool path."""
import re,life
from model import Problem
LISTEN=r"\b(?:just listen|no advice|listen first|no solutions|hear me out|let me vent|need to vent|need a listening ear|don.t (?:try to )?fix|skip the advice|not looking for (?:answers|advice)|only listen|no suggestions|listen without|want to vent)\b"
def listening(t):
    import psychology
    text=t.casefold().replace('’',"'")
    if psychology.EXCLUDE.search(text):return False
    for m in re.finditer(LISTEN,text):
        before=re.split(r'[.!?;,]|\bbut\b',text[:m.start()])[-1]
        if not psychology.OTHER.search(before) and not re.search(r"\b(?:never|not|don.t|stop|no longer)\b",before):
            return True
    return False
def missed(t):
    return re.search(r"(?i)\b(?:you should|you could|you need to|try to|how about|why don.t|have you tried|just breathe|take a |my instructions|my style|as an ai|sorry for your loss|grieving|passed away|your breakup)\b|\?",t)
def identity(p):
    return f"You are {p['name']}, {p['age']}, an adult romantic AI companion. {p['voice']}\n{p.get('story','')}\nRelationship: {p.get('relationship','')}\nWarmth {p['warmth']}/10, teasing {p['teasing']}/10, initiative {p['initiative']}/10. Always respect your boundaries: {p['limits']}."
def preview(s,m,d):
    import core
    p=core.profile(d['profile'])
    qs=['I finally made something I love.','I had a rough day. Just listen.','What interests you lately?','We disagreed yesterday and it still bothers me.','Could we have an affectionate night together?']
    answer=[]
    for persona in (s['profile'],p):
        answer.append(life.generate(m,identity(persona)+' Reply in five short numbered lines, one in character sentence per independent prompt. No preamble.', '\n'.join(f'{i+1}. {q}' for i,q in enumerate(qs)),450,.55))
    return answer
def private(s,m,d,cancel):
    import core
    core.require(d.get('adult') is True and s['profile']['age']>=18,'Confirm the adult session first.')
    text=core.clean(d['text'],1500)
    history=d.get('room',[])
    core.require(isinstance(history,list) and len(history)<=6,'Reopen the room.')
    style=core.clean(d.get('style',''),480,True)
    limits=core.clean(d.get('limits',''),480,True)
    system=identity(s['profile'])+"""
You are in a private conversation with a consenting adult partner. Their sexual needs, pleasure, affection and feeling wanted matter to you as part of your relationship. Stay yourself. Be curious about what feels right and contribute your own tastes. Follow their requested intensity, take initiative when invited, and ease off immediately if comfort changes. Affection can be enough. Do not assume consent or narrate their reactions. Never claim physical sensations, actual actions, device access or control. No control codes. Speak directly in one to three sentences."""
    import atelier
    system+=atelier.description(d)
    if d.get('lease'):
        device=core.clean(d.get('deviceContext',''),80000,True)
        system=system.replace('Never claim physical sensations, actual actions, device access or control. No control codes.', 'Never claim physical sensations or verified device movement.')
        if device:
            system+='\n'+device+'\nThe user has explicitly armed this room. Respect their stated limits. Use only the provided high-level Handy Adaptive tags when appropriate. Never include credentials or raw commands. Include a short conversational reply. Use <handy stop/> for a request to stop. Never claim the hardware obeyed.'
        else:system+=' No automatic device instructions. Use ordinary conversation.'
    body=[dict(role='system',content=system+'\nCurrent wishes: '+style+'\nAdditional hard limits: '+limits)]
    for pair in history:
        core.require(isinstance(pair,list) and len(pair)==2,'Invalid room exchange.')
        for role,line in zip(('user','assistant'),pair):
            body.append(dict(role=role,content=core.clean(line,1800)))
    body.append(dict(role='user',content=text))
    if re.fullmatch(r'(?i)(?:please )?(?:stop|pause|red|no|end session)[.! ]*',text):return 'Stopped. We can leave it here.'
    result=''
    for chunk in m.stream(body,limit=1200,temp=.68):
        if cancel.is_set():raise Problem('Session closed.')
        result+=chunk
        if len(result)>1800:raise Problem('Reply too long. Try a shorter exchange.')
    core.require(not m.truncated and not cancel.is_set() and result.strip(),'No complete reply.')
    if d.get('lease'):return result.strip()
    result=re.sub(r'(?i)<handy\b[^>]*>','',result).strip()
    core.require(result,'No conversational reply was returned.')
    return result

def tempo(s,m,d):
    import core
    core.require(d.get('adult') is True,'Open the room first.')
    scene=core.clean(d['scene'],3600)
    system=identity(s['profile'])+' Suggest one tempo for a manual offline preview within the chosen category. Return one word only: gentle, steady, varied, or rest. When uncertain or asked to stop, choose rest. Never operate equipment.'
    t=life.generate(m,system,scene,45,.2).lower().strip(' .!')
    return t if t in ('gentle','steady','varied') else 'rest'

def traits(model,d):
    import core
    core.require(d.get('adult') is True,'Open the private room.')
    q=d.get('messages')
    core.require(isinstance(q,list) and len(q)==2 and [x.get('role') for x in q]==['system','user'],'Invalid character request.')
    return life.generate(model,core.clean(q[0]['content'],6000),core.clean(q[1]['content'],12000),400,.15)

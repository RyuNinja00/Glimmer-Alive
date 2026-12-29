"""Scoped retrieval for questions about the user's past. No generated answers as evidence."""
import re
import life,retrieval

FILLER=set("""kind prefer was were our your the you with for and did does about that then what who how when there they their has had have found said say tell told remember recall happened happen before after ever give take from time first last know where why can will could would remind using speak again thing details went been get got into together during once still any please share day night year month back ago one did tell really memories memory earlier seem like here them past which chat mentioned mention favorite favourite actually name named did those then around something look quick question hey brief""".split())
def terms(t):
    return life.words(t)-FILLER

def nickname(s,trace=None):
    for n in reversed(s['notes']):
        if n['kind'] not in ('stated','pinned'):continue
        match=re.fullmatch(r"(?i)(?:call me|my name is) ([\w'-]{1,32})[.!]?",n['text'])
        if match and n.get('slot') in ('nickname',''):
            retrieval.add_trace(trace,n,'saved name')
            return match[1]
    return ''

def identity(s,t,trace=None):
    name=nickname(s,trace)
    m=re.fullmatch(r"(?i)(?:call me|my name is) ([\w'-]{1,32})[.!]?",t)
    if m and not name:name=m[1]
    hint='The speaker responding is '+s['profile']['name']+'. '
    if name:hint+='The human talking to you goes by '+name+'.'
    else:hint+='The human has no confirmed name. Never use your own name to address them.'
    if re.search(r"(?i)\b(?:apologize|argument|hurt my feelings|repair|make up|sorry)\b",t):
        hint+=' Repair the hurt directly. If specifics are missing, do not invent an incident, words, or motive.'
    return hint

def lookup(s,t,active,stamp,trace=None):
    # Keep ordinary conversation, creative requests and questions about the character generative.
    q=t.casefold().replace('’',"'").strip()
    if re.search(r'\b(?:pretend|imagine|invent|fiction|roleplay|write a story|make up)\b',q):return
    if s['recaps'] and re.fullmatch(r"(?:please )?(?:what (?:happened|did we (?:talk about|do|discuss)|did i (?:do|say))|(?:give me a )?recap(?: of)?|catch me up on) (yesterday|last week|last month)[.!? ]*",q):
        import continuity
        return continuity.recap(s,q,stamp,trace)
    if re.search(r"\b(?:what(?:'s| is) my (?:name|nickname)|what do you call me|who am i|do you know my name|do you remember my name)\s*[?.!]*$",q):
        name=nickname(s,trace)
        return ('I know you as '+name+'.' if name else 'What would you like me to call you? I don’t have a name saved for you yet.', 'identity')
    if re.search(r"\bwhat(?:'s| is) your name\s*[?.!]*$",q):
        return ('I’m '+s['profile']['name']+'.','identity')
    if not re.search(r"\b(?:do you (?:still )?(?:recall|remember)|what (?:else )?do you (?:know|remember|recall) about|remind me (?:of|about|what|how|where|when|who|which)|(?:when|what|why|where|how|who|which)\b.{0,45}\b(?:did (?:we|i|you)|do i (?:prefer|like|love|enjoy|dislike|hate)|was (?:our|my)|were (?:we|my|our)|have i told|happened (?:to|with|on|at|during))|(?:have|did) i (?:ever )?(?:tell|told|mention|mentioned)|what(?:'s| is) my favou?rite)\b",q):
        return
    if not re.search(r"\b(?:mine|my|our|ours|we|us|me|i|about)\b",q) and not re.search(r'\bdo you (?:still )?(?:recall|remember)\b',q):return
    keys=terms(q)
    if not keys:return
    if re.search(r'\b(?:what did you say|what did we discuss|what did we talk|what did i ask)\b',q):return
    if re.search(r'\b(?:why did you|what did you mean|how did you|why did i|what did i do wrong)\b',q):return
    for group in ('boat sailboat','birthday birthdate','film movie'):
        if keys.intersection(group.split()):keys.update(group.split())
    data=[n for n in active if n['kind'] in ('stated','pinned')]
    data.extend(n for n in s['journal'] if not n['done'] and n['kind'] in ('moment','plan','thread','relationship'))
    import continuity
    data.extend(continuity.lines(s))
    matches=[n for n in data if keys & terms(n['text'])]
    semantic=False
    if not matches:
        candidates=retrieval.search(s,t,[n for n in data if n.get('feeling')!='private'],strict=True)
        matches=[n for _,n,reason in candidates if reason=='similar meaning'][:1]
        semantic=True
    if not matches:
        choices=('I can’t place that from what I have here. Will you fill me in?', 'I don’t have that detail. What do you remember about it?', 'I’m drawing a blank on that one. Give me a clue?')
        return (choices[len(s['history'])%len(choices)], 'no matching source')
    best=sorted(life.rank(t,matches,stamp[:10]),key=lambda n:len(terms(n['text'])&keys),reverse=True)
    parts=[]
    covered=set()
    for n in best:
        hit=terms(n['text'])&keys
        if not semantic and not hit-covered:continue
        retrieval.add_trace(trace,n,'similar meaning' if semantic else 'direct match')
        covered.update(hit)
        text=n['text']
        day=n.get('date',n['at'][:10])
        if semantic:
            line=f'A possible match from {day} ({n["kind"]}) is “{text}” Does that sound right?'
        elif n['kind'] in ('plan','thread') or day>stamp[:10]:
            line=f'I have this down for {day} as something to follow up on. I don’t know whether it happened. “{text}”'
        elif n['kind'] in ('moment','relationship'):
            line=f'In our journal for {day}, we saved “{text}”'
        else:
            line=f'You wrote “{text}”'
        parts.append(line)
        if len(parts)>=2:break
    return ('\n'.join(parts),'matching notes or messages')


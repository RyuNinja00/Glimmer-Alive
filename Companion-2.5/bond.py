"""Relationship events and scoped, bidirectional connections between active records."""
import json,growth
import retrieval as rt
from model import Problem
EVENTS=('milestone','ritual','kindness','unresolved','repair','trust')
LINKS=('related','explains','follow-up','repair')

def defaults(s):
    s.setdefault('links',[])
    return growth.defaults(s)

def nodes(s,stamp):
    return {rt.ref(n):n for n in rt.records(s,stamp) if n['kind']!='pattern'}

def validate(s,check):
    growth.validate(s,check)
    check(isinstance(s['links'],list))
    seen=set()
    for edge in s['links']:
        check(isinstance(edge,dict) and edge.get('rel') in LINKS)
        a,b=edge['a'],edge['b']
        check(all(isinstance(k,str) and len(k)==32 for k in [a,b]) and a!=b)
        key=frozenset((a,b))
        check(key not in seen)
        seen.add(key)
    for n in s['journal']:
        if n['kind']=='relationship':check(n.get('event') in EVENTS)

def link(s,d,stamp):
    a,b=d['a'],d['b']
    records=nodes(s,stamp)
    if a not in records or b not in records or a==b:raise Problem('Choose two different active memories.')
    edges=[e for e in s['links'] if {e['a'],e['b']}!={a,b}]
    if d['op']=='link':
        if d.get('rel') not in LINKS:raise Problem('Choose a relationship.')
        edges.append(dict(a=a,b=b,rel=d['rel']))
    s['links']=edges

def prune(s,stamp):
    if not s['links']:return
    active=nodes(s,stamp)
    s['links']=[e for e in s['links'] if e['a'] in active and e['b'] in active]

def panel(s,stamp):
    records=nodes(s,stamp)
    return dict(waiting=s['profile']['reach'] and growth.quiet_support(s,stamp),tones=growth.psychology.blend(s,stamp),styles=growth.view(s,stamp),feelings=growth.FEELINGS,nodes=[rt.card(n,'saved') for n in sorted(records.values(),key=lambda x:x['at'],reverse=True)],
                events=[dict(rt.card(n,'relationship'),event=n['event'],done=n['done']) for n in
                        sorted(s['journal'],key=lambda n:(n['date'],n['at']),reverse=True) if n['kind']=='relationship'])

def linked(s,trace,stamp,query):
    if not trace or not s['links']:return ''
    import recall
    records=nodes(s,stamp)
    seen={x['key'] for x in trace}
    matched={x['key'] for x in trace if x['reason'] not in ('open journal','saved context','saved name')}
    out=''
    terms=recall.terms(query)
    if not terms:return ''
    for edge in reversed(s['links']):
        for a,b in [(edge['a'],edge['b']),(edge['b'],edge['a'])]:
            if b not in records or a not in matched or a not in records:continue
            n=records[b]
            if b in seen or not growth.allow(n):continue
            line=growth.describe(n)+json.dumps([n.get('date',n['at'][:10]),n['kind'],n['text']],ensure_ascii=False)
            if len((out+line).encode())>660:continue
            out+='\n'+line
            rt.add_trace(trace,n,'linked · '+edge['rel'])
            seen.add(b)
            if len(seen)-len(matched)>8 or len(out)>400:break
    if out:return '\nRelated records, context only. A link never proves an event happened.'+out
    return ''

def event(n,d,stamp):
    if n['kind']=='relationship':
        if d.get('event') not in EVENTS:raise Problem('Choose an event type.')
        if n['date']>stamp[:10]:raise Problem('For a future event, use a plan.')
        n['event']=d['event']
    else:n.pop('event',None)


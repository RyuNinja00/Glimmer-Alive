"""Stable source identities, supersession and time-limited context."""
from datetime import datetime,timedelta
import re
from model import Problem
def meta(n):
    return dict(owner='user',scope='chat',revision=n.get('revision',1),valid_from=n.get('since',n['at']),
                valid_until=n.get('until',''),origin=n.get('origin','stated' if n.get('evidence') else 'manual'))
def expired(n,stamp):
    return bool(n.get('until') and datetime.fromisoformat(n['until'])<=datetime.fromisoformat(stamp))
def retire(n,stamp):
    if n['kind']!='retired':
        n['kind']='retired'
        n['until']=stamp
def change(t):
    m=re.fullmatch(r'(?i)i used to (?:drink|take|have) (?:my )?([\w-]+) (?:with|without) [\w -]{1,50},? but now i (?:drink|take|have) it ([\w -]{1,42})',t)
    if m and not re.search(r'(?i)\b(?:sometimes|maybe|temporarily|if|unless|today|tonight|pretend)\b',t):
        return 'habit:'+m[1].casefold(), 'I now take '+m[1]+' '+m[2]
def impact(s,n):
    import retrieval
    k=retrieval.ref(n)
    return dict(connections=sum(k in (e['a'],e['b']) for e in s['links']),
                replies=sum(any(x['key']==k for x in h.get('sources',[])) for h in s['history']))
def set_life(s,n,days,stamp):
    if type(days)!=int or days not in (0,1,7,30) or n.get('slot')=='nickname' or n['kind'] not in ('stated','pinned'):
        raise Problem('Choose an active fact and a valid lifetime.')
    n['until']=(datetime.fromisoformat(stamp)+timedelta(days=days)).isoformat() if days else ''
    s['epoch']+=1
def validate(n,check):
    check(type(n.get('revision',1))==int and n.get('revision',1)>0)
    for key in ['since','until']:
        if n.get(key):check(datetime.fromisoformat(n[key]).tzinfo is not None)
    check(isinstance(n.get('replaces',[]),list) and all(isinstance(x,str) for x in n.get('replaces',[])))

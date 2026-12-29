"""Optional owner observations. No message bodies, prompts, or model samples."""
from datetime import date,datetime
from model import Problem
import hashlib
RATINGS=('welcome','intrusive','missed','helpful','repeated','listened','mistake','believable')
def empty(day):
    return dict(start=day,active=True,days={},ratings={},reviews={},resume=[])
def record(s,h,last_activity):
    p=s.get('pilot')
    if not p or not p['active'] or h['mode']!='chat' or h.get('truncated') or h.get('receipt'):return
    day=h['at'][:10]
    p['days'][day]=p['days'].get(day,0)+1
    if last_activity and h.get('elapsed') is not None:
        dt=datetime.fromisoformat(h['at'])-datetime.fromisoformat(last_activity)
        if dt.total_seconds()>=3600:p['resume']=(p['resume']+[h['elapsed']])[-180:]
def counts(p,day):
    age=(date.fromisoformat(day)-date.fromisoformat(p['start'])).days+1
    r=list(p['ratings'].values())
    result=dict(calendarDays=age,activeDays=len(p['days']),chatTurns=sum(p['days'].values()),weeklyReviews=len(p['reviews']),
        observations={k:r.count(k) for k in RATINGS},welcome=r.count('welcome'),rated=r.count('welcome')+r.count('intrusive'),
        restartReplies=len(p['resume']),meanResumeSeconds=round(sum(p['resume'])/len(p['resume']),2) if p['resume'] else None)
    result['sampleReached']=age>=30 and result['activeDays']>=20 and result['chatTurns']>=200 and result['weeklyReviews']>=4
    return result
def update(s,d,stamp):
    p=s.get('pilot')
    action=d['action']
    if action=='clear':s.pop('pilot',None);return
    if action=='start':
        if not p:
            s['pilot']=empty(stamp[:10])
            s['pilot']['startedAt']=stamp
        else:p['active']=True
        return
    if not p or not p['active']:raise Problem('Start local tracking first.')
    if action=='pause':p['active']=False
    elif action=='review':
        day=stamp[:10]
        week=(date.fromisoformat(day)-date.fromisoformat(p['start'])).days//7
        if week<0:raise Problem('Check the local date.')
        import core
        p['reviews'][str(week)]=dict(day=day,text=core.clean(d['text'],600))
    elif action=='rate':
        value=d['value']
        if value not in RATINGS:raise Problem('Choose a rating.')
        automatic=value in ('welcome','intrusive')
        eligible=s['checkins'] if automatic else s['history']
        if not any(h['id']==d['id'] and h['at']>=p.get('startedAt',p['start']) and (not h.get('manual') if automatic else h['mode']=='chat') for h in eligible):
            raise Problem('Choose a recent pilot item.')
        key=hashlib.sha256(d['id'].encode()).hexdigest()[:20]
        p['ratings'][key]=value
    else:raise Problem('Unknown pilot action.')

"""Reproducible synthetic tests. Never opens the installed profile."""
import sys,os,time,statistics,tempfile,threading,uuid,json,http.client
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from datetime import datetime,timedelta
from unittest.mock import patch
import core as c, life, retrieval as rt, continuity as ct, initiative, start, session
from test_life import Stub
class Bot(Stub):
    name='Synthetic'
def msg(s,q,mode='chat'):
    return c.turn(s,Bot(),q,mode,lambda _:None)
def act(s,op,**d):c.adjust(s,dict(op=op,**d))
def check11():
    with tempfile.TemporaryDirectory() as d,start.build(Bot(),Path(d)/'t.json') as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        def ask(rev,mode,rid):
            x=http.client.HTTPConnection(server.addr,timeout=10)
            x.request('POST','/api',json.dumps(dict(op='talk',mode=mode,text='A short hello!',requestId=rid,rev=rev)),{'Origin':'http://'+server.addr,'X-Key':server.secret})
            r=x.getresponse()
            b=r.read();x.close()
            if r.status==409:return
            e=json.loads(b.splitlines()[-1])
            if 'error' in e:return
            assert any(h['requestId']==rid and h['mode']==mode for h in e['state']['history'])
            return True
        import concurrent.futures
        try:
            with concurrent.futures.ThreadPoolExecutor(2) as pool:
                for i in range(100):
                    md=['scene','chat'][i%2]
                    rid=str(i)
                    assert sum(bool(q.result()) for q in [pool.submit(ask,i,md,rid) for _ in range(2)])==1
            assert len(c.load(server.path,strict=True)['history'])==100 and not ask(100,'chat','99')
            assert 'hello' not in str(session.info(server))
        finally:server.shutdown()
    print('PASS 100 alternating turns with concurrent clients and replay rejection')
def check12():
    for i in range(100):
        s=c.fresh();s['semantic']=False
        msg(s,'My favorite item is item'+str(i)+'.')
        msg(s,'Actually, my favorite item is new'+str(i)+'.')
        assert s['notes'][-1]['text'].endswith('new'+str(i)) and s['notes'][-1]['revision']==2
        assert s['notes'][0]['kind']=='retired'
        act(s,'note',text='My favorite soup is chowder.')
        msg(s,'My favorite soup is lentil'+str(i)+'.')
        assert s['notes'][-1]['kind']=='review'
        msg(s,'Maybe my favorite soup is tomato'+str(i)+'.')
        assert 'chowder' in msg(s,'What is my favorite soup?')
    print('PASS 100 automatic corrections, 100 pinned conflicts and 100 ambiguous statements')
    s=c.fresh();msg(s,'I used to take tea with sugar, but now I drink it plain.')
    assert s['notes'] and 'plain' in s['notes'][0]['text'] and 'sugar' not in s['notes'][0]['text']
    for i in range(500):
        s=c.fresh();s['semantic']=False; word='DistinctToken'+str(i)
        act(s,'note',text='I collect '+word)
        n=s['notes'][-1]
        if i%2:act(s,'feeling',key=rt.ref(n),value='private')
        else:act(s,'forget',id=n['id'])
        assert word not in str(ct.groups(s,c.now()))+str(c.messages(s,'collect','chat',8192))+str(c.messages(s,'collect','scene',8192))+str(initiative.callback(s,c.now()))
    print('PASS 500 private or deleted record checks')
    with tempfile.TemporaryDirectory() as d:
        dst=Path(d)/'GlimmerCompanion-v2'/'state.json'
        src=Path(d)/'GlimmerCompanion-v1'/'state.json'
        s=c.fresh();msg(s,'My favorite flower is lilac.');act(s,'journal',kind='goal',text='Clock')
        c.save(s,src); b=src.read_bytes()
        start.migrate(dst);start.migrate(dst)
        assert c.load(dst,strict=True)==s and src.read_bytes()==b
    print('PASS idempotent migration')
pairs=[
('motorcycles','I spent Sundays rebuilding old motorcycles with Dad.','repairing bikes with my father'),
('greyhound','We adopted a greyhound at the county shelter.','rescuing a racing dog'),
('sourdough','I bake sourdough loaves every Thursday.','weekly bread baking'),
('violin','My sister teaches violin at a conservatory.','my sibling giving lessons on a stringed instrument'),
('observatory','I observe galaxies through the telescope at the observatory.','watching stars in the night sky'),
('scuba','I went scuba diving by the coral reef.','underwater ocean exploration'),
('calligraphy','I study Japanese calligraphy with a bamboo brush.','learning decorative handwriting in Japan'),
('apples','My favorite cider comes from picking apples at a farm.','harvesting fruit at an orchard'),
('kayak','I paddle a kayak on a quiet lake.','canoeing on still water'),
('pottery','We shaped pottery from clay at a wheel.','making ceramic bowls'),
('sewing','I do my sewing by hand and embroider flowers.','stitching patterns with needle and thread'),
('bonsai','I prune my bonsai every spring.','trimming miniature trees'),
('coffee','I grind coffee beans in the morning.','a cup of espresso at breakfast'),
('postcards','I collect vintage postcards from seaside towns.','old illustrated holiday mail'),
('lighthouse','We climbed a lighthouse during the storm.','coastal beacon tower in bad weather'),
('snowboarding','I won a snowboarding contest in the mountains.','winter sports on the ski slope'),
('butterflies','We planted milkweed for monarch butterflies.','garden habitat for winged insects'),
('puzzle','I built a wooden puzzle box with a secret drawer.','hidden compartment in a timber chest'),
('chess','I play chess with my uncle on Wednesdays.','checkmate in a board game'),
('painting','We tried watercolor painting at the art museum.','painting pictures in a gallery'),
('sailboat','We christened our sailboat Starling.','name of our sailing vessel'),
('horseriding','I go horseriding and look after a pony.','riding horses at the stable'),
('gardening','I grow heirloom tomatoes while gardening.','growing vegetables in the backyard'),
('trumpet','I play trumpet in a jazz ensemble.','brass instrument in a swing band'),
('photography','My hobby is wildlife photography with a telephoto lens.','taking pictures of animals')]
negative='accounting algebra biology crossword drumming economics fencing geology hurricanes insulation juggling knitting linguistics macaroni networking origami plumbing quantum robotics sushi tennis umbrellas volcanoes woodworking zoology'.split()
def check13():
    s=c.fresh()
    for _,note,_ in pairs:act(s,'note',text=note)
    docs=s['notes']
    # Four phrasings per topic. Keyword and paraphrase scoring use the same records.
    starts=['Tell me about ','Do you remember ','What happened with ','I think about ']
    for n in docs:rt.index.similarities('test',[n])
    assert not rt.index.failed
    total=[]
    for field in (0,2):
        hits=0
        for idx,row in enumerate(pairs):
            for startword in starts:
                results=rt.search(s,startword+row[field],docs,ambient=True)
                hits+=int(docs[idx] in [v[1] for v in results[:3]])
        total.append(hits)
    other=sum(bool(rt.search(s,pre+word,docs,ambient=True)) for word in negative for pre in starts)
    print('RECALL 100 named,100 paraphrased,100 unrelated:',total,other,flush=True)
    assert sum(total)>=180 and other<=5
    for i in range(10000):
        s['history'].append(dict(id=str(i),at=c.now(),user='I visited a different garden plot number '+str(i),reply='Right.',mode='chat',epoch=0,learnable=True))
    rt.index.clear()
    times=[]
    for i in range(22):
        t=time.perf_counter()
        c.messages(s,'Do you remember garden plot 305?','chat',8192)
        times.append(time.perf_counter()-t)
    rt.index.shutdown()
    print('10k cold and warm p95 in ms',int(times[0]*1000),int(sorted(times[1:])[-2]*1000))
    assert sorted(times[1:])[-2]<.5

def check14():
    import closeness
    s=c.fresh()
    s['semantic']=False
    p=s['profile'].copy()
    asks=['Just listen','No advice','Let me vent','Hear me out','Listen first','Skip the advice','I need a listening ear','No suggestions','No solutions','I want to vent']
    for i in range(100):
        assert closeness.listening(asks[i%10])
        c.turn(s,Bot('You should take a walk.','Here with you.'),asks[i%10]+' today '+str(i),'chat',lambda _:None,lambda:None)
        assert s['history'][-1]['reply']=='Here with you.'
        act(s,'dial',key='warmth',delta=-1 if p['warmth'] else 1)
        act(s,'undo')
        assert s['profile']==p
    for i in range(50):
        act(s,'journal',kind='relationship',event='unresolved',text='A disagreement about the garden '+str(i))
        assert s['journal'][-1]['event']=='unresolved' and not s['journal'][-1]['done']
    print('100 listening retries and reversible dial changes, 50 unresolved entries')
def check15():
    actions=['cut birch panels','design brass hinges','choose a color','fit the lid','make locking pins','compare oils','test weather resistance','budget shipping']
    for j in range(50):
        s=c.fresh()
        act(s,'journal',kind='goal',text='Craft a box '+str(j))
        n=s['journal'][0]
        for i,action in enumerate(actions):
            stamp=(datetime.fromisoformat(c.now())+timedelta(days=7*i)).isoformat()
            text='I will '+action+'.'
            initiative.propose(s,Bot(text),stamp)
            assert s['proposal']['text']==text
            act(s,'accept_project',text=text)
            try:act(s,'accept_project',text=text);assert False
            except c.Problem:pass
            initiative.propose(s,Bot(),stamp)
            assert s['proposal']['question']
            act(s,'goal_state',id=n['id'],phase='active',outcome='Confirmed '+str(i))
            assert not s['proposal']
        for phase in ['paused','completed','abandoned']:
            act(s,'goal_state',phase=phase,id=n['id'])
            assert n not in initiative.active(s,c.now()[:10])
        c.validate(s)
    print('50 x 8 scripted project weeks, double clicks, unconfirmed steps, pauses and retirement')
def check16():
    for i in range(1000):
        s=c.fresh()
        stamp=datetime.fromisoformat('2026-03-08T12:00:00-07:00' if i%2 else '2026-11-01T12:00:00-08:00')+timedelta(days=i//24)
        s['profile'].update(reach=True,quietStart=22,quietEnd=9)
        s['last_activity']=(stamp-timedelta(days=3)).isoformat()
        if i%8==0:s['pauseAll']=True
        if i%8==1:s['profile']['reach']=False
        if i%8==2:s['skips']=3
        if i%8==3:s['last_contact']=(stamp+timedelta(days=1)).isoformat()
        if i%8==4:stamp=stamp.replace(hour=i%7)
        if i%8==5:s['last_activity']=(stamp-timedelta(minutes=10)).isoformat()
        if i%8==6:
            act(s,'journal',kind='thread',text='Sensitive item')
            act(s,'skipTopic',id=s['journal'][0]['id'],enabled=True)
        if i%8==7:
            with patch.object(life,'generate',side_effect=c.Problem('offline')):
                try:life.checkin(s,Bot(),stamp.isoformat(),c.uid);assert False
                except c.Problem:pass
            assert not s['checkins']
        for j in range(2):
            life.checkin(s,Bot('Hi?'),stamp.isoformat(),c.uid)
            s=json.loads(json.dumps(s))
        assert len(s['checkins'])==int(i%8>=6)
        assert 'Sensitive item' not in str(s['checkins'])
    print('1000 timer decisions and retries with clock changes, quiet, skip, pause, opt-out, offline and state reload')
def check18():
    import vault
    with tempfile.TemporaryDirectory() as folder:
        path=Path(folder)/'test.json';s=c.fresh()
        for size in (10000,25000,50000):
            while len(s['history'])<size:
                i=len(s['history'])
                s['history'].append(dict(id=c.uid(),at=c.now(),user='I visited a garden today near the office. The plot number is '+str(i),reply='How did the visit go? I hope you found your favorite flowers again. What else did you see there?',mode='chat',epoch=0,learnable=True,sources=[],requestId=c.uid(),speaker='Sarah',elapsed=2,first=1))
            times=[]
            for i in range(20):
                t=time.perf_counter()
                c.save(s,path)
                times.append(time.perf_counter()-t)
            t=time.perf_counter()
            restored=c.load(path,strict=True)
            elapsed=time.perf_counter()-t
            assert restored==s
            print(size,'turns',path.stat().st_size,'bytes. save p95 ms',round(sorted(times)[18]*1000),'strict reload ms',round(elapsed*1000),flush=True)
        original=path.read_bytes()
        for fault in ('replace','fsync'):
            with patch.object(vault.os,fault,side_effect=OSError('disk error')):
                try:c.save(c.fresh(),path);assert False
                except OSError:pass
            assert path.read_bytes()==original
        print('Interrupted replacement and failed flush preserved original')
def checkProfiles():
    with tempfile.TemporaryDirectory() as folder:
        paths=[start.profile_path(name,Path(folder).resolve()/'base/state.json') for name in ('one','two')]
        for i,path in enumerate(paths):
            s=c.fresh();s.update(semantic=False)
            act(s,'note',text='Private token '+str(i))
            act(s,'feeling',key=rt.ref(s['notes'][0]),value='private')
            act(s,'note',text='Other token '+str(i))
            s['portrait']='data:image/jpeg;base64,'+('AAAA' if i else 'BBBB')
            c.save(s,path)
        for j in range(200):
            i=j%2;s=c.load(paths[i],strict=True)
            body=str(c.messages(s,'Tell me about my token '+str(j+10),'chat',8192))
            assert 'Private token' not in body and 'Other token '+str(1-i) not in body and 'image/jpeg' not in body
        print('200 isolated profile prompts')
def check17():
    import closeness
    s=c.fresh()
    prefs=dict(style='Wishes code 482930',limits='Boundary code 182044')
    act(s,'room_save',adult=True,save=True,**prefs)
    s['semantic']=False
    for i in range(50):
        for mode in ('chat','scene'):
            prompt=str(c.messages(s,'Tell me about my preferences '+str(i),mode,8192))
            assert not any(v in prompt for v in prefs.values())
    bot=Bot('Understood.')
    payload=dict(adult=True,text='Voice only please.',room=[],**prefs)
    before=json.dumps(s)
    assert closeness.private(s,bot,payload,threading.Event())=='Understood.'
    assert prefs['style'] in str(bot.seen) and prefs['limits'] in str(bot.seen)
    assert json.dumps(s)==before
    act(s,'room_forget')
    assert not any(v in json.dumps(s) for v in prefs.values())
    print('100 private fields isolation checks, no side effects and preference deletion')
def check19():
    import pilot
    s=c.fresh()
    t=datetime.fromisoformat(c.now())-timedelta(days=30)
    pilot.update(s,dict(action='start'),t.isoformat())
    p=s['pilot']
    for i in range(30):
        day=(t+timedelta(days=i)).isoformat()
        for j in range(10):pilot.record(s,dict(mode='chat' if i<20 else 'scene',at=day),None)
        if i%7==6:pilot.update(s,dict(action='review',text='Do not export personal text.'),day)
        counts=pilot.counts(p,day[:10])
        assert counts['sampleReached']==(i==29)
    assert counts['chatTurns']==200 and counts['activeDays']==20 and counts['weeklyReviews']==4
    assert 'personal' not in str(counts)
    print('Synthetic pilot counter boundaries only. Real use remains unverified.')
def check20():
    import growth
    s=c.fresh();baseline=s['profile'].copy();original=s['profile'].copy()
    for week in range(100):
        s['profile']['learn']=week%4!=2
        old=s['profile'].copy()
        changes=len(s['changes'])
        for day in range(7):
            at=(datetime.fromisoformat(c.now())+timedelta(days=7*week+day)).isoformat()
            h=dict(id=c.uid(),mode='chat',at=at,user='less affection' if week%2 else 'be warmer',learnable=True)
            c.learn(s,h)
            assert all(s['profile'][k]==baseline[k] for k in ('name','age','story','voice','limits','relationship'))
        if not old['learn']:assert s['profile']==old
        while len(s['changes'])>changes:act(s,'undo')
        assert s['profile']==old
    print('100 simulated weeks across changing preferences and freezes. Identity stable, undo exact.')
if __name__=='__main__':
    if len(sys.argv)==1 or '18' in sys.argv:checkProfiles()
    for test in sorted(k for k in globals() if k.startswith('check') and k[5:].isdigit()):
        if len(sys.argv)==1 or test[5:] in sys.argv:globals()[test]()


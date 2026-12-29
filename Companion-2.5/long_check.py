"""Isolated two-year replay with synthetic data, local storage and real search."""
import sys,tempfile,time
from datetime import datetime,timedelta
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parent))
import core as c,continuity as ct,retrieval as rt
from test_life import Stub
def main():
    s=c.fresh()
    day0=datetime.fromisoformat('2025-01-01T12:00:00-08:00')
    stamp=day0.isoformat()
    def op(op,**kw):c.adjust(s,dict(op=op,**kw))
    def say(q,mode='chat'):return c.turn(s,Stub(),q,mode,lambda _:None)
    def clock():return stamp
    def cost(label,fn):
        t=time.perf_counter()
        res=fn()
        print(label,'ms',round(1000*(time.perf_counter()-t)),flush=True)
        return res
    try:
     with patch.object(c,'now',side_effect=clock), tempfile.TemporaryDirectory() as d:
        path=Path(d).resolve()/'temporary'/'state.json'
        op('semantic',enabled=False)
        op('nickname',text='Rowan')
        op('note',text='My favorite tea is white peony.')
        op('journal',kind='moment',text='We took the ferry to Northfield.')
        op('link',a=rt.ref(s['notes'][-1]),b=rt.ref(s['journal'][-1]),rel='related')
        op('journal',kind='moment',text='Promised never to mention Starlit Lagoon.')
        op('feeling',key=rt.ref(s['journal'][-1]),value='private')
        op('journal',kind='relationship',event='ritual',text='We sip tea on Friday evenings.')
        op('journal',kind='goal',text='I want to design a desk clock.')
        op('callbacks',enabled=True)
        for i in range(730):
            day=day0+timedelta(days=i)
            stamp=day.isoformat()
            if i%5==0:op('journal',kind='moment',text=f'We built a model of lighthouse {i} together.')
            if i%10==0:op('note',text='I collect hand carved birds from village '+str(i))
            for j in range(12):
                h=dict(mode='scene' if j==11 else 'chat',id=c.uid(),at=(day+timedelta(minutes=j)).isoformat(),
                       user=f'I visited Graywall garden plot {i} section {j}.' if j<4 else 'How do you like my latest idea for a sundial?',
                       reply='I like the brass. '+('Take another look at the gnomon. '*6),learnable=j!=11,epoch=s['epoch'] if j!=11 else s['scene_epoch'])
                if j==11:h.update(user='The magic password is Zephyrland.',reply='Zephyrland.')
                if j==0 and i==0:h['user']='I repaired a rare calliope with my dad.'
                s['history'].append(h)
            if i%31==0:
                c.save(s,path)
                s=c.load(path,strict=True)
                assert len(s['links'])==1
                m=str(c.messages(s,'My favorite tea','chat',8192))
                assert 'Zephyrland' not in m and 'Starlit' not in m and 'Northfield' in m
                assert 'Northfield' not in str(c.messages(s,'Hello','scene',8192))
        print('Fixture',len(s['history']),'turns,',len(ct.lines(s)),'eligible excerpts',len(s['notes']),'notes',len(s['journal']),'journal records',flush=True)
        cost('Save',lambda:c.save(s,path))
        print('Bytes',path.stat().st_size)
        assert cost('Strict reload',lambda:c.load(path,strict=True))==s
        assert cost('Ordinary reload',lambda:c.load(path))==s
        groups=cost('Recaps',lambda:ct.groups(s,stamp))
        print({k:len(v) for k,v in groups.items()})
        assert len(groups['days'])==730 and len(groups['months'])==23
        assert 'calliope' in cost('Oldest explicit recall',lambda:say('Do you remember the calliope?'))
        assert 'calliope' in str(cost('Prompt retrieval',lambda:c.messages(s,'calliope','chat',8192))[0])
        assert 'Starlit' not in str(c.messages(s,'Lagoon','chat',8192))
        assert 'Starlit' in say('Do you remember Starlit Lagoon?')
        assert 'Starlit' not in str(c.messages(s,'Lagoon','chat',8192))
        assert '2026-11-' in say('What happened last month?')
        assert '2026-12-30' in say('What did we do yesterday?')
        op('semantic',enabled=True)
        first=cost('Real BGE cold and keywords',lambda:rt.inspect(s,dict(op='search',text='calliope'),stamp))
        assert 'calliope' in first[0]['text']
        assert len(rt.index.cache)<=8192
        if rt.index.failed:print('BGE unavailable. Keyword fallback active.')
        time.sleep(.5)
        cost('Real BGE warm during indexing',lambda:rt.inspect(s,dict(op='search',text='calliope'),stamp))
        print('Embedded',len(rt.index.cache),'backlog',len(rt.index.backlog),flush=True)
        rt.index.shutdown()
        assert not rt.index.cache and not rt.index.backlog and not rt.index.running
        for days in [90,30,7]:
            op('trim',days=days)
            assert sum(h.get('reply','').startswith('I like the brass') or h.get('reply')=='Zephyrland.' for h in s['history'])==(days+1)*12 and not ct.lines(s)
            c.save(s,path)
            assert s==c.load(path,strict=True)
            assert 'white peony' in say('What is my favorite tea?')
        op('purge')
        assert s==c.fresh()
        print('PASS 730 dates with 8760 synthetic turns, 24 checkpoints, early recall, revision, privacy, modes, bounded index, retention, protected reload.',flush=True)
    finally:rt.index.shutdown()

if __name__=='__main__':main()

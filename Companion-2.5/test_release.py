"""Regression, storage, grounded recall and synthetic learning replay for Glimmer Companion."""
import json, tempfile, sys, unittest, threading, http.client, os
from datetime import datetime,timedelta
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parent))
import core as c, recall, vault, start, life
from test_life import Stub
def setup():
    s=c.fresh()
    s['profile']['voice']+=' Reply in a single sentence.'
    for t in ['Call me Rowan','My favorite snack is hazelnuts','I prefer wool blankets']:
        c.learn(s,dict(user=t,id=c.uid(),at=c.now(),mode='chat'))
    c.adjust(s,dict(op='journal',text='We named our wooden sailboat Starling.',date='2026-11-12',kind='moment'))
    c.adjust(s,dict(op='journal',text='Visit Raven Falls',date='2027-01-12',kind='plan'))
    return s
unknown=['our first kiss','my birthday dinner','the concert we attended','our first argument','my childhood dog','the cabin we rented','my old work schedule','our honeymoon','the dress I bought','the trip to Venice']
questions=['What do you remember about {}?','When did I tell you about {}?','Remind me what happened with {}.','Do you remember {}?']
known=['What did we name our sailboat?','What is my favorite snack?','What kind of blankets do I prefer?','What do you call me?','What is your name?']

class Release(unittest.TestCase):
    def setUp(self):
        self.s=c.fresh()
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path=Path(self.tmp.name)/'v04'/'state.json'
        self.bot=Stub('Lots of honey.') 
    def ask(self,q,mode='chat'):
        return c.turn(self.s,self.bot,q,mode,lambda x:None)
    def entry(self,text,kind='moment',day='2026-01-02'):
        c.adjust(self.s,dict(op='journal',kind=kind,date=day,text=text))
        return self.s['journal'][-1]
    def test_recall_matrix(self):
        for pattern in questions:
            for topic in unknown:
                self.s=setup()
                self.ask(pattern.format(topic))
                self.assertEqual(self.s['history'][-1]['grounding'],'no matching source',topic)
        for prefix in ('','Hey, ','Quick question. ','Be brief. '):
            for q,answer in zip(known,('Starling','hazelnuts','wool','Rowan','Sarah')):
                self.s=setup()
                self.assertIn(answer,self.ask(prefix+q))
                self.assertTrue(self.s['history'][-1]['grounding'])
    def test_identity(self):
        self.ask('My name is Ana.')
        self.assertEqual(recall.nickname(self.s),'Ana')
        self.assertIn('Ana',self.ask('What is my name?'))
        self.assertIn('Sarah',self.ask('What is your name?'))
        self.assertNotIn('Ana',str(c.messages(self.s,'Hello','scene',8192)))
        c.adjust(self.s,dict(op='nickname',text='Jo'))
        self.ask('Call me Rosie.')
        self.assertEqual(recall.nickname(self.s),'Jo')
        self.assertEqual(self.s['notes'][-1]['kind'],'review')
        c.adjust(self.s,dict(op='nickname',text=''))
        self.assertFalse(recall.nickname(self.s))
    def test_pinned_conflict(self):
        c.adjust(self.s,dict(op='note',text='My favorite snack is almonds.'))
        self.ask('My favorite snack is kiwi.')
        self.assertEqual(self.s['notes'][-1]['kind'],'review')
        self.assertNotIn('kiwi',str(c.messages(self.s,'Hi','chat',8192)))
        self.assertIn('almonds',self.ask('What is my favorite snack?'))
        c.adjust(self.s,dict(op='note',id=self.s['notes'][-1]['id'],text='My favorite snack is kiwi.'))
        self.assertNotIn('almonds',self.ask('What is my favorite snack?'))
    def test_partial_match(self):
        self.entry('We named the sailboat Starling.')
        self.assertIn('Starling',self.ask('What did we name our boat?'))
        self.assertNotIn('Starling',self.ask('When did we first kiss?'))
        self.assertEqual(self.s['history'][-1]['grounding'],'no matching source')
        self.assertFalse(self.s['notes'])
    def test_no_evidence_from_assistant(self):
        self.ask('Hello')
        self.assertNotIn('honey',self.ask('Do you remember the honey?'))
        self.assertFalse(self.s['history'][-1]['learnable'])
    def test_short_draft_retry(self):
        class Cut(Stub):
            def stream(self,*args,**kwargs):
                self.truncated=len(self.answers)==2
                yield self.answers.pop(0)
        result=life.aspiration(Cut('Incomplete','I want to sketch a fern.'),c.DEFAULT,'Plants')
        self.assertIn('fern',result)
        with self.assertRaises(c.Problem):life.opinion(Stub('Echo','Echo'),c.DEFAULT,'Echo')
    def test_future(self):
        self.entry('Trip to Cascadia','plan','2100-12-05')
        self.assertIn('follow up',self.ask('How was our trip to Cascadia?'))
        self.entry('Future Summit','moment','2100-12-12')
        self.assertNotIn('Future Summit',str(c.messages(self.s,'Hello','chat',8192)))
    def test_goal_ownership(self):
        goal=life.aspiration(Stub('I want to build a clock.'),c.DEFAULT,'Machines')
        self.assertFalse(self.s['journal'])
        item=self.entry(goal,'goal')
        self.assertIn('clock',str(c.messages(self.s,'Hello','chat',8192)))
        self.assertNotIn('clock',str(c.messages(self.s,'Hello','scene',8192)))
        self.assertNotIn('clock',self.ask('Do you remember my clock?'))
        c.adjust(self.s,dict(op='complete',id=item['id']))
        self.assertNotIn('clock',str(c.messages(self.s,'Hello','chat',8192)))
    def test_followup_rotation(self):
        for text in ['apples','oranges','pears']:self.entry(text,'thread')
        seen=[life.checkin(self.s,self.bot,c.now(),c.uid,True) for _ in range(5)]
        for x,y in zip(seen,['apples','oranges','pears','apples','oranges']):self.assertIn(y,x)
    def test_older_evidence(self):
        with patch.object(c,'now',return_value='2025-01-01T12:00:00-08:00'):
            self.ask('I love coffee.')
            self.ask('Secret old scene','scene')
        self.ask('Tea today.')
        c.adjust(self.s,dict(op='trim',days=30))
        self.assertEqual(len(self.s['history']),1)
        self.assertFalse(self.s['notes'][0]['evidence'])
        self.assertTrue(c.current(self.s['notes'][0],c.now()))
        with self.assertRaises(c.Problem):c.adjust(self.s,dict(op='trim',days=-1))
    def test_dpapi(self):
        self.ask('I love apricots.')
        c.save(self.s,self.path)
        data=self.path.read_bytes()
        self.assertTrue(data.startswith(vault.WINDOWS))
        self.assertNotIn(b'apricots',data)
        self.assertEqual(self.s,c.load(self.path,strict=True))
        with patch('win32crypt.CryptUnprotectData',side_effect=PermissionError):
            with self.assertRaises(c.Problem):c.load(self.path)
        self.assertEqual(data,self.path.read_bytes())
        with self.assertRaises(c.Problem):vault.read(vault.encode(self.s))
    def test_recovery(self):
        self.ask('I love apricots.')
        phrase='example-only-12345'
        payload=vault.seal(self.s,phrase)
        self.assertNotIn(b'apricots',payload)
        self.assertEqual(json.loads(vault.unseal(payload,phrase)),self.s)
        with self.assertRaises(c.Problem):vault.unseal(payload,'wrong example password')
        with self.assertRaises(c.Problem):vault.unseal(payload[:-8],phrase)
        with self.assertRaises(c.Problem):vault.seal(self.s,'tiny')
        dest=self.path.with_name('recovery-0123456789ab.gc4')
        vault.write(dest,payload)
        vault.write(self.path,b'unreadable')
        with patch('builtins.input',side_effect=['1','RESTORE']),patch('getpass.getpass',return_value=phrase):
            start.recover(self.path)
        self.assertEqual(c.load(self.path,strict=True),self.s)
        self.assertEqual(next(self.path.parent.glob('*.bak')).read_bytes(),b'unreadable')
    def test_migrate(self):
        for version,folder in [(2,'GlimmerCompanion'),(3,'GlimmerCompanion-v03')]:
            src=self.path.parent.parent/folder/'state.json'
            sample=dict(self.s,version=version,epoch=version)
            vault.write(src,vault.encode(sample))
        before=src.read_bytes()
        start.migrate(self.path)
        self.assertEqual(before,src.read_bytes())
        dest=c.load(self.path,strict=True)
        self.assertEqual(dest['epoch'],3)
        self.assertEqual(dest['version'],4)
        dest['epoch']=11
        c.save(dest,self.path)
        start.migrate(self.path)
        self.assertEqual(c.load(self.path)['epoch'],11)
    def test_disk_failure(self):
        c.save(self.s,self.path)
        data=self.path.read_bytes()
        self.ask('I prefer stars.')
        with patch('os.fsync',side_effect=OSError('Full disk')):
            with self.assertRaises(OSError):c.save(self.s,self.path)
        self.assertEqual(data,self.path.read_bytes())
        self.assertFalse(list(self.path.parent.glob('*.tmp')))
    def test_cancel(self):
        gate=threading.Event()
        started=threading.Event()
        class Slow:
            context=8192
            name='Fake'
            def stream(self,*a,**kw):
                yield 'Partial'
                started.set()
                gate.wait(4)
                yield ' not saved'
        with start.build(Slow(),self.path) as srv:
            threading.Thread(target=srv.serve_forever,daemon=True).start()
            def ask(cancel='',key=srv.secret):
                conn=http.client.HTTPConnection('127.0.0.1',srv.server_port,timeout=8)
                data=dict(op='talk',text='I love berries.',mode='chat',requestId='mine',rev=0)
                conn.request('POST','/api',json.dumps(data),{'Origin':'http://'+srv.addr,'X-Key':key,'X-Cancel':cancel})
                res=conn.getresponse()
                return res.status,res.read()
            out=[]
            t=threading.Thread(target=lambda:out.append(ask()))
            t.start()
            try:
                self.assertTrue(started.wait(3))
                self.assertEqual(ask('mine','wrong')[0],403)
                self.assertEqual(ask('other')[0],409)
                self.assertEqual(ask('mine')[0],204)
            finally:
                gate.set()
                t.join()
                srv.shutdown()
            self.assertIn(b'Reply stopped',out[0][1])
            self.assertFalse(self.path.exists())
    def test_200_statements(self):
        items='pears pottery pinball tea geocaching archery cycling trains origami raspberries mangoes chess jazz gardening watercolor kayaking movies puzzles honey walks'.split()
        templates=['I like {}.', 'I enjoy {}.', 'I dislike {}.', 'I prefer {}.', 'Remember that I collect {}.',
            'I love {}. Just kidding!', 'I like {} if it rains.', 'I like {} tonight.', 'I prefer {}?','I enjoy {}. /s']
        cases=set()
        for i,form in enumerate(templates):
            for item in items:
                q=form.format(item)
                cases.add(q)
                s=c.fresh()
                c.learn(s,dict(user=q,mode='chat',id=c.uid(),at=c.now()))
                self.assertEqual(len(s['notes']),int(i<5),q)
        self.assertEqual(len(cases),200)
    def test_14_day_replay(self):
        for i in range(14):
            day=(datetime(2026,9,1)+timedelta(days=i)).date().isoformat()+'T20:00:00-07:00'
            with patch.object(c,'now',return_value=day):
                self.ask('My favorite badge is Amber'+str(i)+'.')
                self.ask('My favorite badge is Dusk.','scene')
                self.ask('Be warmer.')
                c.save_note(self.s,'Mystery pending'+str(i),'review',day)
                c.adjust(self.s,dict(op='new'))
                c.save(self.s,self.path)
                self.s=c.load(self.path,strict=True)
                a=self.ask('What is my favorite badge?')
                self.assertIn('Amber'+str(i),a)
                context=str(c.messages(self.s,'Hello','chat',8192))
                self.assertNotIn('Dusk',context)
                self.assertNotIn('Mystery',context)
                if i:self.assertNotIn('Amber'+str(i-1)+'"',context)
        self.assertEqual(self.s['profile']['warmth'],9)
        self.assertEqual(self.s['profile']['name'],'Sarah')
        self.assertEqual(self.s['profile']['limits'],'')
if __name__=='__main__':unittest.main(verbosity=2)


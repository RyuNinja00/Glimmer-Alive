import sys,unittest,tempfile,os
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parent))
import core as c,life,recall,retrieval,start,encoder
from test_life import Stub

class Roadmap(unittest.TestCase):
    def setUp(self):
        self.s=c.fresh()
        self.bot=Stub()
    def ask(self,q,mode='chat'):
        return c.turn(self.s,self.bot,q,mode,lambda _:None)
    def op(self,op,**kw):
        c.adjust(self.s,dict(op=op,**kw))
    def note(self,text):
        self.op('note',text=text)
        return self.s['notes'][-1]
    def entry(self,text,kind='moment',date=None):
        self.op('journal',text=text,kind=kind,date=date)
        return self.s['journal'][-1]
    def test_05_phrases(self):
        if not encoder.location():self.skipTest('Local BGE unavailable')
        x=self.note('I used to spend Sunday mornings rebuilding old motorcycles with my dad.')
        for text in ['We packed dried fruit.','I named my boat Starling.','I walk every weekend.']:self.note(text)
        hits=retrieval.search(self.s,'I miss fixing bikes with my father.',self.s['notes'])
        self.assertEqual(hits[0][1],x)
        self.assertEqual(hits[0][2],'similar meaning')
        self.assertFalse(retrieval.index.failed)
    def test_05_offline(self):
        n=self.note('I collect wooden masks.')
        with patch.object(retrieval,'index',retrieval.Index()),patch('encoder.location',return_value=None):
            self.assertEqual(retrieval.search(self.s,'masks',[n])[0][1],n)
            self.assertTrue(retrieval.index.failed)
        self.op('semantic',enabled=False)
        with patch.object(retrieval.index,'similarities',side_effect=AssertionError):
            self.assertTrue(retrieval.search(self.s,'mask',[n]))
    def test_05_sql_fallback(self):
        n=self.note('I collect postcards.')
        with patch('sqlite3.connect',side_effect=retrieval.sqlite3.OperationalError):
            self.assertTrue(retrieval.search(self.s,'postcards',[n]))
    def test_05_receipts(self):
        n=self.note('I love cardamom.')
        self.ask('Do you remember the cardamom?')
        h=self.s['history'][-1]
        self.assertTrue(h['sources'])
        self.assertNotIn('cardamom',str(h['sources']))
        self.assertTrue(retrieval.inspect(self.s,dict(op='sources',id=h['id']),c.now()))
        self.op('forget',id=n['id'])
        self.assertFalse(retrieval.inspect(self.s,dict(op='sources',id=h['id']),c.now()))
        self.ask('I love coffee.','scene')
        self.assertFalse(self.s['history'][-1]['sources'])
    def test_05_protected_move(self):
        with tempfile.TemporaryDirectory() as d:
            src=Path(d)/'GlimmerCompanion-v04/state.json'
            path=Path(d)/'GlimmerCompanion-v1/state.json'
            self.ask('I love books.')
            c.save(self.s,src)
            before=src.read_bytes()
            start.migrate(path)
            self.assertEqual(before,src.read_bytes())
            self.assertEqual(c.load(path,strict=True),self.s)

    def test_05_recheck_eligible_text_after_reuse(self):
        import continuity
        s=self.s
        s['semantic']=False
        stamp=c.now()
        s['history']=[dict(id=str(i),user='I visited the orchard number '+str(i)+'.',at=stamp,mode='chat',epoch=s['epoch'],learnable=True) for i in range(256)]
        h=s['history'][-1]
        h['user']='I like scarlet scarves.  My first coat was plum.\nWe found it together.'
        def find():
            return [r[1] for r in retrieval.search(s,'scarlet',continuity.lines(s))]
        with patch.object(retrieval,'index',retrieval.Index()) as idx,patch.object(retrieval,'lexical',wraps=retrieval.lexical) as score:
            hit=find()[0]
            self.assertEqual(hit['text'],'I like scarlet scarves.')
            self.assertEqual(find(),[hit])
            self.assertEqual(score.call_count,1)
            self.assertNotIn('scarlet',repr((idx.spans,idx.last_scores)))
            s['hidden_excerpts']=[retrieval.ref(hit)]
            self.assertFalse(find())
            s['hidden_excerpts']=[]
            h['mode']='scene'
            self.assertFalse(find())
            h['mode']='chat'
            h['user']='I bought a cobalt jacket.'
            self.assertFalse(find())
            h['user']='I like scarlet scarves.'
            h['id']='different'
            self.assertEqual(find()[0]['id'],'different')
            h['learnable']=False
            self.assertFalse(find())
            idx.clear()
            self.assertFalse(idx.spans)
            self.assertIsNone(idx.last_scores)

    def test_05_same_prompt_embedding_lifetime(self):
        class Vector:
            def __matmul__(self,other):return .8
        idx=retrieval.Index()
        idx.engine=unittest.mock.Mock()
        idx.engine.encode.return_value=Vector()
        items=[dict(text='wearing a red jacket')]
        for q in ('coat','coat','winter'):
            self.assertEqual(idx.similarities(q,items),{0:.8})
        self.assertEqual(idx.engine.encode.call_count,3)
        idx.clear()
        self.assertIsNone(idx.last_query)
        idx.similarities('winter',items)
        self.assertEqual(idx.engine.encode.call_count,5)

    def test_06_rollup(self):
        import continuity as a
        self.note('I like bicycles.')
        x=self.entry('We finished the quilt.',date='2026-01-04')
        y=self.entry('Future secret',date='2099-03-03')
        self.ask('I cooked soup yesterday.','scene')
        for level in ['days','weeks','months']:
            data=str(a.timeline(self.s,dict(level=level),c.now()))
            self.assertIn('quilt',data)
            self.assertNotIn('secret',data)
            self.assertNotIn('soup',data)
        self.op('remove_entry',id=x['id'])
        self.assertNotIn('quilt',str(a.groups(self.s,c.now())))
    def test_06_old_recall(self):
        import continuity as a
        self.ask('I restored my grandfather’s phonograph on Sunday.')
        for i in range(30):self.ask('Hello again! '+str(i))
        self.assertIn('phonograph',self.ask('What do you remember about the phonograph?'))
        n=a.lines(self.s)[0]
        self.op('hide_excerpt',key=retrieval.ref(n))
        self.assertNotIn('phonograph',str(a.lines(self.s)))
        self.assertNotIn('phonograph',self.ask('Do you remember the phonograph?'))
    def test_06_scopes(self):
        import continuity as a
        self.ask('I adopted a greyhound named Winter.')
        self.assertTrue(a.lines(self.s))
        self.op('recaps',enabled=False)
        self.assertFalse(a.lines(self.s))
        self.op('recaps',enabled=True)
        self.op('new')
        self.assertFalse(a.lines(self.s))
    def test_06_exclusions(self):
        import continuity as a
        self.ask('I moved to Olympia yesterday.')
        h=self.s['history'][0]
        c.save_note(self.s,'I moved to Olympia yesterday.','review',c.now(),source=dict(id=h['id'],quote=h['user'],at=h['at']))
        self.ask('I like pears. Just kidding!')
        self.ask('My password is private.')
        self.assertFalse(a.lines(self.s))
    def test_06_old_prompt(self):
        self.ask('I restored a gramophone last week.')
        for i in range(40):self.ask('Hello again! '+str(i)*150)
        m=c.messages(self.s,'gramophone','chat',8192)
        self.assertIn('gramophone',m[0]['content'])
        self.assertLess(sum(len(x['content'].encode()) for x in m),6000)

    def test_07_links(self):
        a=self.note('I collect cabochons.')
        b=self.entry('We went to Portland to celebrate.')
        self.op('link',a=retrieval.ref(a),b=retrieval.ref(b),rel='explains')
        self.op('link',a=retrieval.ref(b),b=retrieval.ref(a),rel='related')
        self.assertEqual(len(self.s['links']),1)
        self.op('complete',id=b['id'])
        self.assertFalse(self.s['links'])
        with self.assertRaises(c.Problem):self.op('link',a=retrieval.ref(a),b=retrieval.ref(b),rel='related')
    def test_07_wrong_link(self):
        a=self.note('Favorite bike')
        with self.assertRaises(c.Problem):self.op('link',a=retrieval.ref(a),b=retrieval.ref(a),rel='related')
        self.assertFalse(self.s['links'])
    def test_07_story(self):
        self.op('journal',kind='relationship',event='unresolved',text='A disagreement about the clock.')
        self.assertIn('unresolved',str(c.messages(self.s,'Hello','chat',8192)))
        self.assertNotIn('disagreement',str(c.messages(self.s,'Hello','scene',8192)))
        with self.assertRaises(c.Problem):self.op('journal',kind='relationship',event='wrong',text='Wrong.')
        self.assertEqual(len(self.s['journal']),1)
    def test_07_indirect(self):
        a=self.note('I love cabochons.')
        b=self.entry('We built a footbridge.')
        for i in range(8):self.entry('Another memory '+str(i))
        self.op('link',a=retrieval.ref(a),b=retrieval.ref(b),rel='related')
        self.ask('Show me cabochons')
        self.assertIn('footbridge',str(self.bot.seen))
        self.op('forget',id=a['id'])
        self.assertFalse(self.s['links'])

    def test_08_style(self):
        import growth
        from datetime import datetime,timedelta
        base=datetime.fromisoformat(c.now())
        for i in range(3):
            with patch.object(c,'now',return_value=(base-timedelta(days=2-i)).isoformat()):
                self.ask('I had a rough day. Just listen.')
        self.assertTrue(growth.view(self.s,c.now())[0]['candidate'])
        self.assertFalse(self.s['styles'])
        self.op('style',key='stress',value='listen')
        self.assertIn('Listen first',str(c.messages(self.s,'I am tired','chat',8192)))
        self.assertNotIn('Listen first',str(c.messages(self.s,'I am tired','scene',8192)))
        self.assertNotIn('Listen first',str(c.messages(self.s,'Hi','chat',8192)))
        self.op('adapt',enabled=False)
        self.assertFalse(growth.guidance(self.s,'I am tired'))
    def test_08_counterexample(self):
        self.ask('I am stressed. Just listen.')
        self.ask('I am stressed. Just listen.')
        self.ask('I am stressed. Give me a solution.')
        self.assertEqual(len(self.s['signals']['stress']['events']),1)
        self.op('profile',profile=dict(self.s['profile'],learn=False))
        self.assertFalse(self.s['signals'])
        self.ask('I am stressed. No advice.')
        self.assertFalse(self.s['signals'])
    def test_08_private(self):
        n=self.note('My favorite snack is kohlrabi.')
        self.op('feeling',key=retrieval.ref(n),value='private')
        self.assertNotIn('kohlrabi',str(c.messages(self.s,'What snack?','chat',8192)))
        self.assertIn('kohlrabi',self.ask('What is my favorite snack?'))
        self.assertNotIn('kohlrabi',str(c.messages(self.s,'What snack?','chat',8192)))
    def test_08_weight(self):
        n=self.entry('The bicycle was finally ready.')
        self.op('feeling',key=retrieval.ref(n),value='pride')
        self.assertIn('Proud',str(c.messages(self.s,'Tell me about the bicycle','chat',8192)))

    def test_09_project(self):
        import initiative
        idea='I want to design a moon clock.'
        step='I will sketch the dial in pencil.'
        bot=Stub(idea,step)
        initiative.propose(self.s,bot,c.now())
        self.assertNotIn(idea,str(c.messages(self.s,'clock','chat',8192)))
        self.op('accept_project',text=idea)
        initiative.propose(self.s,bot,c.now())
        self.op('accept_project',text=step)
        self.assertIn(step,str(c.messages(self.s,'clock','chat',8192)))
        self.assertNotIn(step,str(c.messages(self.s,'clock','scene',8192)))
        self.op('undo_step',id=self.s['journal'][0]['id'])
        self.assertNotIn(step,str(c.messages(self.s,'clock','chat',8192)))
    def test_09_limits(self):
        import initiative
        stamp='2026-12-29T14:30:00-08:00'
        self.s['last_activity']='2026-12-29T14:00:00-08:00'
        self.assertFalse(initiative.due(self.s,stamp))
        self.op('projects',enabled=True)
        self.assertTrue(initiative.due(self.s,stamp))
        self.s['last_project']='2026-12-27'
        self.assertFalse(initiative.due(self.s,stamp))
        self.s['last_project']='2026-12-01'
        self.assertFalse(initiative.due(self.s,stamp.replace('14:30','23:30')))
        self.op('profile',profile=dict(c.DEFAULT,learn=False))
        self.assertFalse(initiative.due(self.s,stamp))
    def test_09_callbacks(self):
        import initiative
        a=self.entry('Our walk in the park.')
        self.op('feeling',key=retrieval.ref(a),value='joy')
        self.assertFalse(initiative.callback(self.s,c.now()))
        self.op('callbacks',enabled=True)
        self.assertIn('park',life.checkin(self.s,self.bot,c.now(),c.uid,True))
        self.assertFalse(initiative.callback(self.s,c.now()))
        self.op('clear_checkins')
        self.op('snooze',id=a['id'])
        self.assertFalse(initiative.callback(self.s,c.now()))
        self.op('snooze',id=a['id'],resume=True)
        self.op('feeling',key=retrieval.ref(a),value='hard')
        self.assertFalse(initiative.callback(self.s,c.now()))
    def test_09_invalidation(self):
        import initiative
        n=self.entry('Design a clock','goal')
        initiative.propose(self.s,Stub('I will paint a copper dial.'),c.now())
        self.op('remove_entry',id=n['id'])
        self.assertFalse(self.s['proposal'])
        with self.assertRaises(c.Problem):self.op('accept_project',text='Reuse old idea')

    def test_10_topic_relevance(self):
        self.note('I like almonds.')
        self.entry('Our first ferry ride was memorable.')
        m=c.messages(self.s,'How would you paint a portrait?','chat',8192)
        self.assertNotIn('almonds',str(m))
        self.assertNotIn('ferry ride',str(m))

    def test_10_calendar_boundaries(self):
        self.entry('Lunch with Maple.',date='2026-03-31')
        self.entry('We saw an osprey.',date='2026-04-01')
        with patch.object(c,'now',return_value='2026-04-02T10:00:00-07:00'):
            text=self.ask('What happened last month?')
            self.assertIn('Maple',text)
            self.assertNotIn('osprey',text)
            self.assertIn('osprey',self.ask('What did we do yesterday?'))
        with patch.object(c,'now',return_value='2026-04-06T10:00:00-07:00'):
            text=self.ask('Recap last week.')
            self.assertIn('Maple',text)
            self.assertIn('osprey',text)

    def test_10_recap_privacy(self):
        item=self.entry('A difficult trip to Meriden.',date='2026-01-03')
        self.op('feeling',key=retrieval.ref(item),value='private')
        with patch.object(c,'now',return_value='2026-01-04T10:00:00-08:00'):
            self.assertNotIn('Meriden',self.ask('What happened yesterday?'))
            self.assertIn('Meriden',self.ask('Do you remember Meriden?'))
            self.assertNotIn('Meriden',str(c.messages(self.s,'Hello','chat',8192)))

    def test_10_correction(self):
        self.ask('My favorite flower is lavender.')
        self.bot=Stub('I still like lavender.')
        result=self.ask('Actually, my favorite flower is tulip.')
        self.assertIn('tulip',result)
        self.assertNotIn('lavender',str(c.messages(self.s,'flower','chat',8192)))
        self.assertEqual(self.s['history'][-1]['grounding'],'correction')

    def test_10_private_correction(self):
        self.ask('My favorite flower is lavender.')
        self.op('feeling',key=retrieval.ref(self.s['notes'][-1]),value='private')
        self.ask('Actually, my favorite flower is tulip.')
        self.assertIn('tulip',self.ask('What is my favorite flower?'))
        self.assertNotIn('tulip',str(c.messages(self.s,'flower','chat',8192)))

    def test_10_pending_dedup(self):
        self.note('My favorite soup is lentil.')
        for _ in range(3):self.ask('My favorite soup is clam chowder.')
        self.assertEqual(len(self.s['notes']),2)
        self.assertNotIn('chowder',str(c.messages(self.s,'soup','chat',8192)))
        self.assertIn('lentil',self.ask('What is my favorite soup?'))

    def test_10_approval_keeps_exact_evidence(self):
        self.ask('I love sunflowers.')
        n=self.s['notes'][0]
        self.op('note',id=n['id'],text=n['text'])
        self.assertTrue(n['evidence'])
        self.op('note',id=n['id'],text='I love roses.')
        self.assertFalse(n['evidence'])

    def test_10_hidden_no_reintroduction(self):
        import continuity
        self.ask('I swam across Lake Valencia last weekend.')
        ref=retrieval.ref(continuity.lines(self.s)[0])
        self.ask('Do you remember Valencia?')
        self.op('hide_excerpt',key=ref)
        self.assertNotIn('Valencia',str(c.messages(self.s,'swim','chat',8192)))
        self.assertFalse(life.candidates(self.s))
        self.op('clear',mode='chat')
        self.assertFalse(self.s['hidden_excerpts'])

    def test_10_positive_keeps_chat(self):
        self.ask('We explored an old mine on Tuesday.')
        n=self.entry('A new bicycle.')
        self.op('feeling',key=retrieval.ref(n),value='joy')
        self.assertIn('mine',str(c.messages(self.s,'Hi','chat',8192)))

    def test_10_name_source(self):
        self.op('nickname',text='Lee')
        self.ask('What is my name?')
        h=self.s['history'][-1]
        self.assertEqual(retrieval.inspect(self.s,dict(op='sources',id=h['id']),c.now())[0]['reason'],'saved name')

    def test_10_retry(self):
        out=[]
        result=c.turn(self.s,Stub('a little red balloon '*8,'I like paintings.'),'Art?','chat',out.append,out.clear)
        self.assertEqual(result,'I like paintings.')
        self.assertEqual(out,[result])
        self.assertEqual(len(self.s['history']),1)
        self.assertNotIn('balloon',str(self.s))

    def test_10_loop_failure(self):
        loop='Nothing but the same thing. '*10
        with self.assertRaises(c.Problem):
            c.turn(self.s,Stub(loop,loop),'I prefer books.','chat',lambda x:None,lambda:None)
        self.assertFalse(self.s['history'] or self.s['notes'])

    def test_10_bad_backups(self):
        with tempfile.TemporaryDirectory() as root:
            for payload in [dict(callbacks=1),dict(last_project=None),dict(adapt=[]),dict(styles=dict(stress='invent')),
                            dict(proposal=dict(text='A goal',key='missing')),dict(links=[dict(a='a',b='a',rel='related')])]:
                path=Path(root)/'bad.json'
                c.save(dict(self.s,**payload),path)
                with self.assertRaises(c.Problem):c.load(path,strict=True)

    def test_10_duplicate_step(self):
        import initiative
        n=self.entry('Make a puzzle','goal')
        initiative.propose(self.s,Stub('I will draw a diagram.'),c.now())
        with self.assertRaises(c.Problem):self.op('accept_project',text=n['text'])
        self.assertFalse(n.get('steps'))
        self.assertTrue(self.s['proposal'])

    def test_10_shutdown_while_indexing(self):
        import threading
        start=threading.Event()
        wake=threading.Event()
        class FakeEncoder:
            def encode(self,text):
                start.set()
                wake.wait(2)
                return [float(1)]
        idx=retrieval.Index()
        idx.engine=FakeEncoder()
        idx.backlog['key']='a long message'
        idx.thread=threading.Thread(target=idx.worker)
        idx.thread.start()
        self.assertTrue(start.wait(1))
        idx.clear()
        wake.set()
        idx.shutdown()
        self.assertFalse(idx.thread.is_alive() or idx.cache or idx.backlog)

    def test_10_paused_model(self):
        self.ask('My favorite sport is tennis.')
        self.op('profile',profile=dict(self.s['profile'],learn=False))
        self.ask('Actually, my favorite sport is golf.')
        self.assertEqual(len(self.s['notes']),1)
        self.assertIn('tennis',self.s['notes'][0]['text'])

    def test_10_no_location(self):
        for text in ['We got lost on a drive. What do you suggest?', 'Can you see my live location?', 'Should we turn left here?', 'I missed my exit. Which way?']:
            self.assertIn('location',self.ask(text))
            self.assertTrue(self.s['history'][-1]['receipt'])
            self.assertFalse(hasattr(self.bot,'seen'))
        self.assertFalse(life.candidates(self.s))

    def test_10_no_false_navigation_guard(self):
        self.ask('I got lost in a book.')
        self.assertFalse(self.s['history'][-1]['receipt'])
        self.ask('Imagine we got lost on a drive.')
        self.assertFalse(self.s['history'][-1]['receipt'])
        self.ask('We got lost on a drive. What do you suggest?','scene')
        self.assertFalse(self.s['history'][-1]['receipt'])

    def test_10_listen_without_advice(self):
        m=c.messages(self.s,'I had a long day. No advice, please.','chat',8192)
        self.assertIn('No instructions',m[0]['content'])
        self.assertNotIn('No instructions',c.messages(self.s,'Choose a book.','chat',8192)[0]['content'])

    def test_10_avoid_assuming_loss(self):
        self.assertIn('Never assume a death',c.messages(self.s,'I really miss painting.','chat',8192)[0]['content'])
        self.assertNotIn('Never assume a death',c.messages(self.s,'I really miss painting.','scene',8192)[0]['content'])

    def test_10_aged_pairs(self):
        with patch.object(c,'now',return_value='2026-01-01T10:00:00-08:00'):
            self.bot=Stub('Synthetic advice about flights.','Carry on with the last question.')
            self.ask('I learned to play the clarinet yesterday.')
            self.ask('Next question please.')
        with patch.object(c,'now',return_value='2026-01-05T10:00:00-08:00'):
            ctx=str(c.messages(self.s,'How can I practice clarinet?','chat',8192))
            self.assertIn('learned to play the clarinet',ctx)
            self.assertIn('Carry on with the last question',ctx)
            self.assertNotIn('Synthetic advice',ctx)

    def test_10_followup(self):
        with patch.object(c,'now',return_value='2026-01-01T10:00:00-08:00'):
            self.bot=Stub('First answer here.','Second answer here.','Third answer here.')
            for line in ['Start','Go ahead','Okay']:self.ask(line)
        with patch.object(c,'now',return_value='2026-01-05T10:00:00-08:00'):
            ctx=str(c.messages(self.s,'Continue where we left off','chat',8192))
            self.assertIn('First answer here',ctx)
            self.assertIn('Third answer here',ctx)

    def test_10_no_time_limit_in_scene(self):
        with patch.object(c,'now',return_value='2026-01-01T10:00:00-08:00'):
            self.ask('A country named Torvia.','scene')
            self.ask('We travel by boat.','scene')
        with patch.object(c,'now',return_value='2026-01-05T10:00:00-08:00'):
            self.assertIn('Torvia',str(c.messages(self.s,'Hi','scene',8192)))
            self.assertNotIn('Torvia',str(c.messages(self.s,'Hi','chat',8192)))

    def test_10_echo(self):
        line='Tell me more about the small things.'
        self.bot=Stub(line)
        self.ask('A long day today.')
        out=[]
        answer=c.turn(self.s,Stub(line,'That sounds tough.'),'An even harder day.','chat',out.append,out.clear)
        self.assertEqual(answer,'That sounds tough.')
        self.assertEqual(out,[answer])

if __name__=='__main__' :unittest.main(verbosity=2)


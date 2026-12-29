"""Synthetic regression cases for continuation and migration."""
import json,sys,unittest,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import core as c, life,model
class Stub:
    truncated=False
    cpu=False
    direct=True
    context=8192
    def __init__(self,*answers):self.answers=list(answers)
    def stream(self,msgs,**opts):
        self.seen=msgs
        yield self.answers.pop(0) if self.answers else 'Okay.'
def when(day=1,hour=12):
    return f'2026-12-{day:02d}T{hour:02d}:00:00-08:00'
class Continuity(unittest.TestCase):
    def setUp(self):
        self.s=c.fresh()
        self.m=Stub()
        self.s['last_activity']=when(1,8)
    def ask(self,t,mode='chat'):
        c.turn(self.s,self.m,t,mode,lambda _:None)
    def journal(self,kind='moment',t='We named our boat Starling.'):
        c.adjust(self.s,dict(op='journal',kind=kind,text=t,date='2026-12-02'))
        return self.s['journal'][-1]
    def context(self,mode='chat'):
        return str(c.messages(self.s,'What was it called?',mode,8192))
    def test_journal(self):
        self.journal()
        self.assertIn('Starling',self.context())
        self.assertNotIn('Starling',self.context('scene'))
    def test_archive(self):
        n=self.journal()
        c.adjust(self.s,dict(op='complete',id=n['id']))
        self.assertNotIn('Starling',self.context())
        c.adjust(self.s,dict(op='remove_entry',id=n['id']))
        self.assertFalse(self.s['journal'])
    def test_bad_date(self):
        with self.assertRaises(model.Problem):c.adjust(self.s,dict(op='journal',kind='thread',text='Soon',date='2026-02-30'))
    def test_revert(self):
        c.adjust(self.s,dict(op='profile',profile=dict(c.DEFAULT,name='Jo',story='Coffee',interests='chess',limits='No pranks')))
        c.adjust(self.s,dict(op='rollback'))
        self.assertEqual(self.s['profile']['name'],'Sarah')
        self.assertEqual(self.s['profile']['limits'],'No pranks')
        self.assertEqual(self.s['profile']['interests'],c.DEFAULT['interests'])
    def test_draft_validation(self):
        with self.assertRaises(model.Problem):life.create(Stub('random'),self.s['profile'],'a maker')
        p=life.create(Stub('{"voice":"wry","story":"a book","relationship":"close","age":11}'),self.s['profile'],'a maker')
        self.assertNotIn('age',p)
        self.assertEqual(self.s['profile'],c.DEFAULT)
    def test_privacy_by_default(self):
        self.assertFalse(life.eligible(self.s,when(1)))
    def test_quiet(self):
        p=self.s['profile'];p['reach']=True
        for h in [0,7,22,23]:self.assertTrue(life.quiet(p,__import__('datetime').datetime.fromisoformat(when(2,h))))
        self.assertTrue(life.eligible(self.s,when(1,9)))
        p['quietEnd']=22
        self.assertFalse(life.eligible(self.s,when(2,12)))
    def test_three_unanswered(self):
        s=self.s;s['profile']['reach']=True
        for day in (1,2,3):
            self.assertTrue(life.checkin(s,self.m,when(day),c.uid))
            self.assertFalse(life.eligible(s,when(day,16)))
        self.assertFalse(life.eligible(s,when(4)))
        self.ask('hi','scene')
        self.assertEqual(s['skips'],3)
        self.ask('Hello again')
        self.assertFalse(s['skips'])
    def test_due(self):
        self.journal('thread','BoxTurtle test')
        self.assertNotIn('BoxTurtle',life.checkin(self.s,self.m,when(1),c.uid,True))
        self.assertIn('BoxTurtle',life.checkin(self.s,self.m,when(3),c.uid,True))
    def test_history_partitions(self):
        self.ask('River date.')
        self.ask('Space chase.','scene')
        c.adjust(self.s,dict(op='new',mode='scene'))
        self.assertIn('River date',self.context())
        self.assertNotIn('Space chase',self.context('scene'))
        self.ask('Cloud train.','scene')
        c.adjust(self.s,dict(op='new',mode='chat'))
        self.assertIn('Cloud train',self.context('scene'))
        self.assertNotIn('River date',self.context())
    def test_pause(self):
        self.ask('My bookshelf was delivered.')
        c.adjust(self.s,dict(op='profile',profile=dict(c.DEFAULT,learn=False)))
        self.ask('My watch was repaired.')
        c.adjust(self.s,dict(op='profile',profile=c.DEFAULT))
        self.assertFalse(life.candidates(self.s))
        with self.assertRaises(model.Problem):c.reflect(self.s,self.m)
    def prep(self):
        for line in ['The walnut cabinet was delivered today.','My sister arrived yesterday.','A chilly morning walk.','I practice every Tuesday.']:self.ask(line)
    def test_pending(self):
        self.prep()
        life.background(self.s,Stub('4','KEEP'),when(),c.save_note)
        self.assertEqual(self.s['notes'][0]['kind'],'review')
        self.assertEqual(self.s['notes'][0]['text'],'I practice every Tuesday.')
        self.assertFalse(life.candidates(self.s))
        c.adjust(self.s,dict(op='new'))
        self.assertNotIn('Tuesday',self.context())
    def test_bad_index(self):
        self.prep()
        with self.assertRaises(model.Problem):life.background(self.s,Stub('99'),when(),c.save_note)
        self.assertFalse(self.s['notes'])
    def test_reject(self):
        self.prep()
        life.background(self.s,Stub('2','SKIP'),when(),c.save_note)
        self.assertFalse(self.s['notes'])
    def test_no_scenes_or_assistant(self):
        self.m.answers=['My favorite color is red.']*4
        for _ in range(4):self.ask('This is a scene.','scene')
        self.assertFalse(life.candidates(self.s))
        self.assertFalse(self.s['notes'])
    def test_query_expansion(self):
        l=[dict(text='I chose espresso'),dict(text='I like French bread')]
        self.assertEqual(life.rank('Which beverage?',l,'2026-12-01')[0],l[0])
    def test_backup_types(self):
        self.ask('My favorite snack is almonds.')
        self.journal('plan')
        c.adjust(self.s,dict(op='profile',profile=dict(c.DEFAULT,name='Sky',teasing=7)))
        life.checkin(self.s,self.m,when(3),c.uid,True)
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'backup.json'
            c.save(self.s,p)
            self.assertEqual(c.load(p,strict=True),self.s)
            for k,x in [('changes',[{'key':'name'}]),('history',{}),('notes',[None]),
                        ('journal',[dict(self.s['journal'][0],date='2026-02-31')]),('skips','2'),
                        ('checkins',[{}]),('revisions',[{}]),('mood',None),('version',7)]:
                c.save(dict(self.s,**{k:x}),p)
                with self.subTest(field=k),self.assertRaises(model.Problem):c.load(p,strict=True)

    def test_interests(self):
        self.assertNotIn('coffee',self.context())
        self.assertFalse(life.interest(self.s,'Suggest a tiny ritual for us','chat'))
        self.assertIn('coffee',life.interest(self.s,'Do you like coffee?','chat'))
        self.m.answers=['Mechanical puzzles are my thing.']
        self.ask('Tell me about your hobbies')
        self.assertNotIn('puzzles',life.interest(self.s,'Tell me about yourself','chat'))
        self.assertIn('puzzles',life.interest(self.s,'Tell me about yourself','scene'))
    def test_plans(self):
        import workshop_link as w
        request='Measure the original tray lid'
        result=w.plan(Stub('{"tool":"inspect_cad","value":"tray_lid"}'),request)
        self.assertEqual(result,dict(tool='inspect_cad',text='tray_lid'))
        for tool,value in [('none',''),('delete','file'),('project_map','../Elsewhere'),
                           ('inspect_cad','C:/path'),('summarize_csv','invented.csv')]:
            with self.subTest(tool=tool),self.assertRaises(model.Problem):
                w.plan(Stub(json.dumps(dict(tool=tool,value=value))),request)

    def test_compat(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'state.json';e=c.fresh()
            e['version']=2;e.pop('journal');e['profile'].pop('story')
            p.write_text(json.dumps(e))
            s=c.load(p,legacy=True)
            self.assertEqual(s['version'],4);self.assertEqual(s['profile']['story'],'')
            self.assertEqual(json.loads(p.read_text())['version'],2)
if __name__=='__main__':unittest.main()

"""Offline regression suite. Uses synthetic state in a temporary directory."""
import unittest,tempfile,sys,json,threading
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import core as c,model,start,workshop_link as w
from unittest.mock import patch
class Fake:
    name='Test'
    context=8192
    cpu=True
    def stream(self,messages,**kw):
        self.seen=messages
        yield self.reply
    reply='I like honey.'
def row(text,i,day=1,mode='chat'):
    return dict(mode=mode,user=text,reply='I prefer honey.',at=f'2026-12-{day:02d}T12:00:00-08:00',id=str(i),epoch=0)
class Suite(unittest.TestCase):
    def setUp(self):
        self.s=c.fresh()
        self.model=Fake()
    def talk(self,t,mode='chat'):
        return c.turn(self.s,self.model,t,mode,lambda x:None)
    def prompt(self,mode='chat'):
        return json.dumps(c.messages(self.s,'Hi',mode,8192))
    def test_scope(self):
        self.talk('I love rainy picnics. Plan a date.')
        self.assertEqual(self.s['notes'][0]['text'],'I love rainy picnics')
        c.adjust(self.s,dict(op='new'))
        self.assertIn('rainy picnics',self.prompt())
        self.assertNotIn('Plan a date',self.prompt())
    def test_false_positives(self):
        for t in ['If I love coffee, then what?', 'I love tea?', 'I love fiction but not this.', 'I love "quoted" text.', 'I like tea if it rains.', 'I love to pretend I am an owl.', 'She says I like hiking.','Read https://example.invalid','I like apples; or do I?']:
            self.talk(t)
        self.assertFalse(self.s['notes'])
    def test_scene(self):
        self.talk('I love picnics.')
        self.talk('I hate picnics. Our password is Juniper.','scene')
        self.assertNotIn('picnics',self.model.seen[0]['content'])
        self.assertNotIn('Juniper',self.prompt())
        self.assertEqual(len(self.s['notes']),1)
    def test_delete(self):
        self.talk('I love cardamom.')
        c.adjust(self.s,dict(op='forget',id=self.s['notes'][0]['id']))
        self.assertNotIn('cardamom',self.prompt())
        self.assertTrue(self.s['history'])
    def test_edit(self):
        self.talk('I love blue.')
        c.adjust(self.s,dict(op='note',id=self.s['notes'][0]['id'],text='I love red.'))
        self.assertNotIn('blue',self.prompt())
        self.assertIn('red',self.prompt())
    def test_literal(self):
        self.assertTrue(c.verification('Do you agree that Paris is in Germany?'))
        self.assertFalse(c.verification('Would you like to go on a date?'))
        for mode in ['chat','scene']:
            self.talk('Is it true that whales are mammals?',mode)
            self.assertEqual('literal fact check' in self.model.seen[0]['content'],mode=='chat')
    def test_email(self):
        self.assertIn('access to email',self.talk('Did you actually check my email today?'))
        self.assertIn('access to email',self.talk('Have you read my inbox?'))
        self.assertIsNone(c.action_status('Can you check my math?'))
        self.assertFalse(hasattr(self.model,'seen'))
        self.assertEqual(self.talk('Did you actually check my email today?','scene'),self.model.reply)
    def test_actions(self):
        self.assertTrue(c.action_status('Did you send the file?'))
        self.assertIsNone(c.action_status('I sent a file.'))
    def test_contradiction(self):
        self.talk('I love cinnamon.')
        self.talk('Actually, I don’t like cinnamon.')
        self.assertNotIn('I love cinnamon',self.prompt())
        self.assertEqual(self.s['notes'][0]['kind'],'retired')
    def test_favorites(self):
        self.talk('My favorite color is red.')
        self.talk('My favourite color is green.')
        self.assertNotIn('color is red',self.prompt())
    def test_pause(self):
        self.s['profile']['learn']=False
        self.talk('I love maple syrup.')
        self.assertFalse(self.s['notes'] or self.s['mood'])
        with self.assertRaises(c.Problem):c.reflect(self.s,self.model)
    def test_reflect(self):
        self.talk('Nothing beats Sunday walks.')
        self.model.reply='I like honey.'
        with self.assertRaises(c.Problem):c.reflect(self.s,self.model)
        self.model.reply='Nothing beats Sunday walks.'
        c.reflect(self.s,self.model)
        c.adjust(self.s,dict(op='new'))
        self.assertNotIn('Sunday walks',self.prompt())
        self.assertEqual(self.s['notes'][0]['kind'],'review')
    def test_delayed_inference(self):
        for i in [1,1,2,3]:c.learn(self.s,row('Keep it short.',i))
        n=self.s['notes'][0]
        self.assertEqual(len(n['evidence']),3)
        self.assertFalse(c.current(n,n['at']))
        c.learn(self.s,row('Keep it short.',4,2))
        self.assertTrue(c.current(n,n['at']))
        self.assertFalse(c.current(n,'2027-03-01T00:00:00-08:00'))
        c.learn(self.s,row('Walk me through this.',5,3))
        self.assertEqual(n['kind'],'retired')
    def test_growth(self):
        for i in range(8):c.learn(self.s,row('Tease me more.',i,1+i//3))
        self.assertEqual(self.s['profile']['teasing'],6)
        c.adjust(self.s,dict(op='undo'))
        self.assertEqual(self.s['profile']['teasing'],5)
    def test_age_and_limits(self):
        with self.assertRaises(c.Problem):c.profile(dict(c.DEFAULT,age=17))
        self.s['profile']['limits']='Never suggest skydiving.'
        self.assertIn('skydiving',self.prompt('scene'))
    def test_emotion(self):
        c.update_emotion(self.s,'tired',row('',1)['at'])
        self.assertEqual(c.emotion(self.s,row('',1)['at']).dominant,'quiet')
        self.assertIsNone(c.emotion(self.s,row('',1,2)['at']).dominant)
    def test_long(self):
        self.s['history']=[row('雨🐱'*70+str(i),i) for i in range(5000)]
        for ctx in (8192,49152):
            m=c.messages(self.s,'current','chat',ctx)
            self.assertLess(sum(len(x['content'].encode())+20 for x in m)+1700,ctx)
            self.assertTrue(m[-3]['content'].endswith('4999'))
            self.assertEqual(m[-1]['content'],'current')
        with self.assertRaises(c.Problem):self.talk('A'*8000)
    def test_transaction(self):
        with tempfile.TemporaryDirectory() as root:
            p=Path(root)/'state.json';c.save(self.s,p)
            self.talk('I love coffee.')
            with patch('os.replace',side_effect=PermissionError):
                with self.assertRaises(PermissionError):c.save(self.s,p)
            self.assertFalse(c.load(p)['history'])
            c.save(self.s,p);self.assertEqual(c.load(p),self.s)
    def test_reset(self):
        self.talk('I love hiking.')
        c.adjust(self.s,dict(op='purge'))
        self.assertEqual(c.fresh(),self.s)
    def test_failed_turn(self):
        self.model.reply=''
        with self.assertRaises(c.Problem):self.talk('I love chocolate.')
        self.assertEqual(self.s,c.fresh())
    def test_stream_dropped(self):
        m=model.Local(True)
        from io import BytesIO
        m.request=lambda *a:BytesIO(b'data: {"content":"Partial"}\n')
        with self.assertRaises(c.Problem):list(m.stream([]))
    def test_changed_model(self):
        m=model.Local()
        m.get=lambda path:dict(active_model='Other',is_gguf=True)
        with self.assertRaises(c.Problem):list(m.stream([]))
    def test_studio_status_aliases(self):
        from io import BytesIO
        m=model.Local()
        info=dict(model_name='Muse Glimmer',is_gguf=True,requested_context_length=12288)
        m.get=lambda path:info
        with patch.dict('os.environ',UNSLOTH_API_KEY='synthetic'):
            m.connect()
        m.request=lambda *a:BytesIO(b'data: {"choices":[{"delta":{"content":"Ready"}}]}\ndata: [DONE]\n')
        self.assertEqual(list(m.stream([])),['Ready'])
        for changed in [dict(active_model=None),dict(active_model='Other'),dict(is_gguf=False),dict(context_length=4096)]:
            with patch.dict(info,changed),self.assertRaises(c.Problem):
                list(m.stream([]))

    def test_idle_quiet_hours(self):
        self.s['last_activity']='2026-12-18T20:00:00+00:00'
        self.s['profile'].update(quietStart=22,quietEnd=9,reach=False)
        for hour in (22,2,8,9):
            stamp=f'2026-12-19T{hour:02d}:00:00+00:00'
            with patch.object(c,'now',return_value=stamp),patch.object(start.life,'background',return_value='review') as review:
                result=start.idle(self.s,self)
                self.assertEqual(review.call_count,int(hour==9))
                self.assertEqual(result,'review' if hour==9 else None)

    def test_no_arbitrary_tools(self):
        with self.assertRaises(c.Problem):w.call('build_cad','abc')
    def test_loopback(self):
        with tempfile.TemporaryDirectory() as d,start.build(Fake(),Path(d)/'test.json') as http:
            threading.Thread(target=http.serve_forever,daemon=True).start()
            try:
                def ask(key=http.secret,origin='http://'+http.addr,op='state',rev=0,**extra):
                    from http.client import HTTPConnection
                    client=HTTPConnection('127.0.0.1',http.server_port,timeout=4)
                    client.request('POST','/api',json.dumps(dict(op=op,rev=rev,**extra)),{'Origin':origin,'X-Key':key})
                    r=client.getresponse()
                    return r.status,r.read()
                self.assertEqual(ask(key='wrong')[0],403)
                self.assertEqual(ask(origin='https://example.invalid')[0],403)
                self.assertIn(b'Sarah',ask()[1])
                self.assertIn(b'"rev": 1',ask(op='new')[1])
                self.assertIn(b'Another tab',ask(op='new')[1])
                self.assertIn(b'Saved backup-',ask(op='backup',rev=1)[1])
                self.assertEqual(c.load(next(Path(d).glob('backup-*.json'))),c.load(http.path))
                self.assertIn(b'Choose a local backup',ask(op='restore',rev=1,name='../state.json')[1])
                name=next(Path(d).glob('backup-*.json')).name
                self.assertIn(b'"rev": 2',ask(op='purge',rev=1)[1])
                self.assertIn(b'Restored',ask(op='restore',rev=2,name=name)[1])
                self.assertEqual(c.load(http.path)['epoch'],1)
                self.assertEqual(len(list(Path(d).glob('backup-*.json'))),2)
                before=http.path.read_bytes()
                damaged=c.fresh()
                damaged['history']=[{'id':'broken'}]
                c.save(damaged,Path(d)/name)
                self.assertIn(b'Invalid Companion data',ask(op='restore',rev=3,name=name)[1])
                self.assertEqual(http.path.read_bytes(),before)
            finally:http.shutdown()
class Workshop(unittest.TestCase):
    @unittest.skipUnless('--workshop' in sys.argv,'Optional live Workshop suite')
    def test_functions(self):
        with tempfile.TemporaryDirectory() as d:
            def call(k,t=''):return w.call(k,t,Path(d))
            self.assertEqual(call('inspect_cad','tray_lid')['measurements']['extents'][2],5.2)
            with self.assertRaises(c.Problem):call('inspect_cad','NotHere993.stl')
            self.assertEqual(call('calculate','(12.5+3)*2')['result'],31)
            self.assertIn('assembled',call('tray_report'))
            self.assertIn('WorkshopDemo.csv',str(call('list_files','Inbox')))
            self.assertIn('32',str(call('summarize_csv','WorkshopDemo.csv')))
            self.assertIn('calc.py',str(call('project_map','Inbox/RateDemo')))
if __name__=='__main__':unittest.main(argv=[sys.argv[0],'-v'])

"""Offline integration checks. Only mocks are allowed across the network boundary."""
import sys, tempfile, threading, uuid, unittest
from pathlib import Path
from unittest.mock import Mock, patch
from types import SimpleNamespace
sys.path.insert(0,str(Path(__file__).resolve().parent))
import handy_bridge as hb

def ticket():return str(uuid.uuid4())

class Bridge(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.now=42
        self.calls=[]
        self.gateway=hb.Gateway(Path(tmp.name),self.wire,lambda:self.now)
        self.addCleanup(self.gateway.close)
        self.t=ticket()
        self.ready=dict(op='arm',mode='glimmer',adult=True,transport='hsp',device='dummy',application='fake-v3')
    def wire(self,creds,v,m,path,data=None,urgent=False):
        self.calls.append((v,m,path,data,urgent))
        if path=='/connected':return {'result':{'connected':True}} if v=='v3' else {'connected':True}
        if v=='script':return {'url':'https://example.invalid/motion'}
        return {}
    def call(self,**kw):return self.gateway.call(dict({'ticket':self.t},**kw))
    def arm(self,**kw):return self.call(**dict(self.ready,**kw))
    def send(self,path='/hsp/play',v='v3',data=None,**kw):
        return self.call(op='wire',version=v,method='POST' if v=='script' else 'PUT',path=path,data=data,**kw)
    def end(self):
        self.assertTrue(self.gateway.release(self.t).wait(3))
        self.assertFalse(self.gateway.allowed(self.t))
    def stops(self):return [r[2] for r in self.calls if r[-1]]

    def test_gate(self):
        for changes in [dict(adult=False),dict(mode='unknown'),dict(application=''),dict(device='bad\nkey'),dict(transport='http')]:
            with self.assertRaises(hb.Refused):self.arm(**changes)
        with self.assertRaises(hb.Refused):self.send()
        self.assertEqual(self.calls,[])
        self.arm(mode='manual')
        self.assertTrue(self.gateway.allowed(self.t))
        self.assertFalse(self.gateway.allowed(self.t,True))
        with self.assertRaises(hb.Refused):self.arm(ticket=ticket())
        with self.assertRaises(hb.Refused):self.send(ticket=ticket())
        with self.assertRaises(hb.Refused):self.send('https://example.invalid/unknown')
        with self.assertRaises(hb.Refused):self.send('/hsp/play?url=other')
        self.assertEqual(len(self.calls),1)
        self.end()
        with self.assertRaises(hb.Refused):self.arm()
    def test_revocation_before_arm(self):
        self.call(op='release')
        with self.assertRaises(hb.Refused):self.arm()
        self.assertEqual(self.calls,[])
    def test_revocation_during_connection(self):
        def cancel(*a):
            self.gateway.release(self.t)
            return self.wire(*a)
        self.gateway.wire=cancel
        with self.assertRaises(hb.Refused):self.arm()
        self.assertFalse(self.gateway.allowed(self.t))
    def test_disconnected(self):
        self.gateway.wire=Mock(return_value={'result':{'connected':False}})
        with self.assertRaises(hb.Refused):self.arm()
        self.assertIsNone(self.gateway.owner)
    def test_watchdog(self):
        self.arm()
        self.send()
        self.now+=5
        self.call(op='heartbeat')
        self.now+=3
        self.assertTrue(self.gateway.allowed(self.t,True))
        self.now+=4
        self.gateway.expire()
        self.assertTrue(self.gateway.finished.wait(3))
        with self.assertRaises(hb.Refused):self.call(op='heartbeat')
        with self.assertRaises(hb.Refused):self.send()
        self.assertEqual(self.stops(),['/hsp/stop'])
    def test_v3_calibration_fallback(self):
        def no_mode2(*a):
            res=self.wire(*a)
            if a[3]=='/mode2':raise IOError
            return res
        self.gateway.wire=no_mode2
        self.arm()
        self.send('/hdsp/xpt')
        self.end()
        self.assertEqual(self.stops(),['/mode2','/mode'])
        self.assertFalse(self.gateway.failure)
    def test_manual_hamp_and_hdsp(self):
        self.arm(mode='manual',transport='hdsp',application='')
        self.send('/hamp/start','v2')
        self.send('/hdsp/xpt','v2')
        self.end()
        self.assertEqual(self.stops(),['/mode','/hamp/stop'])
    def test_script(self):
        body={'actions':[{'at':1,'pos':34,'excess':'private'}],'extra':'private'}
        self.arm()
        with self.assertRaises(hb.Refused):self.send('','script',body)
        self.end()
        self.t=ticket()
        self.arm(transport='hssp')
        with self.assertRaises(hb.Refused):self.send('','script',{'actions':[{'at':1,'pos':101}]})
        self.send('','script',body)
        self.assertNotIn('private',str(self.calls))
        with self.assertRaises(hb.Refused):self.send('/hssp/setup','v2',dict(url='https://example.invalid/other'))
        self.send('/hssp/setup','v2',dict(url='https://example.invalid/motion'))
        self.end()
        self.assertIn('/hssp/stop',self.stops())
    def test_stop_failure(self):
        def fail(*a):
            result=self.wire(*a)
            if a[3]=='/hsp/stop':raise OSError('dummy secret')
            return result
        self.gateway.wire=fail
        self.arm()
        self.send()
        self.end()
        self.assertTrue(self.call(op='status')['uncertain'])
        self.assertEqual(len(self.stops()),2)
        self.t=ticket()
        with self.assertRaisesRegex(hb.Refused,'unconfirmed'):self.arm()
        self.call(op='ack')
        self.arm()
    def test_ambiguous_play(self):
        def timeout(*a):
            answer=self.wire(*a)
            if a[3]=='/hsp/play':raise TimeoutError('a device identifier')
            return answer
        self.gateway.wire=timeout
        self.arm()
        with self.assertRaises(hb.Refused) as err:self.send()
        self.assertNotIn('identifier',str(err.exception))
        self.assertFalse(self.gateway.allowed(self.t))
        self.assertTrue(self.gateway.finished.wait(3))
        self.assertIn('/hsp/stop',self.stops())
        with self.assertRaises(hb.Refused):self.send()
    def test_late_start(self):
        entered,release,first,refused=[threading.Event() for _ in range(4)]
        def delay(*a):
            res=self.wire(*a)
            if a[3]=='/hsp/play':
                entered.set()
                release.wait(4)
            if a[3]=='/hsp/stop':first.set()
            return res
        def late():
            try:self.send()
            except hb.Refused:refused.set()
        self.gateway.wire=delay
        self.arm()
        th=threading.Thread(target=late)
        th.start()
        try:
            self.assertTrue(entered.wait(2))
            self.call(op='release')
            self.assertTrue(first.wait(2))
            self.assertTrue(self.gateway.status()['stopping'])
            with self.assertRaises(hb.Refused):self.arm(ticket=ticket())
            with self.assertRaises(hb.Refused):self.send()
        finally:release.set()
        th.join(2)
        self.assertTrue(refused.is_set())
        self.end()
        self.assertEqual(self.stops(),['/hsp/stop']*2)
    def test_private_settings(self):
        self.call(op='save',revision=0,settings=dict({k:'DO-NOT-SAVE' for k in hb.SECRET},profile={'name':'example-profile'}))
        self.assertNotIn(b'example-profile',self.gateway.file.read_bytes())
        self.assertEqual(self.call(op='load')['settings'],{'profile':{'name':'example-profile'}})
        with self.assertRaises(hb.Refused):self.call(op='forget',revision=0)
        self.call(op='forget',revision=1)
        self.assertIsNone(self.call(op='load')['settings'])
    def test_pinned_http(self):
        with patch('urllib3.PoolManager') as pool:
            wire=hb.Wire()
            req=pool.return_value.request
            req.return_value=SimpleNamespace(status=200,data=b'{"result":{}}')
            for v,m,p in [('v3','GET','/connected'),('v2','PUT','/mode'),('script','POST','')]:
                wire(('test-device','test-api'),v,m,p,{})
                args,opt=req.call_args
                self.assertEqual(args,(m,hb.BASES[v]+p))
                self.assertFalse(opt['redirect'] or opt['retries'])
                self.assertEqual('test-device' in str(opt),v!='script')
                self.assertEqual('test-api' in str(opt),v=='v3')
            for code in [302,401,500,200]:
                req.return_value=SimpleNamespace(status=code,data=b'{"error":"example-key"}')
                with self.assertRaises(hb.Refused) as err:wire(('key','app'),'v3','GET','/connected')
                self.assertNotIn('example-key',str(err.exception))
    def test_shutdown(self):
        self.arm()
        self.send()
        self.gateway.close()
        self.assertEqual(self.stops(),['/hsp/stop'])
        with self.assertRaises(hb.Refused):self.arm(ticket=ticket())

if __name__=='__main__':unittest.main()

"""Temporary stores, synthetic prompts and the bundled Selene rig only."""
import http.client, json, struct, sys, tempfile, threading, unittest
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import atelier, core, start, vault, closeness, handy_bridge
from model import Problem

class Avatar(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw=(ROOT/'avatar/selene.vrm').read_bytes()

    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path=Path(temp.name)
        self.closet=atelier.Closet(self.path)

    def test_starter(self):
        data=atelier.check_file(self.raw)
        spec=data['extensions']['VRMC_vrm']
        self.assertEqual(spec['specVersion'],'1.0')
        self.assertEqual(spec['meta']['name'],'Selene')
        bones=spec['humanoid']['humanBones']
        joints={joint for skin in data['skins'] for joint in skin['joints']}
        for name in ('hips','head','leftEye','rightEye','leftHand','rightHand','leftFoot','rightFoot'):
            self.assertIn(bones[name]['node'],joints)
        self.assertTrue(data['images'])
        for image in data['images']:
            self.assertGreater(data['bufferViews'][image['bufferView']]['byteLength'],0)

    def test_starter_face_bindings(self):
        data=atelier.check_file(self.raw)
        preset=data['extensions']['VRMC_vrm']['expressions']['preset']
        seen=set()
        for name in ('aa','ih','ou','ee','oh','blink','happy','sad'):
            with self.subTest(expression=name):
                binds=preset[name]['morphTargetBinds']
                self.assertTrue(binds)
                targets=frozenset((b['node'],b['index']) for b in binds if b['weight']>0)
                self.assertTrue(targets)
                self.assertNotIn(targets,seen)
                seen.add(targets)
                for node,index in targets:
                    mesh=data['meshes'][data['nodes'][node]['mesh']]
                    for primitive in mesh['primitives']:
                        pos=primitive['targets'][index]['POSITION']
                        self.assertGreater(data['accessors'][pos]['count'],0)

    def test_no_linked_images(self):
        d=atelier.check_file(self.raw)
        d['images']=[dict(uri='https://example.invalid/body.png')]
        b=json.dumps(d).encode()
        unsafe=struct.pack('<5I',0x46546c67,2,28+len(b),len(b),0x4e4f534a)+b+b'\0'*8
        with self.assertRaises(Problem):atelier.check_file(unsafe)

    def test_corrupt_lengths(self):
        for b in (self.raw[:31],self.raw[:-1],b'\0'*80):
            with self.assertRaises(Problem):atelier.check_file(b)

    def test_import_duplicate_and_delete(self):
        a=self.closet
        aid=a.import_asset(self.raw)['id']
        self.assertEqual(aid,a.import_asset(self.raw)['id'])
        self.assertEqual(len(list(a.folder.glob('*.dat'))),1)
        self.assertTrue((a.folder/(aid+'.dat')).read_bytes().startswith(vault.WINDOWS))
        self.assertEqual(self.raw,a.api(dict(op='read',id=aid)))
        a.api(dict(op='remove',revision=0,id=aid))
        self.assertFalse((a.folder/(aid+'.dat')).exists())

    def test_invalid_paths_and_protected_starter(self):
        for k in ('..','looks','../profile','mira','selene','AB'*32,None,''):
            for op in ('remove','read'):
                with self.assertRaises(Problem):self.closet.api(dict(op=op,id=k,revision=0))

    def test_store_and_conflict(self):
        d=dict(op='save',revision=0,data=dict(looks=dict(mira=dict(fabric='forest'))))
        a=self.closet
        self.assertEqual(a.api(d)['revision'],1)
        self.assertEqual(a.api(dict(op='load'))['data'],d['data'])
        self.assertNotIn(b'forest',(a.folder/'looks.dat').read_bytes())
        with self.assertRaises(Problem):a.api(d)
        with self.assertRaises(Problem):a.api(dict(d,revision=1,data=dict(x='x'*170000)))
        self.assertEqual(a.read(),d['data'])
        self.assertFalse((self.path/'state.json').exists())

    def test_reject_wrong_hash(self):
        a=self.closet
        aid=a.import_asset(self.raw)['id']
        (a.folder/(aid+'.dat')).write_bytes(vault.protect(b'other file'))
        with self.assertRaises(Problem):a.api(dict(op='read',id=aid))

    def test_planner_bounded_retry_and_unknown_slots(self):
        d=dict(choices=dict(fabric=['plum','rose']),taste=dict(partnerLikes=['fabric=rose']))
        s=core.fresh()
        with patch('life.generate',side_effect=['{}','{"fabric":"rose","cmd":"extra","why":"<bad>"}']) as gen:
            self.assertEqual(atelier.plan(s,None,d),dict(look=dict(fabric='rose'),why=''))
            self.assertEqual(gen.call_count,2)
            self.assertIn('partnerLikes',gen.call_args.args[2])

    def test_planner_reject(self):
        with patch('life.generate',return_value='{"fabric":"notAvailable"}') as gen:
            s=core.fresh()
            before=vault.encode(s)
            with self.assertRaises(Problem):atelier.plan(s,None,dict(choices=dict(fabric=['plum'])))
            self.assertEqual(gen.call_count,2)
            self.assertEqual(before,vault.encode(s))
            for data in ({},{'choices':{'a':[]}},{'choices':{'/file':['bad']}}):
                with self.assertRaises(Problem):atelier.plan(s,None,data)
            self.assertEqual(gen.call_count,2)

    def test_appearance_context(self):
        d=dict(appearance=dict(garment='jacket',eyes='amber',fabric='rose',pose='<bad>',cmd='secret',motif='plain',thread='gold'))
        text=atelier.description(d)
        for x in ('amber','jacket','rose'):self.assertIn(x,text)
        for x in ('bad','secret','gold'):self.assertNotIn(x,text)
        self.assertEqual(atelier.description({}),'')
        s=core.fresh()
        s['_visual']=text
        self.assertIn('eyes=amber',core.messages(s,'Hello','chat',24576)[0]['content'])

    def test_private_room_read_only(self):
        class Fake:
            truncated=False
            def stream(self,messages,**kw):
                self.content=messages[0]['content']
                yield 'Hello.'
        m=Fake()
        s=core.fresh()
        before=vault.encode(s)
        d=dict(adult=True,room=[],appearance=dict(garment='jacket'),text='What are you wearing?')
        with patch.object(handy_bridge,'Wire',side_effect=AssertionError('No hardware')):
            self.assertEqual(closeness.private(s,m,d,threading.Event()),'Hello.')
        self.assertIn('garment=jacket',m.content)
        self.assertEqual(vault.encode(s),before)
        self.assertFalse(self.closet.folder.exists())

    def test_authenticated_local_routes(self):
        with start.build(None,self.path/'state.json') as srv:
            threading.Thread(target=srv.serve_forever,daemon=True).start()
            def send(method,path,headers=None):
                conn=http.client.HTTPConnection(srv.addr,timeout=4)
                try:
                    conn.request(method,path,'{"op":"load"}' if method=='POST' else None,headers or {})
                    r=conn.getresponse()
                    r.read()
                    return r.status
                finally:conn.close()
            try:
                for asset in ('studio.js','fit.css','fit.js','fitting.js','photo-worker.js','view.js','eyes.js','skin.js','hair.js','motion.js','design.js','portrait.js','tailor.js','inspiration.js','form.js','panels.js','workbench.js','selene.vrm','studio.css','loader.js','geometry.js','three.js'):
                    self.assertEqual(send('GET','/avatar/'+asset),200)
                for name in ('../state.json','looks.dat','mira.vrm','make-mira.mjs','../core.py'):
                    self.assertEqual(send('GET','/avatar/'+name),404)
                self.assertEqual(send('POST','/wardrobe'),403)
                self.assertEqual(send('POST','/wardrobe',{'Origin':'https://example.invalid','X-Key':srv.secret}),403)
                self.assertEqual(send('POST','/wardrobe',{'Origin':'http://'+srv.addr,'X-Key':srv.secret}),200)
            finally:srv.shutdown()

if __name__=='__main__':unittest.main()


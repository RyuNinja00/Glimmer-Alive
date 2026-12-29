"""Style planner regression tests. No Studio, real profile, GPU or device."""
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parent))
import atelier, core, retrieval
from model import Problem


class Style(unittest.TestCase):
    def setUp(self):
        self.state=core.fresh()
        self.state['semantic']=False
        self.data=dict(partial=True,drawing=True,useNotes=True,
            prior=dict(garment='sweater',contour='0000',motif='plain',stitches='183c7effff7e3c18'),
            choices=dict(garment=['sweater','lingerie'],contour=['0000'],
                         motif=['plain','custom'],stitches=['183c7effff7e3c18']))

    def note(self,text,mode='chat'):
        core.learn(self.state,dict(id=core.uid(),mode=mode,at=core.now(),user=text))

    def plan(self,reply,**kwargs):
        before=json.dumps(self.state)
        with patch('life.generate',return_value=json.dumps(reply)) as gen:
            result=atelier.plan(self.state,None,dict(self.data,**kwargs))
            self.prompt=json.loads(gen.call_args.args[2])
        self.assertEqual(before,json.dumps(self.state))
        return result

    def test_only_active_explicit_notes(self):
        self.note('I love forest green dresses.')
        self.note('I prefer satin lingerie.','scene')
        self.note('I like green apples.')
        self.state['roomPrefs']=dict(style='I love pink lace',limits='private marker')
        core.adjust(self.state,dict(op='new'))
        result=self.plan(dict(garment='lingerie'))
        self.assertEqual(result['preferences'],['like forest green dresses'])
        self.assertNotIn('pink',str(self.prompt))
        self.assertNotIn('apples',str(self.prompt))
        self.assertNotIn('satin',str(self.prompt))
        self.plan(dict(garment='lingerie'),useNotes=False)
        self.assertEqual(self.prompt['activePartnerPreferences'],[])

    def test_forget_pause_hide_expire(self):
        self.note('I prefer black lace lingerie.')
        n=self.state['notes'][0]
        for field,value in [('quiet',True),('feeling','private'),('kind','review'),
                            ('kind','retired'),('until','2000-01-01T00:00:00+00:00')]:
            with patch.dict(n,{field:value}):
                self.assertFalse(atelier.preferences(self.state))
        for obj,key in [(self.state,'adapt'),(self.state['profile'],'learn')]:
            with patch.dict(obj,{key:False}):
                self.assertFalse(atelier.preferences(self.state))
        core.adjust(self.state,dict(op='forget',id=n['id']))
        self.assertFalse(atelier.preferences(self.state))

    def test_correction_and_pinned_conflict(self):
        self.note('I love satin lingerie.')
        self.note('I no longer like satin lingerie.')
        self.assertEqual(atelier.preferences(self.state),['avoid satin lingerie'])
        core.adjust(self.state,dict(op='note',id=self.state['notes'][-1]['id'],text='My favorite color is blue.'))
        self.note('My favorite color is black.')
        self.assertEqual(atelier.preferences(self.state),['like blue'])
        core.adjust(self.state,dict(op='feeling',key=retrieval.ref(self.state['notes'][-2]),value='private'))
        self.assertFalse(atelier.preferences(self.state))

    def test_bounded_drawing_and_sparse_identity(self):
        response=dict(contour='8327',stitches='1028448282442810',motif='custom',garment='lingerie')
        result=self.plan(dict(response,eyes='violet',code='<script>',why='My own pattern.'))
        self.assertEqual(result['look'],response)
        self.assertEqual(result['why'],'My own pattern.')
        self.assertEqual(self.plan(dict(contour='7240'))['look'],dict(contour='7240'))
        self.assertEqual(set(self.prompt['drawingFormats']),{'contour','stitches'})

    def test_reject_malformed_drawings(self):
        for k,v in [('stitches','<script>'),('stitches','0123456789abcdef0'),('contour',[1,2,3,4]),
                    ('contour','١٢٣٤'),('contour','9843\n'),('contour','99999'),('garment','suit')]:
            with self.assertRaises(Problem):
                self.plan({k:v})
        with self.assertRaises(Problem):
            self.plan(dict(contour='2914'),drawing=False)

    def test_large_catalog_and_keep(self):
        data={f'field{i}':['first','second'] for i in range(65)}
        result=self.plan(dict(field2='second'),choices=data,prior={k:'first' for k in data})
        self.assertEqual(result['look'],{'field2':'second'})
        keep=self.plan(dict(keep=True,revisit=8),evolve=True)
        self.assertTrue(keep['keep'])
        self.assertEqual(keep['revisit'],8)
        self.assertEqual(self.plan(dict(keep=True,revisit=-1),evolve=True)['revisit'],6)
        self.data['choices']['garment']=['lingerie']
        with self.assertRaises(Problem):
            self.plan(dict(keep=True),evolve=True)
        with self.assertRaises(Problem):
            self.plan(dict(motif='custom'))

    def test_restricted_appearance_context(self):
        body=atelier.description(dict(appearance=dict(garment='lingerie',fabric='swatch_127786',
            finish='satin',nose='larger',contour='7788',stitches='secret',eyes='original')))
        for term in ['lingerie','#127786','satin','nose=larger']:
            self.assertIn(term,body)
        for term in ['secret','7788','original']:
            self.assertNotIn(term,body)


if __name__=='__main__':
    unittest.main()

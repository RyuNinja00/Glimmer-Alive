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

    def test_explanation_matches_applied_eyes(self):
        self.data['prior']['eyes']='amber'
        claim='I kept the forest fabric and gave you violet eyes to try tonight.'
        for extra in ({},dict(eyes='violet')):
            result=self.plan(dict(garment='lingerie',why=claim,**extra))
            self.assertEqual(result['look'],dict(garment='lingerie'))
            self.assertEqual(result['why'],'Eye color remains amber.')
        self.assertEqual(self.plan(dict(keep=True,why=claim),evolve=True)['why'],'Eye color remains amber.')
        reason='Violet trim goes with my amber eyes.'
        self.assertEqual(self.plan(dict(garment='sweater',why=reason))['why'],reason)
        self.data['choices']['eyes']=['amber','violet']
        self.assertEqual(self.plan(dict(eyes='violet',why=claim))['why'],claim)
        self.assertEqual(self.plan(dict(eyes='violet',why='My eyes are amber.'))['why'],'Eye color is violet.')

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

    def drafting(self):
        self.data.update(choices=dict(panels=['[]'],waist=['original','fitted']),surfaces=['body','arms'],
                         prior=dict(panels='[]',waist='original'),originate=True)
        return [['body','fabric',8,[[0,4,1],[50,13,1],[100,7,1],[100,73,15],[48,50,6],[0,73,15]]],
                ['arms','#37a691',0,[[0,2,0],[100,2,0],[100,30,4],[0,50,9]]]]

    def test_drawing_without_presets(self):
        panels=self.drafting()
        result=self.plan(dict(panels=panels,waist='fitted',why='An asymmetric hem.'))
        self.assertEqual(json.loads(result['look']['panels']),panels)
        self.assertEqual(self.prompt['required'],['panels'])
        self.assertNotIn('garment',self.prompt['choices'])
        self.assertEqual(self.prompt['patternSurfaces'],['body','arms'])
        self.assertEqual(result['look']['waist'],'fitted')
        self.data['prior']['panels']=result['look']['panels']
        with self.assertRaises(Problem):self.plan(dict(panels=panels))
        second=self.plan(dict(panels=panels[:1]))
        self.assertNotEqual(second['look'],result['look'])
        self.assertNotIn('existingPattern',self.prompt)

    def test_new_design_requires_a_different_outline(self):
        panels=self.drafting()
        self.data['prior']['panels']=atelier.pattern(panels,atelier.SURFACES)
        # Color, pleat count, layer order, winding and the starting corner
        # alone cannot turn the fitted outlines into a new drawing.
        copy=[[place,'#001122',1,list(reversed(pts[1:]+pts[:1]))]
              for place,_,_,pts in reversed(panels)]
        with self.assertRaises(Problem):self.plan(dict(panels=copy))
        self.assertEqual(json.loads(self.plan(dict(panels=copy),originate=False)['look']['panels']),copy)
        # Splitting a straight edge changes the corner count, not the outline.
        panels[1][3].insert(1,[40,2,5])
        with self.assertRaises(Problem):self.plan(dict(panels=panels))
        copy[0][3][2]=[90,29,3]
        self.assertEqual(json.loads(self.plan(dict(panels=copy))['look']['panels']),copy)

    def test_unavailable_and_empty_patterns(self):
        panels=self.drafting()
        for data in [dict(drawing=False),dict(surfaces=[]),dict(surfaces=['body']),dict(surfaces=['bad']),
                     dict(choices={'waist':['original','fitted']}),dict(partial=False)]:
            with self.assertRaises(Problem):self.plan(dict(panels=panels),**data)
        for reply in [dict(keep=True,revisit=6),{},dict(panels=[]),dict(waist='fitted')]:
            with self.assertRaises(Problem):self.plan(reply,evolve=True)
        self.assertEqual(self.plan(dict(waist='fitted'),originate=False)['look'],dict(waist='fitted'))
        self.assertTrue(self.plan(dict(keep=True,revisit=9),evolve=True,originate=False)['keep'])

    def test_impossible_or_oversize_panels(self):
        a,b=self.drafting()
        points=a[3]
        for value in [['body','red',3,points],['body','thread',True,points],['arms','fabric',21,points],
                      ['arms','fabric',0,points+[points[0]]],['body','fabric',2,points[:2]],
                      ['body','#abc001',2,[[0,0,1],[100,100,1],[80,0,1],[0,80,0]]],
                      ['body','#abc001',2,[[0,0,1],[15,0,1],[9,0,0],[9,50,2]]],
                      ['body','thread',0,points+[[50,70,37]]],['body','fabric',2,points+[[101,70,7]]]]:
            with self.assertRaises(ValueError):atelier.pattern([value],['body','arms'])
        for bad in ['x'*4096,[b]*13,[a[:3]+[points*4]],42,False]:
            with self.assertRaises(ValueError):atelier.pattern(bad,['body','arms'])

    def test_retry_keeps_exact_pattern_data(self):
        panels=self.drafting()
        with patch('life.generate',side_effect=['{"panels":false}',json.dumps(dict(panels=panels))]) as model:
            reply=atelier.plan(self.state,None,self.data)
        self.assertEqual(model.call_count,2)
        self.assertEqual(json.loads(reply['look']['panels']),panels)
        look=atelier.description(dict(appearance=dict(panels=reply['look']['panels'],construction='2 original panels',drape='body arms')))
        self.assertIn('2 original panels',look)
        self.assertNotIn('37a691',look)
        self.assertNotIn('[',look)

    def test_incomplete_drawing_restarts_with_smaller_scope(self):
        panels=self.drafting()
        class Local:
            direct=True
            calls=0
            def stream(self,messages,**options):
                self.calls+=1
                self.truncated=self.calls==1
                if not self.truncated:
                    self.retry=messages[0]['content']
                yield '{"panels":[[' if self.truncated else json.dumps(dict(panels=panels))
        model=Local()
        result=atelier.plan(self.state,model,self.data)
        self.assertEqual(model.calls,2)
        self.assertIn('shorter',model.retry)
        self.assertEqual(json.loads(result['look']['panels']),panels)

    def test_full_closet_drawing_budget(self):
        # Reproduce a collection of large favorites and history entries without
        # increasing the accepted size of arbitrary application settings.
        pts=[[i*10,i%2+10,3] for i in range(11)]+[[100,80,4],[0,80,4]]
        raw=atelier.pattern([['body','#AA1177',8,pts]]*8,atelier.SURFACES)
        entry=dict(look=dict(panels=raw),why='A'*200)
        data=dict(favorites=[entry]*36,history=[entry]*24,looks={str(i):entry['look'] for i in range(25)})
        data['other']='a'*80000
        self.assertGreater(len(json.dumps(data)),160000)
        self.assertEqual(json.loads(atelier.closet_payload(data)),data)
        data['other']='a'*170000
        with self.assertRaises(Problem):atelier.closet_payload(data)

    def test_restricted_appearance_context(self):
        body=atelier.description(dict(appearance=dict(garment='lingerie',fabric='swatch_127786',
            finish='satin',nose='larger',contour='7788',stitches='secret',eyes='original')))
        for term in ['lingerie','#127786','satin','nose=larger']:
            self.assertIn(term,body)
        for term in ['secret','7788','original']:
            self.assertNotIn(term,body)


if __name__=='__main__':
    unittest.main()

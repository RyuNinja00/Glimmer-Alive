"""Synthetic, isolated checks for mixed tone, planning and feedback."""
import sys,tempfile,unittest
from datetime import datetime,timedelta
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parent))
import core as c, growth, psychology, continuity, retrieval
from test_life import Stub,when

class ResponseTests(unittest.TestCase):
    def setUp(self):
        self.s=c.fresh()
        self.bot=Stub()

    def ask(self,text,day=1,mode='chat'):
        with patch.object(c,'now',return_value=when(day)):
            c.turn(self.s,self.bot,text,mode,lambda _:None)
        return self.s['history'][-1]

    def op(self,op,**data):
        c.adjust(self.s,dict(op=op,**data))

    def learn(self):
        for day in (1,1,2):self.ask('I am exhausted. Just listen.',day)

    def test_mixed_tone_and_recovery(self):
        self.ask("I'm proud but exhausted.")
        self.assertEqual(set(psychology.blend(self.s,when())),{'delighted','quiet'})
        self.assertIn('achievement and the strain',str(self.bot.seen))
        self.assertGreater(c.emotion(self.s,when(1,16)).emotions['quiet'],c.emotion(self.s,when(1,16)).emotions['delighted'])
        self.assertFalse(psychology.blend(self.s,when(3)))
        self.ask('I am relieved.')
        self.assertEqual(c.emotion(self.s,when()).dominant,'relieved')

    def test_character_and_repair(self):
        self.ask('I love you.')
        first=c.emotion(self.s,when()).emotions['tender']
        self.s['profile']['warmth']=1
        self.op('reset_tone')
        self.ask('I love you.')
        self.assertLess(c.emotion(self.s,when()).emotions['tender'],first)
        self.ask('You misunderstood me.')
        self.assertIn('Repair it',str(self.bot.seen))
        self.assertEqual(c.emotion(self.s,when()).dominant,'contrite')

    def test_current_request_wins(self):
        self.op('style',key='stress',value='listen')
        self.ask('I am exhausted. Give me a practical step.')
        self.assertIn('practical next step',str(self.bot.seen))
        self.assertNotIn('Listen first',str(self.bot.seen))
        for text in ("I'm tired. How do I edit a mesh?",'I am tired. Can you explain recursion?',
                     'I am tired. Tell me a joke.',"I'm overwhelmed. I need advice.",'I am tired. Help me plan.'):
            self.assertNotIn('Listen first',growth.guidance(self.s,text),text)

    def test_exclusions(self):
        for text in ('I am not tired anymore.',"I'm tired of the word tired.",'My friend is stressed.',
                     'If I am anxious, just listen.', 'In my story I won.', 'He said “I am stressed.”',
                     'I was worried.', 'She is anxious and proud.',"I'm not sad. Just listen.",
                     'The test passed.', 'I used to be lonely.', 'I am never exhausted.'):
            self.assertFalse(growth.plan(self.s,text,when()),text)
            self.assertFalse(psychology.cues(text),text)

    def test_invitations_and_reinvitation(self):
        self.op('welcome',enabled=True)
        for text in ("Flirt with me.", "Could you flirt with me a little?", "Sarah, let's flirt!",
                     "I’d like you to seduce me.", "Can we talk about our sexual needs?",
                     "What turns you on?", "Please don’t stop flirting with me.", "Can we get a little flirty?",
                     "Talk to me about intimacy.", "Let’s be more intimate."):
            with self.subTest(text=text):
                self.ask(text)
                self.assertIn('Follow the invitation',self.bot.seen[0]['content'])
        self.ask("Please stop flirting.")
        self.ask("Let's flirt again.")
        self.assertIn('Follow the invitation',self.bot.seen[0]['content'])
        self.assertEqual(c.emotion(self.s,when()).dominant,'playful')

    def test_mentions_do_not_invite_flirting(self):
        self.op('welcome',enabled=True)
        for text in ('What does the word flirting mean?', 'Define flirt.', 'Is intimacy the same as sex?',
                     'She asked me to flirt with her.', 'He said “Flirt with me.”', 'Translate: "Seduce me."',
                     "In my story, flirt with me.", 'If I say flirt with me, what happens?',
                     'The script reads: `flirt with me`.', 'Explain how to flirt.', 'I desire a better lens.',
                     'I used to like flirting.', 'My partner asked whether we should talk about sex.'):
            with self.subTest(text=text):
                self.ask(text)
                self.assertNotIn('Follow the invitation',self.bot.seen[0]['content'])
                self.assertNotIn('playful',c.emotion(self.s,when()).emotions)

    def test_withdrawal_clears_playful_prompt_and_face(self):
        self.op('welcome',enabled=True)
        for text in ("Don’t flirt with me tonight.", "Please stop flirting and help me troubleshoot this printer.",
                     "Slow down. I want space, no flirting right now.", "Stop.", "Not now.",
                     "Stop teasing me.", "I don't want to talk about sex.", "Let's keep it professional.",
                     "Flirt with me. Actually, stop.", "Don't turn me on."):
            with self.subTest(text=text):
                self.ask('Flirt with me.')
                self.assertEqual(c.emotion(self.s,when()).dominant,'playful')
                self.ask(text)
                system=self.bot.seen[0]['content']
                self.assertNotIn('Follow the invitation',system)
                self.assertNotIn('Your tone can be playful',system)
                self.assertIn('Drop the flirting',system)
                self.assertNotIn('playful',self.s['mood']['emotions'])
                self.assertNotIn('playful',c.emotion(self.s,when()).emotions)
                self.ask('Thanks.')
                self.assertNotIn('playful',c.emotion(self.s,when()).emotions)

    def test_practical_switch_and_repair(self):
        self.op('welcome',enabled=True)
        for text in ('How do I fix the printer?', 'Can you help me debug this?', 'Back to work.',
                     'Please troubleshoot this printer.', 'Explain recursion.', 'You misunderstood me.'):
            with self.subTest(text=text):
                self.s['mood']={}
                self.ask('Flirt with me.')
                self.ask(text)
                system=self.bot.seen[0]['content']
                self.assertNotIn('Follow the invitation',system)
                self.assertNotIn('playful',system)
                self.assertNotIn('playful',c.emotion(self.s,when()).emotions)
        self.assertIn('Repair it',system)
        self.assertEqual(c.emotion(self.s,when()).dominant,'contrite')

    def test_teasing_can_stay_light(self):
        self.op('welcome',enabled=True)
        self.ask('Tease me gently about bringing three rulers.')
        self.assertEqual(c.emotion(self.s,when()).dominant,'playful')
        self.assertNotIn('Follow the invitation',self.bot.seen[0]['content'])
        self.ask('I need space on my hard drive.')
        self.assertNotIn('Drop the flirting',self.bot.seen[0]['content'])
        self.ask('Flirt with disaster is an idiom.')
        self.assertNotIn('Follow the invitation',self.bot.seen[0]['content'])

    def test_romantic_hint_scope(self):
        self.ask('Flirt with me.')
        self.assertNotIn('Follow the invitation',self.bot.seen[0]['content'])
        self.op('welcome',enabled=True)
        self.ask('Flirt with me.')
        previous=self.s['mood'].copy()
        self.ask('Stop flirting.',mode='scene')
        self.assertEqual(previous,self.s['mood'])
        self.assertNotIn('Drop the flirting',self.bot.seen[0]['content'])
        self.op('adapt',enabled=False)
        self.ask('No more flirting.')
        self.assertIn('Drop the flirting',self.bot.seen[0]['content'])
        self.assertFalse(self.s['mood'])
        self.ask('Flirt with me.')
        self.assertIn('Follow the invitation',self.bot.seen[0]['content'])

    def test_listening_in_context(self):
        import closeness
        for phrase in ('Just listen.','Do not fix it. Just listen.',"I'm not looking for advice.", "Don't try to fix it."):
            self.assertTrue(closeness.listening(phrase),phrase)
        self.op('style',key='stress',value='listen')
        for phrase in ('I am tired. Do not just listen.','My friend said "just listen".','Imagine I need to vent.'):
            self.assertFalse(closeness.listening(phrase),phrase)
            self.assertFalse(growth.guidance(self.s,phrase),phrase)

    def test_three_choices_two_days(self):
        for _ in range(5):self.ask('I am stressed. Just listen.')
        self.assertFalse(growth.view(self.s,when())[0]['candidate'])
        self.ask('I am stressed. Just listen.',2)
        self.assertTrue(growth.view(self.s,when(2))[0]['candidate'])
        self.assertEqual(growth.plan(self.s,'I am tired.',when(2))['source'],'open')
        self.op('auto_style',enabled=True)
        self.assertEqual(self.ask('I am tired.',2)['response']['source'],'pattern')
        self.assertEqual(len(self.s['signals']['stress']['events']),6)
        self.assertFalse(growth.plan(self.s,'I am tired.','2027-02-01T00:00:00+00:00')['value'])
        self.assertFalse(growth.plan(self.s,'I am tired.',when(1,9))['value'])

    def test_selected_beats_automatic(self):
        self.op('style',key='stress',value='steps')
        self.learn()
        self.op('auto_style',enabled=True)
        self.assertEqual(self.ask('I am anxious.',2)['response']['value'],'steps')

    def test_feedback_and_reversal(self):
        self.op('auto_style',enabled=True)
        for day in (1,2,3):
            h=self.ask('I feel lonely.',day)
            for _ in range(3):self.op('response_feedback',id=h['id'],value='stay')
        self.assertEqual(len(growth.evidence(self.s,'connection',when(3))[1]),3)
        current=self.ask('I feel lonely.',4)
        self.assertEqual(current['response']['value'],'stay')
        self.op('response_feedback',id=current['id'],value='distract')
        self.assertEqual(growth.feedback(self.s)['vote'],'distract')
        self.assertFalse(growth.evidence(self.s,'connection',when(4))[0])
        with self.assertRaises(c.Problem):self.op('response_feedback',id=h['id'],value='stay')
        with self.assertRaises(c.Problem):self.op('response_feedback',id=current['id'],value='invalid')
        self.op('response_feedback',id=current['id'],value='')
        self.assertFalse(growth.feedback(self.s))

    def test_followup_scope(self):
        self.ask('I am stressed. Just listen.')
        q='Still am.'
        self.assertEqual(growth.plan(self.s,q,when())['source'],'follow-up')
        self.assertFalse(growth.plan(self.s,q,when(1,13)))
        self.ask(q)
        self.assertFalse(growth.plan(self.s,q,when()))
        self.assertFalse(growth.plan(self.s,'My printer needs ink.',when()))
        self.ask('I am stressed. Just listen.')
        self.op('dismiss_signal',key='stress')
        self.assertFalse(growth.plan(self.s,q,when()))

    def test_extended_choices(self):
        for text,key,expected in [('I won. Hype me up.','success','cheer'),
                ('Help me decide. Show me options.','choice','weigh'),
                ('I am stuck on my painting. Brainstorm with me.','project','brainstorm'),
                ('I feel lonely. Distract me.','connection','distract'),
                ('Explain gears. Keep it short.','explanation','brief')]:
            with self.subTest(text=text):
                read=self.ask(text)['response']
                self.assertEqual((read['key'],read['value'],read['source']),(key,expected,'request'))

    def test_no_learning_or_scene_effect(self):
        self.learn()
        self.op('auto_style',enabled=True)
        previous=self.s['mood'].copy()
        h=self.ask('I feel lonely. Distract me.',3,'scene')
        self.assertNotIn('response',h)
        self.assertNotIn('Listen first',str(self.bot.seen))
        self.assertEqual(previous,self.s['mood'])
        self.op('profile',profile=dict(self.s['profile'],learn=False))
        self.ask('I am anxious. Just listen.',3)
        self.assertFalse(self.s['signals'] or self.s['dialogue']['auto'] or self.s['mood'])
        self.assertFalse(growth.feedback(self.s))
        with self.assertRaises(c.Problem):self.op('auto_style',enabled=True)

    def test_distraction_uses_own_interests(self):
        self.s['profile']['interests']='Builds clockwork badgers.'
        self.ask('I feel lonely. Distract me.')
        self.assertIn('clockwork badgers',self.bot.seen[0]['content'])
        self.ask('I feel lonely. Just sit with me.')
        self.assertNotIn('clockwork badgers',self.bot.seen[0]['content'])

    def test_support_delays_only_enabled_checkins(self):
        import life
        self.s['profile']['reach']=True
        self.op('auto_style',enabled=True)
        self.ask('I am stressed. Just listen.')
        self.assertFalse(life.eligible(self.s,when(1,13)))
        self.assertTrue(life.eligible(self.s,when(1,14)))
        self.op('auto_style',enabled=False)
        self.assertTrue(life.eligible(self.s,when(1,13)))
        self.op('auto_style',enabled=True)
        self.ask('Tell me about planets.')
        self.assertTrue(life.eligible(self.s,when(1,13)))
        self.s['profile']['reach']=False
        self.assertFalse(life.eligible(self.s,when(1,14)))

    def test_fresh_context_and_reset(self):
        for op in ('reset_tone','new','clear','trim','adapt'):
            self.s=c.fresh()
            self.op('style',key='project',value='start')
            self.learn()
            self.op(op,mode='chat',days=30,enabled=False)
            self.assertFalse(self.s['signals'] or self.s['mood'] or growth.feedback(self.s))
            self.assertEqual(self.s['dialogue']['styles']['project'],'start')

    def test_hidden_excerpt(self):
        self.ask('I restored my old violin and I feel lonely. Distract me.')
        self.assertTrue(self.s['dialogue']['signals'])
        self.op('hide_excerpt',key=retrieval.ref(continuity.lines(self.s)[0]))
        self.assertFalse(self.s['dialogue']['signals'] or self.s['mood'] or growth.feedback(self.s))

    def test_truncated_and_receipts(self):
        self.bot.truncated=True
        self.ask('I am stressed. Just listen.')
        self.assertFalse(self.s['mood'] or self.s['signals'] or growth.feedback(self.s))
        self.bot.truncated=False
        self.ask('Did you send an email?')
        self.assertFalse(growth.feedback(self.s))

    def test_reload_and_legacy(self):
        self.s.pop('dialogue')
        self.s=c.upgrade(self.s)
        self.op('style',key='explanation',value='detail')
        self.op('auto_style',enabled=True)
        self.learn()
        self.ask('I feel proud but worried.',3)
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'test.json'
            c.save(self.s,p)
            restored=c.load(p,strict=True)
            self.assertEqual(restored,self.s)
            for key in ('dialogue','mood'):
                corrupted=dict(restored)
                corrupted[key]={'emotions':{'quiet':9}}
                with self.assertRaises(c.Problem):c.validate(corrupted)

    def test_replay(self):
        self.op('auto_style',enabled=True)
        for i in range(730):
            date=datetime.fromisoformat(when())+timedelta(days=i)
            t='I am exhausted. '+('Just listen.' if i%60<30 else 'Give me a practical step.')
            stamp=date.isoformat()
            h=dict(id=str(i),at=stamp,epoch=0,mode='chat',learnable=True,response=growth.plan(self.s,t,stamp))
            growth.observe(self.s,h)
            psychology.update(self.s,t,stamp)
            expected=('listen' if i%60<30 else 'steps') if i%30>=2 else ''
            self.assertEqual(growth.plan(self.s,'I feel stressed.',stamp)['value'],expected)
            self.assertLessEqual(len(self.s['signals']['stress']['events']),12)

if __name__=='__main__':unittest.main()

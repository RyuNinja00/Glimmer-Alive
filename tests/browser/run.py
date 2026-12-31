"""Integration tests using synthetic profiles. The only allowed device transport is a simulator."""
import argparse, os, sys, time, threading, tempfile, subprocess, json
from pathlib import Path
from unittest.mock import patch
BASE = Path(__file__).resolve().parents[2]
APP = BASE/'Companion-2.5'
sys.path.insert(0, str(APP))
import start, core, handy_bridge, vault
from private_studio import PrivateStudio

class MeasuredStudio(PrivateStudio):
    """Count real planning attempts without saving prompts or generated content."""
    def stream(self,messages,**options):
        if 'patternSurfaces' in messages[-1]['content']:
            started=time.monotonic()
            status='interrupted'
            try:
                yield from super().stream(messages,**options)
                status='truncated' if self.truncated else 'finished'
            finally:
                print('Live panel planner attempt',round(time.monotonic()-started,2),'s',status,flush=True)
        else:
            yield from super().stream(messages,**options)


class ToolModel:
    name='Tool fixture'
    context=8192
    truncated=False
    direct=True
    def stream(self,messages,**options):
        if 'Plan one local assistant tool call' in messages[0]['content']:
            assert 'opaque canary' not in messages[-1]['content']
            assert 'mechanical puzzles' in messages[-1]['content']
            yield json.dumps(dict(tool='recommend',value='mechanical puzzles'))
        elif 'Choose the most useful source' in messages[0]['content']:
            yield json.dumps(dict(id=0,reason='A source with examples to explore.'))
        else:yield 'A local Chat answer.'

class FakeChat:
    name='Glimmer test'
    context=8192
    truncated=False
    direct=True
    def stream(self, messages, **kwargs):
        if '"constructionRules"' in messages[-1]['content']:
            spec=json.loads(messages[-1]['content'])
            yield json.dumps(dict({k:v[-1] for k,v in spec['choices'].items()},why='I chose ocean matte separates.'))
            return
        yield 'Coffee? '
        yield '<script>bad()</script>'

# Never instantiate the vendor wire. These credentials are obviously fictional.
class Simulator:
    def __init__(self):self.calls=[];self.pts=0
    def __call__(self,creds,ver,method,path,payload=None,urgent=False):
        assert creds[0] in ('test-key','fault-key')
        if creds[0]=='fault-key' and path=='/hsp/stop':raise OSError('synthetic unconfirmed STOP')
        assert not any(w in str(payload) for w in ['violet-puzzle','test-key','app-test'])
        self.calls.append((ver,method,path,urgent))
        if path=='/connected':return dict(result=dict(connected=True)) if ver=='v3' else dict(connected=True)
        if path=='/info':return dict(fwVersion='4.0.0')
        if path=='/slider/state':return dict(result=dict(position=.50)) if ver=='v3' else dict(position=50)
        if path=='/servertime':return dict(serverTime=int(time.time()*1000),server_time=int(time.time()*1000))
        if path=='/hsp/add':
            assert len(payload['points'])>0
            self.pts+=len(payload['points'])
        if path.startswith('/hsp/'):return {'result':{'play_state':1,'current_time':0,'tail_point_stream_index':self.pts}}
        if ver=='script':return {'url':'https://example.invalid/test'}
        return {'result':0}
class FakeDeviceModel:
    name='Glimmer test'
    direct=True;truncated=False;context=24576
    cancelled=None
    delayed=0
    def stream(self,messages,**opts):
        assert 'test-key' not in str(messages) and 'app-test' not in str(messages)
        msg=messages[-1]['content']
        if 'pattern sample' in msg:
            yield 'Pattern. <handy pattern=\x22wave\x22 speed=\x2210\x22 duration=\x2210\x22/>'
            return
        if 'slow reply' in msg:
            # Prove the fixture yields *after* the request is cancelled, even
            # on slow graphics hardware. A missing cancellation fails the case.
            if not self.cancelled.wait(7):
                raise AssertionError('Private request did not receive cancellation')
            self.delayed+=1
        yield 'A little change. <handy act="teasing" intensity="0.18" duration="10"/>'
class FakeStyleModel:
    context=24576;name='Glimmer test';direct=True;truncated=False
    def stream(self,messages,**kw):
        if 'choices' in messages[-1]['content']:
            d=json.loads(messages[-1]['content'])
            why='I chose violet eyes.' if 'violet eyes' in d['occasion'] else 'I chose a softer look for a rainy afternoon.'
            yield json.dumps(dict({k:v[-1] for k,v in d['choices'].items()},why=why))
        else:yield 'I like the stars.'

class DrawingModel(FakeStyleModel):
    """Make two different decisions from live, sanitized preferences and palette."""
    def stream(self,messages,**kw):
        if 'choices' not in messages[-1]['content']:
            yield 'I will remember that.'
            return
        d=json.loads(messages[-1]['content'])
        assert 'secret-test-file' not in str(d)
        palette=d['taste']['sample']['palette']
        assert d['taste']['sample']['pattern']=='vertical_stripes'
        assert 'like forest green dresses' in d['activePartnerPreferences']
        assert 'eyes' not in d['choices']
        if 'revisit' in messages[0]['content'] and d['prior']['garment']=='underwear':
            yield json.dumps(dict(keep=True,revisit=9,why='I still like this set.'))
            return
        garment='underwear' if 'underwear' in d['choices']['garment'] else 'day_dress'
        out=dict(garment=garment,contour='3268',motif='custom',stitches='183c664242663c18',
                 fabric=palette[0],hem='petal',flare='pleated',finish='satin',
                 legs='longer',nose='larger',waist='fitted',why='I drew a little leaf in your colors.')
        if 'revisit' in messages[0]['content']:
            out.update(legs='shorter',nose='smaller',revisit=4)
        yield json.dumps(out)


class PatternModel(FakeStyleModel):
    """Only polygons. Reject any dependence on a named garment for a fresh design."""
    def stream(self,messages,**kw):
        if 'choices' not in messages[-1]['content']:
            yield 'I like the contrast.'
            return
        context=json.loads(messages[-1]['content'])
        allowed=context['choices']
        assert 'eyes' not in allowed and 'waist' in allowed and 'nose' in allowed
        assert 'body' in context['patternSurfaces'] and 'leftarm' in context['patternSurfaces']
        if 'revisit' in messages[0]['content']:
            assert context['existingPattern'][1][3][2][1]==83
            assert 'panels' not in context['required'] and 'panels' in allowed
            # A spontaneous decision can replace the entire drawing and
            # reshape the imported face and body in the same transaction.
            yield json.dumps(dict(panels=[
                ['body','fabric',0,[[0,5,4],[100,5,4],[100,26,3],[50,47,9],[0,26,3]]],
                ['legs','thread',5,[[0,15,2],[100,15,2],[100,72,6],[0,72,6]]]],
                fabric='forest',nose='larger',waist='relaxed',revisit=7,why='I made a pointed tunic.'))
            return
        assert 'garment' not in allowed and 'panels' in context['required']
        assert 'existingPattern' not in context and 'file-name-test' not in str(context)
        if 'invalid test' in context['occasion']:
            yield '{"panels":[["body","fabric",1,[[0,0,4],[91,31,1],[70,0,2],[0,20,1]]]]}'
            return
        edge=83 if 'longer' in context['occasion'] else 58
        panels=[['body','fabric',0,[[0,10,1],[24,9,1],[39,2,1],[60,15,2],[100,4,1],[100,37,3],[0,37,3]]],
                ['body','#0a5455',8,[[0,31,5],[100,31,5],[100,edge,16],[63,edge-12,11],[0,edge,16]]],
                ['leftarm','thread',2,[[0,4,2],[100,3,2],[100,48,5],[53,39,3],[0,48,5]]]]
        yield json.dumps(dict(panels=panels,waist='fitted',nose='smaller',lipTint='berry',
                              garment='lingerie',eyes='violet',why='I drew a long, asymmetric outline.'))


class ConflictModel(FakeStyleModel):
    def stream(self,messages,**kw):
        if 'choices' not in messages[-1]['content']:
            yield 'A little idea.'
            return
        context=json.loads(messages[-1]['content'])
        if 'panels' in context['required']:
            yield json.dumps(dict(panels=[['body','fabric',0,[[0,6,1],[100,6,2],[100,46,5],[0,64,8]]]]))
        else:
            yield json.dumps(dict(garment='jacket',fabric='forest'))


def run(test, live):
    if live and test not in ('avatar','device','freeform','psychology','tools'):
        raise SystemExit('Live mode is only available for avatar, device, freeform, psychology or tools.')
    model = MeasuredStudio() if live else ToolModel() if test=='tools' else ConflictModel() if test=='conflicts' else PatternModel() if test=='freeform' else DrawingModel() if test=='evolution' else (FakeDeviceModel() if test=='device' else
        FakeStyleModel() if test in ('avatar','imports') else FakeChat())
    # Keep screenshots, uploads and state separate from every real profile.
    with tempfile.TemporaryDirectory() as temp, patch.object(handy_bridge,'Wire',side_effect=AssertionError('No hardware')):
        work=Path(temp)
        (work/'scratch').mkdir()
        try:
            if live:
                model.connect()
            with start.build(model,work/'state.json') as srv:
                if isinstance(model,FakeDeviceModel):model.cancelled=srv.cancelled
                sim=Simulator()
                srv.handy.wire=sim
                initial=core.fresh()
                if test=='tools':
                    import discovery
                    core.adjust(initial,dict(op='note',text='I love mechanical puzzles.'))
                    core.adjust(initial,dict(op='note',text='I enjoy opaque canary.'))
                    initial['notes'][-1]['quiet']=True
                    searches=[]
                    original=discovery.search
                    def controlled(term,cancel):
                        assert term in ('mechanical puzzles','Perseverance rover')
                        searches.append(term)
                        if live:return original(term,cancel)
                        return [dict(title=term+' <img src=x>',url='https://example.org/test',snippet='A fixture',provider='Bing')]
                    discovery.search=controlled
                if test=='evolution':
                    core.learn(initial,dict(user='I love forest green dresses.',mode='chat',id=core.uid(),at=core.now()))
                core.save(initial,srv.path)
                before=srv.path.read_bytes()
                threading.Thread(target=srv.serve_forever,daemon=True).start()
                try:
                    argv=['node',str(Path(__file__).with_name(test+'.cjs')),srv.link]
                    if test in ('avatar','imports'):argv.append('5' if test=='avatar' else '0')
                    argv.append('live' if live else 'fixture')
                    try:
                        run=subprocess.run(argv,cwd=work,env={**os.environ,'APP_UNDER_TEST':str(APP)},
                                           timeout=2000 if live and test=='freeform' else
                                           960 if test=='photofit' and sys.platform=='linux' else 460)
                    except subprocess.TimeoutExpired:
                        raise SystemExit('Timed out in browser case '+test) from None
                    if run.returncode:raise SystemExit('Failed browser case: '+test)
                    assert not srv.handy.owner
                    if test=='device':
                        if not live:assert model.delayed==3, 'Not all delayed replies observed cancellation'
                        assert sim.pts>0 and any(x[2]=='/hsp/stop' for x in sim.calls)
                        if srv.handy.file.exists():
                            raw=vault.read(srv.handy.file.read_bytes())
                            assert all(k not in raw for k in (b'test-key',b'fault-key',b'app-test',b'violet-puzzle'))
                    else:assert not sim.calls
                    if test=='tools':
                        data=core.load(srv.path,strict=True)
                        assert searches==['mechanical puzzles','Perseverance rover']
                        assert len(data['history'])==5 and len(data['notes'])==2
                        assert all(h['outside'] and not h['learnable'] for h in data['history'][:3])
                        assert all('toolResult' not in h for h in data['history'][3:])
                    if test=='psychology':
                        data=core.load(srv.path,strict=True)
                        assert len(data['history'])==2
                        assert all(h['mode']=='chat' and h['reply'] and not h['truncated']
                                   and not h.get('grounding') and not h.get('receipt') for h in data['history'])
                        if live:
                            assert isinstance(model,MeasuredStudio) and all('Coffee? <script>' not in h['reply'] for h in data['history'])
                            print('PASS two live Chat replies from the psychology browser flow',flush=True)
                        assert not data['adapt'] and not data['dialogue']['auto']
                        assert data['dialogue']['styles']=={'connection':'stay'}
                        assert not data['dialogue']['signals'] and not data['mood']
                    if test=='avatar':
                        data=core.load(srv.path,strict=True)
                        assert '_visual' not in data and len(data['history'])==2
                    if test in ('imports','device','evolution','freeform','sewing','photofit'):assert srv.path.read_bytes()==before
                    if test=='evolution':
                        closet=srv.closet.read()
                        assert 'secret-test-file' not in str(closet) and 'data:image' not in str(closet)
                        assert not closet['samples']
                        assert closet['looks']['mira']['stitches']=='183c664242663c18'
                        assert closet['creative']['mira']['next']==9
                    if test=='freeform':
                        closet=srv.closet.read()
                        assert len(closet['looks'])==2 and closet['looks']['mira']['garment']=='base_layer'
                        ident=closet['id']
                        count=len(json.loads(closet['looks'][ident]['panels']))
                        assert 1<=count<=12 and closet['fabrics'][ident]=='panels'
                        assert closet['looks'][ident]['eyes']=='amber' and closet['rules'][ident]['eyes']=='pin'
                        if not live:
                            assert count==2 and closet['creative'][ident]['next']==7
                            assert closet['looks'][ident]['nose']=='larger'
                            assert closet['mappings'][ident]['alignment']['mouth']==4
                        else:
                            # The manual case above must leave conversation bytes unchanged.
                            # Now use actual Chat submissions against the saved import.
                            try:
                                result=subprocess.run(['node',str(Path(__file__).with_name('autonomy.cjs')),srv.link],
                                                      cwd=work,timeout=1600)
                            except subprocess.TimeoutExpired:
                                raise SystemExit('Timed out in live autonomous styling') from None
                            if result.returncode:raise SystemExit('Failed live autonomous styling')
                            state=core.load(srv.path,strict=True)
                            assert len(state['history'])==3 and '_visual' not in state
                            assert not sim.calls and not srv.handy.owner
                            saved=srv.closet.read()
                            assert saved['id']==ident and saved['looks'][ident]['eyes']=='amber'
                            assert 3<=saved['creative'][ident]['next']<=12
                    print('PASS',test,flush=True)
                finally:
                    srv.shutdown()
                    if test=='tools':discovery.search=original
        finally:
            if live:model.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('case',choices=['navigation','media','avatar','sewing','photofit','imports','device','evolution','freeform','conflicts','psychology','tools','all'])
    parser.add_argument('--live',action='store_true',help='Use Glimmer in a fresh private Studio session. Hardware stays simulated.')
    options=parser.parse_args()
    for test in (['navigation','media','avatar','sewing','photofit','imports','device','evolution','freeform','conflicts','psychology','tools'] if options.case=='all' else [options.case]):
        run(test,options.live)

"""Installation, model selection and synthetic recovery. Never load a real model."""
from contextlib import redirect_stdout
from io import StringIO
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT/'Companion-2.5'), str(ROOT/'tests')]
import install, setup_check, core, model, start, vault
from isolated import account


def rc2_fixture():
    """A minimal generated v4 shared-profile contract, independent of core.fresh()."""
    return dict(version=4, rev=7, epoch=1, scene_epoch=0, profile=dict(
        name='River', age=32, voice='Patient', limits='', warmth=7, teasing=4,
        initiative=4, learn=True, idle=False, reach=False, story='', interests='Knitting',
        relationship='', quietStart=22, quietEnd=9), history=[], notes=[dict(
            id='a', text='I like stars', kind='stated', slot='taste:stars',
            at='2026-11-20T12:00:00+00:00', evidence=[])], mood={}, changes=[],
        journal=[], revisions=[], checkins=[], callbacks=True, projects=True)


class Setup(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.base = Path(folder.name).resolve() / 'OneDrive - Simulated' / 'Joë 李'
        self.base.mkdir(parents=True)
        self.file = self.base / 'Local model.gguf'
        self.file.write_bytes(b'GGUFfixture')

    def test_vision_addon(self):
        folder = self.base/'staged'/install.APP/'avatar'
        folder.mkdir(parents=True)
        name='Selene-Vision.pack'
        install.install_vision(self.base,self.base/'staged')
        self.assertFalse((folder/name).exists())
        pack=self.base/name
        pack.write_bytes(b'invalid')
        with self.assertRaisesRegex(ValueError,'Check Selene-Vision'):
            install.install_vision(self.base,self.base/'staged')
        self.assertFalse((folder/name).exists())
        original=ROOT/install.APP/'avatar'/name
        for source in (self.base,ROOT):
            if source==self.base:pack.write_bytes(original.read_bytes())
            install.install_vision(source,self.base/'staged')
            self.assertEqual((folder/name).read_bytes(),original.read_bytes())
            (folder/name).unlink()

    def test_choose(self):
        for inputs, expected in [([''],0),(['missing.gguf'],1),([str(self.file.with_name('missing.gguf'))],1),
                                 (['"'+str(self.file)+'"','cancel'],0)]:
            with patch('builtins.input',side_effect=inputs), redirect_stdout(StringIO()):
                self.assertEqual(setup_check.choose(), expected)
        self.assertTrue(setup_check.gguf(self.file))
        self.file.write_bytes(b'invalid')
        self.assertFalse(setup_check.gguf(self.file))
        with patch.object(model,'WEIGHTS',self.file), patch.object(model,'SERVER',self.file), patch('subprocess.Popen') as child:
            with self.assertRaisesRegex(model.Problem,'Configure model'):
                model.Local(cpu=True).connect()
            child.assert_not_called()

    def test_shared_without_local_weights(self):
        client=model.Local()
        with patch.dict(os.environ,UNSLOTH_API_KEY='synthetic'), patch.object(client,'get') as status:
            status.return_value=dict(active_model='Another',is_gguf=True)
            with self.assertRaisesRegex(model.Problem,'Load the local Muse Glimmer'):
                client.connect()
            status.return_value=dict(active_model='Muse Glimmer',is_gguf=True,context_length=8192)
            client.connect()
            self.assertEqual(client.name,'Muse Glimmer')

    def test_blank_profile_no_migration(self):
        dest=self.base/'GlimmerCompanion-v2'/'state.json'
        with patch('pathlib.Path.home',return_value=self.base):
            start.migrate_primary(dest)
        self.assertFalse(dest.exists())
        self.assertEqual(core.load(dest)['history'],[])

    def test_cpu_command_and_cleanup(self):
        if os.name=='nt':
            # A fake PID must never be passed to the real Windows job APIs.
            from unittest.mock import MagicMock
            modules={key:MagicMock() for key in ('win32api','win32con','win32job')}
            self.enterContext(patch.dict(sys.modules,modules))
        client=model.Local(cpu=True)
        with patch.object(model,'WEIGHTS',self.file),patch.object(model,'SERVER',self.file), \
                patch('subprocess.Popen') as child,patch.object(client,'get',side_effect=[dict(status='ok'),{}]), \
                patch('http.client.HTTPConnection') as conn:
            child.return_value.poll.return_value=None
            conn.return_value.getresponse.return_value.status=401
            client.connect()
            if os.name=='nt':
                modules['win32job'].AssignProcessToJobObject.assert_called_once()
            cmd=child.call_args.args[0]
            self.assertEqual(cmd[cmd.index('-m')+1],self.file)
            self.assertEqual(cmd[cmd.index('--device')+1],'none')
            self.assertEqual(cmd[cmd.index('--host')+1],'127.0.0.1')
            client.close()
            child.return_value.terminate.assert_called_once()

    def test_rollback_at_launcher(self):
        saved=self.base/'Companion-Profile-example'/'state.json'
        saved.parent.mkdir()
        saved.write_bytes(b'named')
        real=os.rename
        def fail(src,dst):
            if Path(dst)==self.base/install.LAUNCH:
                raise OSError('simulated launcher failure')
            real(src,dst)
        with patch('os.rename',side_effect=fail),self.assertRaisesRegex(OSError,'launcher failure'):
            install.install(self.base)
        self.assertEqual(set(self.base.iterdir()),{saved.parent,self.file})
        self.assertEqual(saved.read_bytes(),b'named')

    def test_portable_across_simulated_accounts(self):
        active=self.base/'state.json'
        portable=self.base/'recovery-123456789abc.gc4'
        phrase='disposable-passphrase'
        with patch.dict(sys.modules,win32crypt=account()):
            vault.write(active,vault.protect(vault.encode(rc2_fixture())))
            source=core.load(active,strict=True)
            vault.write(portable,vault.seal(source,phrase))
        with patch.dict(sys.modules,win32crypt=account()):
            with self.assertRaises(model.Problem):
                core.load(active,strict=True)
            previous=core.fresh()
            core.save(previous,active)
            old=active.read_bytes()
            for pw in ['wrong-password',phrase]:
                with patch('builtins.input',side_effect=['1','RESTORE']),patch('getpass.getpass',return_value=pw):
                    if pw!=phrase:
                        with self.assertRaises(model.Problem):
                            start.recover(active)
                        self.assertEqual(old,active.read_bytes())
                        self.assertFalse(list(self.base.glob('*.bak')))
                    else:
                        start.recover(active)
            self.assertEqual(core.load(active,strict=True),source)
            self.assertTrue(source['callbacks'] and source['projects'])
            vault.write(active,next(self.base.glob('*.bak')).read_bytes())
            self.assertEqual(core.load(active,strict=True),previous)


if __name__=='__main__':
    unittest.main()

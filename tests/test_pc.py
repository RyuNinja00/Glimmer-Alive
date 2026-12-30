"""PC check reporting, environment gates and installation. Never load a model."""
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'tools'),str(ROOT/'Companion-2.5')]
import check_pc as pc
import model


class Pc(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path=Path(folder.name)
        self.file=StringIO()
        self.report=pc.Report(self.file)
        output=redirect_stdout(StringIO())
        output.__enter__()
        self.addCleanup(output.__exit__,None,None,None)

    def test_disposable_install(self):
        target=self.path/'Synthetic 路径'
        pc.smoke(target,self.report)
        self.assertIn('PASS', self.file.getvalue())
        self.assertEqual((target/'GlimmerCompanion-v2'/'state.json').read_bytes(),b'generated sentinel')

    def test_offline_aggregates_only(self):
        sample=b'fake-private-data\nRan 10 tests in 3s\nOK (skipped=2)\n'
        with patch.object(pc,'TESTS',['check']),patch('subprocess.run') as call:
            call.return_value=subprocess.CompletedProcess([],0,b'private',sample)
            pc.offline(self.path,self.report)
        self.assertFalse(self.report.failed)
        self.assertIn('8 passed, 2 skipped',self.file.getvalue())
        self.assertNotIn('private',self.file.getvalue())

    def test_failed_child_never_reports_success_or_raw_input(self):
        sample=b'FAIL: test_example (some-module)\nsecret content\nRan 1 test in 2s'
        with patch.object(pc,'TESTS',['test_style','test_handy']),patch('subprocess.run') as call:
            call.side_effect=[subprocess.CompletedProcess([],1,None,sample),subprocess.TimeoutExpired([],1)]
            pc.offline(self.path,self.report)
        self.assertTrue(self.report.failed)
        self.assertIn('test_example',self.file.getvalue())
        self.assertIn('timed out',self.file.getvalue())
        self.assertNotIn('secret',self.file.getvalue())
        self.assertNotIn('PASS',self.file.getvalue())

    def test_model_and_gpu_gates(self):
        with patch.object(Path,'is_file',return_value=True), patch.object(model,'gguf') as gguf, patch.object(pc,'gpu') as gpu:
            gguf.return_value=False
            self.assertFalse(pc.live_ready(self.report))
            self.assertTrue(self.report.skipped)
            gpu.assert_not_called()
            gguf.return_value=True
            for stat in [None,(10300,5),(11000,82)]:
                gpu.return_value=stat
                self.assertFalse(pc.live_ready(self.report))
            gpu.return_value=(11301,10)
            self.assertTrue(pc.live_ready(self.report))

    @unittest.skipUnless(sys.platform=='win32','Windows job objects')
    def test_launcher_exit_does_not_abandon_child(self):
        import time
        marker=self.path/'child ready'
        child=f"import time,pathlib; pathlib.Path({str(marker)!r}).touch(); time.sleep(30)"
        parent=f"import subprocess,sys; subprocess.Popen([sys.executable,'-I','-c',{child!r}])"
        job=pc.BrowserJob([sys.executable,'-I','-c',parent])
        try:
            end=time.monotonic()+8
            while not marker.exists() and time.monotonic()<end:time.sleep(.05)
            self.assertTrue(marker.exists())
            self.assertIsNone(job.poll())
        finally:
            job.close()

    def test_private_home_release_after_worker_exit(self):
        from private_studio import PrivateStudio
        session=PrivateStudio()
        session.home=tempfile.TemporaryDirectory(dir=self.path)
        folder=Path(session.home.name)
        cleanup=session.home.cleanup
        with patch.object(session.home,'cleanup') as clear:
            # Two attempts see a worker lock, then the directory becomes removable.
            clear.side_effect=lambda: cleanup() if clear.call_count==3 else None
            with patch('time.sleep'):
                session.close()
            self.assertFalse(folder.exists())
            self.assertEqual(clear.call_count,3)
        session.close()

    def test_launch_isolation(self):
        with patch.object(pc,'BrowserJob') as spawn:
            pc.windows_launch(self.path/'msedge.exe')('temporary-test-page',self.path/'isolated')
        command=spawn.call_args.args[0]
        self.assertIn('--user-data-dir='+str(self.path/'isolated'),command)
        self.assertIn('--disable-sync',command)
        self.assertNotIn('--no-sandbox',command)
        self.assertFalse(any('remote-debugging' in s for s in map(str,command)))


if __name__=='__main__':unittest.main()

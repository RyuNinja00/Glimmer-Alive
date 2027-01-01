"""Offline format tests using the fitter Python, without GLR or GMR inference."""
import base64
import json
from pathlib import Path
import sys
import tempfile
import unittest

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'tools'))
import gnm_fit as fit
import gnm_setup as setup


class FullFitFiles(unittest.TestCase):
    def test_native_https_fallback(self):
        from unittest.mock import patch
        import hashlib
        from ssl import SSLCertVerificationError
        from urllib.error import URLError

        url = 'https://example.invalid/pinned.zip'
        expected = hashlib.sha256(b'fixture').hexdigest()
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp)/'source'
            target.write_bytes(b'previous')
            failure = URLError(SSLCertVerificationError('chain'))
            with patch('urllib.request.urlopen', side_effect=failure), \
                    patch.object(setup, 'windows_curl', return_value=Path(tmp)/'curl.exe'), \
                    patch.object(setup.subprocess, 'run') as run:
                def response(args, *, check):
                    self.assertTrue(check)
                    self.assertIn('--disable', args)
                    self.assertNotIn('--insecure', args)
                    self.assertEqual(args[args.index('--proto-redir')+1], '=https')
                    self.assertEqual(args[-1], url)
                    Path(args[args.index('--output')+1]).write_bytes(payload)

                run.side_effect = response
                payload = b'wrong'
                with self.assertRaises(ValueError):
                    setup.obtain(target, url, expected)
                self.assertEqual(target.read_bytes(), b'previous')
                payload = b'fixture'
                setup.obtain(target, url, expected)
                setup.obtain(target, url, expected)
                self.assertEqual(target.read_bytes(), payload)
                self.assertEqual(run.call_count, 2)

    def test_mapping(self):
        path = ROOT/'tools/gnm.order'
        self.assertEqual(setup.digest(path), setup.MAP_HASH)
        order = np.fromfile(path, '<u2')
        np.testing.assert_array_equal(np.sort(order), np.arange(fit.COUNT))
        values = np.arange(fit.COUNT)
        packed = np.frombuffer(base64.b64decode(fit.pack(values, order)), '<i2')
        np.testing.assert_array_equal(packed[order], values)

    def test_pair(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/'test.selene-source'
            pair = {'format': 'selene-source-1', 'frames': []}
            for k in range(2):
                image = Image.new('RGBA', (164, 234), (65+k, 76, 56, 255))
                pair['frames'].append(dict(width=164, height=234,
                                           rgba=base64.b64encode(image.tobytes()).decode()))
            path.write_text(json.dumps(pair))
            a, b = fit.read_inputs(path)
            self.assertNotEqual(fit.pixel_hash(a), fit.pixel_hash(b))
            box, size, offset, desc = fit.frame(a)
            self.assertEqual(tuple(size+2*offset), (560, 560))
            self.assertEqual(desc['sha256'], fit.pixel_hash(a))
            self.assertEqual(box.shape, (560, 560, 3))
            for change in [dict(width=-1), dict(height=1441), dict(width=163), dict(rgba='')]:
                test = dict(pair, frames=[dict(pair['frames'][0], **change), pair['frames'][1]])
                path.write_text(json.dumps(test))
                with self.assertRaises(ValueError):
                    fit.read_inputs(path)

    def test_gates(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                setup.verify_assets(Path(tmp), 'large')
        frames = [fit.frame(Image.new('RGB', (420, 504))) for _ in range(3)]
        delta = np.zeros((fit.COUNT, 3))
        projection = np.full((3, fit.COUNT, 2), 280.)
        K = np.broadcast_to(np.eye(3), (3, 3, 3))
        points = np.zeros((3, 729, 2))
        mask = np.ones((3, 729), dtype=bool)

        def run():
            return fit.bake(frames, delta, projection, points, points+1, mask, K,
                            'large', 2000, np.zeros(253))
        result = run()
        self.assertEqual(result['views'][2]['used'], 729)
        self.assertNotIn('uv', result['views'][2])
        self.assertEqual(len(base64.b64decode(result['delta'])), 6*fit.COUNT)
        mask[0, 90:] = False
        with self.assertRaises(ValueError):
            run()
        mask[:] = True
        delta[0, 2] = .071
        with self.assertRaises(ValueError):
            run()
        delta[0, 2] = np.nan
        with self.assertRaises(ValueError):
            run()


if __name__ == '__main__':
    unittest.main()

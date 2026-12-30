"""Non-Windows CI only. Run a named synthetic test with an ephemeral fake account."""
import os
import runpy
import sys
from pathlib import Path
from types import ModuleType
from unittest.mock import patch

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def account():
    module = ModuleType("win32crypt")
    cipher = AESGCM(AESGCM.generate_key(bit_length=256))

    def protect(data, *unused):
        nonce = os.urandom(12)
        return nonce + cipher.encrypt(nonce, data, None)

    def unprotect(data, *unused):
        return None, cipher.decrypt(data[:12], data[12:], None)

    module.CryptProtectData = protect
    module.CryptUnprotectData = unprotect
    return module


if __name__ == '__main__':
    test = Path(sys.argv.pop(1)).resolve()
    if os.name == 'nt' or '--live' in sys.argv or test.name not in {
        'test_life.py', 'test_release.py', 'test_roadmap.py', 'test_avatar.py', 'test_handy.py',
        'test_install.py', 'test_style.py', 'test_psychology.py', 'test_tools.py', 'check.py', 'acceptance.py', 'long_check.py', 'run.py'
    }:
        raise SystemExit('Use native tests on Windows. Only offline test entry points are supported.')
    print('Test-only simulated account. No Windows DPAPI or live model verification.', flush=True)
    with patch.dict(sys.modules, win32crypt=account()):
        runpy.run_path(str(test), run_name='__main__')

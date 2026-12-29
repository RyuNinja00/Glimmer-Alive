"""Read-only checks by default. --choose optionally sets one user environment value."""
from pathlib import Path
import argparse
import importlib.util
import os
import subprocess
import sys

APP = Path(__file__).resolve().parent / 'Companion-2.5'
sys.path.insert(0, str(APP))
import model


def gguf(path):
    try:
        if not path.is_absolute() or path.suffix.lower() != '.gguf':
            return False
        with path.open('rb') as f:
            return f.read(4) == b'GGUF'
    except (OSError, ValueError):
        return False


def choose():
    print('Choose a trusted local Muse Glimmer 1.5 GGUF for private Studio and direct modes.')
    print('Changing GLIMMER_GGUF affects other programs using that variable in this account.')
    raw = input('Paste the full .gguf path, or press Enter to cancel: ').strip().strip('"')
    if not raw:
        print('No changes.')
        return 0
    path = Path(raw)
    if not gguf(path):
        print('Expected an existing absolute file path with a GGUF header.')
        return 1
    print('File:', path)
    print('This checks the header only. Confirm model family, license and memory fit yourself.')
    if input('Type SAVE to set GLIMMER_GGUF for this Windows user: ').strip() != 'SAVE':
        print('No changes.')
        return 0
    import winreg
    with winreg.CreateKeyEx(winreg.HKEY_CURRENT_USER, 'Environment', 0,
                            winreg.KEY_SET_VALUE | winreg.KEY_QUERY_VALUE) as key:
        winreg.SetValueEx(key, 'GLIMMER_GGUF', 0, winreg.REG_SZ, str(path))
        assert winreg.QueryValueEx(key, 'GLIMMER_GGUF')[0] == str(path)
    print('Saved. Sign out of Windows and back in before running Doctor or using a launcher.')
    return 0


def doctor():
    missing = []
    def check(label, ok, required=False):
        print('[OK]' if ok else ('[MISSING]' if required else '[CHECK]'), label)
        if not ok and required:
            missing.append(label)
        return ok

    print('Glimmer Alive 2.5 | Read-only local setup check')
    print('No models will be loaded. No conversations, keys or devices will be opened.')
    check('Windows', os.name == 'nt', True)
    check('Default Studio Python', model.STUDIO.is_file() and
          Path(sys.executable).resolve() == model.STUDIO.resolve(), True)
    for lib in ('win32api', 'win32con', 'win32job', 'win32crypt'):
        check(lib + ' (pywin32)', importlib.util.find_spec(lib) is not None, True)
    try:
        import vault
        ok = vault.read(vault.protect(b'glimmer-setup')) == b'glimmer-setup'
    except Exception:
        ok = False
    check('Windows profile protection round trip', ok, True)
    print('Private Studio and direct modes')
    backend = model.STUDIO.parent.parent / 'Lib/site-packages/studio/backend/run.py'
    private = check('Private Studio backend', backend.is_file())
    direct = check('Studio llama-server', model.SERVER.is_file())
    weights = check('Local GGUF header (GLIMMER_GGUF or legacy path)', gguf(model.WEIGHTS))
    if not weights:
        print('Use Configure model.cmd, or load Glimmer in Studio and use Start Studio.cmd.')
    try:
        stats = subprocess.check_output(
            ['nvidia-smi', '--query-gpu=memory.free,utilization.gpu', '--format=csv,noheader,nounits', '-i', '0'],
            stderr=subprocess.DEVNULL, text=True, timeout=8)
        free, busy = map(int, stats.strip().split(','))
        gpu = check(f'GPU 0 admission check ({free} MiB free, {busy}% utilization)',
                    free >= 10600 and busy <= 60)
    except (OSError, ValueError, subprocess.SubprocessError):
        gpu = check('NVIDIA GPU 0 status', False)
    print('Optional features')
    for lib in ('cryptography','urllib3','numpy','scipy','tokenizers','safetensors'):
        check(lib, importlib.util.find_spec(lib) is not None)
    try:
        import encoder
        folder = encoder.location()
        ok = folder and all((folder / n).is_file() for n in ('config.json','tokenizer.json','model.safetensors'))
    except Exception:
        ok = False
    check('BGE-small-en-v1.5 files (word search works without them)', ok)
    if missing:
        print('Repair the MISSING items. See docs/INSTALL.md.')
        return 1
    if private and direct and weights and gpu:
        print('Private Studio prerequisites found. Try Neutral test.cmd first.')
    elif direct and weights:
        print('Try Start CPU.cmd if system memory permits, or share a loaded Studio model.')
    else:
        print('Use Start Studio.cmd with an already loaded local Glimmer GGUF or resolve the checks above.')
    print('Shared Studio authentication, GPU fit, WebGL and actual inference need a live test.')
    return 0


if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    group = cli.add_mutually_exclusive_group()
    group.add_argument('--choose', action='store_true')
    group.add_argument('--doctor', action='store_true')
    args = cli.parse_args()
    try:
        sys.exit(choose() if args.choose else doctor())
    except (OSError, EOFError, KeyboardInterrupt) as exc:
        print('Stopped. Check permissions and your environment.', type(exc).__name__)
        sys.exit(1)


"""Prepare the optional offline fitter without modifying the Companion interpreter."""
from pathlib import Path
import argparse
import hashlib
import os
import shutil
import ssl
import urllib.error
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

HERE = Path(__file__).resolve().parent
HOME = Path(os.environ.get('SELENE_GNM_HOME', Path.home() / '.selene-gnm-v4'))
REV = 'aa3c1150a8b0ab75304cd8784a840accb5a47f0c'
SOURCE = 'https://codeload.github.com/google/GNM/zip/' + REV
SOURCE_HASH = 'fdc8034f44e17190abd9e813f090327e6d79187f30c581c9c61bad97ddc38821'
MAP_HASH = '4477875ccc6d89f1d49d98ec47964e32e59dd5f3a68b98b58cc41df746a5a2d2'
GLR_META = '6e3426d4e9d84eeef0fc6fd29b00ed01ce7ea57d7da85e729a00c16bf41102b2'
FILES = {
    'gnm_head.npz': ('gnm', '89bfb586614cf9baf7afbbe552877d6e96ea9d1877117fb8d01ebca0b0a2fc44'),
    'tflite/glr_head_large/model.tflite': ('glr', '78a9d416fa61f290d0c1a22be8a60626e0b6ce4befab048b8f8ba0e5039459cc'),
    'tflite/glr_head_small/model.tflite': ('glr', '3bc19356b095dd4973e9781c771eb0838787f7dc5c3e1544b56c7670d01cb174'),
    'tflite/glr_head_large/metadata.json': ('glr', GLR_META),
    'tflite/glr_head_small/metadata.json': ('glr', GLR_META),
    'tflite/gmr_head/model.tflite': ('gmr', '6ad55f8ce0404940b7ac1da758ec7a663f7b433de20f6d3146c41506ddf7e877'),
    'tflite/gmr_head/metadata.json': ('gmr', '2f5a27643cbf29a6d534668f2228aa8b86e2d701e61c9c78d19225025dad15e8')
}


def digest(path):
    with path.open('rb') as fp:
        return hashlib.file_digest(fp, 'sha256').hexdigest()


def needed(detector):
    return [(name, repo, expected) for name, (repo, expected) in FILES.items()
            if repo != 'glr' or 'glr_head_'+detector+'/' in name]


def verify_assets(home, detector):
    if digest(HERE/'gnm.order') != MAP_HASH:
        raise ValueError('Unexpected vertex order. Verify the development package.')
    for name, _, expected in needed(detector):
        p = home/'models'/name
        if not p.is_file() or digest(p) != expected:
            raise ValueError('Missing or damaged '+name+'. Run Full GNM setup again.')


def windows_curl():
    if os.name == 'nt' and 'SystemRoot' in os.environ:
        path = Path(os.environ['SystemRoot'])/'System32'/'curl.exe'
        if path.is_file():
            return path


def obtain(path, url, expected):
    if path.is_file() and digest(path) == expected:
        return
    print('Getting', path.name, flush=True)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        part = Path(tmp)/'download'
        try:
            with urllib.request.urlopen(url, timeout=300) as response, part.open('wb') as out:
                shutil.copyfileobj(response, out, length=1 << 20)
        except urllib.error.URLError as exc:
            # The Windows trust store can build a valid alternate chain
            # when the bundled Python TLS backend selects an expired one.
            client = windows_curl()
            if not client or not isinstance(exc.reason, ssl.SSLCertVerificationError):
                raise
            print('Trying Windows HTTPS for', path.name, flush=True)
            subprocess.run([str(client), '--disable', '--fail', '--silent', '--show-error',
                            '--location', '--proto', '=https', '--proto-redir', '=https',
                            '--max-time', '300', '--output', str(part), url], check=True)
        if digest(part) != expected:
            raise ValueError('Download verification failed for '+path.name)
        os.replace(part, path)


def install_source(home):
    archive = home/'google.zip'
    obtain(archive, SOURCE, SOURCE_HASH)
    prefix = 'GNM-'+REV+'/'
    # Only package source and data are required. Use a version-specific directory.
    out = home/('source-'+REV)
    with zipfile.ZipFile(archive) as z:
        for name in z.namelist():
            if not name.startswith(prefix) or name.endswith('/'):
                continue
            tail = name[len(prefix):]
            if not (tail.startswith('gnm/') or tail == 'LICENSE'):
                continue
            if '..' in Path(tail).parts or Path(tail).is_absolute():
                raise ValueError('Unexpected upstream archive entry')
            target = out/tail
            target.parent.mkdir(exist_ok=True, parents=True)
            target.write_bytes(z.read(name))
    if not (out/'gnm/prediction/gnm_loader.py').is_file():
        raise ValueError('Incomplete source package')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--small', action='store_true', help='Use GLR Small. GMR and full shape remain unchanged.')
    parser.add_argument('--verify', action='store_true')
    args = parser.parse_args()
    detector = 'small' if args.small else 'large'
    if args.verify:
        verify_assets(HOME, detector)
        print('Model files verified.')
        return
    if sys.version_info[:2] != (3, 12) or sys.maxsize < 2**32:
        raise SystemExit('Use 64-bit Python 3.12 for this isolated environment.')
    print('Installing in', HOME, flush=True)
    HOME.mkdir(exist_ok=True, parents=True)
    python = HOME/'py'/('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
    if not python.is_file():
        subprocess.run([sys.executable, '-I', '-m', 'venv', str(HOME/'py')], check=True)
    subprocess.run([str(python), '-I', '-m', 'pip', 'install', '--only-binary=:all:',
                    '-r', str(HERE/'gnm_requirements.txt')], check=True)
    install_source(HOME)
    for name, repo, expected in needed(detector):
        url = f'https://huggingface.co/google/{repo}-v4/resolve/main/v4_0/{name}'
        obtain(HOME/'models'/name, url, expected)
    verify_assets(HOME, detector)
    subprocess.run([str(python), '-I', str(HERE/'gnm_fit.py'), '--check'], check=True)
    print('Full GNM is ready for local fitting.')
    result = subprocess.run([str(python), '-I', str(HERE/'gnm_body.py'), '--download', '--pack'])
    if result.returncode:
        print('Native body unavailable. The full head and fitted proportions are still usable.'
              ' Retry Setup-GNM.cmd to add the native body.')


if __name__ == '__main__':
    main()

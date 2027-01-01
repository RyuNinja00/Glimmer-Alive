"""Build and test the Windows bundle using only the paths already in SHA256.json."""
import argparse
import hashlib
import lzma
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import install

APP = install.APP
MANIFEST = ROOT / 'SHA256.json'
EXTRA = ('Setup-GNM.cmd','Full-GNM.cmd','docs/FULL-GNM.md','tools/gnm_setup.py',
         'tools/gnm_fit.py','tools/gnm_body.py','tools/gnm.order','tools/gnm_requirements.txt',
         'SHA256.json','Install.cmd','Verify.cmd','install.py','Doctor.cmd','Configure model.cmd',
         'Check this PC.cmd','tools/check_pc.py','tools/check_pc.js','tests/rig.mjs',
         'setup_check.py','README.md','docs/INSTALL.md','docs/OPERATIONS.md','docs/FEATURES.md',
         'docs/PRIVACY.md','docs/DEPENDENCIES.md','docs/GOALS.md','docs/ROADMAP.md','docs/HANDOFF.md',
         'docs/SELENE-RENDERING.md','docs/ANATOMY.md','docs/PHOTO-RECONSTRUCTION.md','docs/AVATAR-RESEARCH.md','docs/ARCHITECTURE.md','docs/TESTING.md','CHANGELOG.md','SECURITY.md','AGENTS.md')
OUT = ROOT / 'downloads' / 'Glimmer-Alive-Selene-Dev-Windows.zip'


def checksum(b):
    return hashlib.sha256(b).hexdigest()


def validate(name):
    p = ROOT / name
    if p.resolve() != p.absolute() or not p.is_file() or '..' in Path(name).parts:
        raise ValueError('Unexpected path '+name)
    if name in EXTRA or name == install.LAUNCH or name in (APP+'/avatar/selene.vrm',APP+'/avatar/selene-studio.png',APP+'/avatar/selene-studio.json'):
        return p
    if p.parent not in (ROOT / APP, ROOT / APP / 'adaptive', ROOT / APP / 'avatar'):
        raise ValueError('Outside app '+name)
    if p.suffix in ('.py','.cmd','.js','.mjs','.md','.html','.css','.txt') or name==APP+'/adaptive/manifest.json':
        return p
    raise ValueError('Excluded file '+name)


def smoke(bundle, simulate=False):
    def run(*args, reject=False):
        if simulate and args[0].name.startswith('test_'):
            args = (ROOT/'tests/isolated.py', *args)
        r = subprocess.run([sys.executable,'-I','-B','-X','utf8',*args],capture_output=True)
        if (r.returncode != 0) != reject:
            raise RuntimeError((r.stdout+r.stderr).decode('utf8',errors='replace')[-800:])
    with tempfile.TemporaryDirectory() as folder:
        base = Path(folder)
        src = base / 'Unpacked setup'
        with zipfile.ZipFile(bundle) as archive:
            if archive.testzip() is not None:
                raise RuntimeError('Archive CRC error')
            archive.extractall(src)
        dest = base / 'OneDrive - Test' / 'Mélanie 測試' / 'Fresh installation'
        run(src/'install.py','--verify')
        run(src/'install.py','--destination',dest)
        profile=dest/'GlimmerCompanion-v2'
        if profile.exists():raise RuntimeError('Installer unexpectedly created a profile')
        profile.mkdir()
        sentinel=profile/'state.json'
        sentinel.write_bytes(b'dummy existing profile')
        named=dest/'Companion-Profile-demo'/'state.json'
        named.parent.mkdir()
        named.write_bytes(b'named profile')
        run(src/'install.py','--destination',dest)
        if sentinel.read_bytes()!=b'dummy existing profile' or named.read_bytes()!=b'named profile':
            raise RuntimeError('Profile modified')
        run(dest/APP/'test_avatar.py')
        run(dest/APP/'test_style.py')
        run(dest/APP/'test_psychology.py')
        run(dest/APP/'test_tools.py')
        run(dest/APP/'test_handy.py')
        changed=dest/APP/'client.js'
        changed.write_bytes(b'locally edited file')
        run(src/'install.py','--destination',dest,reject=True)
        if changed.read_bytes()!=b'locally edited file':
            raise RuntimeError('Existing install replaced')
        for path in install.PACKED:
            if (dest/path).read_bytes()!=(ROOT/path).read_bytes():
                raise RuntimeError('Installed asset differs from the source '+path)
            packed=src/(path+'.xz')
            data=packed.read_bytes()
            for invalid in (data[:-16],data+b'trailing',lzma.compress(b'changed model')):
                packed.write_bytes(invalid)
                run(src/'install.py','--verify',reject=True)
            packed.write_bytes(data)
            (src/path).write_bytes(b'conflict')
            run(src/'install.py','--verify',reject=True)
            (src/path).unlink()
        for asset in ('avatar/selene.vrm.xz','avatar/head-data.js.xz','avatar/nedo-weights.js','avatar/studio-head.js','avatar/full-fit.js','adaptive/index.js'):
            path=src/APP/asset
            buf=path.read_bytes()
            path.write_bytes(b'damaged')
            run(src/'install.py','--destination',base/'Rejected',reject=True)
            if (base/'Rejected'/APP).exists():raise RuntimeError('Damaged source accepted')
            path.write_bytes(buf)
        if list(dest.glob('Companion-stage-*')) or named.read_bytes()!=b'named profile':
            raise RuntimeError('Staging left behind or named profile changed')
        print('PASS fresh install, repeat, profile preservation, local edits, packed assets, six corruption cases, avatar, design and bridge tests')


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--refresh', action='store_true', help='Update hashes for the existing reviewed list')
    parser.add_argument('--manifest-only', action='store_true')
    parser.add_argument('--check', action='store_true',help='Rebuild to temp and compare the tracked archive')
    parser.add_argument('--simulate-account',action='store_true',help='Non-Windows CI only. Run installed tests using a disposable simulated account.')
    args=parser.parse_args()
    if args.simulate_account:
        print('Simulated account for installed tests. Native Windows qualification still required.')
    spec=json.loads(MANIFEST.read_bytes())
    current={name:checksum(validate(name).read_bytes()) for name in sorted(spec)}
    if spec!=current and not args.refresh:
        raise SystemExit('Review source changes, then run with --refresh.')
    if args.refresh:
        MANIFEST.write_bytes((json.dumps(current,indent=2)+'\n').encode())
    install.inventory(ROOT)
    if args.manifest_only:return
    with tempfile.TemporaryDirectory() as folder:
        bundle=Path(folder)/OUT.name
        with zipfile.ZipFile(bundle,'w') as archive:
            for name in sorted([*current,*EXTRA]):
                raw=validate(name).read_bytes()
                packed=name in install.PACKED
                if packed:raw=lzma.compress(raw,format=lzma.FORMAT_XZ,preset=6)
                info=zipfile.ZipInfo(name+'.xz' if packed else name,(2026,12,29,0,0,0))
                info.create_system=0
                info.external_attr=32
                if packed:archive.writestr(info,raw,compress_type=zipfile.ZIP_STORED)
                else:archive.writestr(info,raw,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
        smoke(bundle,args.simulate_account)
        b=bundle.read_bytes()
        receipt=(checksum(b)+'  '+OUT.name+'\n').encode('ascii')
        sha=OUT.with_suffix('.zip.sha256')
        if args.check:
            if OUT.read_bytes()!=b or sha.read_bytes()!=receipt:
                raise SystemExit('Release bytes differ. Compare zlib versions and source hashes.')
        else:
            OUT.parent.mkdir(exist_ok=True)
            OUT.write_bytes(b)
            sha.write_bytes(receipt)
        print('Verified',len(current),'installed files.',len(b),'archive bytes.',receipt.decode().strip())

if __name__=='__main__':main()


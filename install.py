"""Side-by-side local installer. No downloads or changes to existing versions."""
from pathlib import Path
import sys,os,hashlib,shutil,tempfile,json
HERE=Path(__file__).resolve().parent
APP='Companion-2.5'
LAUNCH='Start-Companion-2.5.cmd'
VRM=APP+'/avatar/selene.vrm'
PACKED=(VRM,APP+'/avatar/head-data.js')

def packed_asset(folder,name):
    # Only accept a packed asset in the extracted distribution. Verify
    # the raw bytes in staged and installed folders against SHA256.json.
    if name not in PACKED:return None
    packed=folder/(name+'.xz')
    if folder!=HERE or not (packed.exists() or packed.is_symlink()):
        return None
    import lzma
    raw=folder/name
    if (raw.exists() or raw.is_symlink() or packed.resolve()!=packed or
            not packed.is_file() or packed.stat().st_size>16*1024**2):
        raise ValueError('Invalid avatar asset package')
    decoder=lzma.LZMADecompressor(format=lzma.FORMAT_XZ,memlimit=64*1024**2)
    try:
        data=decoder.decompress(packed.read_bytes(),max_length=16*1024**2+1)
    except lzma.LZMAError as exc:
        raise ValueError('Damaged avatar asset package') from exc
    if not decoder.eof or decoder.unused_data or len(data)>16*1024**2:
        raise ValueError('Incomplete or oversized avatar asset package')
    return data

def inventory(folder):
    files=json.loads((HERE/'SHA256.json').read_bytes())
    for name,wanted in files.items():
        if '/' in name:
            if name.split('/')[:-1] not in ([APP],[APP,'adaptive'],[APP,'avatar']) or any(c in name for c in (chr(92),':')) or name.split('/')[-1] in ('','.','..'):
                raise ValueError('Unexpected file path')
        elif name!=LAUNCH:raise ValueError('Unexpected file')
        p=folder/name
        if name in PACKED:
            data=packed_asset(folder,name)
            if data is not None:
                if hashlib.sha256(data).hexdigest()!=wanted:
                    raise ValueError('Failed package check for '+name)
                continue
        if not p.is_file() or p.resolve().parent not in (folder,folder/APP,folder/APP/'adaptive',folder/APP/'avatar') or hashlib.sha256(p.read_bytes()).hexdigest()!=wanted:
            raise ValueError('Failed package check for '+name)
    return files
def install_vision(source,stage):
    """Optional offline module, checked again by the worker before first use."""
    name='Selene-Vision.pack'
    for p in (source/APP/'avatar'/name,source/name):
        if not p.exists():continue
        if p.resolve()!=p or not p.is_file() or p.stat().st_size>12580000:
            raise ValueError('Check '+name)
        import gzip,io,zlib
        data=p.read_bytes()
        try:
            with gzip.GzipFile(fileobj=io.BytesIO(data)) as g:
                raw=g.read(21398558)
        except (OSError,EOFError,zlib.error) as exc:
            raise ValueError('Check '+name) from exc
        if len(raw)!=21398557 or hashlib.sha256(raw).hexdigest()!='24619d4588fc326944b4934cddab1292c884b9b6ed9cc18ba4eaab953b3401e5':
            raise ValueError('Check '+name)
        (stage/APP/'avatar'/name).write_bytes(data)
        print('Verified optional photo fitting module.')
        return

def install(target):
    folder=target.resolve()
    folder.mkdir(exist_ok=True,parents=True)
    names=inventory(HERE)
    print('Application',folder/APP)
    print('Protected profile',folder/'GlimmerCompanion-v2')
    if (folder/APP).exists() or (folder/LAUNCH).exists():
        inventory(folder)
        print('Existing identical installation verified. No changes.')
        return
    with tempfile.TemporaryDirectory(dir=folder,prefix='Companion-stage-') as work:
        tmp=Path(work)
        (tmp/APP/'adaptive').mkdir(parents=True)
        (tmp/APP/'avatar').mkdir()
        for name in names:
            data=packed_asset(HERE,name)
            if data is None:shutil.copyfile(HERE/name,tmp/name)
            else:(tmp/name).write_bytes(data)
        install_vision(HERE,tmp)
        inventory(tmp)
        os.rename(tmp/APP,folder/APP)
        try:os.rename(tmp/LAUNCH,folder/LAUNCH)
        except OSError:
            os.rename(folder/APP,tmp/APP)
            raise
    inventory(folder)
    print('Installed. Open',folder/LAUNCH)
    print('Quit before switching versions. 2.5 and RC2 share the 2.0 profile. The 1.0 profile is separate.')
if __name__=='__main__':
    try:
        if '--verify' in sys.argv:
            print('Verified files:',len(inventory(HERE)))
        elif '--destination' in sys.argv:install(Path(sys.argv[sys.argv.index('--destination')+1]))
        else:
            default=Path.home()/'Documents/ChatGPT/AI Companion'
            print('Select the containing folder. To copy 1.0 on first launch, use its existing parent folder.')
            print('Default',default)
            target=Path(input('Folder, or press Enter for default: ').strip().strip('"') or default)
            print('Application',target/APP,'\nProtected state',target/'GlimmerCompanion-v2')
            if input('Type INSTALL to proceed: ').strip()=='INSTALL':install(target)
    except Exception as e:
        print('Stopped. Existing installations are protected. Check folder permissions or select a new folder.',e)
        sys.exit(1)


"""Side-by-side local installer. No downloads or changes to existing versions."""
from pathlib import Path
import sys,os,hashlib,shutil,tempfile,json
HERE=Path(__file__).resolve().parent
APP='Companion-2.5'
LAUNCH='Start-Companion-2.5.cmd'
def inventory(folder):
    files=json.loads((HERE/'SHA256.json').read_bytes())
    for name,wanted in files.items():
        if '/' in name:
            if name.split('/')[:-1] not in ([APP],[APP,'adaptive'],[APP,'avatar']) or any(c in name for c in (chr(92),':')) or name.split('/')[-1] in ('','.','..'):
                raise ValueError('Unexpected file path')
        elif name!=LAUNCH:raise ValueError('Unexpected file')
        p=folder/name
        if not p.is_file() or p.resolve().parent not in (folder,folder/APP,folder/APP/'adaptive',folder/APP/'avatar') or hashlib.sha256(p.read_bytes()).hexdigest()!=wanted:
            raise ValueError('Failed package check for '+name)
    return files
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
        for name in names:shutil.copyfile(HERE/name,tmp/name)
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


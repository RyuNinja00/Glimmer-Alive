"""Windows profile storage and optional password-protected recovery copies."""
import json, os, tempfile
from pathlib import Path
from model import Problem

WINDOWS=b'GC04-WINDOWS\0'
PORTABLE=b'GC04-PORTABLE\0'
def encode(s):
    return json.dumps(s,ensure_ascii=False,allow_nan=False).encode()

def protect(data):
    try:
        import win32crypt
        return WINDOWS+win32crypt.CryptProtectData(data,'Glimmer Companion',None,None,None,1)
    except Exception as e:
        raise Problem('Windows protection failed. No new data saved. Use the installed Studio Python environment.') from e

def read(data,legacy=False):
    if data.startswith(WINDOWS):
        try:
            import win32crypt
            return win32crypt.CryptUnprotectData(data[len(WINDOWS):],None,None,None,1)[1]
        except Exception as e:
            raise Problem('Cannot open this Windows copy. Check the account or use a recovery copy.') from e
    if legacy:return data
    raise Problem('Invalid Companion data. Expected a Windows-protected file.')

def key(password,salt):
    from cryptography.hazmat.primitives.kdf.scrypt import Scrypt
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    if not isinstance(password,str) or not 12<=len(password)<=512 or not password.strip():
        raise Problem('Use a passphrase of 12 to 512 characters.')
    return AESGCM(Scrypt(salt=salt,length=32,n=2**16,r=8,p=1).derive(password.encode()))

def seal(s,password):
    salt,nonce=os.urandom(16),os.urandom(12)
    return PORTABLE+salt+nonce+key(password,salt).encrypt(nonce,encode(s),PORTABLE)

def unseal(data,password):
    try:
        if not data.startswith(PORTABLE):raise ValueError
        blob=data[len(PORTABLE):]
        return key(password,blob[:16]).decrypt(blob[16:28],blob[28:],PORTABLE)
    except Exception as e:
        raise Problem('Recovery failed. Check the passphrase and file. Current data is unchanged.') from e

def write(path,data):
    path.parent.mkdir(exist_ok=True,parents=True)
    f=tempfile.NamedTemporaryFile(dir=path.parent,delete=False,suffix='.tmp')
    try:
        with f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.replace(f.name,path)
    finally:
        Path(f.name).unlink(missing_ok=True)


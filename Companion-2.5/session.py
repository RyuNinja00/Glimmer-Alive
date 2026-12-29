"""Local, bounded diagnostics with no message text, identifiers or credentials."""
from collections import deque
import subprocess,time,re
from model import Problem
VERSION='2.5 · Freeform'
def init(srv):
    srv.session_log=deque(maxlen=64)
    srv.opened=time.monotonic()
def check(s,d):
    rid=d.get('requestId')
    if rid is None:return
    if not isinstance(rid,str) or not re.fullmatch(r'[a-zA-Z0-9_-]{1,80}',rid):raise Problem('Invalid message ID.')
    if any(row.get('requestId')==rid for row in reversed(s['history'])):raise Problem('Already saved. Refresh before resending.')
def record(srv,mode,status,first=None,request=None):
    srv.session_log.append(dict(mode=mode if mode in ('chat','scene') else 'local',outcome=status,first=first,request=request if request and re.fullmatch(r'[0-9a-f-]{32,36}',request) else None))
def info(srv):
    model=srv.model
    name=type(model).__name__
    mode='Private Studio' if name=='PrivateStudio' else 'CPU' if getattr(model,'cpu',False) else 'Direct GPU' if getattr(model,'gpu',False) else 'Shared Studio'
    return dict(mode=mode,version=VERSION,uptime=int(time.monotonic()-srv.opened),events=list(srv.session_log))
def gpu():
    try:return int(subprocess.check_output(['nvidia-smi','--query-gpu=memory.free','--format=csv,noheader,nounits','-i','0'],timeout=4,text=True).strip())
    except Exception:return None

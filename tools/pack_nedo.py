"""Repack the pinned NeDO inference tensors. Never executes pickle content."""
from pathlib import Path
import base64, hashlib, json, sys, zipfile
import numpy as np

SOURCE = 'b857e4536ba1306a8d610349a8e7eb1da46634e9'
SHA = '2be06733c735120e89ad008b1a79e216290a3026db9b83d5cb6389e06b3c498f'
SHAPES = [(9,96),(96,96),(1,96),(96,96),(1,96),(96,384),(384,96),
          (1,96),(96,96),(96,3),(96,96),(96,3)]

def tensors(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA:
        raise ValueError('Expected NeDO checkpoint 2026-12-05.pt at '+SOURCE)
    with zipfile.ZipFile(path) as z:
        def raw(i):
            return np.frombuffer(z.read('archive/data/'+str(i)), dtype='<f4')
        return [(raw(2*i).reshape(b,a),raw(2*i+1).reshape(b))
                for i,(a,b) in enumerate(SHAPES)]

def pack(path):
    offsets, out = [], bytearray()
    for w,b in tensors(path):
        # Input-major order. Each shader lane computes four output channels.
        a,n = w.T.shape
        offsets.append(len(out)//16)
        out.extend(np.pad(w.T, ((0,0 if a==1 else -a%4),(0,-n%4))).tobytes())
        out.extend(np.pad(b, (0,-n%4)).tobytes())
    encoded = base64.b64encode(out).decode('ascii')
    return (f'// NeDO {SOURCE} / 2026-12-05.pt. Transposed and zero padded for WGSL.\n'
            '// NeDO by Jingyu Zhou, Chenyang Zhou, Junjie Cao, Miles Macklin and Anka He Chen. Apache-2.0. See NeDO-LICENSE.txt.\n'
            f'export const offsets={json.dumps(offsets)};\n'
            f"export const packed='{encoded}';\n")

if __name__ == '__main__':
    target = Path(__file__).resolve().parents[1]/'Companion-2.5/avatar/nedo-weights.js'
    target.write_text(pack(Path(sys.argv[1])),encoding='ascii',newline='\n')

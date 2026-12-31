"""Independent NumPy evaluation of Selene's NeDO packet. No GPU or torch required."""
import base64
import struct
import sys
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix
from scipy.special import erf, expit

source = (Path(__file__).parents[1]/'Companion-2.5/avatar/nedo-weights.js').read_text()
raw = np.frombuffer(base64.b64decode(source.split("packed='")[1].split("'")[0]), dtype='<f4')
W = []
start = 0
for a,b in [(9,96),(96,96),(1,96),(96,96),(1,96),(96,384),(384,96),
            (1,96),(96,96),(96,3),(96,96),(96,3)]:
    m,n = (a if a==1 else (a+3)//4*4), (b+3)//4*4
    end = start + m*n
    W.append((raw[start:end].reshape(m,n)[:a,:b],raw[end:end+b]))
    start = end+n
assert start == raw.size

def lin(x,j):
    w,b = W[j]
    return x@w+b

def norm(x,j):
    w,b = W[j]
    return (x-x.mean(-1,keepdims=True))*(x.var(-1,keepdims=True)+1e-5)**-.5*w+b

def silu(x):
    return x*expit(x)

def net(features,neighbors):
    x = lin(silu(lin(features,0)),1)
    x += lin(neighbors@norm(x,2),3)
    h = lin(norm(x,4),5)
    x += lin(.5*h*(1+erf(h*.70710678118)),6)
    x = norm(x,7)
    return np.tanh(lin(silu(lin(x,8)),9)),2*np.tanh(lin(silu(lin(x.mean(0),10)),11)*.5)-1

def solve(nodes,edges,steps):
    n = len(nodes)
    mass = nodes[:,3:4]
    ref = nodes[:,:3]
    anchor = nodes[:,8:11]
    normal = nodes[:,12:15]
    src = np.repeat(np.arange(n),nodes[:,17].astype(int))
    dest = edges[:,0].astype(int)
    adj = csr_matrix((edges[:,3],(src,dest)),shape=(n,n))
    adj.setdiag(1+adj.diagonal())
    adj = adj.multiply(1/adj.sum(axis=1)).tocsr()
    adj.eliminate_zeros()
    delta = np.zeros_like(ref)
    log = np.full(3,np.log(.0001),dtype=np.float32)
    g = u = delta
    for _ in range(steps):
        d = (ref[src]-ref[dest])+(delta[src]-delta[dest])
        forces = d*edges[:,2:3]*(1-edges[:,1:2]/np.maximum(1e-6,np.linalg.norm(d,axis=1,keepdims=True)))
        grad = nodes[:,7:8]*(ref-nodes[:,4:7]+delta)+nodes[:,19:20]*(ref-anchor+delta)
        for k in range(3):
            grad[:,k] += np.bincount(src,weights=forces[:,k],minlength=n)
        grad *= mass
        rms = max(1e-18,np.sqrt((grad**2).sum()/(3*mass.sum())))
        direction,scale = net(10*np.tanh(np.concatenate((grad/rms,g/rms,u/np.exp(log)),1)/10),adj)
        log = np.clip(log+scale,-20,np.log(.0016))
        relative = ref-anchor
        p = relative+delta+direction*np.exp(log)
        radial = (p*normal).sum(axis=1,keepdims=True)
        t = p-radial*normal
        projected = t*np.minimum(1,nodes[:,11:12]/np.maximum(1e-10,np.linalg.norm(t,axis=1,keepdims=True)))
        projected += normal*np.clip(radial,-nodes[:,15:16],nodes[:,18:19])
        out = np.where(mass,projected-relative,0)
        g,u,delta = grad,out-delta,out
    return np.pad(delta,((0,0),(0,1))).astype('<f4')

if __name__ == '__main__':
    while header := sys.stdin.buffer.read(12):
        size,links,steps = struct.unpack('<III',header)
        nodes = np.frombuffer(sys.stdin.buffer.read(size),'<f4').reshape(-1,20)
        edges = np.frombuffer(sys.stdin.buffer.read(links),'<f4').reshape(-1,4)
        sys.stdout.buffer.write(solve(nodes,edges,steps).tobytes())
        sys.stdout.buffer.flush()

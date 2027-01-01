// SI manufactured problems for the production eighteen-coordinate model.
// These verify numerical behavior. No physical measurements are assumed.
import assert from 'node:assert/strict';
import {Vector3,Bone} from '../Companion-2.5/avatar/three.js';
import {baseline,dynamics} from '../Companion-2.5/avatar/bust.js';
import {spread,bustWeight} from '../Companion-2.5/avatar/foundation.js';
import {solid,projectLoad,surfaceModes,ribWall} from '../Companion-2.5/avatar/tissue.js';
const vec=()=>new Float64Array(18);
const close=(x,y,tol)=>assert(Math.abs(x-y)<tol,[x,y,tol].join(' '));
function positive(a){
 const n=18,L=new Float64Array(n*n);
 for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
  let v=a[i*n+j];
  close(v,a[j*n+i],1e-10);
  for(let k=0;k<j;k++)v-=L[i*n+k]*L[j*n+k];
  if(i===j)assert(v>0);
  L[i*n+j]=i===j?Math.sqrt(v):v/L[j*n+j]
 }
}
let count=0;
for(const side of [-1,1])for(const size of [50,60,80,100,120,145])
for(const width of [-100,100])for(const drop of [-100,100])
for(const fullness of [-100,100])for(const spacing of [-100,100]){
 const s=solid({...baseline,size,width,drop,fullness,spacing},{side});
 assert(s.volume>0&&s.state().stats.elements===288&&s.dof===18);
 positive(s.mass);positive(s.K);count++
}
assert(ribWall(0,0,1,0)>ribWall(.052,0,1,0));
for(const side of [-1,1]){
 const model=solid(baseline,{side}),q=vec().map((_,i)=>.00094*Math.sin(4.25*i-.23));
 const g=vec(),a=vec(),b=vec(),h=1e-7;
 const energy=model.evaluate(q,g);
 assert(energy>0);
 for(let i=0;i<18;i++){
  const x=q.slice(),y=q.slice();
  x[i]+=h;y[i]-=h;
  close((model.evaluate(x,a)-model.evaluate(y,b))/(2*h),g[i],2e-7);
  x.fill(0);y.fill(0);x[i]=h;y[i]=-h;
  model.evaluate(x,a);model.evaluate(y,b);
  for(let j=0;j<18;j++)close((a[j]-b[j])/(2*h),model.K[18*j+i],1e-5)
 }
 // A point load does the same work through the render and solver maps.
 for(const [x,y] of [[-.46,-.29],[1.22,.77],[.8,-1.83],[0,0]]){
  const f=[-.48,.71,.83],p=vec(),load=vec();
  surfaceModes(q,x,y,p);projectLoad(load,x,y,...f);
  close(f.reduce((s,v,k)=>s+v*p[k],0),q.reduce((s,v,k)=>s+v*load[k],0),1e-13);
  for(let axis=0;axis<=1;axis++){
   const dx=axis?0:h,dy=axis?h:0;
   surfaceModes(q,x+dx,y+dy,a);surfaceModes(q,x-dx,y-dy,b);
   for(let k=0;k<3;k++)close((a[k]-b[k])/(2*h),p[3*(axis+1)+k],1e-10)
  }
 }
}
// Cross the midline. Asymmetric pressure is distributed to both sides,
// and a garment change clears unsolved pressure.
const d=dynamics(new Bone(),{spread,bustWeight});
d.step(0,'stand',false);
d.contact(.002,1.226,.123,13,-11,20);
const [l,r]=d.sides.map(b=>b.tissue.external);
assert(r[2]<l[2]&&l[2]<0&&l[0]<0&&r[1]>0);
assert(l.slice(9).some(Boolean)&&r.slice(9).some(Boolean));
d.garment(null);assert(!l.some(Boolean)&&!r.some(Boolean));

// Identical external forcing and output times, subdivided by 2, 4 and 8.
// Compare the full trajectory, since an equilibrium alone can hide error.
let low=1,high=1,correction=0,maxError=0,maxRatio=0;
function trace(size,side,hz){
 const b=solid({...baseline,size},{side,hz}).state();
 const path=[],drive=new Vector3();
 for(let i=0;i<150;i++){
  const t=i/60;
  drive.set(side*1.14*Math.sin(t*5.23),1.8*Math.sin(t*10.46),.94*Math.cos(t*6.44));
  projectLoad(b.external,.27*side,-.53,0,0,-.016*Math.cos(t*3));
  b.integrate(1/60,drive,1);
  const s=b.stats;
  assert.equal(s.substeps,hz/60);assert.equal(s.dof,18);
  assert.equal(s.limited+s.guards+s.unconverged,0,JSON.stringify({side,size,hz,t,s}));
  path.push(b.q.slice());
  low=Math.min(low,s.low);high=Math.max(high,s.high);correction=Math.max(correction,s.correction)
 }
 return path
}
function error(a,b){
 return Math.max(...a.map((q,j)=>Math.hypot(...q.map((x,i)=>x-b[j][i]))))
}
for(const size of [50,100,145]){
 let left;
 for(const side of [-1,1]){
  const [coarse,standard,fine]=[120,240,480].map(hz=>trace(size,side,hz));
  const e=error(standard,fine),ratio=e/error(coarse,standard);
  maxError=Math.max(e,maxError);maxRatio=Math.max(maxRatio,ratio);
  if(side<0)left=standard;
  else{
   const peak=p=>Math.max(...p.map(q=>Math.hypot(q[0],q[1],q[2])));
   const r=peak(standard)/peak(left);
   assert(r>1&&r<1.15,r)
  }
 }
}
console.log('18 modes, 2 sides',{count,low,high,correction,errorMM:1000*maxError,maxRatio});
assert(low>.84&&high<1.16&&correction<1e-7);
assert(maxError<.00004&&maxRatio<.4);
console.log('PASS curved wall, SPD, work, energy gradient, tangent, pressure, asymmetry and timestep convergence');

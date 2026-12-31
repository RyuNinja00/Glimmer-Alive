// Endpoints have clearance in each pass-through fixture. A static test
// on either frame alone would report no collision.
import assert from 'node:assert/strict';
import {ballTime,impact,resolveImpact,selfSweep,sweepPlane} from '../Companion-2.5/avatar/sweep.js';
import {sheet} from '../Companion-2.5/avatar/cloth.js';
import {solid} from '../Companion-2.5/avatar/tissue.js';
import {baseline} from '../Companion-2.5/avatar/bust.js';
const close=(a,b,t=1e-8)=>assert(Math.abs(a-b)<t,[a,b].join(' vs '));
const vf=[0,0,1,-1,-1,0,1,-1,0,0,1,0],end=vf.slice();
end[2]=-1;
const hit=impact(vf,end,0,1,2,3,false,.01);
close(hit.t,.495);
assert(resolveImpact(hit,end,[1,0,0,0],.01));close(end[2],.01);
assert.deepEqual(end.slice(3),vf.slice(3));
const ee=[-.5,0,.5,.5,0,.5,0,-.5,0,0,.5,0],out=ee.slice();
out[2]=out[5]=-.5;
const crossed=impact(ee,out,0,1,2,3,true,.001);
close(crossed.t,.499);
resolveImpact(crossed,out,[1,1,0,0],.001);
close(out[2],.001);close(out[5],.001);
assert.equal(impact(ee,ee,0,1,2,3,true,.001),null);
const parallel=[0,0,0,1,0,0,0,1,0,1,1,0],through=parallel.slice();
through[7]=through[10]=-1;
close(impact(parallel,through,0,1,2,3,true,.01).t,.495);
const flat=[0,1,0,-1,0,0,1,0,0,1,0,0],collapse=flat.slice();collapse[1]=-1;
close(impact(flat,collapse,0,1,2,3,false,.002).t,.499);
close(ballTime(-1,0,0,2,0,0,.1),.45);
assert.equal(ballTime(-1,.2,0,2,0,0,.1),Infinity);
assert.equal(ballTime(1,0,0,1,0,0,.1),Infinity);
assert.equal(ballTime(.05,0,0,0,0,0,.1),0);
// Rotating guide with two positive endpoints but a negative interior.
const d=sweepPlane(.01,.01,-.06,.7);
assert(d>0);assert.equal(sweepPlane(.01,.01,.03,.7),0);
for(let i=0;i<=100;i++){
 const t=i/100;
 assert(.01*(1-t)**2-.06*t*(1-t)+.01*t*t+.7*d*t>=-1e-10)
}
const start=new Float64Array(3*4*4);
for(let y=0;y<4;y++)for(let x=0;x<4;x++)start.set([x,y,0],3*(x+4*y));
const m=new Float32Array(16),sim=selfSweep(4,4,.002);
m[15]=1;start.set([.6,.3,2],45);
const dest=start.slice();dest[47]=-2;
const result=sim(start,dest,m);
assert(result.resolved>0&&dest[47]>.0019);assert.deepEqual(dest.slice(0,45),start.slice(0,45));
const model=solid(baseline);
const q=new Float64Array([.001,-.002,.002,.0001,-.0003,.0001,.0001,-.0002,.0003]);
const grad=new Float64Array(9),tmp=grad.slice();
const energy=model.evaluate(q,grad);
assert(energy>0);
for(let i=0;i<9;i++){
 const right=q.slice(),left=q.slice();
 right[i]+=1e-7;left[i]-=1e-7;
 close((model.evaluate(right,tmp)-model.evaluate(left,tmp))/2e-7,grad[i],2e-7);
 const u=new Float64Array(9);u[i]=1e-8;model.evaluate(u,tmp);
 for(let j=0;j<9;j++)close(tmp[j]/1e-8,model.K[9*j+i],.002)
}
const twice=model.evaluate(q.map(x=>2*x),tmp);
assert(Math.abs(twice/energy-4)>.01);
console.log('PASS swept primitives, BVH response, moving planes, nonlinear energy derivative and rest tangent',twice/energy)

// Manufacture deforming trajectories from the contact outward. Every pair
// intersects at tau, independent of common drift or the endpoint distances.
let seed=51917;
function sample(){
 seed=(Math.imul(seed,1664525)+1013904223)>>>0;
 return seed/4294967296
}
let limited=0;
for(let i=0;i<2048;i++){
 const edge=i%2===1,tau=.05+.9*sample(),s=.1+.8*sample(),r=.1+.8*sample();
 const x=[],y=[];
 for(let k=0;k<3;k++){
  const b=sample()-.5,c=sample()-.5,d=sample()-.5;
  const a=edge?(c*(1-r)+d*r-s*b)/(1-s):b*(1-s)+s*(c*(1-r)+d*r);
  const drift=(sample()-.5)*10;
  for(const [j,q] of [a,b,c,d].entries()){
   const v=drift+sample()-.5;
   x[j*3+k]=q-tau*v;y[j*3+k]=q+(1-tau)*v
  }
 }
 const toi=impact(x,y,0,1,2,3,edge,.0008);
 assert(toi&&toi.t>=0&&toi.t<=tau+1e-8,'Missed constructed impact '+i);
 close(toi.normal.length(),1);
 limited+=Number(toi.limited)
}
console.log('PASS 2048 guaranteed moving contacts, conservative iteration limits',limited)

// Independently change only the interior guide coordinates. An invisible
// attachment spring, or projecting every vertex to the guide, fails this.
function suspended(offset){
 const s=sheet(12,6,{free:true,detached:true,bend:.00016,stretch:.000003});
 for(let i=0;i<s.mass.length;i++){
  const u=i%12;
  s.goal.set([u*.008,-Math.floor(i/12)*.008,0],3*i);
  if(u===0||u===11)s.mass[i]=0
 }
 s.step(0,'walk');
 for(let i=0;i<s.mass.length;i++)if(s.mass[i])s.goal[3*i+2]+=offset;
 for(let t=1;t<=40;t++)s.step(t/60,'walk');
 for(let i=0;i<s.mass.length;i++)if(!s.mass[i]){
  for(let j=3*i;j<3*i+3;j++)assert(s.x[j]===s.goal[j])
 }
 assert(s.x[3*5+1]<-.0001);
 return s.x
}
assert.deepEqual(suspended(0),suspended(.12));
console.log('PASS hanging cloth ignores interior guide motion and holds both sewn boundaries')

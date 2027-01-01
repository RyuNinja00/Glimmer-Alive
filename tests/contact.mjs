import assert from 'node:assert/strict';
import {bindControls,surface,gridIndex,sweepPair} from '../Companion-2.5/avatar/contact.js';
const tri=[0,1,2];
function panel(start,end,mass,label){
 const s=surface(new Float64Array(end),tri,mass,label);
 s.prev.set(start);s.fit();return s
}
const wall=[-1,-1,0,1,-1,0,0,1,0],a=panel(wall,wall,null,'lining');
const face=z=>[-.02,-.02,z,.02,-.02,z,0,.02,z];
const b=panel(face(.1),face(-.1),[1,1,1],'outer');
const report=sweepPair(a,b,{dt:.05,radius:.001,range:.2});
assert.equal(report.hits,3);assert(Math.abs(report.worst.toi-.495)<1e-6);
assert(Math.abs(report.penetrationMM-101)<1e-6);
assert(Math.abs(report.durationMS-.5)<1e-6);
assert(report.residualMM<1e-6);
assert.deepEqual([...a.x],wall);
for(let j=2;j<9;j+=3)assert(Math.abs(b.x[j]-.001)<1e-10);
const c=panel(face(.0005),face(.0005),[1,0,0],'pinned');
const stuck=sweepPair(a,c,{radius:.001,dt:.012});
assert.equal(stuck.durationMS,12);assert.equal(stuck.minMM,-.5);assert.equal(stuck.residualMM,.5);
assert.equal(c.x[2],.001);assert.equal(c.x[5],.0005);
const e=panel(face(0),face(0),[1,1,1],'coincident');
assert(sweepPair(e,a,{radius:.001,dt:.1}).hits>=3);
const edge=panel([-1,0,0,1,0,0,1,.2,-1],[-1,0,0,1,0,0,1,.2,-1],null,'hem');
const strip=z=>[0,-1,z,0,1,z,0,1.2,z+.2];
const cross=sweepPair(edge,panel(strip(1),strip(-1),[1,1,1],'strip'),{radius:.001,dt:.05,passes:0});
assert(cross.hits&&cross.worst.edge);
let seed=817,checks=0,contacts=0;
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
function sheet(w,h,z){
 const x=new Float64Array(w*h*3);
 for(let i=0;i<w*h;i++)x.set([(i%w)*.01,.01*(i/w|0),z+.002*rand()],i*3);
 const p=surface(x,gridIndex(w,h),null);
 for(let i=0;i<x.length;i++)x[i]+=.02*(rand()-.5);
 p.fit();return p
}
for(let i=0;i<60;i++){
 const p=sheet(7,4,0),q=sheet(5,6,rand()*.014);
 const fast=sweepPair(p,q,{passes:0,dt:1/30}),ref=sweepPair(p,q,{passes:0,dt:1/30,brute:true});
 assert.equal(fast.hits,ref.hits);
 assert(Math.abs(fast.penetrationMM-ref.penetrationMM)<1e-7);
 assert(Math.abs(fast.durationMS-ref.durationMS)<1e-7);
 assert.equal(fast.minMM,ref.minMM);checks+=fast.checks;contacts+=fast.hits
}
console.log('PASS disjoint triangles, pass-through, contact spans, rim, pins, collapsed motion and exhaustive pair comparison',{checks,contacts});

// Compare the lazily refitted large blocks against an exhaustive scan.
// Change the endpoints completely on the next frame to catch stale bounds.
for(let k=0;k<6;k++){
 const p=sheet(7,5,.003),q=sheet(15,9,0);
 const tiled=surface(q.x,q.index,null,'tiled',undefined,64);
 for(let i=0;i<3;i++){
  tiled.prev.set(q.prev);tiled.fit();
  const a=sweepPair(p,tiled,{passes:0}),b=sweepPair(p,q,{brute:true,passes:0});
  assert.equal(a.hits,b.hits);assert.equal(a.minMM,b.minMM);
  assert(Math.abs(a.penetrationMM-b.penetrationMM)<1e-8);
  q.prev.set(q.x);for(let j=2;j<q.x.length;j+=3)q.x[j]=.04*(rand()-.5)
 }
}
// A collision that hits only the interpolated centre should move the
// three unpinned corners and permanently update their solver coordinates.
const rendered=panel(face(.1),face(-.1),null,'rendered');
rendered.refs=[4,4,4];
let corrected;
const sim={x:new Float64Array(12),mass:[0,1,1,1],correct:x=>corrected=x};
bindControls(rendered,sim,2,2,2);
rendered.begin({x:0,y:0,z:0});
const feedback=sweepPair(rendered,a,{radius:.001});
rendered.commit();
assert(feedback.hits===3&&feedback.residualMM<1e-8);
assert.equal(corrected[2],0);
for(const i of [5,8,11])assert(Math.abs(corrected[i]-.101*4/3)<1e-8);
console.log('PASS lazy refit, changing bounds and contact on an interpolated vertex');

const bound=panel(face(.1),face(-.1),null,'bounded');
bound.refs=[4,4,4];
bindControls(bound,sim,2,2,2,.018);bound.begin({x:0,y:0,z:0});
const limited=sweepPair(bound,a,{radius:.001});
bound.commit();
assert(limited.residualMM>80);
assert(Math.max(...corrected)<=.01800001);
console.log('PASS infeasible constraint bounded and reported');

// True interior minimum midway through the frame, with both endpoints
// outside the measurement radius. The clearance bounds include zero
// physical distance and subtract the guard radius once.
const during=sweepPair(a,panel(face(.08),face(-.07),null,'dart'),{measure:true,passes:0,radius:.001,range:.0025});
assert(during.bounded&&!during.sweptBounded);
assert(during.sweptMM<-.989&&during.sweptLowMM>=-1&&during.sweptLowMM<=during.sweptMM);
assert(during.sweptMM-during.sweptLowMM<.011&&!during.uncertain);
// The surface against itself must skip incident primitives and visit
// every other pair once. Include a fold with a shared material edge.
for(let i=0;i<18;i++){
 const row=sheet(7,5,0);
 const x=sweepPair(row,row,{measure:true,passes:0,range:.0025,dt:.04});
 const y=sweepPair(row,row,{measure:true,brute:true,passes:0,range:.0025,dt:.04});
 assert.equal(x.hits,y.hits);assert.equal(x.minMM,y.minMM);
 assert(Math.abs(x.durationMS-y.durationMS)<1e-6&&x.durationMS<=40.000001);
 assert(x.sweptLowMM<=y.sweptMM+1e-6&&y.sweptLowMM<=x.sweptMM+1e-6);
 assert(x.sweptLowMM<=x.sweptMM)
}
const single=panel(wall,wall,null,'single');
assert.equal(sweepPair(single,single,{passes:0}).hits,0);
console.log('PASS moving minimum, fold ownership and contact interval bounds');

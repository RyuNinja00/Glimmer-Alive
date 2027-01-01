import assert from 'node:assert/strict';
import {live,state} from './studio-rig.mjs';
import {skinned,sweepPair,surface} from '../Companion-2.5/avatar/contact.js';
import {Vector3} from '../Companion-2.5/avatar/three.js';
const m=live.foundation,rig=live.rig,p=m.geometry.attributes.position;
console.time('prep');
const exact=skinned(m),fast=skinned(m,null,'bounded',true);
const origin=new Vector3();
exact.capture(origin,true);fast.capture(origin,true);
console.timeEnd('prep');
let a=0,b=0,count=0,tight=1,blocks=0,error=0;
const tri=[0,1,2],site=m.geometry.index.array;
const targets=[];
for(let i=0;i<site.length&&targets.length<80;i+=3222){
 const id=site[i];
 if(p.getY(id)>.5&&p.getY(id)<1.41)targets.push(i/3)
}
for(let k=0;k<42;k++){
 const key=['walk','sit','stand','lean','reach','sit','walk'][k/6|0];
 state.time+=.113;
 if(k%12===0)live.setStudioShape({motion:true,size:[50,130,145,100][k/12]});
 live.pose(state,{expression:'neutral'},key,false,0,true);
 rig.bones.hips.getWorldPosition(origin);
 const reset=!k||k===30;
 let t=performance.now();exact.capture(origin,reset);a+=performance.now()-t;
 t=performance.now();fast.capture(origin,reset);b+=performance.now()-t;
 if(k%3===1)continue;
 for(let i=0;i<fast.low.length;i++){
  if(fast.left[i]||fast.high[i]===fast.low[i])continue;
  for(let j=fast.low[i];j<fast.high[i];j++){
   const f=fast.ids[j];
   for(let u=0;u<3;u++){
    const id=3*fast.index[3*f+u];
    for(let h=0;h<3;h++){
     const d=Math.min(exact.x[id+h],exact.prev[id+h])-fast.boxes[6*i+h];
     const e=fast.boxes[6*i+h+3]-Math.max(exact.x[id+h],exact.prev[id+h]);
     tight=Math.min(tight,d,e);
     if(tight<0)throw Error([k,i,f,id,h,d,e].join(' '))
    }
   }
   count++
  }
  blocks++
 }
 for(let j=0;j<4;j++){
  const f=targets[(k*4+j)%targets.length];
  const q=new Float64Array(9),s=surface(q,tri,null,'probe');
  for(let u=0;u<3;u++){
   const id=exact.index[3*f+u]*3;
   for(let h=0;h<3;h++){
    const dx=h===k%3?.005:.00033;
    s.x[3*u+h]=exact.x[id+h]+dx;
    s.prev[3*u+h]=exact.prev[id+h]-dx;
   }
  }
  s.fit();
  const A=sweepPair(s,exact,{dt:.04,passes:0}),B=sweepPair(s,fast,{dt:.04,passes:0});
  for(const key of ['minMM','penetrationMM','durationMS','hits','residualMM'])assert(Math.abs(A[key]-B[key])<1e-7,key+' '+A[key]+' '+B[key])
 }
 if(k%6===0){
  fast.materialize();
  for(let i=0;i<exact.x.length;i++)error=Math.max(error,Math.abs(exact.x[i]-fast.x[i]),Math.abs(exact.prev[i]-fast.prev[i]))
 }
}
assert(blocks>0&&count>0&&tight>=0);
console.log('PASS full body enclosures, late activation, correction, cut and sampled hits',{count,tight,blocks,error,eager:a/42,bounded:b/42});assert(error<1e-9);
live.dispose()

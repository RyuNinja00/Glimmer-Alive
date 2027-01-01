// Force pass-through on real, moving pieces of the render mesh. The test
// patch is a narrow triangle, independently swept in both directions.
import assert from 'node:assert/strict';
import {Vector3} from '../Companion-2.5/avatar/three.js';
import {live,state} from './studio-rig.mjs';
import {skinned,surface,sweepPair} from '../Companion-2.5/avatar/contact.js';
const m=live.foundation,origin=new Vector3();
const {skinPoint:p}=m.geometry.attributes;
const patches=[];
for(const [name,x,y,z] of [
 ['left hand',.278,.828,.147],['right hand',-.298,.825,.128],
 ['left axilla',.126,1.228,.02],['right axilla',-.146,1.228,.015],
 ['lap',.081,.685,.096],['forearm',.189,1.032,.067]
]){
 let id=-1,best=1;
 const v=new Vector3(x,y,z),q=new Vector3();
 for(let i=0;i<p.count;i++){
  const r=q.fromBufferAttribute(p,i).distanceTo(v);
  if(r<best){id=i;best=r}
 }
 assert(best<.05);
 v.fromBufferAttribute(p,id);
 const patch=skinned(m,i=>q.fromBufferAttribute(p,i).distanceTo(v)<.013,name);
 assert(patch.index.length>99);
 patches.push(patch)
}
const opts={range:.0025,radius:.00065,measure:true,dt:1/15,passes:0};
let probes=0,min=Infinity,spans=0,faces=0,depth=0;
for(let frame=0;frame<15;frame++){
 state.time=frame/15;
 live.pose(state,{expression:'neutral'},frame<4?'walk':frame<10?'sit':'reach',false,0,true);
 for(const patch of patches){
  patch.capture(origin,!frame);
  if(!frame||![1,4,7,10,12,14].includes(frame))continue;
  const k=3*(patch.index.length/6|0);
  const at=t=>[0,1,2].map(j=>{
   const i=patch.index[k+j]*3;
   return new Vector3().fromArray(patch.prev,i).lerp(new Vector3().fromArray(patch.x,i),t)
  });
  const [a,b,c]=at(.5),n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
  assert(n.lengthSq()>.999);
  const tangent=c.clone().sub(b).normalize().multiplyScalar(.002);
  const bitangent=n.clone().cross(tangent);
  function trace(t){
   const [a,b,c]=at(t);
   const q=a.add(b).add(c).multiplyScalar(1/3).addScaledVector(n,.081*(t?1:-1));
   return Float64Array.of(...q,...q.clone().add(tangent),...q.clone().add(bitangent))
  }
  const panel=surface(trace(1),[0,1,2],null,'test triangle');
  panel.prev.set(trace(0));panel.fit();
  const r=sweepPair(panel,patch,opts),brute=sweepPair(panel,patch,{...opts,brute:true});
  assert(r.hits>0&&r.hits===brute.hits,JSON.stringify(r));
  assert(Math.abs(r.durationMS-brute.durationMS)<1e-6&&r.durationMS>0);
  assert(r.sweptMM<-.639&&r.sweptLowMM<=r.sweptMM&&!r.sweptBounded);
  assert(r.penetrationMM>0);
  probes++;min=Math.min(min,r.sweptLowMM);spans+=r.durationMS;faces+=patch.index.length/3;
  depth=Math.max(depth,r.penetrationMM)
 }
}
assert.equal(probes,36);
console.log('PASS fast manufactured contacts against moving skinned mesh',{probes,faces,min,spans,depth});
live.dispose()

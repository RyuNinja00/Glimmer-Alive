import assert from 'node:assert/strict';
import {live,state} from './studio-rig.mjs';
import {Vector3} from '../Companion-2.5/avatar/three.js';
const {rig,foundation}=live,{bones}=rig;
const feet=[[],[]],p=foundation.geometry.attributes.position,vertex=new Vector3();
for(let i=0;i<p.count;i++)if(p.getY(i)<.023)feet[+(p.getX(i)>0)].push(i);
let last,previous,drift=0,step=0,frames=0;
for(const [name,n] of [['stand',25],['reach',17],['sit',65],['stand',66]]){
 for(let i=0;i<n;i++){
  state.time+=1/60;
  live.pose(state,{expression:'neutral'},name,false,0,true);
  const hand=bones.leftHand.getWorldPosition(new Vector3());
  if(last){
   const speed=hand.clone().sub(last).multiplyScalar(60);
   if(!i&&name==='sit'){
    // Before carrying the outgoing tangent, a moving hand stopped
    // within one frame even part way through an interrupted reach.
    assert(previous.length()>1);
    assert(speed.dot(previous)>previous.lengthSq()*.70);
    step=previous.distanceTo(speed)
   }
   previous=speed
  }
  last=hand;
  for(const [k,side] of ['right','left'].entries()){
   const key=side+'Foot',foot=bones[key].getWorldPosition(vertex);
   drift=Math.max(drift,foot.distanceTo(rig.positions[key]));
   let low=Infinity;
   for(const id of feet[k]){
    vertex.fromBufferAttribute(p,id);
    low=Math.min(low,foundation.applyBoneTransform(id,vertex).y)
   }
   assert(Math.abs(low)<.0005,`${side} sole ${low*1000} mm at ${name} frame ${i}`)
  }
  frames++
 }
}
assert(drift<.0005);
live.dispose();
console.log('PASS planted soles and velocity through retargeting',{frames,step,drift});

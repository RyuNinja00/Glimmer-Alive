import assert from 'node:assert/strict';
import {live,teal,state} from './studio-rig.mjs';
import {Vector3} from '../Companion-2.5/avatar/three.js';
const {rig,foundation}=live;
const g=foundation.geometry,{position:p,skinWeight:w,skinIndex:si}=g.attributes;
// A weight switch at the knee left part of the inner thigh attached to
// the pelvis during a planted stance. Check each side, including the rim.
for(let i=0;i<p.count;i++)if(p.getY(i)<.70){
 for(let j=0;j<2;j++)if(rig.skeleton.bones[si.array[4*i+j]].name==='hips')assert.equal(w.array[4*i+j],0)
}
live.wear(teal,true);
const at=()=>rig.bones.leftHand.getWorldPosition(new Vector3());
const update=(stance,dt,held=false)=>{
 state.time+=dt;live.pose(state,{expression:'neutral'},stance,held,0,true)
};
update('walk',0);
const first=live.motion.serial;
let last=at(),maximum=0;
for(const [stance,n] of [['walk',10],['reach',28],['lean',24],['sit',34],['stand',10],['reach',8],['sit',34]]){
 for(let i=0;i<n;i++){
  update(stance,1/30);
  const move=last.distanceTo(at());
  maximum=Math.max(maximum,move);assert(move<.134,[stance,i,move].join(' '));last=at();
  assert.equal(live.motion.serial,first);
  assert(live.scene.getObjectByName('Draped neckline').userData.cloth.checks>0);
  assert(foundation.userData.tissue().every(t=>t.low>.84&&t.high<1.16))
 }
 if(n>28)assert(!live.motion.blending)
}
assert.equal(live.motion.sit,1);
update('reach',.6);assert.equal(live.motion.reach,1);assert(live.motion.serial>first);
assert.equal(live.scene.getObjectByName('Draped neckline').userData.cloth.checks,0);
update('sit',.01,true);assert.equal(live.motion.sit,1);
live.dispose();
console.log('PASS continuous pose history, planted thigh, interruption, pause and teleport. Max hand step (mm)',1000*maximum);

// Exercise the real starter with a controlled clock. No model or GPU needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3,PerspectiveCamera} from '../Companion-2.5/avatar/three.js';
import {parse,dispose,presence,advancePresence} from '../Companion-2.5/avatar/view.js';
import {capturePose,frameDue,moveBody} from '../Companion-2.5/avatar/motion.js';
import {projectLock} from '../Companion-2.5/avatar/hair.js';
import {fields,dress} from '../Companion-2.5/avatar/design.js';

for(const hz of [60,90,120,144,165]){
 for(const studio of [false,true]){
  const clock={},frames=[];
  for(let i=0;i<hz*10;i++)if(frameDue(clock,1000*i/hz,studio))frames.push(i);
  const expected=studio?60:30;
  assert.equal(frames.length,10*expected);
  for(let i=1;i<frames.length;i++)assert(Math.abs(frames[i]-frames[i-1]-hz/expected)<1.01)
 }
}
const clock={};
for(let i=0;i<65;i++)frameDue(clock,i*50,true);
assert(clock.slow);
for(let i=1;i<=320;i++)frameDue(clock,3200+i*1000/60,true);
assert(!clock.slow);
assert(frameDue(clock,50000,true)&&!frameDue(clock,50002,true));
console.log('PASS callback pacing at 60/90/120/144/165 Hz, reduced cadence, recovery and suspension');

const target={weights:{happy:.4},roll:.05,pitch:-.05};
function aim(fps){
 const a=presence(()=>.5,true);
 for(let i=0;i<fps/10;i++)advancePresence(a,1/fps,target,.19,.04,0,false);
 assert(a.eyeX>a.headX&&a.headX>0);
 const before=a.headX;
 advancePresence(a,.00001,target,-.21,0,0,false);
 assert(a.headX>before&&a.headX-before<.00003,'retarget preserves head velocity');
 for(let i=0;i<fps/2;i++)advancePresence(a,1/fps,target,-.21,-.06,0,false);
 const result=[a.headX,a.headY,a.eyeX,a.eyeY,a.roll,a.pitch];
 advancePresence(a,.1,target,0,0,0,true);
 assert.deepEqual(a.speeds,{});
 return result
}
const ref=aim(30);
for(const hz of [60,90,120])assert(aim(hz).every((x,i)=>Math.abs(x-ref[i])<1e-10));
console.log('PASS gaze reversal, reset and rate independence');

const start=new Vector3(),axis=new Vector3(.15,.01,0),delta=new Vector3();
for(const x of [-.008,0,.072,.15,.16]){
 const p=new Vector3(x,x/15,0);
 projectLock(p,start,axis,.05,delta,true);
 const closest=axis.clone().multiplyScalar(Math.min(1,Math.max(0,p.dot(axis)/axis.lengthSq())));
 assert(Math.abs(p.distanceTo(closest)-.05)<1e-7)
}
const lock=new Vector3();
projectLock(lock,start,new Vector3(),.05,delta,false);
assert.equal(lock.z,-.05);
console.log('PASS capsule sides, endpoints, centerline and zero length');

globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const src=readFileSync(new URL('../Companion-2.5/avatar/selene.vrm',import.meta.url));
const m=await parse(src.buffer.slice(src.byteOffset,src.byteOffset+src.byteLength),true);
const home=Object.fromEntries(Object.entries(fields(m)).filter(([k])=>k!=='motif').map(([k,values])=>[k,values[0]]));
const b=m.bones,world=bone=>bone.getWorldPosition(new Vector3());
function reset(){
 for(const [bone,base] of m.cache){
  bone.position.copy(base.p);bone.quaternion.copy(base.q)
 }
 m.pose()
}
assert.equal(m.wardrobe.figure,3);
dress(m,home,false);reset();
const width=(a,z)=>world(b[a]).distanceTo(world(b[z]))/m.stage.scale.y;
const shoulder=width('leftUpperArm','rightUpperArm'),stance=width('leftFoot','rightFoot');
assert(shoulder>.260&&shoulder<.279&&stance>.17&&stance<.19);
assert(world(b.leftShoulder).y>world(b.leftUpperArm).y+.02);
for(const finish of ['cotton','velvet','ribbed','satin']){
 dress(m,{...home,finish},false);
 for(const mat of m.fabrics)assert(mat.isMeshPhysicalMaterial&&mat.sheen>0&&mat.metalness===0)
}
const camera=new PerspectiveCamera();
const rest=b.leftUpperArm.quaternion.clone(),blend=capturePose(m,camera);
const goal=rest.clone();
b.leftUpperArm.rotateZ(.84);goal.copy(b.leftUpperArm.quaternion);
for(let i=1;i<=21;i++){
 b.leftUpperArm.quaternion.copy(goal);camera.position.x=1;
 blend(.02);
 assert(Math.abs(b.leftUpperArm.quaternion.angleTo(rest)/.84-camera.position.x)<1e-6);
 if(i===1)assert(camera.position.x>0&&camera.position.x<.002)
}
assert.equal(camera.position.x,1);
console.log('PASS shoulder slope, stance, four fabrics and pose interpolation');

for(const adjustments of [{},{legs:'shorter',hips:'full'},{legs:'longer',hips:'slim'}]){
 dress(m,{...home,...adjustments},false);reset();
 const feet=[b.leftFoot,b.rightFoot],floor=feet.map(p=>world(p).y);
 const high=[0,0],landed=[0,0],prev=[];
 for(let i=0;i<360;i++){
  reset();moveBody(m,{time:i/60},'walk',false);
  const y=feet.map((f,j)=>{
   const pos=world(f),h=pos.y-floor[j];
   if(i)assert(prev[j].distanceTo(pos)<.015,'discontinuous ankle');
   prev[j]=pos;
   high[j]=Math.max(high[j],h);
   if(Math.abs(h)<1e-6)landed[j]++;
   return h
  });
  assert(Math.abs(Math.min(...y))<1e-6,'support foot must stay at floor height')
 }
 assert(high.every(h=>h>.045&&h<.08)&&landed.every(n=>n>160&&n<200))
}
dispose(m);
console.log('PASS alternating swing and floor contact across 1,080 walking poses')

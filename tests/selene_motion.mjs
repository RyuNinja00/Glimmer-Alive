// Run with node tests/selene_motion.mjs. The browser suite handles actual image
// decoding. This test exercises the shipped Selene rig and authored morph binds.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3,Quaternion} from '../Companion-2.5/avatar/three.js';
import {parse,dispose,presence,advancePresence,expressionTarget} from '../Companion-2.5/avatar/view.js';
import {moveBody,moveFace,details,orbitGaze,focus} from '../Companion-2.5/avatar/motion.js';
import {fields,dress} from '../Companion-2.5/avatar/design.js';

globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const data=readFileSync(new URL('../Companion-2.5/avatar/selene.vrm',import.meta.url));
const m=await parse(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),true);
const b=m.bones;
const options=fields(m);
const home=Object.fromEntries(Object.entries(options).filter(([k])=>k!=='motif').map(([k,v])=>[k,v[0]]));
const anchors=['leftFoot','rightFoot','leftToes','rightToes'];
const world=key=>b[key].getWorldPosition(new Vector3());
function reset(){
 for(const [bone,base] of m.cache){
  bone.position.copy(base.p);bone.quaternion.copy(base.q)
 }
 m.pose()
}
function seed(){
 let n=31;
 return ()=>{n=n*16807%2147483647;return n/2147483647}
}
assert(Math.abs(orbitGaze(.18)+.18)<1e-8);
assert(Math.abs(orbitGaze(-.18+6*Math.PI)-.18)<1e-8);
assert.equal(Math.abs(orbitGaze(Math.PI/2)),0);
assert.equal(Math.abs(orbitGaze(Math.PI)),0);
assert(Math.abs(orbitGaze(.8))<.3);
const directed=presence(seed());
directed.blinkAt=.12;directed.glanceAt=.05;focus(directed,true);
assert.equal(directed.blinkAt,.62);
const quiet=expressionTarget('auto','quiet',m.exp);
for(let i=0;i<6;i++)advancePresence(directed,.1,quiet,.18,0,0,false);
assert.equal(directed.glance,0);
assert(directed.eyeX>.17);
advancePresence(directed,.066,quiet,0,0,0,false);focus(directed,true);
assert.equal(directed.blinkAt,.62);
assert(advancePresence(directed,.023,quiet,0,0,0,false)>.97);
console.log('PASS orbit contact, rear release, focus window and uninterrupted blink');
const playful=expressionTarget('auto','playful',m.exp);
for(const key of details)assert(m.exp[key].some(binding=>binding.obj.name==='body'),key);
let drift=0;
for(const changes of [{},{legs:'shorter',hips:'full',feet:'larger',stature:'shorter'},
 {legs:'longer',hips:'slim',feet:'smaller',stature:'longer'}]){
 const x={...home,...changes};
 dress(m,x,false);reset();
 const foot=anchors.map(world),a=presence(seed());
 let left=0,right=0;
 const motion=['spine','chest','leftShoulder','rightHand','leftIndexIntermediate','neck'];
 const reference=motion.map(key=>b[key].quaternion.clone());
 const moving=new Set();
 for(let frame=0;frame<600;frame++){
  reset();
  const blink=advancePresence(a,1/30,playful,0,0,0,false),value={blink};
  moveBody(m,a,'stand',false);
  moveFace(m,a,x,false,value);
  const hip=world('hips').x;
  left=Math.min(left,hip);right=Math.max(right,hip);
  for(let i=0;i<anchors.length;i++){
   drift=Math.max(drift,world(anchors[i]).distanceTo(foot[i]));
   assert(b[anchors[i]].getWorldQuaternion(new Quaternion()).angleTo(new Quaternion())<1e-6)
  }
  for(let i=0;i<motion.length;i++){
   const rot=b[motion[i]].quaternion;
   if(frame===0)reference[i].copy(rot);
   else if(rot.angleTo(reference[i])>.005)moving.add(motion[i])
  }
  // A posture change must not pull the eye target along with the head.
  const gaze=new Vector3(0,0,1).applyQuaternion(b.leftEye.getWorldQuaternion(new Quaternion()));
  assert(Math.abs(Math.atan2(gaze.x,gaze.z)-(a.eyeX+a.fixX-.014))<1e-6);
  assert(Math.abs(Math.asin(-gaze.y)-(.039+a.eyeY+a.fixY))<1e-6);
  assert(Object.values(value).every(w=>Number.isFinite(w)&&w>=0&&w<=1))
 }
 assert.equal(moving.size,motion.length);
 assert(left<-.016&&right>.016&&left>-.035&&right<.035)
}
assert(drift<1e-6);
console.log('PASS planted ankles and toes, shifting weight and gaze compensation across 1,800 samples. Maximum joint drift',drift,'m');

dress(m,home,false);
const a=presence(seed());a.face={happy:.4};a.time=3;a.returned=2.8;
function face(state,look=home,blink=0){
 reset();
 const value={blink};moveFace(m,state,look,false,value);return value
}
const returnLook=face(a),rest=face({...a,returned:-10});
assert.equal(rest.blink,.085);
assert.equal(face(a,home,1).blink,1);
assert.equal(face({...a,face:{surprised:.24}}).blink,0);
assert.deepEqual(face(a,{...home,expression:'neutral'}),{blink:0});
assert.deepEqual(face(a,{...home,expression:'happy'}),{blink:0});
assert(returnLook.browOuterUpLeft>rest.browOuterUpLeft);
assert(returnLook.mouthSmileLeft>returnLook.mouthSmileRight);
assert(face({...a,mouth:.8}).mouthSmileLeft<returnLook.mouthSmileLeft*.21);
assert(face({...a,eyeY:.05}).blink>rest.blink);
const clock=a.time;
advancePresence(a,1/30,playful,.1,.1,.8,true);
assert.equal(a.time,clock);assert.equal(a.mouth,0);
function timeline(fps){
 const a=presence(seed()),closure=[],returns=new Set(),fixations=new Set();
 let n=0;
 for(let i=0;i<60*fps;i++){
  const blink=advancePresence(a,1/fps,playful,0,0,0,false);
  if(blink>.35)n++;
  else if(n){closure.push(n/fps);n=0}
  returns.add(a.returned);
  fixations.add(a.fixX)
 }
 assert(closure.length>8&&closure.length<28);
 assert(Math.max(...closure)-Math.min(...closure)>.02);
 assert(fixations.size>45&&returns.size>7);
 return [closure.length,returns.size,fixations.size]
}
assert.deepEqual(timeline(30),timeline(120));
console.log('PASS seeded blink variation and saccades, eyelid bias, coordinated smile, speech attenuation, manual overrides and pause');
dispose(m);

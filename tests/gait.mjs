import assert from 'node:assert/strict';
import {Vector3} from '../Companion-2.5/avatar/three.js';
import {live,state} from './studio-rig.mjs';
import {gait} from '../Companion-2.5/avatar/motion.js';
import {duration} from '../Companion-2.5/avatar/walk-data.js';

const {bones}=live.rig,mesh=live.foundation,p=mesh.geometry.attributes.position;
const v=new Vector3(),feet=[[],[]];
for(let i=0;i<p.count;i++)if(p.getY(i)<.067)feet[+(p.getX(i)>0)].push(i);
const eps=1e-6;
for(const [name,v] of Object.entries(gait(0))){
 const a=gait(duration-eps)[name],b=gait(eps)[name];
 assert(Math.abs(gait(duration)[name]-v)<1e-9,name);
 assert(Math.abs((v-a)-(b-v))/eps<.01,name+' speed at loop seam')
}
function height(ids){
 let low=Infinity;
 for(const i of ids){
  v.fromBufferAttribute(p,i);
  low=Math.min(low,mesh.applyBoneTransform(i,v).y)
 }
 return low
}
assert(live.captured);
const results=[];
for(const hz of [24,60,120]){
 const peak=[0,0],contact=[0,0];
 let last,change=0,maximum=0,minimum=1;
 for(let i=0;i<=Math.ceil(hz*duration*2);i++){
  state.time=i/hz;
  live.pose(state,{expression:'neutral'},'walk',false,0,true);
  const low=feet.map(height);
  low.forEach((h,j)=>{
   peak[j]=Math.max(h,peak[j]);
   if(Math.abs(h)<.0002)contact[j]++
  });
  maximum=Math.max(maximum,Math.min(...low));
  minimum=Math.min(minimum,...low);
  const at=bones.leftHand.getWorldPosition(new Vector3());
  if(last)change=Math.max(change,last.distanceTo(at)*hz);
  last=at
 }
 assert(minimum>-.0001&&maximum<.0002,JSON.stringify({hz,minimum,maximum}));
 assert(peak.every(x=>x>.035&&x<.059)&&contact.every(n=>n>hz*.95));
 assert(change<1.8);
 results.push({hz,peak,contact,minimum,maximum,change})
}
// Rolling contact against the in-place walking surface. Check the
// horizontal velocity of an actual point on the sole while load-bearing.
// Following the lowest *index* alone counts the heel-to-ball pivot as a slide.
for(const hz of [30,60,120]){
 let worst=0,n=0,clearance=Infinity;
 const u=new Vector3(),points=feet.map(()=>({id:0,z:0,low:Infinity}));
 const count=[0,0];
 for(let i=0;i<Math.ceil(hz*duration*2);i++){
  state.time=i/hz;
  live.pose(state,{expression:'neutral'},'walk',false,0,true);
  const ankles=[bones.leftFoot,bones.rightFoot].map(b=>b.getWorldPosition(new Vector3()));
  const lane=ankles[0].x-ankles[1].x;
  assert(lane>.128&&lane<.140);
  clearance=Math.min(clearance,lane);
  for(const [j,ids] of feet.entries()){
   const q=points[j];
   let h=Infinity,k,z;
   for(const id of ids){
    mesh.applyBoneTransform(id,u.fromBufferAttribute(p,id));
    if(u.y<h){h=u.y;k=id;z=u.z}
   }
   if(q.low<.0001&&h<.0001){
    const dz=mesh.applyBoneTransform(q.id,u.fromBufferAttribute(p,q.id)).z-q.z;
    const slip=Math.abs(dz*hz+.7192);
    worst=Math.max(worst,slip);n++;count[j]++
   }
   q.low=h;q.id=k;q.z=z
  }
 }
 console.log('Loaded sole speed (m/s)',{hz,n,worst,clearance});
 assert(count.every(k=>k>hz*.9)&&worst<.025)
}
// Rest-length-only IK previously held the front knee near 27 degrees
// on contact. Compare both chains against the measured flexion over
// a complete cycle, including the transfer through double support.
const capture=[],lift=[];
for(let i=0;i<144;i++){
 state.time=duration*i/144;
 live.pose(state,{expression:'neutral'},'walk',false,0);
 const target=gait(state.time);
 lift.push(bones.hips.getWorldPosition(new Vector3()).y);
 for(const [name,suffix] of [['left','L'],['right','R']]){
  const [a,b,c]=['UpperLeg','LowerLeg','Foot'].map(k=>bones[name+k].getWorldPosition(new Vector3()));
  const angle=a.sub(b).angleTo(b.sub(c));
  capture.push((angle-target['knee'+suffix])*180/Math.PI)
 }
}
const rms=Math.sqrt(capture.reduce((s,x)=>s+x*x,0)/capture.length);
const peakError=Math.max(...capture.map(Math.abs));
const accel=Math.max(...lift.map((x,i)=>Math.abs(lift[(i+1)%144]+lift[(i+143)%144]-2*x)*(144/duration)**2));
console.log('Bilateral knee RMS and peak (deg), vertical peak acceleration (m/s²)',rms,peakError,accel);
assert(rms<4.5&&peakError<10.5&&accel<6);
state.time=.91;live.pose(state,{expression:'neutral'},'walk',false,0);
const start=bones.leftFoot.getWorldPosition(v).z;
live.captured=false;
live.pose(state,{expression:'neutral'},'walk',false,0);
assert(Math.abs(start-bones.leftFoot.getWorldPosition(v).z)>.015);
// Switching methods shouldn't teleport the ankle. Interrupt a switch
// twice while the old method is still contributing to the pose.
// The extended stride itself can cover more than 20 mm per frame.
 // Isolate a switch discontinuity by comparing consecutive increments.
let last,velocity,step=0,delta=0;
live.captured=true;
for(let i=0;i<125;i++){
 if([7,20,35,86].includes(i))live.captured=!live.captured;
 state.time=(i+.5)/60;
 live.pose(state,{expression:'neutral'},'walk',false,0,true);
 const feet=[bones.leftFoot,bones.rightFoot].map(b=>b.getWorldPosition(new Vector3()));
 if(last){
  const next=feet.map((f,j)=>f.clone().sub(last[j]));
  for(let j=0;j<2;j++){
   step=Math.max(step,next[j].length());
   if(velocity)delta=Math.max(delta,next[j].distanceTo(velocity[j]))
  }
  velocity=next
 }
 last=feet
}
assert(step<.030&&delta<.011,'ankle step / change (m) '+[step,delta]);
console.log('Maximum ankle step during gait changes (mm)',step*1000,'change',delta*1000);
live.dispose();
console.log('PASS gait seam, support, speed and procedural alternative',results);

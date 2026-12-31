// Drive the rib anchors with a recorded-style synthetic path. Never use
// captures or account state for stability and timing tests.
import assert from 'node:assert/strict';
import {Bone,Vector3} from '../Companion-2.5/avatar/three.js';
import {dynamics,baseline} from '../Companion-2.5/avatar/bust.js';
const bone=new Bone(),sim=dynamics(bone);
for(const size of [49,146,NaN,Infinity,'85',100.1,undefined])
 assert.throws(()=>sim.set({size,motion:true}));
assert.throws(()=>sim.set({size:100,motion:1}));
assert.deepEqual(sim.settings,baseline);

function run(fps,size,plan,motion=true){
 sim.set({size,motion});sim.garment(plan);
 const points=[];
 for(let i=0;i<=fps*4;i++){
  const t=i/fps,stride=5.18*t;
  bone.position.set(.016*Math.sin(stride),-.006*Math.cos(2*stride),0);
  bone.rotation.set(0,.125*Math.cos(stride),.013*Math.sin(stride));
  sim.step(t,'walk',false);
  if(i%(fps/15)===0&&i>=fps)points.push(sim.sides[0].offset.clone())
 }
 return {points,peak:Math.max(...points.map(v=>v.length()))}
}
const soft={bodice:'fitted',neckline:'straps'},structured={bodice:'corset'};
const small=run(60,50,soft),large=run(60,145,soft),supported=run(60,145,structured);
console.log('Peak local travel, mm',...[small,large,supported].map(s=>(s.peak*1000).toFixed(2)));
assert(small.peak>.0005&&large.peak>small.peak*1.5&&large.peak<.018);
assert(supported.peak<large.peak*.8);
assert.equal(run(60,100,soft,false).peak,0);
for(const hz of [15,30,60,120]){
 const reference=run(120,145,soft),sample=run(hz,145,soft);
 const err=Math.max(...sample.points.map((v,i)=>v.distanceTo(reference.points[i])));
 console.log(hz,'Hz, max difference from 120 Hz in mm',(err*1000).toFixed(3));
 assert(err<.0008)
}
sim.set(baseline);
for(let i=0;i<180;i++){
 const t=i/60;
 bone.position.set(0,.025*Math.min(t,.4),0);
 bone.rotation.set(0,0,0);
 sim.step(t,'stand',false)
}
assert(sim.sides.every(s=>s.offset.length()<1e-6));
bone.rotation.x=.15;
for(let i=180;i<300;i++)sim.step(i/60,'lean',false);
assert(sim.sides.every(s=>s.offset.z>.001));
for(const [time,stance,held] of [[5,'sit',false],[55,'sit',false],[0,'sit',false],[.02,'sit',true],[NaN,'sit',false]]){
 bone.position.y-=.3;sim.step(time,stance,held);
 for(const s of sim.sides)assert(s.delta.equals(new Vector3()))
}
console.log('PASS size validation, support, frame rates, gravity, settling, pause and discontinuities')

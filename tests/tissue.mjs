// Manufactured loads, no photos, user sessions or graphics required.
import assert from 'node:assert/strict';
import {Vector3,Bone} from '../Companion-2.5/avatar/three.js';
import {solid} from '../Companion-2.5/avatar/tissue.js';
import {baseline,dynamics} from '../Companion-2.5/avatar/bust.js';
import {sheet} from '../Companion-2.5/avatar/cloth.js';
import {coupling} from '../Companion-2.5/avatar/coupling.js';

function positive(a){
 // Check every pivot of the Cholesky decomposition.
 const l=new Float64Array(81);
 for(let i=0;i<9;i++)for(let j=0;j<=i;j++){
  let v=a[9*i+j];
  assert(Math.abs(v-a[9*j+i])<1e-9);
  for(let k=0;k<j;k++)v-=l[9*i+k]*l[9*j+k];
  if(i===j)assert(v>0);
  l[9*i+j]=i===j?Math.sqrt(v):v/l[9*j+j]
 }
}
let low=1,high=1,guards=0,frames=0;
for(const size of [50,100,145])for(const width of [-100,100])
for(const drop of [-100,100])for(const fullness of [-100,100]){
 const model=solid({...baseline,size,width,drop,fullness}),b=model.state();
 assert.equal(b.stats.elements,288);assert(b.stats.volume>0);
 positive(model.mass);positive(model.K);
 for(let i=0;i<180;i++){
  const a=i/10;
  // Exercise both free and supported boundary conditions.
  b.external[6]=.01*Math.cos(a*.7);
  b.integrate(1/[15,60,30,120][i%4],new Vector3(Math.sin(a),1.6*Math.cos(2*a),Math.sin(a*.73)),i<90?1:1.43);
  const s=b.stats;
  assert(s.low>.84&&s.high<1.16);assert(b.q.every(Number.isFinite));
  low=Math.min(low,s.low);high=Math.max(high,s.high);frames++
 }
 guards+=b.stats.guards;
 b.external[4]=1e3;b.integrate(.06,new Vector3(),1);
 assert(b.stats.low>.84&&b.stats.high<1.16);
 b.reset();assert(b.q.every(v=>v===0)&&b.external.every(v=>v===0))
}
console.log('24 shapes, alternating timesteps',{frames,low,high,guards});
const bone=new Bone(),d=dynamics(bone);
d.step(0,'walk',false);
d.contact(.08,1.26,.1,0,0,50);
assert(d.sides[1].tissue.external[2]<0);
assert(d.sides[0].tissue.external.every(x=>x===0));
d.step(1/60,'walk',false);
assert(d.sides[1].offset.z<0);
assert(d.sides[1].tissue.q.slice(3).some(x=>x!==0));
assert(d.sides[1].tissue.external.every(x=>x===0));

const physics=coupling(),s=sheet(3,3,{physics});
for(let i=0;i<9;i++){
 s.goal.set([i%3*.02,0,Math.floor(i/3)*.02],3*i);
 s.normal[3*i+1]=1;s.gap[i]=0
}
function frame(t,held=false){
 physics.begin(t,'stand',held);s.step(t,'stand',held);physics.submit()
}
let complete;
const mock={name:'delayed',memory:0,solve(){return new Promise(r=>{complete=r})},destroy(){}};
await physics.enable(4,false,mock);
frame(0);frame(.01);assert(s.reaction.some(x=>x>0));
frame(.01);assert(s.reaction.every(x=>x===0));
frame(.11);complete(new Float32Array(36));await physics.pending;
assert.equal(physics.stats.stale,1);
frame(.12);frame(.13,true);
complete(new Float32Array(36));await physics.pending;
assert.equal(physics.stats.steps,1);assert.equal(physics.stats.applied,0);
frame(.14);frame(.15);complete(new Float32Array(36).fill(NaN));await physics.pending;
assert.match(physics.stats.status,/fallback/);assert(s.x.every(Number.isFinite));
await physics.enable(0);frame(.17);assert.equal(physics.pending,null);
await assert.rejects(physics.enable(17));
physics.dispose();
console.log('PASS matrix signs, volume, local contact, duplicate frames, stale results, pause and bad GPU data');

import assert from 'node:assert/strict';
import {live,state} from './studio-rig.mjs';
import {Vector3} from '../Companion-2.5/avatar/three.js';
const m=live.foundation,g=m.geometry,p=g.attributes.position;
const v=new Vector3(),feet=[[],[]],shades=['left','right'].map(s=>live.scene.getObjectByName('Contact shadow '+s+'Foot'));
for(let i=0;i<p.count;i++)if(p.getY(i)<.06)feet[+(p.getX(i)<0)].push(i);
let low=1,high=-1,worst=0,lat=0,roll=0;
const prev=[];
for(let k=0;k<=120;k++){
 state.time=k/60;
 live.pose(state,{expression:'neutral'},'walk',false,0,true);
 for(let j=0;j<2;j++){
  const shade=shades[j],samples=shade.material.uniforms.sole.value;
  const heel=samples.at(0),toe=samples.at(-1);
  roll=Math.max(roll,heel.y-toe.y);
  let real=1;
  for(const i of feet[j])real=Math.min(real,m.applyBoneTransform(i,v.fromBufferAttribute(p,i)).y);
  const gap=Math.min(...samples.map(x=>x.y));
  low=Math.min(low,gap);high=Math.max(high,gap);worst=Math.max(worst,Math.abs(gap-real));
  if(prev[j])lat=Math.max(lat,prev[j].distanceTo(shade.position));
  prev[j]=shade.position.clone()
 }
}
console.log('Shadow following sole (m)',{low,high,worst,lat,roll});
assert(worst<.0001&&low>-.0001&&high>.035&&roll>.04&&lat<.04);
let released=0;
for(const s of shades){
 assert(!s.material.depthWrite&&s.material.transparent);
 s.material.addEventListener('dispose',()=>released++);
 s.geometry.addEventListener('dispose',()=>released++)
}
live.dispose();assert.equal(released,4)

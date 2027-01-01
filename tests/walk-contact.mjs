// The earlier short walk only exercised the first swing. A thumb can
// enter the flounce when the stride, shoulder roll and breath coincide.
import assert from 'node:assert/strict';
import {live,teal,state} from './studio-rig.mjs';
import {advancePresence} from '../Companion-2.5/avatar/view.js';
const target={weights:{},roll:0,pitch:0};
const tests=[
 [teal,0,.038,130],[teal,11.7,.038,60],
 [{...teal,flare:72,drop:173},0,1/15,76],
 [{...teal,flare:18,drop:90},11.5,.033,56]
];
let worst=0,checks=0,frames=0,hits=0,minimum=Infinity,swept=Infinity,duration=0,uncertain=0;
for(const [cut,at,dt,count] of tests){
 live.wear(cut);live.physics.dense=true;
 state.time=at;
 for(let i=0;i<count;i++){
  const blink=advancePresence(state,dt,target,0,0,0,false);
  live.pose(state,{expression:'auto'},'walk',false,blink,true);
  frames++;
  const rows=live.foundation.userData.contact;
  if(i===0){assert.equal(rows.length,0);continue}
  assert.equal(rows.length,21);duration+=rows.durationMS;
  for(const r of rows){
   assert(Number.isFinite(r.minMM));
   assert(r.residualMM<.15,JSON.stringify({at:state.time,r}));
   assert(Number.isFinite(r.sweptMM)&&r.sweptLowMM<=r.sweptMM);
   if(!r.sweptBounded)swept=Math.min(swept,r.sweptLowMM);
   if(r.uncertain)uncertain++;
   if(!r.bounded)minimum=Math.min(minimum,r.minMM);
   checks+=r.checks;hits+=r.hits;worst=Math.max(worst,r.penetrationMM)
  }
 }
}
assert(checks>0);
assert(worst<1,JSON.stringify({worst,hits}));
console.log('PASS repeated thumb and hem encounter, multiple strides and cut limits',{frames,checks,hits,worst,minimum,swept,duration,uncertain});
live.dispose();

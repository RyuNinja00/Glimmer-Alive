// Independent ray checks against posed triangles under each hand.
// Check the complete chain, including the thumb and the wrist crease.
import assert from 'node:assert/strict';
import {live,images,state,rows,teal,swatch} from './studio-rig.mjs';
import {distance} from './lap-distance.mjs';
import {living} from '../Companion-2.5/avatar/living.js';
import {estimate} from '../Companion-2.5/avatar/fit.js';
import {reconstruct} from '../Companion-2.5/avatar/rebuild.js';
import {bodyEnvelope} from '../Companion-2.5/avatar/envelope.js';

const mm=a=>a.map(d=>+(d*1000).toFixed(2));
function inspect(scene,name,skirt=false){
 const gaps=[];
 for(const t of [0,.65,3.1,4.6]){
  state.time=t;scene.pose(state,{expression:'neutral'},'sit',false,0,true);
  const leg=distance(scene,scene.foundation);
  if(!skirt)gaps.push(...leg);
  else{
   assert(Math.min(...leg)>.001);
   const parts=scene.scene.getObjectByName('Lace ensemble').children.filter(m=>m.name.includes('pleated'));
   assert.equal(parts.length,2);
   for(const part of parts)gaps.push(Math.min(...distance(scene,part)))
  }
 }
 console.log(name,'vertical gaps (mm)',mm(gaps).join(' '));
 assert(Math.min(...gaps)>.0005&&Math.max(...gaps)<(skirt?.011:.005),name)
}
inspect(live,'activewear');
live.wear(teal);inspect(live,'pleated',true);live.dispose();
document.createElement=swatch;
const scan=reconstruct(rows,estimate(rows).reports),e=bodyEnvelope(scan);
for(const [label,tailored] of [
 ['refit',e],
 ['loose',bodyEnvelope(scan,{top:'loose',bottom:'loose'})],
 ['broad',{...e,inner:e.inner.map(x=>x*1.15)}]
]){
 const scene=living({...scan,tailored},images);
 inspect(scene,label);scene.dispose()
}
console.log('PASS seated hand support on both sides and three photo resizings')

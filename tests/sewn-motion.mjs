// Start on a second breath and arm swing phase. In the original drape,
// an outer piece moved through the forearm and a stiff hem caught the lap.
import assert from 'node:assert/strict';
import {live,state} from './studio-rig.mjs';
const look={expression:'neutral'};
for(const [material,ease,grain,layers,hz] of [['knit',14,90,2,30],['linen',4,0,1,15]]){
 live.wear(null,false,{material,ease,grain,layers});
 live.physics.dense=true;
 const cloth=live.scene.getObjectByName('Sewn top');
 state.time=0;
 function pose(key,held=false){state.time+=1/hz;live.pose(state,look,key,held,0,true)}
 pose('stand',true);
 let pairs=0,depth=0,layerPeak=0,residual=0,span=0,swept=Infinity,measured=0;
 for(const [key,n] of [['stand',14],['walk',27],['sit',31],['reach',30],['lean',25]]){
  for(let i=0;i<n;i++){
   pose(key);
   const s=cloth.userData.cloth,rows=live.foundation.userData.contact;
   layerPeak=Math.max(layerPeak,s.layerDepthMM);
   residual=Math.max(residual,s.layerResidualMM);
   assert(s.layerMS>=0&&s.layerMS<=1e3/hz+1e-6);
   span+=s.layerMS;
   if(!pairs&&!i&&key==='stand')continue;
   assert.equal(rows.length,layers===2?5:2);
   assert(rows.durationMS>=0&&rows.durationMS<=1e3/hz+1e-6);
   for(const r of rows){
    pairs++;
    depth=Math.max(depth,r.penetrationMM);
    residual=Math.max(residual,r.residualMM);
    assert(Number.isFinite(r.sweptMM)&&r.sweptLowMM<=r.sweptMM);
    if(!r.sweptBounded){
     swept=Math.min(swept,r.sweptLowMM);measured++
    }
   }
  }
 }
 console.log({material,hz,pairs,measured,swept,depth,layerPeak,residual,span});
 assert(depth<1&&layerPeak<.6&&residual<.01);
 live.wear(null)
}
live.dispose();
console.log('PASS substep layer clearance, swept lap, arm and self contact at two rates');

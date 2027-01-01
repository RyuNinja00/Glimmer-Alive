// No personal test assets. Calibrate against the generated example,
// then vary joint positions, overlap, rotation and texture independently.
import assert from 'node:assert/strict';
import {live,swatch,state,rows,images} from './studio-rig.mjs';
import {living} from '../Companion-2.5/avatar/living.js';
import {posedFit,portraitCrops} from '../Companion-2.5/avatar/posed.js';
import {fitHead} from '../Companion-2.5/avatar/head-fit.js';
import {sampleHair} from '../Companion-2.5/avatar/tresses.js';
import {pair} from '../Companion-2.5/avatar/rebuild.js';
import {Vector3} from '../Companion-2.5/avatar/three.js';

const photo=k=>rows.find(row=>row.slot===k);
const scan=posedFit(rows),base=scan.angled;
for(const [key,mm,bound] of [['shoulder',1362,8],['hip',896,9],['knee',498,13],['pelvis',190,10]]){
 const error=Math.abs(base[key]-mm);
 console.log(key,base[key],error);
 assert(error<bound,key)
}
const modify=fn=>rows.map(r=>{
 if(!r.body)return r;
 const body={...r.body,pose:r.body.pose.map(p=>({...p}))};
 fn(body,body.pose,r.slot);return {...r,body}
});
// Extrapolated foot pixels, heels and inferred 2-D detector z should
// never add length to the thigh or shin in the no-world fallback.
const drift=posedFit(modify((b,p)=>{
 for(let i=25;i<=28;i++)p[i].z+=b.h*.54;
 for(let i=29;i<p.length;i++)p[i].y+=b.h*.19
}));
assert.equal(base.knee,drift.angled.knee);
assert.equal(base.hip,drift.angled.hip);
const lower=posedFit(modify((b,p)=>{
 for(let i=23;i<=24;i++)p[i].y+=b.h*.036
}));
const shortShin=posedFit(modify((b,p)=>{
 for(let i=25;i<=26;i++)p[i].y+=b.h*.035
}));
assert(lower.angled.hip<base.hip-28);
assert(shortShin.angled.knee<base.knee-28);
const missing=modify((b,p)=>{p[28].v=p[27].v=0});
assert.equal(posedFit(missing),undefined);
assert.equal(posedFit(rows.filter(r=>r.slot!=='portrait')),undefined);
const broad=posedFit(modify((b,p,name)=>{
 if(name!=='front')return;
 const {bits,w,h}=b.mask,data=bits.slice().fill(0);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const lower=y>p[23].y&&y<p[27].y;
  const u=lower?Math.round(w*.5+(x-w*.5)/1.14):x;
  data[w*y+x]=bits[w*y+u]
 }
 for(const i of [23,24])p[i].x=w*.5+1.18*(p[i].x-w*.5);
 b.mask={...b.mask,bits:data}
}));
assert(broad.angled.pelvis>base.pelvis+10);
assert(broad.angled.thigh>base.thigh+.018);
assert(broad.angled.calf>base.calf+.024);
assert(broad.tailored.inner[24]>scan.tailored.inner[24]);
assert(posedFit(rows,{bottom:'loose'}).angled.thigh<base.thigh);

const roll=(points,a)=>{
 const e=pair(points);
 return points.map(p=>{
  const x=p.x-e.x,y=p.y-e.y;
  return {...p,x:e.x+x*Math.cos(a)-y*Math.sin(a),y:e.y+x*Math.sin(a)+y*Math.cos(a)}
 })
};
const portrait=photo('portrait').landmarks;
const posed={...scan,points:roll(portrait,.34),alternate:roll(portrait,-.38)};
const fit=fitHead(posed);
assert.equal(fit.report.cameras.length,3);
assert(fit.report.cameras[0].roll>.22&&fit.report.cameras[2].roll<-.26);
assert.throws(()=>fitHead({...posed,angled:null}));
assert.throws(()=>fitHead({...posed,points:roll(portrait,.98)}));
assert(fit.report.cameras.every(c=>c.medianPx<4&&c.p90Px<7));
const tone=[204,139,108];
const rgb=(x,y)=>y<-1.45||x>1.02&&y>.15?[17,12,11]:tone;
assert.equal(sampleHair(()=>tone,tone),undefined);
assert.equal(sampleHair(rgb,tone).sides,2);
document.createElement=swatch;
const crop=portraitCrops(posed,{portrait:images.portrait,profile:images.portrait});
assert(crop.images.portrait.width<=images.portrait.width);
assert.equal(crop.scan.points.length,478);
assert(Math.abs(pair(crop.scan.points).d-pair(posed.points).d)<1e-4);
const original=live.foundation.geometry.attributes.position.array.slice();
const second=living(posed,images);
assert(second.rig.tailored&&second.rig.studio);
assert.notEqual(second.rig.skeleton,live.rig.skeleton);
const {positions}=second.rig;
assert(Math.abs(positions.hips.y*1000-base.hip)<.1);
assert(Math.abs(positions.leftLowerLeg.y*1000-base.knee)<4);
const p=second.foundation.geometry.attributes.position;
assert(p.array.every(Number.isFinite));
for(const stance of ['stand','walk','lean','sit','reach']){
 state.time+=.1;
 second.pose(state,{expression:'neutral'},stance,true,0);
 for(const bone of second.rig.skeleton.bones)
  assert(bone.getWorldPosition(new Vector3()).toArray().every(Number.isFinite))
}
second.dispose();
assert(original.every((v,i)=>v===live.foundation.geometry.attributes.position.array[i]));
live.dispose();
console.log('PASS posed-camera fitting, anatomical changes, missing depth, private crop and independent rig')

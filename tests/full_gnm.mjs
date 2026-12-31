// Regression coverage for the full GNM path. No downloaded predictors needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {studioHead} from '../Companion-2.5/avatar/studio-head.js';
import {template} from '../Companion-2.5/avatar/head-fit.js';
import {fullHead,importFull} from '../Companion-2.5/avatar/full-fit.js';
import {estimate} from '../Companion-2.5/avatar/fit.js';
import {reconstruct} from '../Companion-2.5/avatar/rebuild.js';
import {living} from '../Companion-2.5/avatar/living.js';
import {presence} from '../Companion-2.5/avatar/view.js';

const rows=JSON.parse(readFileSync(new URL('../Companion-2.5/avatar/selene-studio.json',import.meta.url)));
const images={portrait:{width:424,height:518}};
for(const row of rows){
 const m=row.body?.mask||row.profile;
 if(!m)continue;
 images[row.slot]={width:m.w,height:m.h};
 m.bits=Uint8Array.from(m.runs.flatMap((n,i)=>Array(n).fill(i%2)))
}
const scan={...reconstruct(rows,estimate(rows).reports),studio:true};
const {count,base,regions,lids}=template(),fit=fullHead(scan),r=fit.report;
assert.equal(r.full,true);
assert.equal(r.identity.length,253);assert.equal(r.expressionDim,383);
assert.equal(r.landmarks,729);assert.equal(r.steps,2000);
assert.equal(r.detector,'large');assert.equal(r.cameras.length,2);
for(const c of r.cameras){
 assert(c.used>690&&c.medianPx<1.2&&c.p90Px<3&&c.focalPx>400);
 assert(!('uv' in c))
}
assert.notEqual(r.cameras[0].focalPx,r.cameras[1].focalPx);
assert(fit.rest.every(Number.isFinite));
assert(fit.rest.filter((x,i)=>Math.abs(base[i]-x)>.25).length>count);
assert.equal(fullHead({...scan,studio:false}),undefined);
assert.throws(()=>fullHead({...scan,profile:null}),/profile/);
for(const bad of [{format:'unknown'},{delta:studioHead.delta.slice(8)},{views:[]},
 {identity:[1]},{steps:0},{detector:'?'},{landmarks:80},{vertices:1},
 {views:[{...studioHead.views[0],p90Px:200},studioHead.views[1]]}]){
 await assert.rejects(importFull(new Blob([JSON.stringify({...studioHead,...bad})]),images),/valid full GNM/)
}
await assert.rejects(importFull(new Blob([new Uint8Array(510001)]),images),/valid full GNM/);
globalThis.document={createElement(){return {getContext(){return {drawImage(){},getImageData(x,y,w,h){
 const data=new Uint8ClampedArray(w*h*4).fill(160);data.fill(35,0,w*118*4);return {data}
}}}}}};
const live=living(scan,images),g=live.body.geometry,p=g.attributes.position;
assert.equal(live.fit.full,true);
for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite));
assert(g.index.array.every(x=>x<p.count));
const fibers=live.scene.getObjectByName('Crown fibers').geometry;
assert(fibers.attributes.position.count>96000);
for(const a of Object.values(fibers.attributes))assert(a.array.every(Number.isFinite));
const a=presence(()=>.41,true);
const controls={pose:'natural',expression:'neutral'};
for(const happy of [0,.5,1])for(const jaw of [0,.48,1])for(const blink of [0,.6,1]){
 a.face.happy=happy;a.mouth=jaw;
 live.pose(a,controls,'stand',true,blink);
 const w=live.body.morphTargetInfluences;
 const at=(n,k)=>p.array[3*n+k]+w.reduce((s,v,h)=>s+v*g.morphAttributes.position[h].array[3*n+k],0);
 for(const [left,right] of [[0,1],[1,0]]){
  const lid=lids[left][2],gap=at(lid[10],1)-at(lid[30],1);
  assert(blink===1?gap<.0012:gap>0,'lid gap '+gap);
  const eye=live.scene.getObjectsByProperty('name','Cornea')[right];
  assert(eye.quaternion.toArray().every(Number.isFinite))
 }
 for(const obj of live.scene.getObjectsByProperty('name','Lashes'))assert(obj.geometry.attributes.position.array.every(Number.isFinite));
 if(happy===1&&!jaw){
  // Closed smile must keep the inner cheeks behind the lip profile.
  let n=0;
  for(let i=0;i<count;i++)if((regions[i]&4)&&base[3*i+2]>0){
   assert(g.morphAttributes.position[0].getZ(i)<template().expr[0][3*i+2]*.001-.003);n++
  }
  assert(n>20)
 }
}
const edges=new Map();
for(let k=0;k<g.index.count;k+=3)for(let i=0;i<3;i++){
 const a=g.index.getX(k+i),b=g.index.getX(k+(i+1)%3);
 if(Math.min(a,b)>=count||Math.max(a,b)<count||Math.max(a,b)>=count+320)continue;
 const key=Math.min(a,b)*1000000+Math.max(a,b);
 edges.set(key,(edges.get(key)||0)+1)
}
assert(edges.size>400&&[...edges.values()].every(n=>n===2));
live.dispose();assert.equal(live.scene.children.length,0);
console.log('PASS full GNM, two fitted cameras, malformed data, 27 face poses, scalp, collar and disposal');

// Offline tests of the actual anatomical template, shared fit and GLB.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {template,fitHead} from '../Companion-2.5/avatar/head-fit.js';
import {estimate} from '../Companion-2.5/avatar/fit.js';
import {reconstruct} from '../Companion-2.5/avatar/rebuild.js';
import {surface,glb} from '../Companion-2.5/avatar/scan.js';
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
const scan={...reconstruct(rows,estimate(rows).reports),studio:false /* quick path with silhouette ear alignment */};
const {base,count,expr,shapes,tris,regions,lids}=template();
assert.equal(count,17821);assert.equal(shapes.length,27);assert.equal(expr.length,8);
for(const a of [...expr,...shapes,base])assert(a.every(Number.isFinite)&&a.length===count*3);
for(const ids of Object.values(tris))assert(ids.length%3===0&&ids.every(i=>i<count));
for(const ids of [tris.tongue,tris.teeth])assert(ids.some(i=>Math.abs(expr[1][3*i+1])>1));
for(const [i,eye] of lids.entries()){
 const top=eye[0][10],bottom=eye[0][30];
 const open=base[3*top+1]-base[3*bottom+1];
 assert(open>6&&open+expr[i+3][3*top+1]-expr[i+3][3*bottom+1]<1)
}
const fit=fitHead(scan);
assert(fit.report.cameras[0].p90Px<5&&fit.report.cameras[1].p90Px<4);
assert(fit.report.profileP90<4);
assert(fit.report.cameras[0].focalPx!==fit.report.cameras[1].focalPx);
const moved=scan.points.map(p=>({...p,x:31+p.x*.81,y:57+p.y*.81}));
const small=fitHead({...scan,points:moved});
assert(small.rest.every((v,i)=>Math.abs(v-fit.rest[i])<.001));
const conflict=structuredClone(scan.front);
for(let i=0;i<450;i++)conflict[i].x+=i%2?25:-25;
assert.throws(()=>fitHead({...scan,front:conflict}),/matching|level/);
const invalid=structuredClone(scan.points);invalid[33].x=NaN;
assert.throws(()=>fitHead({...scan,points:invalid}),/clear/);
const noProfile=fitHead({...scan,profile:null});
assert(!noProfile.side&&noProfile.rest.some((v,i)=>Math.abs(v-fit.rest[i])>.1));
// Modify only visible ear pixels, leaving the mask and all joints fixed.
let contrast=false;
globalThis.document={createElement(){return {getContext(){return {
 drawImage(){},getImageData(x,y,w,h){
  const data=new Uint8ClampedArray(w*h*4);data.fill(150);data.fill(35,0,w*118*4);
  if(contrast&&h===505){
   for(let v=198;v<=270;v++)for(let u=192;u<310;u++)
    data.set(u<259?[217,159,114,255]:[48,41,36,255],4*(v*w+u))
  }
  return {data}
 }
}}}}};
const live=living(scan,images);
const p=live.body.geometry.attributes.position;
assert(live.scene.getObjectByName('Scalp'));
for(const eye of live.scene.getObjectsByProperty('name','Cornea')){
 assert(eye.geometry.attributes.position.count>2000);
 assert(eye.material.uniforms.iris.value.toArray().every(Number.isFinite))
}
const state=presence(()=>.5,true);
state.mouth=.68;state.face.happy=.45;
live.pose(state,{expression:'auto',pose:'natural'},'stand',false,1);
const w=live.body.morphTargetInfluences;
assert(w[0]>.3&&w[1]>.3&&w[3]===1&&w[4]===1&&w[7]>0);
assert(live.scene.getObjectsByProperty('name','Tear line').length===2);
contrast=true;
const other=surface(scan,images);
assert.notEqual(other.face.fit.earOffsetMm,0);
const next=other.geometry.attributes.position;
let ear=0,outside=0;
for(let i=0;i<count;i++){
 const d=Math.abs(next.getZ(i)-p.getZ(i));
 if(regions[i]&2&&p.getX(i)>0)ear=Math.max(ear,d);
 if(p.getX(i)<0||p.getY(i)>1.63)outside=Math.max(outside,d)
}
assert(ear>.001&&ear<.008&&outside<1e-6);
const {index}=other.geometry;
// All collar edges between the two original topologies have two incident faces.
const edges=new Map();
for(let i=0;i<index.count;i+=3)for(let j=0;j<3;j++){
 const a=index.getX(i+j),b=index.getX(i+(j+1)%3);
 if(Math.min(a,b)>=count||Math.max(a,b)<count||Math.max(a,b)>=count+320)continue;
 const k=Math.min(a,b)*1000000+Math.max(a,b);
 edges.set(k,(edges.get(k)||0)+1)
}
assert(edges.size>400&&[...edges.values()].every(n=>n===2));
const data=glb(other.geometry),length=new DataView(data.buffer).getUint32(12,true);
const info=JSON.parse(new TextDecoder().decode(data.slice(20,20+length)));
for(const text of ['Google GNM','Apache License','Salvador Medina','Shawn Wilkinson'])assert(info.asset.copyright.includes(text));
assert(!info.images&&!info.textures&&!info.asset.extras);
assert(!JSON.stringify(info).includes('earOffsetMm'));
other.geometry.dispose();live.dispose();
console.log('PASS shared fit, scale, input rejection, anatomical controls, collar topology, profile color, GLB notices');

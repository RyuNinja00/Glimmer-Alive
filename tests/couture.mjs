// CPU geometry checks against the bundled figure. Canvas artwork runs in Chromium.
// Shader compilation and real pixel sampling are covered by photofit.cjs.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {estimate} from '../Companion-2.5/avatar/fit.js';
import {reconstruct} from '../Companion-2.5/avatar/rebuild.js';
import {living} from '../Companion-2.5/avatar/living.js';
import {presence} from '../Companion-2.5/avatar/view.js';
import {Vector3} from '../Companion-2.5/avatar/three.js';
const rows=JSON.parse(readFileSync(new URL('../Companion-2.5/avatar/selene-studio.json',import.meta.url)));
const dims={front:[383,1024],side:[335,1024],back:[392,1024],portrait:[424,518],profile:[424,505]};
const images={};
for(const r of rows){
 const [width,height]=dims[r.slot];images[r.slot]={width,height};
 const mask=r.body?.mask||r.profile;
 if(!mask)continue;
 assert.equal(width,mask.w);assert.equal(height,mask.h);
 const runs=mask.runs;
 assert.equal(runs.reduce((a,b)=>a+b),width*height);
 mask.bits=Uint8Array.from(runs.flatMap((len,k)=>Array(len).fill(k%2)))
}
const scan={...reconstruct(rows,estimate(rows).reports),studio:true};
assert.throws(()=>living({...scan,points:null,offsets:{}},images),/clear front portrait/);
assert.throws(()=>living({...scan,b:null},images),/clear front portrait/);
globalThis.document={createElement(name){
 assert.equal(name,'canvas');
 return {getContext(){return {
  drawImage(){},getImageData(x,y,w,h){
   const data=new Uint8ClampedArray(w*h*4);
   data.fill(152);data.fill(41,0,w*120*4);return {data}
  }
 }}}
}};
const live=living(scan,images);
const {body,rig,scene}=live;
import {teal,trace,recipe,limits} from '../Companion-2.5/avatar/couture.js';
import {Ray,Box3} from '../Companion-2.5/avatar/three.js';
const stub=document.createElement;
document.createElement=name=>{
 const result=stub(name);
 result.getContext=()=>new Proxy({},{get:()=>()=>{}});
 return result
};
const initial=body.geometry.index;
const blank={data:new Uint8ClampedArray(180*300*4),width:180,height:300};
assert.throws(()=>trace(blank),/fabric/);
for(const [key,[,min,max]] of Object.entries(limits)){
 for(const x of [min-1,max+1,undefined,NaN,'34'])assert.throws(()=>recipe({...teal,[key]:x}));
}
assert.throws(()=>recipe({...teal,color:'#12345;'}));
assert.deepEqual(recipe({...teal,source:'private'}),teal);
assert.throws(()=>live.wear({}),/pattern/);
assert.equal(body.geometry.index,initial);
live.wear(teal);
const ray=new Ray(),hit=new Vector3();
function intersect(a,b,c,tri){
 for(const [s,e] of [[a,b],[b,c],[c,a]]){
  ray.origin.copy(s);ray.direction.subVectors(e,s).normalize();
  if(ray.intersectTriangle(...tri,false,hit)&&hit.distanceToSquared(s)<e.distanceToSquared(s))return true
 }
 return false
}
function posed(mesh){
 const p=mesh.geometry.attributes.position;
 const cache=[];
 return i=>cache[i]??=mesh.applyBoneTransform(i,new Vector3().fromBufferAttribute(p,i))
}
function crossings(parts,others){
 const bounds=new Box3(),cells=new Map(),points=[];
 function bin(tri,cb){
  bounds.setFromPoints(tri);
  const a=bounds.min.multiplyScalar(50).floor(),b=bounds.max.multiplyScalar(50).floor();
  for(let x=a.x;x<=b.x;x++)for(let y=a.y;y<=b.y;y++)for(let z=a.z;z<=b.z;z++)cb((x*200+y)*200+z)
 }
 let top=-Infinity,bottom=Infinity;
 for(const wing of parts){
  const {index,attributes:{uv}}=wing.geometry,at=posed(wing);
  for(let i=0;i<index.count;i+=3){
   const j=index.getX(i),tri=[at(j),at(index.getX(i+1)),at(index.getX(i+2))];
   for(const v of tri){top=Math.max(top,v.y);bottom=Math.min(bottom,v.y)}
   bin(tri,k=>{
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push({tri,j,wing,uv})
   })
  }
 }
 for(const mesh of others){
  const vert=posed(mesh),ids=mesh.geometry.index.array,found=new Set();
  for(let i=0;i<ids.length;i+=3){
   const tri=[vert(ids[i]),vert(ids[i+1]),vert(ids[i+2])];
   if(tri.every(v=>v.y>top)||tri.every(v=>v.y<bottom))continue;
   bin(tri,k=>{
    for(const o of cells.get(k)||[]){
     if(found.has(o))continue;
     if(intersect(...tri,o.tri)||intersect(...o.tri,tri)){
      found.add(o);points.push([o.wing.name,Math.round(o.uv.getX(o.j)*100),Math.round(o.uv.getY(o.j)*100),ids[i]])
     }
    }
   })
  }
 }
 return points
}
const trials=[teal];
if(process.argv.includes('--limits')){
 for(const flare of [18,72])for(const drop of [90,173])trials.push({...teal,flare,drop})
}
for(const variant of trials){
 if(variant!==teal)live.wear(variant);
 const fitted=scene.getObjectByName('Fitted lace and hosiery');
 const state=presence(()=>.4,true);
 const parts=scene.getObjectByName('Lace ensemble').children.filter(m=>m!==fitted);
 assert.equal(parts.length,10);
 for(const mesh of [fitted,...parts]){
  assert.equal(mesh.skeleton,rig.skeleton);
  const {skinWeight,position}=mesh.geometry.attributes;
  for(let i=0;i<position.count;i++)assert(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-5)
 }
 let samples=0,total=0;
 for(const stance of ['stand','walk','sit','reach','lean']){
  for(const time of (stance==='walk'?Array.from({length:16},(_,k)=>1.216*k/16):stance==='stand'?[0,1,2,3,4,5,6,7,8,9]:[.32])){
   state.time=time;
   live.pose(state,{pose:'natural',expression:'auto'},stance,false,0);
   rig.skeleton.update();
   const points=crossings(parts,[fitted,scene.getObjectByName('Articulated hands')]);
   samples++;total+=points.length;
   if(points.length)console.log(stance,time,points.length,points.filter((_,i)=>i%Math.ceil(points.length/6)===0).flat().join(','))
  }
 }
 console.log({flare:variant.flare,drop:variant.drop,samples,total});
 assert.equal(total,0);
 let disposed=0;
 for(const mesh of [fitted,...parts])mesh.geometry.addEventListener('dispose',()=>disposed++);
 assert.throws(()=>live.wear({...teal,flare:200}));
 assert.equal(scene.getObjectByName(fitted.name),fitted);
 live.wear({...teal,color:'#aa3434'});assert.equal(disposed,11);
 assert.equal(scene.getObjectsByProperty('name','Lace ensemble').length,1);
 live.wear(null);assert.equal(body.geometry.index,initial)
}
live.dispose()

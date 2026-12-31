// Reconstruct the vertex shader's filtered displacement before skinning.
// Test complete rings, even in gaps in the textile pattern. Crossings of
// the loose attachments are checked separately by couture.mjs.
import {Vector3,Ray} from '../Companion-2.5/avatar/three.js';
import assert from 'node:assert/strict';
const point=new Vector3(),ray=new Ray(),offset=new Vector3();
function edge(a,b,x,y,z){
 ray.origin.copy(a);ray.direction.subVectors(b,a).normalize();
 return ray.intersectTriangle(x,y,z,false,point)&&point.distanceToSquared(a)<b.distanceToSquared(a)
}
const hits=(a,b,c,d,e,f)=>edge(a,b,d,e,f)||edge(b,c,d,e,f)||edge(c,a,d,e,f);
function measure(live,crossings){
 const outer=live.scene.getObjectByName('Fitted fabric'),body=live.foundation;
 const {geometry:g}=outer,ids=g.index.array,{position,normal,weave,cut}=g.attributes;
 const {width,height,data}=outer.material.uniforms.foldMap.value.image;
 const displaced=position.clone();
 const skin=[],cloth=[],bodyIds=body.geometry.index.array;
 function positionAt(i){
  const v=new Vector3().fromBufferAttribute(position,i);
  skin[i]=body.applyBoneTransform(i,v.clone());
  const x=Math.max(0,weave.getX(i)*width-.5),y=Math.max(0,weave.getY(i)*height-.5);
  const f=x%1,h=y%1,k=4*(Math.floor(x)+width*Math.floor(y));
  const sample=j=>data[j]*(1-f)+data[j+4]*f;
  const lift=.00085+(.006375/255)*(sample(k)*(1-h)+sample(k+4*width)*h);
  assert(lift>=.00085&&lift<.0073);
  v.addScaledVector(offset.fromBufferAttribute(normal,i),lift*g.attributes.ease.getX(i));
  displaced.setXYZ(i,v.x,v.y,v.z);
  cloth[i]=outer.applyBoneTransform(i,v)
 }
 for(let i=0;i<position.count;i++)positionAt(i);
 const cells=new Map();
 function bin(a,b,c,visit){
  const x0=Math.floor(Math.min(a.x,b.x,c.x)*124),x1=Math.floor(Math.max(a.x,b.x,c.x)*124);
  const y0=Math.floor(Math.min(a.y,b.y,c.y)*124),y1=Math.floor(Math.max(a.y,b.y,c.y)*124);
  const z0=Math.floor(Math.min(a.z,b.z,c.z)*124),z1=Math.floor(Math.max(a.z,b.z,c.z)*124);
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++)if(visit((x*512+y)*512+z))return true;
  return false
 }
 let count=0,errors=0;
 const bad=[];
 for(let i=0;i<g.drawRange.count;i+=3){
  const k=ids[i];

  count++;
  const a=cloth[k],b=cloth[ids[i+1]],c=cloth[ids[i+2]];
  bin(a,b,c,key=>{
   if(!cells.has(key))cells.set(key,[]);
   cells.get(key).push(i)
  })
 }
 for(let i=0;i<bodyIds.length;i+=3){
  const a=skin[bodyIds[i]],b=skin[bodyIds[i+1]],c=skin[bodyIds[i+2]];
  if(bin(a,b,c,key=>{
   const list=cells.get(key);
   if(!list)return;
   for(const j of list){
    const d=cloth[ids[j]],e=cloth[ids[j+1]],f=cloth[ids[j+2]];
    if(hits(a,b,c,d,e,f)||hits(d,e,f,a,b,c)){
     if(bad.length<10)bad.push([ids[j],Math.round(cut.getY(ids[j])),Math.round(cut.getZ(ids[j]))]);
     return true
    }
   }
  }))errors++
 }
 const proxy={geometry:{index:{array:ids.subarray(0,g.drawRange.count)},attributes:{position:displaced}},
  applyBoneTransform:outer.applyBoneTransform.bind(outer)};
 const parts=live.scene.getObjectByName('Lace ensemble').children;
 const overlap=crossings(parts,[proxy]);
 const overlay=parts.find(m=>m.name==='Draped neckline');
 let seamMM=0;
 if(overlay){
  overlap.push(...crossings([overlay],[overlay,...parts.filter(m=>m.name.startsWith('Satin'))]));
  // Bound the gap at both seams even when the cloth passes every
  // intersection test. Distance to a vertex overestimates surface distance.
  const {position,uv}=overlay.geometry.attributes;
  for(let j=0;j<position.count;j++){
   if(uv.getX(j)!==0&&uv.getX(j)!==1)continue;
   const seam=overlay.applyBoneTransform(j,new Vector3().fromBufferAttribute(position,j));
   let d=Infinity;
   for(let i=0;i<skin.length;i++)d=Math.min(d,seam.distanceToSquared(skin[i]));
   seamMM=Math.max(seamMM,Math.sqrt(d)*1000)
  }
  assert(seamMM<8,'Floating seam, nearest body vertex '+seamMM+' mm')
 }
 return {count,errors,bad,accessories:overlap.length,examples:overlap.slice(0,3),seamMM}
}
export async function shellSweep(live,stride,look,crossings,gpu,quality=4){
 let total=0,errors=0;
 for(const size of [145,50,100]){
  const extreme=size===145?100:size===50?-100:0;
  live.setStudioShape({size,width:extreme,drop:extreme,spacing:extreme,fullness:extreme,motion:true});
  for(const stance of ['walk','reach','sit','lean','stand']){
   const applied=live.physics.stats.applied,steps=live.physics.stats.steps;
   for(let j=0;j<12;j++){
    if(gpu&&j===9)await live.physics.enable(quality,true,gpu);
    stride.time=.25+j/60;live.pose(stride,look,stance,false,0)
    if(gpu&&j===10){
     await live.physics.pending;
     const s=live.physics.stats;
     console.log('NeDO',s.particles,s.accepted,s.peak,s.before,s.after,s.bytes);
     assert(s.accepted>0&&s.before>s.after&&s.peak>0&&s.particles===(process.argv.includes('--drape')?6723:6242),s.status)
    }
   }
   if(gpu){
    assert(live.physics.stats.applied>applied&&live.physics.stats.steps>steps);
    await live.physics.pending;
    await live.physics.enable(0)
   }
   live.rig.skeleton.update();
   const result=measure(live,crossings);
   total+=result.count;errors+=result.errors+result.accessories;
   console.log('shell',size,stance,result)
  }
 }
 console.log({total,errors});
 assert(total>100000);assert.equal(errors,0)
}

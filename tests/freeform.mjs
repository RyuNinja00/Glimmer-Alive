import assert from 'node:assert/strict';
import * as T from '../Companion-2.5/avatar/three.js';
import {fixture} from './rig.mjs';
import {parse,dispose} from '../Companion-2.5/avatar/view.js';
import {fields,dress} from '../Companion-2.5/avatar/design.js';
import {charts,decode,seatPattern} from '../Companion-2.5/avatar/panels.js';
import {readFileSync} from 'node:fs';

const array=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
const blank=f=>Object.fromEntries(Object.entries(f).filter(([k])=>k!=='motif').map(([k,v])=>[k,v[0]]));
// Geometry test only. Real image decoding is covered by the browser suite.
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const selene=await parse(array(readFileSync(new URL('../Companion-2.5/avatar/selene.vrm',import.meta.url))),true);
const home=fields(selene);
const anatomy='jaw shoulders waist hips headShape bust headSize stature torso arms armBuild hands legs thighs calves feet neck skin faceLength eyeSize eyeSpacing brows nose cheeks chin lips lipTint ears freckles hairLength hairVolume eyes hairTint shoeTint'.split(' ');
const pattern=[['body','#0a617a',7,[[0,10,1],[42,1,1],[60,12,2],[100,10,1],[100,92,18],[57,53,7],[0,92,18]]],
 ['arms','thread',2,[[0,1,1],[100,1,1],[100,40,5],[70,31,3],[0,40,5]]],
 ['rightleg','#f4bf80',0,[[0,21,2],[100,21,2],[100,70,4],[0,70,4]]]];
function pose(m){
 for(const [bone,c] of m.cache){bone.position.copy(c.p);bone.quaternion.copy(c.q)}
 m.pose?.();m.stage.updateMatrixWorld(true)
}
function snap(m){
 const v=new T.Vector3(),arr=[];
 for(const o of m.parts){
  const {position:p,color:c}=o.geometry.attributes;
  for(let i=0;i<p.count;i+=5){
   o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld);
   arr.push(v.x,v.y,v.z,c?c.getX(i):1,c?c.getY(i):1,c?c.getZ(i):1);
  }
  arr.push(...o.material.color.toArray())
 }
 assert(arr.every(Number.isFinite));
 return arr
}
function panels(m,base,name){
 const places=charts(m.rig),data=JSON.stringify(pattern);
 assert.deepEqual(decode(data,places),pattern);
 const bad=[['body','fabric',0,[[0,0,1],[80,60,2],[60,0,4],[15,60,1]]]];
 assert.throws(()=>decode(JSON.stringify(bad),places));
 assert.throws(()=>decode(data.replace('body','side'),places));
 assert.throws(()=>decode(data.replace('#0a617a','url(foo)'),places));
 assert.throws(()=>decode(data.replace('10,1','10,60'),places));
 assert.throws(()=>decode(JSON.stringify(Array(13).fill(pattern[0])),places));
 const x={...base,panels:data};dress(m,x,false);pose(m);
 assert.equal(m.draft.meshes.length,4);
 const [body,arm]=m.draft.meshes,mesh=body.geometry,stand=mesh.attributes.position.array.slice();
 for(const o of m.draft.meshes){
  assert(o.isSkinnedMesh);assert(o.geometry.attributes.position.count>100);
  const w=o.geometry.attributes.skinWeight;
  for(let i=0;i<w.count;i++)assert(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-5);
  assert(o.geometry.attributes.position.array.every(Number.isFinite))
 }
 const before=arm.getVertexPosition(0,new T.Vector3());
 m.bones.leftUpperArm.rotateZ(1);m.stage.updateMatrixWorld(true);
 assert(arm.getVertexPosition(0,new T.Vector3()).distanceTo(before)>.01);
 seatPattern(m,true);assert.notDeepEqual(mesh.attributes.position.array,stand);
 seatPattern(m,false);assert.deepEqual(mesh.attributes.position.array,stand);
 let removed=0;
 for(const o of m.draft.meshes)o.geometry.addEventListener('dispose',()=>removed++);
 dress(m,{...x,waist:'fitted'},false);assert.equal(removed,4);
 assert.notDeepEqual(m.draft.meshes[0].geometry.attributes.position.array,stand);
 const prev=m.draft;
 assert.throws(()=>dress(m,{...x,panels:JSON.stringify(bad)},false));assert.equal(m.draft,prev);
 dress(m,base,false);assert.equal(m.draft.meshes.length,0);
 console.log('PASS',name,'custom geometry, skinning, seat, refit, invalid draft and disposal')
}
panels(selene,{...blank(home),garment:'base_layer'},'starter');
dispose(selene);
for(const [legacy,wide] of [[false,false],[true,false],[false,true]]){
 const src=fixture(legacy,wide),copy=Buffer.from(src);
 const m=await parse(array(src),false),catalog=fields(m),base=blank(catalog);
 const surface=m.parts[0],blink=surface.geometry.morphAttributes.position[0].array.slice();
 assert(m.parts.every(o=>o.isSkinnedMesh));
 assert.equal(Object.keys(m.shapeMap).length,0);
 dress(m,base,false);pose(m);const original=snap(m);
 for(const k of anatomy){
  assert.deepEqual(catalog[k],home[k],k+' control unavailable');
  const x={...base,[k]:catalog[k].at(-1)};
  dress(m,x,false);pose(m);
  const after=snap(m);
  assert(after.some((v,i)=>Math.abs(v-original[i])>.0001),k+' did not affect rendered vertices or color')
 }
 const extreme=Object.fromEntries(anatomy.map(k=>[k,catalog[k].at(-1)]));
 dress(m,{...base,...extreme},false);pose(m);const shaped=snap(m);
 dress(m,{...base,...extreme},false);pose(m);assert.deepEqual(snap(m),shaped);
 assert.deepEqual(surface.geometry.morphAttributes.position[0].array,blink);
 assert.equal(m.exp.blink[0].obj,surface);
 dress(m,base,false);pose(m);assert.deepEqual(snap(m),original);
 panels(m,base,m.version);dispose(m);assert.deepEqual(src,copy);
 console.log('PASS',m.version,wide?'wide':'standard',anatomy.length,'anatomy/color channels, original geometry, blink binding and exact reset')
}
{
 const m=await parse(array(fixture(false)),false);
 for(const o of m.parts){o.material.name='Shared_Skin_Atlas';o.name='Shared'}
 const catalog=fields(m,'panels',{eyes:'region',hair:'region',alignment:{eyes:2,spacing:1,mouth:3}});
 const base=blank(catalog);
 assert(!m.strands.size&&!m.eyeMats.size);
 assert(!m.fabrics.size&&catalog.fabric&&catalog.motif&&catalog.thread,'No independent textile for panels');
 assert.equal(m.rig.calibration.mouth,3);
 assert(catalog.eyes&&catalog.hairTint&&catalog.hairLength);
 dress(m,base,false);pose(m);const original=snap(m);
 for(const k of ['eyes','hairTint','hairLength']){
  dress(m,{...base,[k]:catalog[k].at(-1)},false);pose(m);
  assert(snap(m).some((v,i)=>Math.abs(v-original[i])>.001),k+' fallback had no effect')
 }
 dress(m,base,false);pose(m);assert.deepEqual(snap(m),original);dispose(m);
 console.log('PASS opt-in color and hair fallback on a shared atlas, alignment and neutral reset')
}

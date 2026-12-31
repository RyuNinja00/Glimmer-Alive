// CPU checks for the actual studio capture. The stub supplies neutral albedo.
// Shader compilation and real pixel sampling are covered by photofit.cjs.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {estimate} from '../Companion-2.5/avatar/fit.js';
import {reconstruct} from '../Companion-2.5/avatar/rebuild.js';
import {living} from '../Companion-2.5/avatar/living.js';
import {presence,advancePresence} from '../Companion-2.5/avatar/view.js';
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
const scan=reconstruct(rows,estimate(rows).reports);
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
assert.equal(rig.skeleton.bones.length,52);
assert.equal(scene.getObjectsByProperty('name','Cornea').length,2);
assert.equal(scene.getObjectsByProperty('name','Lashes').length,2);
assert.ok(scene.getObjectByName('Crown fibers').geometry.attributes.position.count>20000);
assert.ok(scene.getObjectByName('Hair knot'));
for(const g of [body.geometry,rig.hands]){
 const {skinWeight,skinIndex,position}=g.attributes;
 for(const a of [...Object.values(g.attributes),...g.morphAttributes.position||[]])assert(a.array.every(Number.isFinite));
 for(let i=0;i<position.count;i++){
  assert(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-5);
  assert(skinIndex.getX(i)<52&&skinIndex.getY(i)<52)
 }
 assert(g.index.array.every(i=>i<position.count))
}
const state=presence(()=>.47,true),look={expression:'auto',pose:'natural'},v=new Vector3();
const initial=body.geometry.attributes.position.array.slice();
const fingers=rig.bones.leftIndexDistal;
const poses=[];
for(const stance of ['stand','walk','sit','lean','reach']){
 for(let i=0;i<23;i++){
  const blink=advancePresence(state,1/30,{manual:false,weights:{happy:.42},roll:.04,pitch:.01},.15,0,.38,false);
  live.pose(state,look,stance,false,i===17?1:blink);
  const cam=live.frame(.58,i%2===0,true,.31,stance);cam.updateMatrixWorld();
  assert([...cam.matrixWorld.elements,...cam.projectionMatrix.elements].every(Number.isFinite));
  if(i===17)assert.equal(scene.getObjectByName('Cornea').material.uniforms.closure.value,1);
  rig.skeleton.update();
  assert(rig.skeleton.boneMatrices.every(Number.isFinite));
  assert(body.morphTargetInfluences.every(Number.isFinite));
  if(i===21)poses.push(fingers.getWorldPosition(v).clone())
 }
}
assert(poses[0].distanceTo(poses[4])>.3);
assert(body.morphTargetInfluences[1]>.25);
assert.deepEqual(body.geometry.attributes.position.array,initial);
assert.equal(rig.skeleton.bones.length,52);
const check=rig.bones.head.matrixWorld.clone();
live.pose(state,look,'reach',false,0);
assert(check.equals(rig.bones.head.matrixWorld));
const texture=body.material.uniforms.source.value;let disposed=0;
texture.addEventListener('dispose',()=>disposed++);live.dispose();live.dispose();
assert.equal(scene.children.length,0);assert.equal(disposed,1);assert.equal(texture.image.width,1);
console.log('PASS studio masks, geometry, skin weights, speech, eyelids, fingers, five poses, repeatability and disposal')

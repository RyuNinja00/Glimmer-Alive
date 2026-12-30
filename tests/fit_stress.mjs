// Repeated redrafts on a generated, skinned import. Count geometry/material
// disposal notifications and inspect posed vertices, without assuming GPU memory.
import assert from 'node:assert/strict';
import * as T from '../Companion-2.5/avatar/three.js';
import {parse,dispose} from '../Companion-2.5/avatar/view.js';
import {dress,fields} from '../Companion-2.5/avatar/design.js';
import {charts,decode,seatPattern} from '../Companion-2.5/avatar/panels.js';
import {fixture} from './rig.mjs';

const data=fixture(false,true);
const m=await parse(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),false);
const choices=fields(m,'panels');
const base=Object.fromEntries(Object.entries(choices).filter(([k])=>k!=='motif').map(([k,v])=>[k,v[0]]));
const neutral=m.stage.children.length;
dress(m,base,false);
const surfaces=charts(m.rig);
const edge=[[0,0,3],[25,0,4],[50,0,5],[75,0,4],[100,0,3],[100,92,11],[72,50,2],[46,78,7],[0,92,11]];
const maximum=Array.from({length:12},(_,i)=>[i%2?'arms':'legs','#672346',20,edge]);
assert.equal(decode(JSON.stringify(maximum),surfaces).length,12);
assert.throws(()=>decode(JSON.stringify([...maximum.slice(0,11),['body','thread',1,[...edge,[0,32,1]]]]),surfaces));
let created=0,removed=0,materials=0,skeletons=0;
let maxVertices=0;
const current=new T.Vector3();
function verifyFit(look,count){
 dress(m,look,false);
 assert.equal(m.draft.meshes.length,count);
 assert.equal(m.stage.children.length,neutral+count);
 const before=m.draft;
 dress(m,look,false);assert.equal(m.draft,before,'duplicate call rebuilt geometry');
 const skeleton=m.draft.skeleton;
 const release=skeleton.dispose.bind(skeleton);
 skeleton.dispose=()=>{skeletons++;release()};
 let vertices=0;
 for(const o of m.draft.meshes){
  created++;
  o.geometry.addEventListener('dispose',()=>removed++);
  o.material.addEventListener('dispose',()=>materials++);
  vertices+=o.geometry.attributes.position.count;
  assert(o.geometry.attributes.position.array.every(Number.isFinite))
 }
 maxVertices=Math.max(maxVertices,vertices);
 for(const posture of ['stand','sit','walk','reach','lean','stand']){
  for(const [b,rest] of m.cache){b.position.copy(rest.p);b.quaternion.copy(rest.q)}
  m.pose();seatPattern(m,posture==='sit');
  const rotate=(key,axis,value)=>{
   const bone=m.bones[key];bone.rotateOnAxis(m.cache.get(bone).axes[axis],value)
  };
  if(posture==='sit')for(const side of ['left','right']){
   rotate(side+'UpperLeg',0,-1.48);rotate(side+'LowerLeg',0,1.51)
  }
  if(posture==='walk'){rotate('rightUpperLeg',0,.25);rotate('leftUpperLeg',0,-.25)}
  if(posture==='reach'){rotate('rightUpperArm',2,-2.02);rotate('leftUpperArm',2,2.02)}
  if(posture==='lean')rotate('spine',0,.15);
  m.stage.updateMatrixWorld(true);
  for(const o of m.draft.meshes){
   const p=o.geometry.attributes.position;
   for(let i=0;i<p.count;i+=97){
    o.getVertexPosition(i,current).applyMatrix4(o.matrixWorld);
    assert(current.length()<4,'Non-finite or displaced garment')
   }
  }
 }
}
verifyFit({...base,panels:JSON.stringify(maximum)},24);
for(let i=0;i<40;i++){
 const large=!!(i%2),look={...base};
 for(const k of ['bust','stature','hips','waist','arms','thighs','feet','calves','legs','torso','shoulders','nose','ears','lips','hairLength','faceLength']){
  look[k]=choices[k][large?2:1]
 }
 const folds=i%21,surface=['arms','legs','leftarm','rightleg'][i%4];
 look.panels=JSON.stringify([['body','#724563',folds,edge],[surface,'thread',i%5,[[0,1,0],[100,1,0],[100,64,4],[0,73,i%37]]]]);
 verifyFit(look,surface.endsWith('s')?3:2);
 assert.equal(created-removed,m.draft.meshes.length)
}
dress(m,base,false);
assert.equal(m.stage.children.length,neutral);
assert.equal(created,removed);assert.equal(materials,created);assert.equal(skeletons,41);
dispose(m);
console.log('PASS 41 designs, five poses, 108-corner limit,',maxVertices,'peak panel vertices,',created,'meshes and materials released,',skeletons,'skeletons released');

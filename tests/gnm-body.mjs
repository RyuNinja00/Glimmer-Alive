// Synthetic masks and GLB only. No photo or model downloads.
import assert from 'node:assert/strict';
import {live,swatch,state,rows,images} from './studio-rig.mjs';
import {living} from '../Companion-2.5/avatar/living.js';
import {posedFit} from '../Companion-2.5/avatar/posed.js';
import {mean,covariance} from '../Companion-2.5/avatar/body-data.js';
import {fitBody,bodySolution} from '../Companion-2.5/avatar/body-fit.js';
import {measureReference,refinePosed} from '../Companion-2.5/avatar/glb-fit.js';
import {phantom} from './mesh-fixture.mjs';

const photo=posedFit(rows),frozen=JSON.stringify(photo);
const model=measureReference(phantom()),measurements=JSON.stringify(model);
const altered=measureReference(phantom({rotate:-1.1,wide:1.13,body:1.06,calf:393}));
const a=fitBody(photo),b=fitBody(photo,model),c=fitBody(photo,altered);
assert.equal(JSON.stringify(photo),frozen);
assert.equal(JSON.stringify(model),measurements);
assert.deepEqual(b,fitBody(photo,model));
assert(a.angled.gnmBody&&b.angled.gnmBody&&!photo.angled.gnmBody);
assert.equal(b.angled.paired.filter(Boolean).length,b.angled.referenceSections);
assert(c.angled.calf>b.angled.calf+.03);
assert(c.angled.peak>b.angled.peak+.045);
assert.equal(a.angled.contour.length,27);
assert(a.angled.contour.flat().every(Number.isFinite));
assert.notDeepEqual(b.angled.contour,a.angled.contour);
assert.notDeepEqual(a.tailored.inner,photo.tailored.inner);
assert.equal(b.points,photo.points);
assert.equal(b.a.ankle.y,photo.a.ankle.y);
const manual=fitBody(photo,model,{leg:22,knee:-18,calf:11,rise:20});
assert(Math.abs(manual.angled.hip-b.angled.hip-22)<.001);
assert(Math.abs(manual.angled.waist-b.angled.waist-42)<.001);
assert(manual.angled.knee<b.angled.knee);
assert(manual.angled.calf>b.angled.calf*1.06);
const input=refinePosed(photo,model),{shape,dual}=bodySolution(input);
assert.equal(shape.length,195);assert.equal(dual.length,60);
let length=0;
for(let i=0;i<shape.length;i++){
 const v=covariance[i].reduce((s,q,k)=>s+q*dual[k],0);
 assert(Math.abs(shape[i]-mean[i]-v)<1e-8);
 if(i<60)length+=dual[i]*v
}
assert(length>0&&length<=64.001);
const odd={...photo,tailored:{...photo.tailored,inner:photo.tailored.inner.slice()}};
odd.tailored.inner[10]=3;
const r=fitBody(odd);
assert(r.tailored.inner.every(v=>v>0&&v<.5));
assert(Math.abs(r.angled.hip-a.angled.hip)<8);
odd.tailored.inner[10]=NaN;
assert.throws(()=>fitBody(odd),/landmarks/);
assert.throws(()=>fitBody({}),/standing photos/);
document.createElement=swatch;
const original=live.foundation.geometry.attributes.position.array.slice();
const test=living(b,images);
assert(test.rig.tailored&&test.rig.studio&&test.rig.skeleton!==live.rig.skeleton);
const pos=test.foundation.geometry.attributes.position;
assert(pos.array.every(Number.isFinite));
for(const stance of ['stand','walk','sit','stand','reach']){
 for(let i=0;i<14;i++){
  state.time+=1/30;
  test.pose(state,{expression:'neutral'},stance,false,0,true)
 }
 test.rig.skeleton.update();
 assert(test.rig.skeleton.boneMatrices.every(Number.isFinite));
 assert(pos.array.every(Number.isFinite))
}
test.dispose();
assert(original.every((v,i)=>v===live.foundation.geometry.attributes.position.array[i]));
live.dispose();
console.log('PASS body conditioning, diagonal contours, measurements, edits, invalid masks and independent motion')

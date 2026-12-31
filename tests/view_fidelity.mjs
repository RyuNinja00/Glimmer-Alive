// Run with node tests/view_fidelity.mjs. Synthetic fixtures, no network or user profile.
import assert from 'node:assert/strict';
import * as T from '../Companion-2.5/avatar/three.js';
import {fixture} from './rig.mjs';
import {parse,dispose,measureFrame,frameCamera,expressionTarget,presence,advancePresence,vowelFrame,mixMouth} from '../Companion-2.5/avatar/view.js';

function withMetal(bytes){
 const oldLength=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+oldLength).toString());
 Object.assign(doc.materials[0].pbrMetallicRoughness,{metallicFactor:.5,roughnessFactor:.28});
 const json=Buffer.from(JSON.stringify(doc)),padding=Buffer.alloc((4-json.length%4)%4,32);
 const out=Buffer.concat([bytes.subarray(0,20),json,padding,bytes.subarray(20+oldLength)]);
 out.writeUInt32LE(out.length,8);out.writeUInt32LE(json.length+padding.length,12);
 return out.buffer.slice(out.byteOffset,out.byteOffset+out.byteLength)
}
const point=new T.Vector3();
function checkFrame(m,frame,aspect,yaw,full){
 const camera=new T.PerspectiveCamera(25,aspect,.02,50);
 m.stage.rotation.y=yaw;m.stage.updateMatrixWorld(true);
 frameCamera(camera,frame,full,yaw);camera.updateMatrixWorld(true);
 let top=-Infinity,bottom=Infinity,width=0;
 m.stage.traverseVisible(mesh=>{
  if(!mesh.isMesh)return;
  for(let i=0;i<mesh.geometry.attributes.position.count;i++){
   mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).project(camera);
   top=Math.max(top,point.y);bottom=Math.min(bottom,point.y);width=Math.max(width,Math.abs(point.x))
  }
 });
 assert(top<=.93&&top>.20,'visible hair with headroom');
 if(full)assert(bottom>=-.93&&width<=.93,'full-body margins')
}
for(const [legacy,starter] of [[false,false],[true,false],[false,true]]){
 const m=await parse(withMetal(fixture(legacy)),starter);
 assert(m.parts.every(mesh=>mesh.isSkinnedMesh));
 assert.equal(m.parts[0].material.metalness,.5);
 assert.equal(m.parts[0].material.roughness,.28);
 const before=measureFrame(m);
 const hair=m.parts.find(o=>o.name.includes('Hair'));
 const pos=hair.geometry.attributes.position;
 for(let i=0;i<pos.count;i++)pos.setY(i,pos.getY(i)+.22);
 const frame=measureFrame(m);
 assert(frame.top>before.top+.20,'authored hair edits must affect the camera');
 hair.visible=false;assert(measureFrame(m).top<frame.top-.18);hair.visible=true;
 for(const aspect of [900/650,390/370,448/998])for(const yaw of [0,Math.PI/2,Math.PI])
  for(const full of [true,false])checkFrame(m,frame,aspect,yaw,full);
 dispose(m)
}
console.log('PASS authored material factors, skinned crown visibility and 54 framing cases');

const exp={happy:[1],sad:[1],surprised:[1],relaxed:[1],angry:[1]};
const tones=['quiet','playful','tender','curious','reflective','delighted','concerned','relieved','contrite'];
const targets=tones.map(t=>expressionTarget('auto',t,exp));
assert.equal(new Set(targets.map(t=>JSON.stringify(t.weights))).size,9);
for(const t of tones){
 const fallback=expressionTarget('auto',t,{});
 assert.deepEqual(fallback.weights,{});assert(fallback.roll||fallback.pitch);
 assert.deepEqual(expressionTarget('neutral',t,exp).weights,{})
}
const at=fps=>{
 const a=presence();a.blinkAt=.5;a.glanceAt=10;
 for(let i=0;i<fps/2;i++)advancePresence(a,1/fps,targets[1],.06,.02,.7,false);
 assert.equal(advancePresence(a,.06,targets[1],.06,.02,.7,false),1);
 assert.equal(advancePresence(a,.09,targets[1],0,0,0,true),0);
 assert.equal(a.mouth,0);assert.equal(a.eyeX,0);
 advancePresence(a,.05,expressionTarget('neutral','playful',exp),0,0,0,false);
 assert.deepEqual(a.face,{});
 const b=presence();
 for(let i=0;i<fps/2;i++)advancePresence(b,1/fps,targets[2],.08,-.02,.8,false);
 return [b.eyeX,b.headY,b.face.happy,b.mouth]
};
const baseline=at(30);
for(const fps of [60,120])assert(at(fps).every((n,i)=>Math.abs(baseline[i]-n)<1e-6));
console.log('PASS nine distinct tones, partial rigs, explicit neutral, blink and motion smoothing at 30/60/120 fps');

// Build test PCM and a Blackman-windowed DFT. Only sample bins in the speech band.
function pair(rate,first,second,level=.12){
 const n=2**Math.round(Math.log2(.022*rate)),angle=2*Math.PI/n;
 const pcm=Float32Array.from({length:n},(_,i)=>level*(
  Math.sin(2*Math.PI*first*i/rate)+.65*Math.sin(2*Math.PI*second*i/rate)));
 const windowed=pcm.map((x,i)=>x*(.42-.5*Math.cos(i*angle)+.08*Math.cos(i*2*angle)));
 const spectrum=new Float32Array(n/2).fill(-Infinity);
 for(let k=1;k*rate/n<=3200;k++){
  let re=0,im=0;
  for(let i=0;i<n;i++){re+=windowed[i]*Math.cos(angle*k*i);im+=windowed[i]*Math.sin(angle*k*i)}
  spectrum[k]=20*Math.log10(Math.hypot(re,im)/n)
 }
 return [pcm,spectrum,rate]
}
const pairs={aa:[820,1340],ih:[280,2520],ou:[350,805],ee:[460,2100],oh:[565,1010]};
const keys=Object.keys(pairs),allVowels=Object.fromEntries(keys.map(k=>[k,[1]]));
const total=v=>keys.reduce((s,k)=>s+(v[k]||0),0);
function phonate(a,signal,dt,rig=allVowels){
 const level=vowelFrame(a,...signal,dt);
 advancePresence(a,dt,targets[1],0,0,level,false);
 const v={...a.face};mixMouth(a,rig,v);
 assert(keys.every(k=>!(k in v)||(Number.isFinite(v[k])&&v[k]>=-1e-12)));
 assert(total(v)<=.840001&&total(v)+v.happy+v.surprised<=1.000001);
 return v
}
for(const rate of [22050,44100,48000,96000])for(const [key,hz] of Object.entries(pairs)){
 const v=phonate(presence(),pair(rate,...hz),1/30);
 assert(v[key]>.6*total(v)&&v[key]>.2,key+' dominant at '+rate+' Hz')
}
const loud=pair(48000,...pairs.ih,.55),rounded=pair(48000,...pairs.oh,.23);
const silence=[new Float32Array(1024),new Float32Array(512).fill(-Infinity),48000];
function articulation(fps){
 const a=presence();
 let v;
 for(let i=0;i<fps/2;i++)v=phonate(a,loud,1/fps);
 assert(v.ih>.7);
 for(let i=0;i<fps/30;i++)v=phonate(a,rounded,1/fps);
 assert(v.ih>.12&&v.oh>.25,'the transition blends rounded and spread lips');
 const mid=keys.map(k=>v[k]);
 for(let i=0;i<fps/3;i++)v=phonate(a,silence,1/fps);
 assert.equal(total(v),0);
 return mid
}
const mid=articulation(30);
for(const fps of [60,120])assert(articulation(fps).every((x,i)=>Math.abs(x-mid[i])<1e-6));
assert.equal(total(phonate(presence(),pair(44100,500,1100,.002),.1)),0);
assert.equal(total(phonate(presence(),[new Float32Array(1024).fill(.3),loud[1],48000],.1)),0);
assert.equal(total(phonate(presence(),[loud[0],silence[1],48000],.1)),0);
assert(phonate(presence(),loud,.1,{aa:[1]}).aa>.7);
assert(phonate(presence(),loud,.1,{jawOpen:[1]}).jawOpen>.5);
assert.equal(total(phonate(presence(),loud,.1,{})),0);
const speech={};
mixMouth({mouth:.54},allVowels,speech);
assert.deepEqual(speech,{aa:.54});
console.log('PASS five synthetic vowel pairs at four rates, timed blends, mouth budget, silence and speech fallbacks');

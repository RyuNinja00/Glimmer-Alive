// No personal assets. Full native exercise uses the optional local pack.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {homedir} from 'node:os';
import {live,rows,images,swatch,state} from './studio-rig.mjs';
import {distance} from './lap-distance.mjs';
import {phantom} from './mesh-fixture.mjs';
import {posedFit} from '../Companion-2.5/avatar/posed.js';
import {living} from '../Companion-2.5/avatar/living.js';
import {measureReference} from '../Companion-2.5/avatar/glb-fit.js';
import {fitBody} from '../Companion-2.5/avatar/body-fit.js';
import {decodeBody,evaluateBody} from '../Companion-2.5/avatar/native-body.js';
import {Vector3} from '../Companion-2.5/avatar/three.js';
import '../Companion-2.5/avatar/fitting.js';

await assert.rejects(decodeBody(new ArrayBuffer(16)),/version/);
const path=process.argv[2]||resolve(process.env.SELENE_GNM_HOME||resolve(homedir(),'.selene-gnm-v4'),'GNM-Body.pack');
let bytes;
try{bytes=readFileSync(path)}catch(e){
 if(process.argv[2]||e.code!=='ENOENT')throw e;
 console.log('SKIP native geometry. Run Setup-GNM.cmd to build the optional pack.');
 live.dispose();process.exit(0)
}
const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
const damaged=buffer.slice(0);
new Uint8Array(damaged)[197]^=1;
await assert.rejects(decodeBody(damaged),/Damaged/);
const nativeBody=await decodeBody(buffer);
const photo=posedFit(rows),model=measureReference(phantom());
const a=fitBody(photo),b=fitBody(photo,model),c=fitBody(photo,model,{leg:22,knee:12,calf:9,thigh:7});
const v=evaluateBody(nativeBody,a.gnm.dual),u=evaluateBody(nativeBody,b.gnm.dual);
assert(v.every(Number.isFinite)&&u.some((x,i)=>Math.abs(v[i]-x)>.002));
assert.throws(()=>evaluateBody(nativeBody,[NaN]),/observation/);
const saved=live.foundation.geometry.attributes.position.array.slice();
document.createElement=swatch;
let knee;
for(const fit of [a,b,c]){
 const next=living({...fit,studio:true,nativeBody},images);
 const {rig,foundation:m}=next,g=m.geometry;
 assert(rig.native&&rig.tailored&&next.fit.full);
 const {position,skinIndex,skinWeight,digit,cut,normal}=g.attributes;
 assert.equal(position.count,20867+320);
 if(fit===b)knee=rig.positions.leftLowerLeg.y;
 if(fit===c)assert(rig.positions.leftLowerLeg.y>knee+.010);
 const edges=new Set(),active=new Set();
 const tri=g.index.array;
 for(let i=0;i<tri.length;i+=3)for(let k=0;k<3;k++){
  const a=tri[i+k],b=tri[i+(k+1)%3];
  assert(a!==b);
  if(!edges.delete(b*position.count+a))edges.add(a*position.count+b)
 }
 assert.equal(edges.size,320,'only the head ring stays open');
 for(const edge of edges)assert(Math.floor(edge/position.count)>=20867&&edge%position.count>=20867);
 let tips=0;
 for(let i=0;i<position.count;i++){
  let sum=0;
  for(let j=4*i;j<4*i+4;j++){
   sum+=skinWeight.array[j];
   if(skinWeight.array[j]>.1)active.add(rig.skeleton.bones[skinIndex.array[j]].name)
  }
  assert(Math.abs(sum-1)<1e-5);
  if(digit.getX(i)>.5){
   tips++;assert.equal(cut.getW(i),1)
  }
 }
 assert(tips>100);
 const joint=[];
 for(const s of ['left','right'])for(const f of ['Thumb','Index','Middle','Ring','Little']){
  for(const k of ['Proximal','Intermediate','Distal']){
   const id=s+f+k;
   assert(active.has(id),id);
   joint.push(rig.bones[id])
  }
 }
 const shell=next.scene.getObjectByName('Fitted fabric');
 assert.equal(shell.geometry.attributes.skinWeight,skinWeight);
 assert.equal(shell.material.uniforms.nativeFit.value,true);
 assert.match(shell.material.fragmentShader,/nativeFit\?onArm>/);
 assert.match(shell.material.vertexShader,/onArm=cut.w==1\./);
 const map=shell.material.uniforms.foldMap.value.image;
 const pose=(s,t,continuous=false)=>{
  state.time=t;next.pose(state,{expression:'neutral'},s,false,0,continuous);
  rig.skeleton.update();
  assert(rig.skeleton.boneMatrices.every(Number.isFinite)&&position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite));
  assert(m.userData.panels.length===5&&m.userData.panels.every(x=>Number.isFinite(x.strain)))
 };
 pose('stand',0);
 const rest=joint.map(b=>b.quaternion.clone());
 const shoulder=()=>rig.bones.leftUpperArm.getWorldPosition(new Vector3()).y;
 const y=shoulder();
 const sample=()=>{
  const output=[];
  for(let i=0;i<position.count;i++){
   const y=position.getY(i),x=Math.abs(position.getX(i)+.01);
   if(y>1.135&&y<1.415&&x>.074&&x<.263)
    output[i]=m.applyBoneTransform(i,new Vector3().fromBufferAttribute(position,i))
  }
  return output
 };
 function widthAtCuff(){
  const at=name=>rig.bones['left'+name].getWorldPosition(new Vector3());
  const origin=at('UpperArm'),axis=at('LowerArm').sub(origin).normalize();
  const cross=new Vector3(-axis.y,axis.x,0).normalize(),widths=[];
  for(let i=0;i<position.count;i++)if(cut.getW(i)===1&&cut.getZ(i)>0){
   const v=m.applyBoneTransform(i,new Vector3().fromBufferAttribute(position,i)).sub(origin);
   if(Math.abs(v.dot(axis)-.12)<.009)widths.push(v.dot(cross))
  }
  return Math.max(...widths)-Math.min(...widths)
 }
 const cuff=widthAtCuff();
 const atRest=sample();
 pose('reach',1);
 assert(shoulder()>y+.015,'clavicle lift');

 const ratio=widthAtCuff()/cuff;
 assert(ratio>.90&&ratio<1.10,'raised arm width '+ratio);
 const raised=sample(),ratios=[];
 for(let k=0;k<tri.length;k++){
  const a=tri[k],b=tri[k%3===2?k-2:k+1];
  if(atRest[a]&&atRest[b]&&raised[a]&&raised[b])
   ratios.push(raised[a].distanceTo(raised[b])/atRest[a].distanceTo(atRest[b]))
 }
 ratios.sort((a,b)=>a-b);
 const p99=ratios[Math.floor(ratios.length*.99)];
 console.log('Raised shoulder edge ratio, p99 and peak',p99,ratios.at(-1));
 assert(ratios.length>6000&&p99<2.15&&ratios.at(-1)<4);
 const p=position.array.slice();
 pose('stand',2);pose('reach',1);
 assert(p.every((x,i)=>Math.abs(position.array[i]-x)<.00001),'repeatable shoulder');
 const gaps=[];
 for(const t of [0,.65,3.1,4.6]){
  pose('sit',t);
  gaps.push(...distance(next,m))
 }
 console.log('Lap gap, mm',Math.min(...gaps)*1000,Math.max(...gaps)*1000);
 assert(Math.min(...gaps)>.0005&&Math.max(...gaps)<.005);
 pose('stand',0);
 for(const [index,stance] of ['walk','reach','sit','stand'].entries()){
  const start=map.data.slice();
  for(let i=1;i<=32;i++)pose(stance,(index*32+i)/30,true);
  if(!index)assert(joint.every((b,i)=>b.quaternion.angleTo(rest[i])>.001));
  for(const [offset,length] of [[1,33],[34,12],[46,12],[58,35],[93,35]]){
   const from=offset*map.width*4,to=from+length*map.width*4;
   assert(map.data.subarray(from,to).some((x,i)=>Math.abs(x-start[from+i])>1),'moving panel '+offset)
  }
 }
 next.dispose()
}
assert.deepEqual(saved,live.foundation.geometry.attributes.position.array);
live.dispose();
console.log('PASS native GNM head join, fit, all 30 finger links, lap, shoulders, five moving sheets and isolation')

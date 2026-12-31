// Offline geometry checks for the distributed Selene binary, independent of its baker.
// Read the GLB accessors directly so a renderer cannot silently normalize bad data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const raw=readFileSync(new URL('../Companion-2.5/avatar/selene.vrm',import.meta.url));
assert.equal(raw.toString('ascii',0,4),'glTF');
assert.equal(raw.readUInt32LE(8),raw.length);
const end=20+raw.readUInt32LE(12),file=JSON.parse(raw.subarray(20,end)),binary=raw.subarray(end+8);
const outfit=file.asset.extras.atelier;
assert(outfit.surfaceVersion>=2);
const skin=file.meshes.find(m=>m.name==='body');
const body=skin.primitives[0],attrs=body.attributes;
const iris=file.meshes.find(m=>m.primitives.some(p=>file.materials[p.material].name==='iris')).primitives[0];
function view(ref,type,n){
 const v=file.bufferViews[ref.bufferView];
 const T=({5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[type];
 assert(!v.byteStride,'expected packed data');
 assert((ref.byteOffset||0)+T.BYTES_PER_ELEMENT*n<=v.byteLength);
 return new T(binary.buffer,binary.byteOffset+(v.byteOffset||0)+(ref.byteOffset||0),n)
}
function read(id){
 const a=file.accessors[id],width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
 if(!a.sparse)return view(a,a.componentType,width*a.count);
 const {indices,values,count}=a.sparse;
 assert.equal(a.type,'VEC3');
 assert.equal(a.componentType,5126);
 assert.equal(a.bufferView,undefined);
 assert(count>0&&count<=a.count);
 const ids=view(indices,indices.componentType,count),xyz=view(values,5126,width*count);
 const result=new Float32Array(a.count*width);
 for(let i=0;i<count;i++){
  assert(ids[i]<a.count&&(!i||ids[i]>ids[i-1]));
  for(let k=0;k<width;k++)result[width*ids[i]+k]=xyz[width*i+k]
 }
 return result
}
const P=read(attrs.POSITION),N=read(attrs.NORMAL),U=read(attrs.TEXCOORD_0);
const W=read(attrs.WEIGHTS_0),J=read(attrs.JOINTS_0),C=read(attrs._COMPLEXION);
const count=P.length/3,base=read(body.indices);
assert.equal(file.accessors[attrs._COMPLEXION].normalized,true);
assert(C instanceof Uint8Array);
for(const key of Object.values(attrs))assert.equal(file.accessors[key].count,count);
assert(count>20000&&base.length%3===0);
const joints=file.skins[0].joints.length;
let face=0,eyes=0,lips=0,nails=0,shade=0,light=0;
for(let i=0;i<count;i++){
 const x=Math.abs(P[3*i]),y=P[3*i+1],z=P[3*i+2];
 assert(Number.isFinite(x+y+z+U[2*i]+U[2*i+1]));
 let sum=0;
 for(let j=i*4;j<i*4+4;j++){
  assert(J[j]<joints&&W[j]>=0&&W[j]<=1);
  sum+=W[j]
 }
 assert(Math.abs(sum-1)<1e-5);
 const [ao,lip,nail,alpha]=C.subarray(i*4,i*4+4);
 assert.equal(alpha,255);
 if(lip){assert(x<.026&&y>1.412&&y<1.440&&z>.120,'lip mask leaked');lips++}
 if(nail){assert(x>.65&&y>1.19&&y<1.29,'nail mask leaked');nails++}
 if(y>1.365&&z>.09&&x<.08){
  face++;
  if(Math.abs(y-1.487)<.014&&Math.abs(x-.030)<.019)eyes++;
  if(ao<160)shade++;
  if(ao>245)light++
 }
}
assert(face>9000&&eyes>3000&&lips>600&&nails>200);
assert(shade>250&&light>500,'flat face visibility');
console.log('PASS skin weights, face density and packed masks',{count,face,eyes,lips,nails,shade,light});

// Each outfit is a delta from the original dressed mesh. Union its additional
// triangles once for the same complete surface that normals describe.
const triangles=[...base],seen=new Set();
const key=(a,b,c)=>[a,b,c].sort((x,y)=>x-y).join('/');
const safe=i=>Number.isInteger(i)&&i>=0&&i<count;
const belowHead=i=>safe(i)&&P[3*i+1]<1.36;
for(let i=0;i<base.length;i+=3){
 const [a,b,c]=base.subarray(i,i+3);
 assert(safe(a)&&safe(b)&&safe(c));
 seen.add(key(a,b,c))
}
assert.equal(seen.size,base.length/3);
assert.equal(Object.keys(outfit.coverage).length,10);
for(const [name,{hide,show}] of Object.entries(outfit.coverage)){
 assert.equal(new Set(hide).size,hide.length);
 assert.equal(show.length%3,0);
 for(const tri of hide){
  assert(Number.isInteger(tri)&&tri>=0&&tri<base.length/3);
  for(let i=tri*3;i<tri*3+3;i++)assert(belowHead(base[i]),name+' hides part of the head')
 }
 const extra=new Set();
 for(let i=0;i<show.length;i+=3){
  const a=show[i],b=show[i+1],c=show[i+2],id=key(a,b,c);
  assert(belowHead(a)&&belowHead(b)&&belowHead(c),name+' adds a head triangle');
  assert(!extra.has(id),name+' repeats a triangle');
  extra.add(id);
  if(!seen.has(id)){seen.add(id);triangles.push(a,b,c)}
 }
}
console.log('PASS ten outfit masks including face and eye exclusions');

// Reconstruct area-weighted directions using only the final triangle soup. UV
// seams can split a single physical point into several identical positions.
const owners=new Map(),weld=new Uint32Array(count);
for(let i=0;i<count;i++){
 const id=P.subarray(3*i,3*i+3).join('/');
 if(!owners.has(id))owners.set(id,i);
 weld[i]=owners.get(id)
}
let minArea=Infinity,maxLengthError=0,maxDirectionError=0;
function checkSurface(label,positions,normals){
 assert.equal(positions.length,P.length);
 assert.equal(normals.length,P.length);
 const accum=new Float64Array(P.length);
 for(let i=0;i<triangles.length;i+=3){
  const a=3*triangles[i],b=3*triangles[i+1],c=3*triangles[i+2];
  const p=positions,dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2];
  const ex=p[c]-p[a],ey=p[c+1]-p[a+1],ez=p[c+2]-p[a+2];
  const x=dy*ez-dz*ey,y=dz*ex-dx*ez,z=dx*ey-dy*ex;
  const area=.5*Math.hypot(x,y,z);
  if(!(area>1e-12))assert.fail(label+' contains a collapsed or invalid triangle at '+i/3);
  minArea=Math.min(minArea,area);
  for(let k=i;k<i+3;k++){
   const id=weld[triangles[k]]*3;
   accum[id]+=x;accum[id+1]+=y;accum[id+2]+=z
  }
 }
 for(let i=0;i<count;i++){
  const j=3*i,k=weld[i]*3;
  const a=accum[k],b=accum[k+1],c=accum[k+2],size=Math.hypot(a,b,c);
  const x=normals[j],y=normals[j+1],z=normals[j+2];
  const unit=Math.abs(Math.hypot(x,y,z)-1);
  const error=Math.hypot(x-a/size,y-b/size,z-c/size);
  if(!(unit<1e-5&&error<.002))assert.fail(label+' invalid normal at '+i+', direction error '+error);
  maxLengthError=Math.max(maxLengthError,unit);
  maxDirectionError=Math.max(maxDirectionError,error)
 }
}
checkSurface('rest',P,N);
const expressions=new Map();
assert.equal(body.targets.length,skin.extras.targetNames.length);
for(const [i,t] of body.targets.entries()){
 const name=skin.extras.targetNames[i],dp=read(t.POSITION),dn=read(t.NORMAL);
 assert.equal(dp.length,P.length);assert.equal(dn.length,N.length);
 const posed=P.map((v,k)=>v+dp[k]);
 checkSurface(name,posed,N.map((v,k)=>v+dn[k]));
 expressions.set(name,dp)
}
assert(expressions.size>=25);
console.log('PASS recomputed surface normals',{triangles:triangles.length/3,morphs:expressions.size,
 minArea,maxLengthError,maxDirectionError});

// Project the bare eye and face into a shared frontal depth map, sampling
// every half millimetre. Crop to the sockets, away from the lashes and brows.
const width=208,height=48;
function depth(p,indices){
 const result=new Float64Array(width*height);
 for(let i=0;i<indices.length;i+=3){
  const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2];
  if(Math.abs(p[a])>.063||p[a+1]<1.464||p[a+1]>1.510||p[a+2]<.088)continue;
  const x=p[a]*2000+104,y=p[a+1]*2000-2950;
  const dx=(p[b]-p[a])*2000,dy=(p[b+1]-p[a+1])*2000;
  const ex=(p[c]-p[a])*2000,ey=(p[c+1]-p[a+1])*2000;
  const det=dx*ey-dy*ex;
  if(det<=0)continue;
  const x0=Math.max(0,Math.ceil(x+Math.min(0,dx,ex))),x1=Math.min(width-1,x+Math.max(0,dx,ex));
  const y0=Math.max(0,Math.ceil(y+Math.min(0,dy,ey))),y1=Math.min(height-1,y+Math.max(0,dy,ey));
  for(let u=x0;u<=x1;u++)for(let v=y0;v<=y1;v++){
   const t=((u-x)*ey-(v-y)*ex)/det,s=(dx*(v-y)-dy*(u-x))/det;
   if(t<0||s<0||t+s>1)continue;
   const z=p[a+2]*(1-t-s)+t*p[b+2]+s*p[c+2];
   result[v*width+u]=Math.max(result[v*width+u],z)
  }
 }
 return result
}
const globe=depth(read(iris.attributes.POSITION),read(iris.indices));
const left=expressions.get('eyeBlinkLeft'),right=expressions.get('eyeBlinkRight');
function visible(l,r){
 const face=depth(P.map((v,i)=>v+l*left[i]+r*right[i]),base),hits=[0,0];
 for(let i=0;i<globe.length;i++)if(globe[i]>face[i])hits[i%width<width/2?1:0]++;
 return hits
}
const open=visible(0,0),half=visible(.5,.5),closed=visible(1,1),wink=visible(1,0);
console.log('Blink visible samples per eye',{open,half,closed,wink});
for(let i=0;i<2;i++){
 assert(open[i]>250);
 assert(half[i]>0&&half[i]<open[i]*.85);
 assert(closed[i]<open[i]*.01)
}
assert(wink[0]<open[0]*.01&&wink[1]>open[1]*.8);
console.log('PASS bilateral blink and independent wink')

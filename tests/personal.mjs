// Exercise the personal workflow with the published pixels/landmarks,
// bypassing both the studio flag and the baked GNM fit. No private files.
import assert from 'node:assert/strict';
import {live,images,state,rows,swatch} from './studio-rig.mjs';
import {Vector3} from '../Companion-2.5/avatar/three.js';
import {template} from '../Companion-2.5/avatar/head-fit.js';
import {living} from '../Companion-2.5/avatar/living.js';
import {estimate} from '../Companion-2.5/avatar/fit.js';
import {reconstruct} from '../Companion-2.5/avatar/rebuild.js';
import {bodyEnvelope} from '../Companion-2.5/avatar/envelope.js';
document.createElement=swatch;
const scan=reconstruct(rows,estimate(rows).reports);
const e=bodyEnvelope(scan);
const basic=living(scan,images),head=basic.body.geometry.attributes.position.array.slice(0,3600);
assert(!basic.foundation);assert(!basic.fit.full);
basic.dispose();
function inspect(scene,label){
 const g=scene.foundation.geometry,I=g.index.array,{position:p,skinPoint:r,cut}=g.attributes;
 const count=p.count-320;
 assert(count>170000&&scene.rig.tailored);
 for(const [key,attr] of Object.entries(g.attributes))assert.equal(attr.count,p.count,key);
 assert.deepEqual(scene.body.geometry.attributes.position.array.subarray(0,head.length),head);
 assert(!scene.fit.full&&scene.captured);assert(p.array.every(Number.isFinite));
 // One connected graph. The former hard division of arm and trunk
 // flipped 85 triangles and stretched one edge more than eightfold.
 const parent=Uint32Array.from({length:p.count},(_,i)=>i);
 function root(x){while(parent[x]!==x)x=parent[x]=parent[parent[x]];return x}
 const v=new Vector3(),a=v.clone(),b=v.clone(),u=v.clone(),w=v.clone();
 function edge(attr,i,j,out){
  return out.fromBufferAttribute(attr,i).sub(v.fromBufferAttribute(attr,j))
 }
 let minimum=1,stretch=1;
 for(let i=0;i<I.length;i+=3){
  const j=I[i],k=I[i+1],l=I[i+2];
  parent[root(j)]=root(k);parent[root(l)]=root(k);
  if(Math.max(j,k,l)>=count)continue;
  edge(p,j,k,a);edge(p,l,k,b);edge(r,j,k,u);edge(r,l,k,w);
  stretch=Math.max(stretch,a.length()/u.length(),b.length()/w.length());
  minimum=Math.min(minimum,a.cross(b).normalize().dot(u.cross(w).normalize()))
 }
 assert.equal(new Set(parent.map(root)).size,1);
 assert(minimum>0&&stretch<2.5,JSON.stringify({minimum,stretch,label}));
 const q=scene.body.geometry.attributes.position;
 const start=template().count;
 assert(start<q.count);
 for(let i=0;i<320;i++){
  for(const field of ['position','skinIndex','skinWeight']){
   const x=g.attributes[field],y=scene.body.geometry.attributes[field];
   for(let j=0;j<x.itemSize;j++)assert(Math.abs(x.array[x.itemSize*(i+count)+j]-y.array[y.itemSize*(i+start)+j])<1e-6,field+' '+i+' '+j)
  }
 }
 // Shoulders slope continuously away from the collar, without the
 // raised shelf that appeared after resizing the upper arms.
 let previous=Infinity;
 for(let x=90;x<=190;x+=10){
  let high=0;
  for(let i=0;i<count;i++)if(Math.abs(1000*r.getX(i)+10-x)<5)high=Math.max(high,p.getY(i));
  assert(high<previous+.001);previous=high
 }
 const size=(at,key)=>{
  let lo=Infinity,hi=-Infinity;
  for(let j=0;j<count;j++)if(Math.abs(r.getY(j)*1000-at)<4&&cut.getW(j)!==1){
   const v=p[key](j);lo=Math.min(lo,v);hi=Math.max(hi,v)
  }
  return hi-lo
 };
 const width=size(1129,'getX'),depth=size(1246,'getZ');
 console.log(label,{count,minimum,stretch,width,depth});
 const {bones,positions}=scene.rig;
 for(const [name,bone] of Object.entries(bones))assert(bone.getWorldPosition(v).distanceTo(positions[name])<1e-6,name);
 const feet=[[],[]];
 for(let i=0;i<count;i++)if(p.getY(i)<.055)feet[+(p.getX(i)>0)].push(i);
 let strain=0,react=0;
 for(const stance of ['walk','reach','sit','stand']){
  for(let frame=0;frame<22;frame++){
   state.time+=1/30;
   scene.pose(state,{expression:'neutral'},stance,false,0,true);
   const panels=scene.foundation.userData.panels;
   assert.equal(panels.length,5);
   for(const s of panels)strain=Math.max(strain,s.strain);
   for(const s of scene.foundation.userData.tissue())react=Math.max(react,s.high-1,1-s.low);
   if(stance==='walk'){
    let low=Infinity;
    for(const ids of feet)for(const id of ids){
     v.fromBufferAttribute(p,id);
     low=Math.min(low,scene.foundation.applyBoneTransform(id,v).y)
    }
    assert(Math.abs(low)<.0002,low)
   }
  }
  assert(g.attributes.normal.array.every(Number.isFinite)&&p.array.every(Number.isFinite))
 }
 assert(strain>0&&react>0&&react<.2,JSON.stringify({strain,react}));
 scene.dispose();
 return {width,depth}
}
const auto=inspect(living({...scan,tailored:e},images),'auto');
const L=scan.a.L*1.72/(scan.a.end-scan.a.top);
assert(Math.abs(auto.width-e.inner[12]*L)<.009);
assert(Math.abs(auto.depth-e.inner[7]*L)<.009);
const loose=inspect(living({...scan,tailored:bodyEnvelope(scan,{top:'loose',bottom:'loose'})},images),'loose');
assert(loose.width<auto.width-.018&&loose.depth<auto.depth-.014);
const larger={...e,inner:e.inner.map((v,i)=>v*(i%2?1.08:1.15))};
const wide=inspect(living({...scan,tailored:larger},images),'broad');
assert(wide.width>auto.width+.018&&wide.depth>auto.depth+.009);
assert.throws(()=>living({...scan,tailored:{...e,eligible:false}},images),/both legs/);
live.dispose();
console.log('PASS fitted activewear, GNM identity, connected surface, collar, skinning, pressure, contact and sizing');

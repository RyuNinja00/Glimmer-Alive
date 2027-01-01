// Independent segment/triangle narrow phase for finger self-contact.
// Test the exported surface with actual skinning, including the cuff.
import assert from 'node:assert/strict';
import {Ray,Vector3} from '../Companion-2.5/avatar/three.js';
import {live,state} from './studio-rig.mjs';
const m=live.foundation,g=m.geometry,p=g.attributes.position;
const ids=g.index.array,hand=[],ray=new Ray(),hit=new Vector3(),proj=new Vector3();
for(const [name,attr] of Object.entries(g.attributes)){
 assert.equal(attr.count,p.count,name);
 assert(attr.array.every(Number.isFinite))
}
for(let i=0;i<p.count;i++){
 const w=g.attributes.skinWeight;
 assert(Math.abs(w.getX(i)+w.getY(i)-1)<1e-6);
 if(p.getY(i)<.96&&Math.abs(p.getX(i)+.01)>.21){
  assert(w.getZ(i)===0&&w.getW(i)===0)
 }
}
for(const dir of ['left','right']){
 const r=live.rig.positions;
 const pos=name=>r[dir+name+'Proximal'];
 assert(pos('Thumb').z>pos('Ring').z);
 assert(pos('Thumb').distanceTo(pos('Index'))<pos('Thumb').distanceTo(pos('Little')))
}
for(let i=0;i<ids.length;i+=3){
 const a=ids[i];
 if(Math.abs(p.getX(a)+.01)>.21&&p.getY(a)<.96&&p.getY(a)>.68)hand.push(i)
}
function intersects(a,b,t){
 ray.origin.copy(a);ray.direction.subVectors(b,a).normalize();
 return ray.intersectTriangle(...t,false,hit)&&a.distanceToSquared(hit)<a.distanceToSquared(b)
}
function check(){
 const cache=[],boxes=[];
 let longest=0;
 for(const i of hand){
  const at=j=>cache[j]??=m.applyBoneTransform(j,new Vector3().fromBufferAttribute(p,j));
  const tri=[at(ids[i]),at(ids[i+1]),at(ids[i+2])];
  const [a,b,c]=tri;
  longest=Math.max(longest,a.distanceTo(b),b.distanceTo(c),a.distanceTo(c));
  const range=k=>[Math.min(a[k],b[k],c[k]),Math.max(a[k],b[k],c[k])];
  boxes.push({i,tri,x:range('x'),y:range('y'),z:range('z')})
 }
 assert(longest<.019,'Long hand or wrist edge (m) '+longest);
 boxes.sort((u,v)=>u.y[0]-v.y[0]);
 for(let n=0;n<boxes.length;n++){
  const a=boxes[n];
  for(let j=n+1;j<boxes.length&&boxes[j].y[0]<=a.y[1];j++){
   const b=boxes[j];
   if(b.x[1]<a.x[0]||b.x[0]>a.x[1]||b.z[1]<a.z[0]||b.z[0]>a.z[1])continue;
   if(a.tri.some(v=>b.tri.includes(v)))continue;
   for(let k=0;k<3;k++){
    const next=(k+1)%3;
    if(intersects(a.tri[k],a.tri[next],b.tri)||intersects(b.tri[k],b.tri[next],a.tri))
     assert.fail('Non-adjacent hand triangles crossed, '+a.i/3+' and '+b.i/3)
   }
  }
 }
 return longest
}
function ridge(from,to,angle,wrist){
 const mx=new Float64Array(to+1).fill(-Infinity);
 const s=Math.sin(angle*Math.PI/180),c=Math.cos(angle*Math.PI/180);
 const x=new Float64Array(p.count),y=x.slice();
 for(let i=0;i<p.count;i++){
  if(wrist?p.getX(i)<.21:Math.abs(p.getX(i)+.01)>.209)continue;
  const v=m.applyBoneTransform(i,proj.fromBufferAttribute(p,i));
  x[i]=1e3*(v.x*c+v.z*s);y[i]=1e3*v.y
 }
 for(let i=0;i<ids.length;i+=3)for(let z=0;z<3;z++){
  const a=ids[i+z],b=ids[i+(z+1)%3];
  if(!y[a]||!y[b]||y[a]>=y[b])continue;
  for(let k=from;k<=to;k+=5)if(k>=y[a]&&k<y[b])
   mx[k]=Math.max(mx[k],x[a]+(x[b]-x[a])*(k-y[a])/(y[b]-y[a]))
 }
 let max=0;
 for(let i=from+5;i<to;i+=5)max=Math.max(max,Math.abs(mx[i+5]+mx[i-5]-2*mx[i]));
 return max
}
// A single direction missed a 3.8 mm jump on the radial side of
// the weld. Stop the projected band short of the base of the thumb.
function ring(from,to){
 let worst=0;
 for(let angle=0;angle<360;angle+=15)for(let k=0;k<5;k++)
  worst=Math.max(worst,ridge(from+k,to+k,angle,true));
 return worst
}
const restRing=ring(910,955);
let peak=check();
for(const stance of ['stand','walk','sit','reach','lean']){
 state.time+=.2;live.pose(state,{expression:'neutral'},stance,false,0);
 peak=Math.max(peak,check())
}
state.time=.4;live.pose(state,{expression:'neutral'},'stand',false,0);
const turnedRing=ring(925,965);
assert(restRing<1.15&&turnedRing<1.55,JSON.stringify({restRing,turnedRing}));
const wrist=ridge(920,970,-25,true),hip=ridge(820,940,157,false);
assert(wrist<1.25&&hip<.52,JSON.stringify({wrist,hip}));
console.log('PASS attached wrists, fingers, skin and projected curvature',{triangles:hand.length,maxEdge:peak,wrist,hip,restRing,turnedRing});
live.dispose()

// A fitted ring transported rigidly preserves the area of its
// covariance ellipse. This catches pinching, independent of rotation.
import {live,state} from './studio-rig.mjs';
import assert from 'node:assert/strict';
import {Vector3} from '../Companion-2.5/avatar/three.js';
const mesh=live.foundation,{position:p,cut}=mesh.geometry.attributes;
for(const sign of [-1,1]){
 const range=new Map();
 for(let i=0;i<p.count;i++){
  if(cut.getW(i)!==1||p.getX(i)*sign<.1)continue;
  const k=5*Math.round(p.getY(i)*200);
  if(k<880||k>1150)continue;
  if(!range.has(k))range.set(k,[]);
  range.get(k).push(i)
 }
 const width=range.get(1105).map(i=>p.getX(i));
 assert(Math.max(...width)-Math.min(...width)>.079,'elbow too narrow in bind pose');
 function area(ids,current){
  const pts=ids.map(i=>{
   const v=new Vector3().fromBufferAttribute(p,i);
   return current?mesh.applyBoneTransform(i,v):v
  });
  const mean=pts.reduce((a,x)=>a.add(x),new Vector3()).divideScalar(ids.length);
  let xx=0,xy=0,xz=0,yy=0,yz=0,zz=0;
  for(const v of pts){
   const {x,y,z}=v.sub(mean);
   xx+=x*x;xy+=x*y;xz+=x*z;yy+=y*y;yz+=y*z;zz+=z*z
  }
  return Math.sqrt(xx*yy+xx*zz+yy*zz-xy*xy-xz*xz-yz*yz)
 }
 const rest=Array.from(range,([y,ids])=>({ids,y,bind:area(ids,false)}));
 let elbow=1,wrist=1,forearm=1,max=1;
 for(const pose of ['stand','sit','walk','reach','sit','stand']){
  for(let i=0;i<16;i++){
   state.time+=1/15;
   live.pose(state,{expression:'neutral'},pose,false,0,true);
   for(const {ids,y,bind} of rest){
    const q=area(ids,true)/bind;
    max=Math.max(max,q);
    if(y<965)wrist=Math.min(wrist,q);
    else if(y<1050)forearm=Math.min(forearm,q);
    else elbow=Math.min(elbow,q)
   }
  }
 }
 console.log(sign,{elbow,forearm,wrist,max});
 assert(wrist>.92&&forearm>.93&&elbow>.90&&max<1.09)
}
live.dispose();
console.log('PASS forearm section preservation across both arms')

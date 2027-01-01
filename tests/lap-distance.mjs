// Independent ray checks against posed triangles under each hand.
// Check the complete chain, including the thumb and the wrist crease.
import {Ray,Vector3} from '../Companion-2.5/avatar/three.js';

const ray=new Ray(new Vector3(),new Vector3(0,-1,0)),hit=new Vector3(),v=new Vector3();
export function distance(scene,part){
 const m=scene.foundation,{skinPoint:p,cut,position}=m.geometry.attributes;
 const grid=new Map(),ids=part.geometry.index.array,pts=[];
 const at=id=>pts[id]??=part.applyBoneTransform(id,new Vector3().fromBufferAttribute(part.geometry.attributes.position,id));
 for(let i=0;i<ids.length;i+=3){
  const id=ids[i];
  if(part===m&&(cut.getW(id)===1||p.getY(id)>.821||p.getY(id)<.4))continue;
  const tri=[at(id),at(ids[i+1]),at(ids[i+2])];
  const bounds=k=>tri.map(t=>Math.floor(t[k]*100));
  const X=bounds('x'),Z=bounds('z');
  for(let x=Math.min(...X);x<=Math.max(...X);x++)for(let z=Math.min(...Z);z<=Math.max(...Z);z++){
   const k=1000*x+z;
   if(!grid.has(k))grid.set(k,[]);
   grid.get(k).push(tri)
  }
 }
 const gap=[Infinity,Infinity];
 for(let i=0;i<p.count;i++){
  if(cut.getW(i)!==1||p.getY(i)>1.105)continue;
  m.applyBoneTransform(i,v.fromBufferAttribute(position,i));
  const j=+(p.getX(i)<0);
  ray.origin.set(v.x,2,v.z);
  const k=1000*Math.floor(v.x*100)+Math.floor(v.z*100);
  for(const tri of grid.get(k)||[])if(ray.intersectTriangle(...tri,false,hit))
   gap[j]=Math.min(gap[j],v.y-hit.y)
 }
 return gap
}

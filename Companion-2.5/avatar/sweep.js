// Motion is linear between substep endpoints, in metres. All narrow-phase
// queries use relative velocities, so rigid translations cancel.
import {Vector3,Triangle} from './three.js';
const {min,max,sqrt}=Math;
const A=new Vector3(),B=A.clone(),C=A.clone(),D=A.clone(),P=A.clone(),Q=A.clone();
const U=A.clone(),V=A.clone(),R=A.clone(),W=A.clone(),bary=A.clone();
const tri=new Triangle(B,C,D);
function segments(){
 U.subVectors(B,A);V.subVectors(D,C);R.subVectors(A,C);
 const a=U.lengthSq(),e=V.lengthSq(),b=U.dot(V),c=U.dot(R),f=V.dot(R);
 const clamp=x=>max(0,min(1,x));
 let s=0,t=0;
 if(e<1e-22)s=a<1e-22?0:clamp(-c/a);
 else{
  const det=a*e-b*b;
  if(det>1e-12*a*e)s=clamp((b*f-c*e)/det);
  t=(b*s+f)/e;
  if(t<0||t>1){
   t=clamp(t);
   s=a>1e-22?clamp((t*b-c)/a):0
  }
 }
 P.copy(A).addScaledVector(U,s);Q.copy(C).addScaledVector(V,t);
 return [1-s,s,t-1,-t]
}
function closestFace(){
 U.subVectors(C,B);V.subVectors(D,B);
 if(W.crossVectors(U,V).lengthSq()<1e-25){
  // A collapsed triangle is its longest segment.
  const p=B.distanceToSquared(C),q=B.distanceToSquared(D),r=C.distanceToSquared(D);
  const [a,b,i,j]=p>=q&&p>=r?[B,C,0,1]:q>=r?[B,D,0,2]:[C,D,1,2];
  W.subVectors(b,a);
  const t=min(1,max(0,R.subVectors(A,a).dot(W)/max(W.lengthSq(),1e-24)));
  Q.copy(a).addScaledVector(W,t);
  bary.setScalar(0).setComponent(i,1-t).setComponent(j,t)
 }else{
  tri.closestPointToPoint(A,Q);
  tri.getBarycoord(Q,bary)
 }
 P.copy(A);
 return [1,-bary.x,-bary.y,-bary.z]
}
function lerp(p,x,y,i,t){
 const k=i*3;
 return p.set(x[k]+t*(y[k]-x[k]),x[k+1]+t*(y[k+1]-x[k+1]),x[k+2]+t*(y[k+2]-x[k+2]))
}
function speed(x,y,i,j){
 let v=0;
 for(let k=0;k<3;k++){
  const d=(y[3*i+k]-x[3*i+k])-(y[3*j+k]-x[3*j+k]);
  v+=d*d
 }
 return v
}
// A separating axis stays valid until the first opposing pair of
// vertices can close its projected gap. This is much tighter than a
// speed bound when most of the motion is tangential.
function axisTime(i,j,x,y,t,n,d){
 let start=0,closing=0;
 for(let k=0;k<3;k++){
  const q=n.getComponent(k),u=x[3*i+k]-x[3*j+k];
  start+=q*u;closing+=q*(u-y[3*i+k]+y[3*j+k])
 }
 const gap=start-t*closing-d;
 return gap<=0?0:closing<=0?Infinity:gap/closing
}
// Conservative advancement bounds the speed of every pair of convex
// combinations by the fastest pair of endpoints. Keep the last safe
// witness if a grazing trajectory exhausts the iteration budget.
export function impact(x,y,a,b,c,d,edge,radius){
 const bound=sqrt(max(speed(x,y,a,c),speed(x,y,a,d),edge?speed(x,y,b,c):speed(x,y,a,b),edge?speed(x,y,b,d):0));
 let t=0;
 for(let iter=0;iter<128;iter++){
  lerp(A,x,y,a,t);lerp(B,x,y,b,t);lerp(C,x,y,c,t);lerp(D,x,y,d,t);
  const weights=edge?segments():closestFace(),n=R.subVectors(P,Q),dist=n.length();
  if(dist-radius>bound*(1-t)+1e-10)return null;
  if(dist<=radius+1e-8||iter===127){
   if(dist<1e-12){
    // No unique side at a coincident start. Oppose incoming motion.
    n.setScalar(0);
    for(const [i,k] of [a,b,c,d].entries()){
     const j=3*k;
     n.addScaledVector(W.set(x[j]-y[j],x[j+1]-y[j+1],x[j+2]-y[j+2]),weights[i])
    }
    if(n.lengthSq()<1e-24)return null
   }
   return {t,ids:[a,b,c,d],weights,normal:n.clone().normalize(),limited:iter===127}
  }
  let step=(dist-radius)/bound;
  if(iter>=2){
   const gap=dist*radius;
   const projected=min(axisTime(a,c,x,y,t,n,gap),axisTime(a,d,x,y,t,n,gap),
    edge?axisTime(b,c,x,y,t,n,gap):axisTime(a,b,x,y,t,n,gap),edge?axisTime(b,d,x,y,t,n,gap):Infinity);
   if(t+projected>1+1e-10)return null;
   step=max(step,projected)
  }
  t=min(1,t+step)
 }
}
export function resolveImpact(hit,x,mass,radius){
 const {ids,weights,normal:n}=hit;
 let gap=0,den=0;
 for(let i=0;i<4;i++){
  const a=ids[i],k=3*a,w=weights[i];
  gap+=w*(n.x*x[k]+n.y*x[k+1]+n.z*x[k+2]);
  den+=mass[a]*w*w
 }
 if(gap>=radius||den<1e-15)return false;
 for(let i=0;i<4;i++){
  const a=ids[i],k=3*a,w=(radius-gap)*weights[i]*mass[a]/den;
  x[k]+=n.x*w;x[k+1]+=n.y*w;x[k+2]+=n.z*w
 }
 return true
}

// Bound a swept rectangular patch by the endpoints of its particles.
// Refit the static tree without allocating nodes in the frame loop.
export function selfSweep(w,h,radius){
 const ids=[],kind=[],corners=[],count=w*h;
 function push(type,a,b,c){
  kind.push(type);ids.push(a,b,c)
 }
 function tree(x,y,r,s){
  const j=corners.length;
  corners.push(null);
  const start=kind.length;
  if(r*s<=4){
   for(let v=y;v<y+s;v++)for(let u=x;u<x+r;u++){
    const a=u+v*w;
    push(0,a,a,a);
    if(u+1<w)push(1,a,a+1,a);
    if(v+1<h)push(1,a,a+w,a);
    if(u+1<w&&v+1<h){
     push(1,a,a+w+1,a);
     push(2,a,a+w,a+w+1);push(2,a,a+w+1,a+1)
    }
   }
   corners[j]={start,end:kind.length,left:-1}
  }else{
   const k=(r>=s?r:s)>>1;
   const left=r>=s?tree(x,y,k,s):tree(x,y,r,k);
   const right=r>=s?tree(x+k,y,r-k,s):tree(x,y+k,r,s-k);
   corners[j]={start,end:kind.length,left,right}
  }
  return j
 }
 tree(0,0,w,h);
 const n=kind.length,box=new Float64Array((n+corners.length+count)*6);
 const type=new Uint8Array(kind),index=new Uint32Array(ids);
 function union(j,a,b,c){
  for(let k=0;k<3;k++){
   box[j+k]=min(box[a+k],box[b+k],box[c+k]);
   box[j+k+3]=max(box[a+k+3],box[b+k+3],box[c+k+3])
  }
 }
 function overlap(i,j){
  return box[i]<=box[j+3]&&box[j]<=box[i+3]&&box[i+1]<=box[j+4]&&box[j+1]<=box[i+4]&&
   box[i+2]<=box[j+5]&&box[j+2]<=box[i+5]
 }
 let start,end,hits=[],checks=0;
 function narrow(i,j){
  if(type[i]+type[j]!==2||!overlap(6*i,6*j))return;
  if(type[i]===2){const t=i;i=j;j=t}
  const edge=type[i]===1,a=index[i*3],b=edge?index[i*3+1]:index[3*j],
   c=index[3*j+(edge?0:1)],d=index[3*j+(edge?1:2)];
  if(a===c||a===d||a===b||edge&&(b===c||b===d))return;
  checks++;
  const hit=impact(start,end,a,b,c,d,edge,radius);
  if(hit)hits.push(hit)
 }
 function visit(i,j){
  if(i!==j&&!overlap(6*(i+n),6*(j+n)))return;
  const a=corners[i],b=corners[j];
  if(i===j&&a.left>=0){
   visit(a.left,a.left);visit(a.left,a.right);visit(a.right,a.right)
  }else if(a.left>=0&&(b.left<0||a.end-a.start>=b.end-b.start)){
   visit(a.left,j);visit(a.right,j)
  }else if(b.left>=0){
   visit(i,b.left);visit(i,b.right)
  }else{
   for(let k=a.start;k<a.end;k++)for(let l=i===j?k+1:b.start;l<b.end;l++)narrow(k,l)
  }
 }
 return (old,x,mass)=>{
  const base=(n+corners.length)*6;
  checks=0;hits.length=0;start=old;end=x;
  for(let i=0;i<count;i++)for(let k=0;k<3;k++){
   const a=old[i*3+k],b=x[i*3+k];
   box[base+i*6+k]=min(a,b)-radius*.5;
   box[base+i*6+3+k]=max(a,b)+radius*.5
  }
  for(let i=0;i<n;i++)union(i*6,base+index[3*i]*6,base+index[3*i+1]*6,base+index[3*i+2]*6);
  for(let i=corners.length-1;i>=0;i--){
   const a=corners[i],k=(i+n)*6;
   if(a.left>=0)union(k,(a.left+n)*6,(a.right+n)*6,(a.left+n)*6);
   else{
    union(k,a.start*6,a.start*6,a.start*6);
    for(let j=a.start+1;j<a.end;j++)union(k,k,6*j,6*j)
   }
  }
  visit(0,0);
  hits.sort((a,b)=>a.t-b.t);
  let resolved=0;
  for(const hit of hits)if(resolveImpact(hit,x,mass,radius))resolved++;
  return {checks,resolved}
 }
}

// Signed clearance to a moving plane is quadratic with linearly
// interpolated plane normals. Check for a dip even with clear endpoints.
// Return the correction to apply to the new point along its final normal.
// Dividing by t accounts for a correction that starts at zero.
export function sweepPlane(r0,r1,cross,cosine){
 // clearance(t) = r0*(1-t)^2 + cross*t*(1-t) + r1*t^2
 if(cross>=0&&r1>=0)return 0;
 const a=r0+r1-cross;
 const t=a>0?min(1,sqrt(max(0,r0)/a)):1;
 const minRate=t>1e-10?r0/t+cross-2*r0+a*t:cross-2*r0;
 return max(0,-minRate)/max(.01,cosine)
}

// Exact sphere/particle TOI for two linearly moving centres, in relative
// coordinates. Return the first approaching root, including initial overlap.
export function ballTime(x,y,z,u,v,w,r){
 const c=x*x+y*y+z*z-r*r,b=x*u+y*v+z*w,a=u*u+v*v+w*w;
 if(c<=0)return 0;
 const det=b*b-a*c;
 if(b>=0||det<0)return Infinity;
 const t=c/(-b+sqrt(det));
 return t<=1?t:Infinity
}
export function handSweep(body,side){
 const {position:p,skinWeight,skinIndex}=body.geometry.attributes;
 const {bones,boneInverses}=body.skeleton;
 // Cover the hand by short bone-local clusters. Each sphere encloses
 // its rest samples plus room for blend skinning and the render grid.
 const groups=new Map();
 for(let i=0;i<p.count;i++){
  const bone=skinWeight.getY(i)>.5?skinIndex.getY(i):skinIndex.getX(i);
  const name=bones[bone].name;
  if(!name.startsWith(side)||!/Hand|Little|Middle|Index|Ring|Thumb/.test(name))continue;
  const a=new Vector3().fromBufferAttribute(p,i),step=.012;
  const key=[bone,Math.floor(a.x/step),Math.floor(a.y/step),Math.floor(a.z/step)].join('/');
  if(!groups.has(key))groups.set(key,{bone,points:[],center:new Vector3()});
  const g=groups.get(key);g.points.push(a);g.center.add(a)
 }
 const spheres=Array.from(groups.values(),({center,bone,points})=>{
  center.multiplyScalar(1/points.length);
  const radius=.0055+max(...points.map(p=>p.distanceTo(center)));
  return {bone,local:center.applyMatrix4(boneInverses[bone]),a:new Vector3(),b:new Vector3(),radius}
 });
 function frame(reset){
  for(const s of spheres){
   s.a.copy(s.b);s.b.copy(s.local).applyMatrix4(bones[s.bone].matrixWorld);
   if(reset)s.a.copy(s.b)
  }
 }
 function collide(old,x,mass,t0,t1){
  let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity,near=Infinity,far=-Infinity;
  for(let i=0;i<x.length;i+=3){
   left=min(left,x[i],old[i]);right=max(right,x[i],old[i]);
   low=min(low,x[i+1],old[i+1]);high=max(high,x[i+1],old[i+1]);
   near=min(near,x[i+2],old[i+2]);far=max(far,x[i+2],old[i+2])
  }
  let hits=0;
  for(const {a,b,radius:r} of spheres){
   if(min(a.x,b.x)>right+r||max(a.x,b.x)<left-r||min(a.y,b.y)>high+r||max(a.y,b.y)<low-r||
      min(a.z,b.z)>far+r||max(a.z,b.z)<near-r)continue;
   const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
   const ax=a.x+t0*dx,ay=a.y+t0*dy,az=a.z+t0*dz;
   const bx=a.x+t1*dx,by=a.y+t1*dy,bz=a.z+t1*dz;
   for(let i=0;i<x.length;i+=3){
    if(!mass[i/3])continue;
    const X=old[i]-ax,Y=old[i+1]-ay,Z=old[i+2]-az;
    const u=x[i]-bx-X,v=x[i+1]-by-Y,w=x[i+2]-bz-Z;
    const t=ballTime(X,Y,Z,u,v,w,r);
    if(t>1)continue;
    const nx=X+t*u,ny=Y+t*v,nz=Z+t*w,len=sqrt(nx*nx+ny*ny+nz*nz);
    if(len<1e-10)continue;
    const delta=(r-((X+u)*nx+(Y+v)*ny+(Z+w)*nz)/len)/len;
    if(delta<=0)continue;
    x[i]+=nx*delta;x[i+1]+=ny*delta;x[i+2]+=nz*delta;hits++
   }
  }
  return hits
 }
 return {frame,collide,count:spheres.length}
}

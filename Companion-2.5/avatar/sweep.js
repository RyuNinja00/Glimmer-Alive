// Motion is linear between substep endpoints, in metres. All narrow-phase
// queries use relative velocities, so rigid translations cancel.
import {Vector3,Triangle} from './three.js';
const {min,max,sqrt}=Math;
const A=new Vector3(),B=A.clone(),C=A.clone(),D=A.clone(),P=A.clone(),Q=A.clone();
const U=A.clone(),V=A.clone(),R=A.clone(),W=A.clone(),bary=A.clone();
const tri=new Triangle(B,C,D);
let sEdge=0,tEdge=0,regular=false;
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
 sEdge=s;tEdge=t
}
function closestFace(){
 U.subVectors(C,B);V.subVectors(D,B);
 regular=W.crossVectors(U,V).lengthSq()>=1e-25;
 if(!regular){
  // A collapsed triangle is its longest segment.
  const p=B.distanceToSquared(C),q=B.distanceToSquared(D),r=C.distanceToSquared(D);
  const [a,b,i,j]=p>=q&&p>=r?[B,C,0,1]:q>=r?[B,D,0,2]:[C,D,1,2];
  W.subVectors(b,a);
  const t=min(1,max(0,R.subVectors(A,a).dot(W)/max(W.lengthSq(),1e-24)));
  Q.copy(a).addScaledVector(W,t);
  bary.setScalar(0).setComponent(i,1-t).setComponent(j,t)
 }else{
  tri.closestPointToPoint(A,Q)
 }
 P.copy(A)
}
function lerp(p,x,y,i,t){
 const k=i*3;
 return p.set(x[k]+t*(y[k]-x[k]),x[k+1]+t*(y[k+1]-x[k+1]),x[k+2]+t*(y[k+2]-x[k+2]))
}
function speed(x,y,i,j){
 const a=i*3,b=j*3;
 const u=(y[a]-x[a])-(y[b]-x[b]);
 const v=(y[a+1]-x[a+1])-(y[b+1]-x[b+1]);
 const w=(y[a+2]-x[a+2])-(y[b+2]-x[b+2]);
 return u*u+v*v+w*w
}
// A separating axis stays valid until the first opposing pair of
// vertices can close its projected gap. This is much tighter than a
// speed bound when most of the motion is tangential.
function axisTime(i,j,x,y,t,n,d){
 const a=3*i,b=3*j;
 const u=x[a]-x[b],v=x[a+1]-x[b+1],w=x[a+2]-x[b+2];
 const start=n.x*u+n.y*v+n.z*w;
 const closing=n.x*(u-y[a]+y[b])+n.y*(v-y[a+1]+y[b+1])+n.z*(w-y[a+2]+y[b+2]);
 const gap=start-t*closing-d;
 return gap<=0?0:closing<=0?Infinity:gap/closing
}
// Conservative advancement bounds the speed of every pair of convex
// combinations by the fastest pair of endpoints. Keep the last safe
// witness if a grazing trajectory exhausts the iteration budget.
// Compact four-point packet for distance diagnostics on disjoint meshes.
export function distance(x,edge){
 A.fromArray(x);B.fromArray(x,3);C.fromArray(x,6);D.fromArray(x,9);
 if(edge)segments();else closestFace();
 return P.distanceTo(Q)
}
export function impact(x,y,a,b,c,d,edge,radius){
 const bound=sqrt(max(speed(x,y,a,c),speed(x,y,a,d),edge?speed(x,y,b,c):speed(x,y,a,b),edge?speed(x,y,b,d):0));
 let t=0;
 for(let iter=0;iter<128;iter++){
  lerp(A,x,y,a,t);lerp(B,x,y,b,t);lerp(C,x,y,c,t);lerp(D,x,y,d,t);
  if(edge)segments();else closestFace();
  const n=R.subVectors(P,Q),dist=n.length();
  if(dist-radius>bound*(1-t)+1e-10)return null;
  if(dist<=radius+1e-8||iter===127){
   // Most candidates separate. Only form barycentric coordinates and
   // allocate a witness when an actual projection is required.
   if(!edge&&regular)tri.getBarycoord(Q,bary);
   const weights=edge?[1-sEdge,sEdge,tEdge-1,-tEdge]:[1,-bary.x,-bary.y,-bary.z];
   if(dist<1e-12){
    // No unique side at a coincident start. Oppose incoming motion.
    n.setScalar(0);
    for(const [i,k] of [a,b,c,d].entries()){
     const j=3*k;
     n.addScaledVector(W.set(x[j]-y[j],x[j+1]-y[j+1],x[j+2]-y[j+2]),weights[i])
    }
    if(n.lengthSq()<1e-24){
     // A stationary point already on a face is still a contact.
     if(edge)n.crossVectors(U.subVectors(B,A),V.subVectors(D,C));
     else n.crossVectors(U.subVectors(C,B),V.subVectors(D,B));
     if(n.lengthSq()<1e-24)n.set(0,0,1)
    }
   }
   return {t,ids:[a,b,c,d],weights,normal:n.clone().normalize(),limited:iter===127}
  }
  let step=(dist-radius)/bound;
  {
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

// One leaf per material-grid point owns that point, its three outgoing
// edges and the two triangles of the cell. Never visit incompatible pairs
// (such as face/face) or test the same primitive pair twice.
export function selfSweep(w,h,radius){
 const count=w*h,treeSize=2*count-1;
 const left=new Int32Array(treeSize),right=left.slice(),size=left.slice();
 const end=new Int32Array(count*3).fill(-1);
 // Boxes are six successive scalars per primitive: point, U, V, diagonal,
 // then the two faces. The tree follows the primitives in the same array.
 const root=count*36,box=new Float64Array(root+treeSize*6);
 let next=0;
 function build(a,r,s){
  const i=next++;
  size[i]=r*s;
  if(r*s===1){
   left[i]=~a;
   const u=a%w!==w-1,v=a<count-w;
   if(u)end[a*3]=a+1;
   if(v)end[a*3+1]=a+w;
   if(u&&v)end[a*3+2]=a+w+1
  }else if(r>=s){
   const k=r>>1;left[i]=build(a,k,s);right[i]=build(a+k,r-k,s)
  }else{
   const k=s>>1;left[i]=build(a,r,k);right[i]=build(a+k*w,r,s-k)
  }
  return i
 }
 build(0,w,h);
 function union(i,a,b){
  box[i]=min(box[a],box[b]);box[i+3]=max(box[a+3],box[b+3]);
  box[i+1]=min(box[a+1],box[b+1]);box[i+4]=max(box[a+4],box[b+4]);
  box[i+2]=min(box[a+2],box[b+2]);box[i+5]=max(box[a+5],box[b+5])
 }
 function overlap(i,j){
  return box[i]<=box[j+3]&&box[j]<=box[i+3]&&box[i+1]<=box[j+4]&&box[j+1]<=box[i+4]&&
   box[i+2]<=box[j+5]&&box[j+2]<=box[i+5]
 }
 const hits=[];
 let start,finish,checks;
 function test(a,b,c,d,edge){
  checks++;
  const hit=impact(start,finish,a,b,c,d,edge,radius);
  if(hit)hits.push(hit)
 }
 function faces(a,b){
  if(end[3*b+2]<0||a===b+w+1)return;
  if(a!==b+w&&overlap(a*36,b*36+24))test(a,b,b+w,b+w+1,false);
  if(a!==b+1&&overlap(a*36,b*36+30))test(a,b,b+w+1,b+1,false)
 }
 function pair(a,b){
  faces(a,b);faces(b,a);
  for(let u=0;u<3;u++){
   const c=end[3*a+u];
   if(c<0||c===b)continue;
   for(let v=0;v<3;v++){
    const d=end[3*b+v];
    if(d<0||d===a||d===c||!overlap(a*36+6+6*u,b*36+6+6*v))continue;
    test(a,c,b,d,true)
   }
  }
 }
 function visit(i,j){
  if(!overlap(root+6*i,root+6*j))return;
  if(size[i]>=size[j]){
   if(size[i]===1)pair(~left[i],~left[j]);
   else{visit(left[i],j);visit(right[i],j)}
  }else{visit(i,left[j]);visit(i,right[j])}
 }
 return (old,x,mass)=>{
  checks=0;hits.length=0;start=old;finish=x;
  // Subtract a common linear translation. Distances at equal times are
  // invariant, but broad-phase boxes no longer grow with rigid drift.
  const mid=3*(count>>1),half=radius*.5+1e-12;
  for(let axis=0;axis<3;axis++){
   const drift=x[mid+axis]-old[mid+axis];
   for(let i=axis,j=axis;i<3*count;i+=3,j+=36){
    const a=old[i],b=x[i]-drift;
    box[j]=min(a,b)-half;box[j+3]=max(a,b)+half
   }
  }
  for(let i=treeSize-1;i>=0;i--){
   const a=~left[i],k=root+i*6;
   if(a<0){
    union(k,root+left[i]*6,root+right[i]*6);
    visit(left[i],right[i]);
    continue
   }
   const j=36*a;
   if(end[3*a]>=0)union(j+6,j,j+36);
   if(end[3*a+1]>=0)union(j+12,j,j+36*w);
   if(end[3*a+2]>=0){
    union(j+18,j,j+36*(w+1));
    union(j+24,j+18,j+36*w);union(j+30,j+18,j+36);
    union(k,j+24,j+30)
   }else{
    const e=end[3*a]>=0?j+6:end[3*a+1]>=0?j+12:j;
    union(k,e,e)
   }
  }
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

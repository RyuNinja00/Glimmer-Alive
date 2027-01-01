// CC0 data in hand-data.js. One mesh, mirrored through the wrist
// frame. Bind the palms, knuckles, nails and fingertips to the same
// joints that drive the contact surface.
import {hand} from './hand-data.js';
import {Vector3} from './three.js';
import {clamp,smooth,curve} from './rebuild.js';

const digits=['Index','Middle','Ring','Little','Thumb'];
const links=['Proximal','Intermediate','Distal'];
const names=digits.flatMap(f=>links.map(k=>f+k));
const bytes=data=>Uint8Array.from(atob(data),c=>c.charCodeAt(0));
const xyz=new Int16Array(bytes(hand.points).buffer),index=new Uint16Array(bytes(hand.faces).buffer);
const weights=bytes(hand.weights),count=xyz.length/3;
const s=.31,c=Math.sqrt(1-s*s);
function world(sign,origin,x,y,z){
 return new Vector3(sign*(s*x+c*z),-y,c*x-s*z).multiplyScalar(.001).add(origin)
}
export function knuckles(side,sign,origin,joint){
 for(let k=0;k<names.length;k++){
  const parent=k%3?names[k-1]:'Hand';
  joint(side+names[k],side+parent,world(sign,origin,...hand.joints[k]))
 }
}

// Distal coordinates measured in each nail's own local frame.
function nailChart(){
 const out=new Int16Array(count*4);
 const xyzAt=k=>new Vector3(...hand.joints[k]);
 for(let k=0;k<5;k++){
  const tip=xyzAt(15+k),base=xyzAt(3*k+2),along=tip.clone().sub(base).normalize();
  const normal=k===4?new Vector3(.86,0,.5):new Vector3(0,0,1);
  normal.projectOnPlane(along).normalize();
  const across=along.clone().cross(normal);
  let reach=0;
  const samples=[];
  for(let i=0;i<count;i++){
   const id=weights[4*i];
   if(id<1+3*k||id>3+3*k)continue;
   const pt=new Vector3().fromArray(xyz,3*i).multiplyScalar(.01).sub(tip);
   const d=pt.dot(along);
   reach=Math.max(reach,d);samples.push([i,pt.dot(across),pt.dot(normal),d])
  }
  for(const [i,u,h,d] of samples){
   const width=k===4?8.3:k===3?6.5:7.35;
   out[4*i]=32767;
   out[4*i+1]=32767*clamp(u/width,-1,1);
   out[4*i+2]=32767*clamp(h/width,-1,1);
   out[4*i+3]=32767*clamp((reach-d)/100)
  }
 }
 return out
}
const nails=nailChart();

// Remove the temporary wrist caps and retain the original indices of
// every vertex on the cut. No duplicated or co-located cuff meshes.
export function openWrists(pos,tri,top){
 const ids=new Int32Array(pos.length/3).fill(-1);
 let n=0;
 // 934.18 mm is a slab boundary of the surface net. Cut before
 // relaxation, which can move individual vertices across that plane.
 for(let i=0;i<ids.length;i++){
  const k=3*i,x=pos[k],y=pos[k+1];
  if(Math.abs(x+10)>209&&y>840&&y<934.18)continue;
  ids[i]=n;pos[3*n]=x;pos[3*n+1]=y;pos[3*n+2]=pos[k+2];n++
 }
 pos.length=3*n;
 for(let i=0;i<top.length;i++)top[i]=ids[top[i]];
 let end=0;
 const edges=new Map();
 for(let i=0;i<tri.length;i+=3){
  const a=ids[tri[i]],b=ids[tri[i+1]],d=ids[tri[i+2]];
  if(a<0||b<0||d<0)continue;
  tri[end++]=a;tri[end++]=b;tri[end++]=d;
  if(pos[3*a+1]>960||pos[3*a+1]<911||Math.abs(pos[3*a]+10)<206)continue;
  for(const [v,w] of [[a,b],[b,d],[d,a]]){
   const k=Math.min(v,w)*n+Math.max(v,w);
   if(!edges.delete(k))edges.set(k,[v,w])
  }
 }
 tri.length=end;
 return Array.from(edges.values()).filter(([a,b])=>Math.max(pos[3*a+1],pos[3*b+1])<947&&Math.min(pos[3*a+1],pos[3*b+1])>932)
}

// Preserve the order of the *edges* of the cut. Polar sorting alone
// can change the topology at a concave part of the wrist.
function chain(edges){
 const from=new Map(edges);
 const ring=[edges[0][0]];
 while(ring.length<edges.length)ring.push(from.get(ring.at(-1)));
 if(from.size!==edges.length||from.get(ring.at(-1))!==ring[0])
  throw Error('Incomplete wrist boundary.');
 return ring
}
function join(pos,tri,a,b){
 const n=a.length,m=b.length;
 const distance=(u,v)=>{
  const x=3*u,y=3*v;
  return (pos[x]-pos[y])**2+(pos[x+1]-pos[y+1])**2+(pos[x+2]-pos[y+2])**2
 };
 let start=0;
 for(let k=1;k<m;k++)if(distance(a[0],b[k])<distance(a[0],b[start]))start=k;
 b=b.slice(start).concat(b.slice(0,start));
 // Cheapest strip of triangles connecting loops of unequal length.
 const cost=new Float64Array((m+1)*(n+1)).fill(Infinity),parent=new Uint8Array(cost.length);
 cost[0]=0;
 for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
  if(!(i||j))continue;
  const k=i*(m+1)+j,up=i?cost[k-m-1]:Infinity,left=j?cost[k-1]:Infinity;
  cost[k]=Math.min(up,left)+distance(a[i%n],b[j%m]);parent[k]=+(up<left)
 }
 let i=n,j=m;
 while(i||j){
  const u=a[i%n],v=b[j%m];
  if(parent[i*(m+1)+j])tri.push(a[--i],v,u);
  else tri.push(u,b[--j],v)
 }
}

// Blend through a common oblique elliptical section on both sides
// of the wrist join. The transition stops before the thenar eminence.
// Radii and centre offsets are in the bind frame in millimetres.
function wristSection(pos,rig){
 const section=curve([
  [870,-6,9,23,38,.19],[885,-4,4,23,31,.18],
  [902,-1.4,-.3,21.6,24.5,.15],[915,-5.1,-4.1,21.5,23.5,.13],
  [935,-10.6,-12.3,22.7,23.3,.135],[955,-18.5,-21.3,26.6,24.5,.095],
  [975,-26.9,-29.5,29.7,27.2,.018],[995,-35,-38,32,31,0]
 ]);
 for(let i=0;i<pos.length;i+=3){
  const x=pos[i],y=pos[i+1],sign=x>0?1:-1;
  if(sign*x<206||y<895||y>971)continue;
  const origin=rig.positions[sign>0?'leftHand':'rightHand'];
  const [ax,az,rx,rz,s]=section(y);
  const dx=sign*(x-1000*origin.x)-ax,dz=pos[i+2]-1000*origin.z-az;
  const u=dx/rx,v=dz/rz;
  const k=Math.sqrt((1-s*s)/Math.max(1e-8,u*u+v*v-2*u*v*s));
  const t=smooth(895,919,y)*smooth(971,943,y)*(k-1);
  pos[i]+=sign*dx*t;pos[i+2]+=dz*t
 }
}

export function attachHands(rig,rims,pos,tri,ids,joints,skin,cut,chart){
 const digit=new Int16Array(4*(pos.length/3+2*count+320));
 for(const sign of [-1,1]){
  const side=sign<0?'right':'left',origin=rig.positions[side+'Hand'];
  const bones=['Hand',...names,'LowerArm3'].map(name=>ids[side+name]);
  const offset=pos.length/3;
  digit.set(nails,offset*4);
  for(let i=0;i<count;i++){
   const y=xyz[3*i+1]*.01,thicken=smooth(31,-17,y);
   const v=world(sign,origin,xyz[3*i]*.01*(1+.115*thicken),y,xyz[3*i+2]*.01*(1+.24*thicken+.22*smooth(-28,5,y)*smooth(77,18,y)));
   const phi=Math.atan2(v.x-origin.x,v.z-origin.z);
   chart.push(sign>0?2:1,.5+phi/(2*Math.PI));
   v.multiplyScalar(1000);
   pos.push(v.x,v.y,v.z);
   cut.push(Math.abs(phi)*150,v.y-894,v.x+10,1);
   if(y<18){
    const u=2*smooth(-44,18,y),k=u>=1?1:0,t=u-k;
    const mid=ids[side+'LowerArmW'];
    joints.push(k?mid:bones[16],k?bones[0]:mid,0,0);skin.push(1-t,t,0,0)
   }else{
    const k=4*i,t=weights[k+3]/255;
    joints.push(bones[weights[k]],bones[weights[k+1]],0,0);
    skin.push(1-t,t,0,0)
   }
  }
  const boundary=new Set(hand.rim),edges=[];
  for(let j=0;j<index.length;j+=4){
   const a=index[j],b=index[j+(sign>0?1:3)],d=index[j+2],e=index[j+(sign>0?3:1)];
   tri.push(offset+a,offset+b,offset+d,offset+a,offset+d,offset+e);
   for(const [u,v] of [[a,b],[b,d],[d,e],[e,a]])
    if(boundary.has(u)&&boundary.has(v))edges.push([offset+v,offset+u])
  }
  const arm=chain(rims.filter(([a])=>sign*pos[3*a]>0));
  // Fit the first ring through the arm frame, tapering the correction
  // away before the joint. Leave tendons and bone relief intact.
  const circle=chain(edges);
  const mean=loop=>{
   const v=new Vector3(),p=new Vector3();
   for(const i of loop)v.add(p.fromArray(pos,3*i));
   return v.multiplyScalar(1/loop.length)
  };
  const target=mean(arm),shift=target.clone().sub(mean(circle));
  shift.y=0;shift.x+=sign*3;shift.z+=4;
  for(let i=offset;i<offset+count;i++){
   const f=smooth(883,933,pos[3*i+1]);
   pos[3*i]+=f*shift.x;pos[3*i+2]+=f*shift.z
  }
  join(pos,tri,arm,circle)
 }
 wristSection(pos,rig);
 return digit
}

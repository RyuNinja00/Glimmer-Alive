// Optional bias-cut overlay. Only the two side seams are constrained
// to the upper chest. The centre has its own rest metric and inertia.
import * as T from './three.js';
import {sheet,panelNormals} from './cloth.js';
const {min,max,floor,abs,sin,PI}=Math;
const W=37,H=13,step=.004,n=84,ox=-.178,oy=1.087;
// The moving obstacle is the skinned, displaced *outer garment* in
// upper-chest coordinates. Keep its front-most depth at each grid node.
function envelope(body,outer,map,trim){
 const {position,skinPoint,weave,normal}=body.geometry.attributes;
 const {ease}=outer.geometry.attributes;
 const {width,height,data}=map.image;
 const ids=body.geometry.index.array,faces=[],points=[],lookup=new Map();
 const v=new T.Vector3(),depth=new Float64Array(n*n),previous=depth.slice(),raw=depth.slice();
 const before=new T.Matrix4(),after=before.clone(),moving=before.clone(),inverse=before.clone();
 function sample(i){
  if(!lookup.has(i)){
   lookup.set(i,points.length);
   const x=max(0,weave.getX(i)*width-.5),y=max(0,weave.getY(i)*height-.5);
   const k=4*(floor(x)+width*floor(y));
   points.push({i,p:new T.Vector3(),k,f:x%1,h:y%1})
  }
  return lookup.get(i)
 }
 for(let i=0;i<ids.length;i+=3){
  const a=ids[i],b=ids[i+1],c=ids[i+2];
  if(skinPoint.getY(a)<1.075||skinPoint.getY(a)>1.436||skinPoint.getZ(a)<.018||
    abs(skinPoint.getX(a)+.01)>.16)continue;
  faces.push(sample(a),sample(b),sample(c))
 }
 // Precompose each bone into the collar frame once. Three's generic
 // vertex method multiplies the same matrices at every sample.
 const {bones,boneInverses}=body.skeleton,{skinIndex:idx,skinWeight:wt}=body.geometry.attributes;
 const frames=bones.map(()=>new T.Matrix4());
 function build(transform,reset){
  previous.set(depth);before.copy(after);
  after.copy(transform).invert();depth.fill(.018);
  for(let j=0;j<bones.length;j++)
   frames[j].multiplyMatrices(after,bones[j].matrixWorld).multiply(boneInverses[j]);
  for(const {p,i,k,f,h} of points){
   const j=k+4*width;
   const lift=.00085+.000025*((data[k]*(1-f)+data[k+4]*f)*(1-h)+(data[j]*(1-f)+data[j+4]*f)*h);
   p.fromBufferAttribute(position,i).addScaledVector(v.fromBufferAttribute(normal,i),lift*ease.getX(i));
   v.copy(p).applyMatrix4(frames[idx.getY(i)]);
   p.applyMatrix4(frames[idx.getX(i)]).multiplyScalar(wt.getX(i)).addScaledVector(v,wt.getY(i));
   p.x=(p.x-ox)/step;p.y=(p.y-oy)/step
  }
  for(let k=0;k<faces.length;k+=3){
   const a=points[faces[k]].p,b=points[faces[k+1]].p,c=points[faces[k+2]].p;
   const l=max(0,Math.ceil(min(a.x,b.x,c.x))),r=min(n-1,floor(max(a.x,b.x,c.x)));
   const low=max(0,Math.ceil(min(a.y,b.y,c.y))),high=min(n-1,floor(max(a.y,b.y,c.y)));
   const du=b.x-a.x,dv=b.y-a.y,eu=c.x-a.x,ev=c.y-a.y,det=du*ev-eu*dv;
   if(abs(det)<1e-12)continue;
   for(let y=low;y<=high;y++)for(let x=l;x<=r;x++){
    const u=((x-a.x)*ev-(y-a.y)*eu)/det,v=((y-a.y)*du-(x-a.x)*dv)/det;
    if(u< -1e-7||v< -1e-7||u+v>1.0000001)continue;
    const z=a.z+u*(b.z-a.z)+v*(c.z-a.z);
    depth[y*n+x]=max(depth[y*n+x],z+.0028)
   }
  }
  // The bow is narrower than a depth cell. Splat its skinned samples
  // with a one-cell skirt before limiting steep changes in the obstacle.
  for(const mesh of trim){
   const p=mesh.geometry.attributes.position;
   for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);
    mesh.applyBoneTransform(i,v).applyMatrix4(after);
    const x=Math.round((v.x-ox)/step),y=Math.round((v.y-oy)/step);
    if(x<1||x>=n-1||y<1||y>=n-1)continue;
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
     const k=(y+b)*n+x+a;
     depth[k]=max(depth[k],v.z+.003)
    }
   }
  }
  // A finite slope prevents the fabric from falling into narrow gaps
  // between the two cups. Only raise depths, preserving clearance.
  raw.set(depth);
  const slope=step*.72;
  for(let r=0;r<n;r++){
   for(let i=1;i<n;i++){
    const k=n*r+i;
    depth[k]=max(depth[k],depth[k-1]-slope)
   }
   for(let i=n-2;i>=0;i--){
    const k=n*r+i;
    depth[k]=max(depth[k],depth[k+1]-slope)
   }
  }
  for(let k=n;k<n*n;k++)depth[k]=max(depth[k],depth[k-n]-slope);
  for(let k=n*n-n-1;k>=0;k--)depth[k]=max(depth[k],depth[k+n]-slope);
  // Restrict the bridge to the bow and centre. The seams need the
  // actual outer layer at the straps, even on a steep chest profile.
  for(let k=0;k<n*n;k++){
   const x=abs(ox+(k%n)*step+.01);
   depth[k]=raw[k]+(depth[k]-raw[k])*min(1,max(0,(.071-x)/.037))
  }
  if(reset){previous.set(depth);before.copy(after)}
 }
 function at(x,y,t){
  const u=min(n-1.000001,max(0,(x-ox)/step)),v=min(n-1.000001,max(0,(y-oy)/step));
  const k=floor(u)+floor(v)*n,a=u%1,b=v%1;
  const p=(previous[k]*(1-a)+previous[k+1]*a)*(1-b)+(previous[k+n]*(1-a)+previous[k+n+1]*a)*b;
  const q=(depth[k]*(1-a)+depth[k+1]*a)*(1-b)+(depth[k+n]*(1-a)+depth[k+n+1]*a)*b;
  return p+t*(q-p)
 }
 function pose(t){
  for(let i=0;i<16;i++)moving.elements[i]=before.elements[i]*(1-t)+after.elements[i]*t
 }
 const start=new Float64Array(W*H*3);
 const local=new Float64Array(W*H*3);
 // The obstacle is a graph over collar XY. Keep its detached cover
 // locally oriented in that chart. Otherwise a reach can turn over
 // adjacent triangles that share a vertex and bypass self-contact.
 function orient(a,b,c,mass){
  const x=local,i=a*3,j=b*3,k=c*3;
  const ab=x[j]-x[i],ac=x[k]-x[i],ub=x[j+1]-x[i+1],uc=x[k+1]-x[i+1];
  const deficit=.000003-(ab*uc-ac*ub);
  if(deficit<=0)return 0;
  const s=ub-uc,t=ac-ab;
  const lambda=deficit/Math.max(1e-12,mass[a]*(s*s+t*t)+mass[b]*(ac*ac+uc*uc)+mass[c]*(ab*ab+ub*ub));
  x[i]+=lambda*mass[a]*s;x[i+1]+=lambda*mass[a]*t;
  x[j]+=lambda*mass[b]*uc;x[j+1]-=lambda*mass[b]*ac;
  x[k]-=lambda*mass[c]*ub;x[k+1]+=lambda*mass[c]*ab;
  return deficit
 }
 function upright(x,mass){
  for(let i=0;i<x.length;i+=3)v.fromArray(x,i).applyMatrix4(moving).toArray(local,i);
  for(let pass=0;pass<10;pass++){
   let worst=0;
   for(let j=1;j<H;j++)for(let i=1;i<W;i++){
    const k=j*W+i,a=k-W-1;
    worst=max(worst,orient(a,k-1,k,mass),orient(k,k-W,a,mass))
   }
   if(worst<1e-7)break
  }
 }
 function collide(old,x,mass,t0,t1){
  pose(t0);
  for(let i=0;i<old.length;i+=3)v.fromArray(old,i).applyMatrix4(moving).toArray(start,i);
  pose(t1);inverse.copy(moving).invert();upright(x,mass);
  let hits=0;
  for(let i=0;i<x.length;i+=3){
   if(!mass[i/3])continue;
   v.fromArray(local,i);
   const a=start[i],b=start[i+1],z=start[i+2],dx=v.x-a,dy=v.y-b,dz=v.z-z;
   // Split at cell boundaries. Inside each interval the bilinear depth
   // varying linearly in time is cubic. Bernstein coefficients bound it
   // over the entire interval, including interior peaks.
   let l=0,shift=0;
   const periodX=step/abs(dx),periodY=step/abs(dy);
   const X=(a-ox)/step,Y=(b-oy)/step;
   let tx=dx===0?Infinity:(dx>0?1+floor(X)-X:X+1-Math.ceil(X))*periodX;
   let ty=dy===0?Infinity:(dy>0?1+floor(Y)-Y:Y+1-Math.ceil(Y))*periodY;
   function clearance(t){return at(a+dx*t,b+dy*t,t0+(t1-t0)*t)-z-dz*t}
   let q0=clearance(0);
   while(l<1){
    const r=min(tx,ty,1),s=(2*l+r)/3,t=(l+2*r)/3;
    const q3=clearance(r);
    const u=27*clearance(s)-8*q0-q3,w=27*clearance(t)-q0-8*q3;
    shift=max(shift,(2*u-w)/(18*s),(2*w-u)/(18*t),q3/r);
    if(tx<=r)tx+=periodX;
    if(ty<=r)ty+=periodY;
    l=r;q0=q3
   }
   if(shift>0){
    v.z+=min(shift,.035);
    v.z=max(v.z,at(v.x,v.y,t1));
    hits++
   }
   v.applyMatrix4(inverse).toArray(x,i)
  }
  return hits
 }
 return {build,collide,frame(){},height:(x,y)=>at(x,y,1)}
}
function satin(color){
 const m=new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.42,metalness:.08});
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec2 clothUV;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nclothUV=uv;');
  s.fragmentShader='varying vec2 clothUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   float d=min(clothUV.y,1.-clothUV.y);
   float cord=1.-smoothstep(.012,.033,d);
   float stitch=1.-smoothstep(.004,.011,abs(d-.052));
   diffuseColor.rgb*=.82+.45*cord+.18*stitch+.038*cos(60.*clothUV.y+sin(clothUV.x*12.));
  `)
 };
 return m
}
export function cowl(body,joint,grid,bind,design,physics,outer,map,trim,contacts){
 const m=new T.Matrix4(),inv=m.clone(),v=new T.Vector3(),wall=envelope(body,outer,map,trim);
 const cloth=sheet(W,H,{stretch:.000003,bend:.00016,damping:14,free:true,physics,detached:true,
  thickness:.0008,obstacle:wall});
 const {x,mass,goal}=cloth;
 const mesh=bind('Draped neckline',grid(W-1,H-1,()=>({pos:[0,0,0],a:joint,b:joint,t:0})),satin(design.color));
 const pos=mesh.geometry.attributes.position,rest=goal.slice();
 let cut=false,last,pose;
 for(let a=0;a<mass.length;a++)if(a%W===0||a%W===W-1)mass[a]=0;
 function pattern(){
  for(let j=0;j<H;j++){
   const d=j/(H-1),width=design.strap*.001;
   for(let i=0;i<W;i++){
    const u=2*i/(W-1)-1,s=1-u*u,y=1.334-.049*d-s*(.026+.022*d);
    const x=-.010+width*u;
    const ripple=.006*sin(4.25*PI*d+.52*s);
    // Shoulder gathers and a shallow catenary between the two bindings.
    const z=max(wall.height(x,y)+.0015,wall.height(-.010+Math.sign(u||1)*.061,y)*s)+
      s*(.012+ripple);
    rest.set([x,y,z],3*(i+j*W))
   }
  }
  goal.set(rest);cloth.measure();cut=true
 }
 function solve(time,stance,held){
  const {bones,boneInverses}=body.skeleton;
  m.multiplyMatrices(bones[joint].matrixWorld,boneInverses[joint]);inv.copy(m).invert();
  const reset=held||stance!==pose||!(time>=last&&time-last<=.15);
  wall.build(m,reset);last=time;pose=stance;
  if(!cut||stance==='resize')pattern();
  for(let a=0;a<rest.length;a+=3){
   v.fromArray(rest,a);
   v.z=mass[a/3]?max(v.z,wall.height(v.x,v.y)+.001):wall.height(v.x,v.y);
   v.applyMatrix4(m).toArray(goal,a);
   v.set(0,0,1).transformDirection(m).toArray(cloth.normal,a)
  }
  cloth.step(time,stance,held);paint()
 }
 function paint(){
  for(let i=0;i<pos.count;i++){
   v.fromArray(x,3*i).applyMatrix4(inv);pos.setXYZ(i,v.x,v.y,v.z)
  }
  pos.needsUpdate=true;panelNormals(mesh.geometry);
  mesh.userData.cloth=cloth.stats
 }
 contacts?.attach(cloth,W,H,mesh.name,paint,'neck');
 return solve
}

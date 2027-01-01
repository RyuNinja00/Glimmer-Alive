// Two open pieces in material coordinates. Join matched edges by
// identifying particle indices, so a seam has one position and velocity
// even though its two cut edges have different UVs and normals.
import {sheet,panelNormals} from './cloth.js';
import {contacts,surface,sweepPair} from './contact.js';
import * as T from './three.js';
const {sin,cos,sqrt,hypot,min,max,abs,PI,floor}=Math;
const tau=2*PI, W=52, H=21, HALF=W/2, N=W*H;
const mod=(x,n)=>(x%n+n)%n;
export const fabrics={
 // Comparative XPBD compliances for unit inverse mass. These are artist
 // presets, not measurements of the tensile modulus of a particular bolt.
 linen:{warp:3.1e-6,weft:6.8e-6,shear:3.8e-5,bend:.00017,mu:.47,drag:7,rough:.86,base:0x54747a},
 silk:{warp:6.5e-6,weft:1.3e-5,shear:6.0e-5,bend:.00083,mu:.18,drag:5.5,rough:.32,base:0x874c5b},
 knit:{warp:2.9e-5,weft:9.8e-5,shear:1.6e-4,bend:.00030,mu:.62,drag:10,rough:.78,base:0x334466}
};
export function cutting({material='linen',grain=0,ease=8,layers=1}={}){
 if(!Object.hasOwn(fabrics,material)||typeof material!=='string'||
   !Number.isInteger(grain)||abs(grain)>90||!Number.isInteger(ease)||ease<4||ease>14||![1,2].includes(layers))
  throw Error('Check the fabric, grain, ease and number of layers.');
 return {material,grain,ease,layers}
}
// Rotate the edge direction into warp and weft. The bias uses the shear
// compliance rather than the arithmetic mean of the thread compliances.
export function flexibility(m,x,y,grain,bending=false){
 const t=grain*PI/180,a=x*cos(t)-y*sin(t),b=y*cos(t)+x*sin(t);
 const h=a*a/max(1e-16,a*a+b*b),v=1-h;
 return bending?m.bend*(.81+.38*h):m.warp*v*v+m.weft*h*h+2*m.shear*v*h
}

const particle=(half,i,j)=>j*W+(i+half*HALF)%W;
// A spring metric alone is invariant to a reflected triangle. Project
// the signed doubled area in the plane while relaxing the two patterns.
function untangle(u,a,b,c){
 const x=u[b]-u[a],y=u[b+1]-u[a+1],z=u[c]-u[a],w=u[c+1]-u[a+1];
 const d=.00005-x*w+y*z;
 if(d<=0)return;
 const s=d/max(1e-12,(y-w)**2+(z-x)**2+x*x+y*y+z*z+w*w);
 u[a]+=s*(y-w);u[a+1]+=s*(z-x);
 u[b]+=s*w;u[b+1]-=s*z;
 u[c]-=s*y;u[c+1]+=s*x
}
// Fit the plane of each cut to the intrinsic distances of a sloper.
// This is done only when cutting or resizing. The flat cuts, including
// the extra ease, supply the rest lengths for all subsequent frames.
export function pattern(points,ease){
 const halves=[];
 for(let half=0;half<2;half++){
  const cols=HALF+1,uv=new Float64Array(2*cols*H),ids=new Uint16Array(cols*H),edges=[];
  for(let j=0;j<H;j++){
   let x=0;
   for(let i=0;i<cols;i++){
    const k=j*cols+i,p=particle(half,i,j);
    ids[k]=p;
    for(const [di,dj] of [[1,0],[0,1],[1,1],[-1,1]]){
     if(i-di<0||i-di>=cols||j<dj)continue;
     const q=particle(half,i-di,j-dj),a=3*p,b=3*q;
     const dx=points[a]-points[b],dy=points[a+1]-points[b+1],dz=points[a+2]-points[b+2];
     if(!dj)x+=hypot(dx,dz);
     edges.push(2*k,2*(k-di-cols*dj),hypot(dx,dy,dz))
    }
    uv[2*k]=x;uv[2*k+1]=points[3*p+1]
   }
   for(let i=0;i<cols;i++)uv[2*(j*cols+i)]-=x*.5
  }
  halves.push({uv,ids,edges})
 }
 // Relax the metric in 2D. Preserve a common stitch spacing along the
 // two side seams, including the first and last intervals.
 function adjust(u,i,j,length,f){
  const x=u[i]-u[j],y=u[i+1]-u[j+1],s=f*(1-length/max(1e-10,hypot(x,y)));
  u[i]-=x*s;u[i+1]-=y*s;u[j]+=x*s;u[j+1]+=y*s
 }
 const step=2*(HALF+1);
 for(let it=0;it<96;it++){
  for(const {uv,edges} of halves)for(let j=0;j<edges.length;j+=3)
   adjust(uv,edges[j],edges[j+1],edges[j+2],.25);
  for(const {uv} of halves)for(let j=1;j<H;j++)for(let i=1;i<=HALF;i++){
   const k=j*step+2*i;
   untangle(uv,k-step-2,k-2,k);untangle(uv,k,k-step,k-step-2)
  }
  for(let j=0;j<H-1;j++)for(let side=0;side<2;side++){
   const a=j*step+2*HALF*side,b=j*step+2*HALF*(1-side),[p,q]=halves;
   const length=(u,i)=>hypot(u[i]-u[i+step],u[i+1]-u[i+step+1]);
   const d=.5*(length(p.uv,a)+length(q.uv,b));
   adjust(p.uv,a,a+step,d,.5);adjust(q.uv,b,b+step,d,.5)
  }
 }
 for(const {uv} of halves)for(let i=0;i<uv.length;i+=2)uv[i]*=1+.01*ease;
 // The ease stretch above also changes curved side lengths. Integrate
 // each edge along its own directions with shared stitch lengths. Centre
 // the correction over the seam and taper it across four nearby columns.
 for(const sign of [-1,1]){
  const ends=[sign<0?0:2*HALF,sign<0?2*HALF:0];
  const lengths=halves.map(({uv},i)=>Array.from({length:H-1},(_,j)=>{
   const k=j*step+ends[i];
   return hypot(uv[k+step]-uv[k],uv[k+step+1]-uv[k+1])
  }));
  halves.forEach(({uv},i)=>{
   const shift=new Float64Array(2*H),end=ends[i];
   let meanX=0,meanY=0;
   for(let j=1;j<H;j++){
    const k=(j-1)*step+end;
    const factor=.5*(lengths[1-i][j-1]/lengths[i][j-1]-1);
    meanX+=shift[2*j]=shift[2*j-2]+factor*(uv[k+step]-uv[k]);
    meanY+=shift[2*j+1]=shift[2*j-1]+factor*(uv[k+step+1]-uv[k+1])
   }
   for(let j=0;j<H;j++)for(let u=0;u<4;u++){
    const k=j*step+end+(end?-2:2)*u,t=u/4,f=1-t*t*(3-2*t);
    uv[k]+=f*(shift[2*j]-meanX/H);
    uv[k+1]+=f*(shift[2*j+1]-meanY/H)
   }
  })
 }
 return halves
}


// Discrete isometric bending adapted from PositionBasedDynamics,
// XPBD.cpp (MIT, Motion-LICENSES.txt). Factor each cotangent quadratic
// into three linear components rather than differentiating the squared
// energy at zero curvature. A flat affine patch is the exact nullspace.
// Normalize the stencil at the sampling scale of this particular cut.
export function hinges(cuts,m,grain,mass){
 const nodes=[],stencils=[],compliance=[];
 const cols=HALF+1;
 for(let l=0;l<cuts.length;l++)for(const {uv,ids} of cuts[l]){
  const rows=l?15:H;
  function hinge(a,b,c,d){
   const x=uv[2*b]-uv[2*a],y=uv[2*b+1]-uv[2*a+1];
   const cot=(i,j,k)=>{
    const u=uv[2*j]-uv[2*i],v=uv[2*j+1]-uv[2*i+1];
    const w=uv[2*k]-uv[2*i],z=uv[2*k+1]-uv[2*i+1];
    return (u*w+v*z)/max(1e-10,abs(u*z-v*w))
   };
   const p=cot(a,b,c),q=cot(a,b,d),r=cot(b,a,c),s=cot(b,a,d);
   const k=[r+s,p+q,-p-r,-q-s],norm=2/hypot(...k);
   nodes.push(l*N+ids[a],l*N+ids[b],l*N+ids[c],l*N+ids[d]);
   for(const weight of k)stencils.push(weight*norm);
   compliance.push(flexibility(m,-y,x,grain,true))
  }
  for(let j=0;j<rows-1;j++)for(let i=0;i<HALF;i++){
   const a=j*cols+i,b=a+1,c=a+cols,d=c+1;
   hinge(a,d,b,c);
   if(i)hinge(a,c,d,a-1);
   if(j)hinge(a,b,d,a-cols)
  }
 }
 const ids=Uint16Array.from(nodes),K=Float64Array.from(stencils);
 const alpha=Float64Array.from(compliance),lambda=new Float64Array(alpha.length*3);
 function project(x,inv,iter){
  if(!iter)lambda.fill(0);
  for(let h=0;h<alpha.length;h++){
   const i=h*4,a=ids[i],b=ids[i+1],c=ids[i+2],d=ids[i+3];
   const ka=K[i],kb=K[i+1],kc=K[i+2],kd=K[i+3];
   const wa=ka*mass[a],wb=kb*mass[b],wc=kc*mass[c],wd=kd*mass[d];
   const flex=alpha[h]*inv,weight=-1/(flex+ka*wa+kb*wb+kc*wc+kd*wd);
   for(let j=0;j<3;j++){
    const u=a*3+j,v=b*3+j,w=c*3+j,z=d*3+j,f=h*3+j;
    const dl=weight*(ka*x[u]+kb*x[v]+kc*x[w]+kd*x[z]+flex*lambda[f]);
    lambda[f]+=dl;
    x[u]+=wa*dl;x[v]+=wb*dl;x[w]+=wc*dl;x[z]+=wd*dl
   }
  }
 }
 return {project,count:alpha.length}
}

// A moving radial obstacle around the torso. Sample actual deformed
// vertices including the filtered XPBD lift in a chest-local coordinate
// system. Link samples across short hollows without pulling them inward.
const U=104,V=88,base=0.804,step=.0065,cx=-.010,cz=.012;
function lining(body,shell,map,joint){
 const {position:p,skinIndex,skinWeight,skinPoint,cut,weave}=body.geometry.attributes;
 const {ease}=shell.geometry.attributes,{data,width,height}=map.image;
 const {bones,boneInverses}=body.skeleton,frames=bones.map(()=>new T.Matrix4());
 const matrix=new T.Matrix4(),previous=matrix.clone(),current=matrix.clone();
 const a=new T.Vector3(),b=a.clone(),other=a.clone();
 function toChest(i){
  b.copy(a).applyMatrix4(frames[skinIndex.getY(i)]);
  const shared=body.geometry.attributes.bridge.getX(i);
  if(shared)b.lerp(other.copy(a).applyMatrix4(frames[skinIndex.getZ(i)]),shared);
  a.applyMatrix4(frames[skinIndex.getX(i)]).multiplyScalar(skinWeight.getX(i)).addScaledVector(b,skinWeight.getY(i))
 }
 const grid=new Float32Array(U*V),old=grid.slice(),lookup=[];
 // The shared pelvic fold rotates the lowest waist samples above the
 // upper thigh during a sit-to-reach. Include that whole band. The
 // skinned height, rather than the bind height, selects its grid row.
 for(let i=0;i<p.count;i++){
  const y=skinPoint.getY(i);
  if(cut.getW(i)!==0||y<0.797||y>1.384)continue;
  const u=max(0,weave.getX(i)*width-.5),v=max(0,weave.getY(i)*height-.5);
  const k=4*(floor(u)+width*floor(v));
  lookup.push(i,k,u%1,v%1)
 }
 // A second pair of support maps gives the medial boundary of the
 // swinging arms. Bake actual skinned samples (including the hands)
 // into a chest-local y/z chart, retaining both frame endpoints.
 const arms=[],side=70,area=side*side,cell=.008;
 const plane=new Float32Array(2*area),lastPlane=plane.slice();
 for(let i=0;i<p.count;i++)if(cut.getW(i)===1&&skinPoint.getY(i)<1.245)arms.push(i);
 function sampleArms(reset){
  lastPlane.set(plane);plane.fill(.35);
  for(let t=0;t<arms.length;t++){
   const i=arms[t];
   a.fromBufferAttribute(p,i);
   toChest(i);
   const u=Math.round((a.z+.244)/cell),v=Math.round((a.y-.755)/cell);
   if(u<0||u>=side||v<0||v>=side)continue;
   const k=u+side*v+(a.x>cx?area:0);
   plane[k]=min(plane[k],abs(a.x-cx))
  }
  // Close holes at sampling boundaries with a finite-slope extension.
  const d=cell*1.25;
  for(let i=0;i<plane.length;i++){
   if(i%side)plane[i]=min(plane[i],plane[i-1]+d);
   if(i%area>=side)plane[i]=min(plane[i],plane[i-side]+d)
  }
  for(let i=plane.length-1;i>=0;i--){
   if((i+1)%side)plane[i]=min(plane[i],plane[i+1]+d);
   if(i%area<area-side)plane[i]=min(plane[i],plane[i+side]+d)
  }
  if(reset)lastPlane.set(plane)
 }
 function armAt(x,y,z,t){
  const u=(z+.244)/cell,v=(y-.755)/cell;
  if(u<0||v<0||u>=side-1||v>=side-1)return .35;
  const k=floor(u)+side*floor(v)+(x>cx?area:0);
  const a=u%1,b=v%1;
  const read=d=>(1-b)*((1-a)*d[k]+a*d[k+1])+b*((1-a)*d[k+side]+a*d[k+side+1]);
  return (1-t)*read(lastPlane)+t*read(plane)
 }
 // A radial wall cannot represent the top of a lap. Sample the
 // upper envelope of the thighs before solving the falling hem.
 const size=66,res=.007,front=-.091,mid=size/2;
 const lap=new Float32Array(size*size),prior=lap.slice(),thighs=[];
 for(let i=0;i<p.count;i++){
  const y=skinPoint.getY(i);
  if(cut.getW(i)>=2&&y>.52&&y<.8)thighs.push(i)
 }
 let live=false,wasLive=false;
 function sampleLap(reset){
  prior.set(lap);wasLive=live;live=false;
  lap.fill(.78);
  for(let j=0;j<thighs.length;j++){
   const i=thighs[j];
   a.fromBufferAttribute(p,i);
   toChest(i);
   if(a.y<.795)continue;
   const u=Math.round(mid+(a.x-cx)/res),v=Math.round((a.z-front)/res);
   if(u<0||u>=size||v<0||v>=size)continue;
   const k=u+size*v;
   lap[k]=max(lap[k],a.y);live=true
  }
  if(live){
   // Extend steep edges into empty cells at a bounded slope. This is
   // conservative at the inner thigh and leaves an open side and back.
   const h=res*1.1;
   for(let i=0;i<lap.length;i++){
    if(i%size)lap[i]=max(lap[i],lap[i-1]-h);
    if(i>=size)lap[i]=max(lap[i],lap[i-size]-h)
   }
   for(let i=lap.length-1;i>=0;i--){
    if((i+1)%size)lap[i]=max(lap[i],lap[i+1]-h);
    if(i+size<lap.length)lap[i]=max(lap[i],lap[i+size]-h)
   }
  }
  if(reset){prior.set(lap);wasLive=live}
 }
 function floorAt(x,z,t){
  if(!live&&!wasLive)return 0;
  const u=mid+(x-cx)/res,v=(z-front)/res;
  if(u<0||u>=size-1||v<0||v>=size-1)return 0;
  const i=floor(u)+size*floor(v),a=u%1,b=v%1;
  const read=d=>(1-b)*((1-a)*d[i]+a*d[i+1])+b*((1-a)*d[i+size]+a*d[i+size+1]);
  return (1-t)*read(prior)+t*read(lap)
 }
 function build(reset){
  old.set(grid);previous.copy(current);
  matrix.multiplyMatrices(bones[joint].matrixWorld,boneInverses[joint]);
  current.copy(matrix).invert();
  for(let i=0;i<bones.length;i++)frames[i].multiplyMatrices(current,bones[i].matrixWorld).multiply(boneInverses[i]);
  sampleLap(reset);sampleArms(reset);grid.fill(0);
  const {position,normal}=shell.geometry.attributes;
  for(let t=0;t<lookup.length;t+=4){
   const i=lookup[t],k=lookup[t+1],f=lookup[t+2],h=lookup[t+3],q=k+4*width;
   const lift=.00085+.000025*((data[k]*(1-f)+data[k+4]*f)*(1-h)+(data[q]*(1-f)+data[q+4]*f)*h);
   a.fromBufferAttribute(position,i).addScaledVector(b.fromBufferAttribute(normal,i),lift*ease.getX(i));
   toChest(i);
   const x=a.x-cx,z=a.z-cz,v=Math.round((a.y-base)/step);
   if(v<0||v>=V)continue;
   const u=mod(Math.round(Math.atan2(x,z)*U/tau),U),j=v*U+u;
   grid[j]=max(grid[j],sqrt(x*x+z*z))
  }
  for(let j=0;j<grid.length;j+=U){
   for(let i=0;i<U+16;i++){
    const k=i%U;grid[j+k]=max(grid[j+k],grid[j+(k+U-1)%U]-.007)
   }
   for(let i=U+15;i>=0;i--){
    const k=i%U;grid[j+k]=max(grid[j+k],grid[j+(k+1)%U]-.007)
   }
  }
  for(let i=U;i<grid.length;i++)grid[i]=max(grid[i],grid[i-U]-.0055);
  for(let i=grid.length-1-U;i>=0;i--)grid[i]=max(grid[i],grid[i+U]-.0055);
  if(reset){old.set(grid);previous.copy(current)}
 }
 function at(theta,y,t=1){
  const u=mod(theta*U/tau,U),v=min(V-1.00001,max(0,(y-base)/step));
  const i=floor(u)+U*floor(v),j=i+1-(floor(u)===U-1?U:0),f=u%1,g=v%1;
  const q=(grid[i]*(1-f)+grid[j]*f)*(1-g)+(grid[i+U]*(1-f)+grid[j+U]*f)*g;
  if(t===1)return q;
  const p=(old[i]*(1-f)+old[j]*f)*(1-g)+(old[i+U]*(1-f)+old[j+U]*f)*g;
  return p+t*(q-p)
 }
 function local(out,t){
  for(let i=0;i<16;i++)out.elements[i]=(1-t)*previous.elements[i]+t*current.elements[i];
  return out
 }
 return {build,at,local,matrix,floorAt,armAt}
}


// Ray through each overshirt particle to the lining in a local chart.
// Solve for the barycentric coordinate in the vertical / tangential
// plane. All four moving points contribute inverse mass and friction.
export function layers(p,old,mass,mu,thickness=0.0086){
 let count=0;
 for(let k=N+W;k<mass.length;k++){
  const off=3*k,x=p[off]-cx,z=p[off+2]-cz,r=hypot(x,z),nx=x/r,nz=z/r;
  const u=k%W,v=(k-N)/W|0;
  let found=false;
  for(let n=0;n<40&&!found;n++){
   const i=mod(u+(n%4===0?0:n%4===1?-1:n%4===2?1:-2),W),j=v+[0,-1,1,-2,2,3,-3,4,-4,5][n>>2];
   if(j<0||j>=H-1)continue;
   const l=j*W+i,h=j*W+(i+1)%W;
   for(let f=0;f<2;f++){
    const a=l,b=f?h:l+W,c=h+W,s=3*a,t=3*b,q=3*c;
    const dx=p[off]-p[s],dy=p[off+1]-p[s+1],dz=p[off+2]-p[s+2];
    const ux=p[t]-p[s],uy=p[t+1]-p[s+1],uz=p[t+2]-p[s+2];
    const vx=p[q]-p[s],vy=p[q+1]-p[s+1],vz=p[q+2]-p[s+2];
    const ut=ux*nz-uz*nx,vt=vx*nz-vz*nx,dt=dx*nz-dz*nx;
    const det=ut*vy-uy*vt;
    if(abs(det)<1e-10)continue;
    const B=(dt*vy-dy*vt)/det,C=(ut*dy-uy*dt)/det,A=1-B-C;
    if(min(A,B,C)<-1e-8)continue;
    found=true;
    // Convert normal thickness to radial distance. Near a tangent
    // the chart is singular, so cap the lift and defer to triangle CCD.
    const rx=uy*vz-uz*vy,ry=uz*vx-ux*vz,rz=ux*vy-uy*vx;
    const incidence=abs(det)/sqrt(rx*rx+ry*ry+rz*rz);
    const depth=thickness/max(0.8,incidence)-((dx-B*ux-C*vx)*nx+(dz-B*uz-C*vz)*nz);
    if(depth<=0)break;
    const inv=1/(mass[k]+A*A*mass[a]+B*B*mass[b]+C*C*mass[c]);
    const slip=d=>p[off+d]-old[off+d]-A*(p[s+d]-old[s+d])-B*(p[t+d]-old[t+d])-C*(p[q+d]-old[q+d]);
    const tr=slip(0)*nz-slip(2)*nx,ty=slip(1),fmu=min(1,mu*depth/max(1e-10,hypot(tr,ty)));
    const fx=(nx*depth-nz*tr*fmu)*inv,fy=-fmu*ty*inv,fz=(nz*depth+nx*tr*fmu)*inv;
    for(const [id,w] of [[k,1],[a,-A],[b,-B],[c,-C]]){
     const d=w*mass[id];
     p[3*id]+=d*fx;p[3*id+1]+=d*fy;p[3*id+2]+=d*fz
    }
    count++;break
   }
  }
 }
 return count
}

const air=.006;
function obstacle(wall,m,n){
 const start=new Float64Array(3*n),p=start.slice(),reaction=p.slice();
 const matrix=new T.Matrix4(),inverse=matrix.clone(),v=new T.Vector3();
 let inner=0,between=0,lining,outer;
 let arms=0,armDepth=0,layerHits=0,layerDepth=0,layerResidual=0,layerMS=0;
 // At folds and free edges, sweep both complete cuts at every substep
 // before the dense frame-to-frame checks.
 function gap(mass,dt){
  if(!lining){
   lining=surface(p.subarray(0,3*N),topology(H),mass.subarray(0,N),'Inner');
   outer=surface(p.subarray(3*N),topology(15),mass.subarray(N),'Outer')
  }
  lining.prev.set(start.subarray(0,3*N));outer.prev.set(start.subarray(3*N));
  lining.fit();outer.fit();
  lining.changed=outer.changed=false;
  const row=sweepPair(lining,outer,{radius:.0017,friction:m.mu,dt});
  between+=row.hits;layerHits+=row.hits;
  layerDepth=max(layerDepth,row.penetrationMM);layerResidual=max(layerResidual,row.residualMM);
  layerMS+=row.durationMS
 }
 function collide(old,x,mass,t0,t1,dt){
  wall.local(matrix,t0);
  for(let i=0;i<x.length;i+=3)v.fromArray(old,i).applyMatrix4(matrix).toArray(start,i);
  wall.local(matrix,t1);inverse.copy(matrix).invert();
  for(let i=0;i<x.length;i+=3)v.fromArray(x,i).applyMatrix4(matrix).toArray(p,i);
  let hits=0;
  for(let it=0;it<(n>N?3:1);it++){
   if(n>N)between+=layers(p,start,mass,m.mu);
   for(let i=0;i<x.length;i+=3){
    if(!mass[i/3])continue;
    if(abs(p[i]-cx)>.10&&p[i+1]<1.26){
     const d=abs(p[i]-cx)-wall.armAt(p[i],p[i+1],p[i+2],t1)+0.0055;
     if(d>0){p[i]+=p[i]>cx?-d:d;hits++;arms++;armDepth=max(armDepth,1000*d)}
    }
    if(p[i+1]<1.08){
     const height=wall.floorAt(p[i],p[i+2],t1)+air+.003;
     if(p[i+1]<height){
      // A vertical-only projection folds the hem back through the
      // previous row. Resolve along the sampled thigh normal, apply
      // sliding resistance and recheck height at the displaced point.
      const x=p[i],y=p[i+1],z=p[i+2],h=.006;
      const nx=(wall.floorAt(x-h,z,t1)-wall.floorAt(x+h,z,t1))/(2*h);
      const nz=(wall.floorAt(x,z-h,t1)-wall.floorAt(x,z+h,t1))/(2*h);
      const d=(height-y)/(1+nx*nx+nz*nz);
      const dx=x-start[i],dz=z-start[i+2];
      const slip=min(1,d*m.mu/max(1e-10,hypot(dx,dz)));
      p[i]+=d*nx-dx*slip;p[i+2]+=d*nz-dz*slip;
      p[i+1]=max(y,wall.floorAt(p[i],p[i+2],t1)+air+.003);hits++
     }
    }
    const u=p[i]-cx,z=p[i+2]-cz,r=hypot(u,z),theta=Math.atan2(u,z),y=p[i+1];
    const delta=wall.at(theta,y,t1)+air-r;
    if(!(delta>0))continue;
    const nx=u/r,nz=z/r;
    // Coulomb slip is relative to the moving torso, not the room.
    const tangent=nz*(p[i]-start[i])-nx*(p[i+2]-start[i+2]),dy=y-start[i+1];
    const friction=min(1,delta*m.mu/max(1e-12,hypot(tangent,dy)));
    const q=theta-tangent*friction/r,level=y-dy*friction;
    const dist=wall.at(q,level,t1)+air;
    p[i]=cx+sin(q)*dist;p[i+1]=level;p[i+2]=cz+cos(q)*dist;
    const e=inverse.elements;
    reaction[i]+=delta*(nx*e[0]+nz*e[8]);reaction[i+1]+=delta*(nx*e[1]+nz*e[9]);
    reaction[i+2]+=delta*(nx*e[2]+nz*e[10]);hits++
   }
  }
  // A rising thigh can lift two successive edge rows onto the same
  // contact plane. Limit compression along the bisector of the two
  // admissible directions (up the torso and out along the lap).
  // Move toward free space instead of pressing a point into the thigh.
  for(let j=H-1;j>=H-4;j--)for(let i=3*j*W;i<3*(j+1)*W;i+=3){
   const a=i-3*W;
   if(p[a+1]-p[i+1]>.008||p[i+2]<cz||wall.floorAt(p[i],p[i+2],t1)<p[i+1]-.023)continue;
   const dx=p[i]-cx,dz=p[i+2]-cz,r=Math.sqrt(dx*dx+dz*dz)||1;
   const nx=dx/r,nz=dz/r;
   const width=nx*(p[i]-p[a])+nz*(p[i+2]-p[a+2])+p[a+1]-p[i+1];
   const push=.008-width;
   if(push>0){
    p[a+1]+=.65*push;
    p[i]+=.35*push*nx;p[i+2]+=.35*push*nz
   }
  }
  if(n>N)gap(mass,dt);
  for(let i=0;i<x.length;i+=3)v.fromArray(p,i).applyMatrix4(inverse).toArray(x,i);
  inner+=hits;return hits
 }
 return {collide,reaction,frame(){
  inner=between=arms=armDepth=layerHits=layerDepth=layerResidual=layerMS=0;reaction.fill(0)
 },get stats(){return {inner,between,arms,armDepthMM:armDepth,layerHits,layerDepthMM:layerDepth,layerResidualMM:layerResidual,layerMS}}}
}


// Warp, pick, seam allowances and the rolled hem stay in material space
// as the two cut pieces move. Filter thread detail below a display pixel.
function panel(label,half,rows,m,outer,grain){
 const cols=HALF+1,geometry=new T.BufferGeometry(),uv=[],borders=[],tri=[];
 const positions=new T.BufferAttribute(new Float32Array(3*cols*rows),3);
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const k=j*cols+i;
  uv.push(0,0);borders.push(i/HALF,j/(rows-1));
  if(i&&j)tri.push(k-cols-1,k-1,k,k,k-cols,k-cols-1)
 }
 const chart=new T.Float32BufferAttribute(uv,2);
 geometry.setAttribute('position',positions);geometry.setAttribute('uv',chart);
 geometry.setAttribute('seam',new T.Float32BufferAttribute(borders,2));
 geometry.setIndex(tri);
 const material=new T.MeshStandardMaterial({color:outer?0x24343f:m.base,roughness:m.rough,side:T.DoubleSide});
 material.onBeforeCompile=s=>{
  s.vertexShader='attribute vec2 seam;varying vec2 selvage,loom;\n'+s.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nselvage=seam;loom=uv;');
  s.fragmentShader='varying vec2 selvage,loom;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   vec2 d=min(selvage,1.-selvage)*vec2(430.,310.);
   float edge=min(d.x,d.y);
   float band=1.-smoothstep(6.2,7.9,edge);
   float aa=max(.32,fwidth(edge));
   float piping=1.-smoothstep(.0,1.5+aa,abs(edge-7.1));
   float stitch=1.-smoothstep(.12,.44+aa,abs(edge-4.8));
   float line=sin(dot(loom,vec2(1950.,2130.)));
   vec2 f=loom*4430.;
   float threads=(.65*sin(f.x)+.42*sin(f.y)+.36*cos(f.x+f.y))*(1.-smoothstep(1.,4.,max(fwidth(f.x),fwidth(f.y))));
   float slub=sin(61.*loom.y+19.*loom.x)+sin(217.*loom.y+sin(86.*loom.x));
   diffuseColor.rgb*=.95+.13*band-.27*piping+.28*stitch*(.58+.42*line)+.14*threads+.017*slub;
  `)
 };
 const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;mesh.name=label;
 const t=grain*PI/180;
 function set(cut){
  for(let i=0;i<positions.count;i++){
   const x=cut.uv[2*i],y=cut.uv[2*i+1];
   chart.setXY(i,x*cos(t)-y*sin(t),x*sin(t)+y*cos(t))
  }
  chart.needsUpdate=true
 }
 function paint(x){
  for(let j=0;j<rows;j++)for(let i=0;i<=HALF;i++){
   const a=3*particle(half,i,j);
   positions.setXYZ(i+cols*j,x[a],x[a+1],x[a+2])
  }
  positions.needsUpdate=true;panelNormals(geometry)
 }
 return {mesh,set,paint}
}

function topology(rows){
 const ids=[];
 for(let j=1;j<rows;j++)for(let i=0;i<W;i++){
  const a=j*W+i,b=j*W+(i+1)%W;
  ids.push(a-W,a,b,b,b-W,a-W)
 }
 return Uint32Array.from(ids)
}


export function sewnTop(rig,body,shell,map,physics,bust,options){
 const spec=cutting(options);
 const {grain,ease,layers:count}=spec,m=fabrics[spec.material];
 const joint=rig.skeleton.bones.indexOf(rig.bones.chest);
 const wall=lining(body,shell,map,joint);
 const height=H+(count-1)*15,block=obstacle(wall,m,height*W);
 const group=new T.Group(),tracker=contacts(body,rig),v=new T.Vector3();
 group.name='Sewn top';group.userData.spec=spec;
 const cuts=[],panels=[];
 function metric(a,b,length){
  const layer=a>=N?1:0;
  const row=(a/W|0)-layer*H,j=(b/W|0)-layer*H;
  const i=a%W,l=b%W;
  const bend=abs(j-row)>1||min(abs(i-l),W-abs(i-l))>1;
  // Links straddling a seam are bending links only. Keep the initial
  // chord, since the two pieces have no common flat coordinates.
  let dx,dy;
  for(let h=0;h<2;h++){
   const u=mod(i-h*HALF,W),t=mod(l-h*HALF,W);
   if(u>HALF||t>HALF)continue;
   const chart=cuts[layer][h].uv;
   const p=2*(row*(HALF+1)+u),q=2*(j*(HALF+1)+t);
   dx=chart[q]-chart[p];dy=chart[q+1]-chart[p+1];break
  }
  if(dx===undefined)return [length,m.bend];
  const d=hypot(dx,dy);
  if(!(d>1e-5&&d<.14))throw Error('Check the sewn panel spacing.');
  return [d,flexibility(m,dx,dy,grain,bend)*(bend?.7:.25)]
 }
 let bending;
 const cloth=sheet(W,height,{flex:(x,inv,k)=>bending.project(x,inv,k),wrap:true,rows:H,metric,stretch:.00013,damping:m.drag,
  detached:true,free:true,obstacle:block,physics});
 const {x,goal,normal,mass}=cloth,rest=goal.slice();
 for(let i=0;i<mass.length;i++)if(i%N<W)mass[i]=0;
 for(let l=0;l<count;l++){
  const rows=l?15:H,label=l?'Cropped layer':'Bodice';
  const pair=['front','back'].map((name,h)=>panel(label+' '+name,h,rows,m,l,grain));
  panels.push(pair);
  for(const part of pair)group.add(part.mesh);
  const lo=l*N,hi=lo+rows*W;
  const part={
   x:x.subarray(lo*3,hi*3),mass:mass.subarray(lo,hi),
   correct(coords,origin,dt){cloth.correct(coords,origin,dt,lo)}
  };
  tracker.attach(part,W,rows,label,()=>pair.forEach(p=>p.paint(part.x)),'piece',null,1,1,topology(rows))
 }
 let cut=false,pose,last;
 function draft(){
  const shape=new Float64Array(N*3);
  for(let l=0;l<count;l++){
   for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const angle=i*tau/W-PI/2,front=cos(angle),d=j/(H-1);
    const edge=1.156+front*front*(front>0?.151:.1);
    const y=edge+(.962-.014*front-edge)*d;
    const r=wall.at(angle,y)+air+.003+.012*l+d*.0011*ease;
    shape.set([cx+r*sin(angle),y,cz+r*front],3*(i+W*j))
   }
   cuts[l]=pattern(shape,ease);
   panels[l].forEach((part,h)=>part.set(cuts[l][h]));
   rest.set(shape.subarray(0,3*W*(l?15:H)),l*N*3)
  }
  bending=hinges(cuts,m,grain,mass);
  goal.set(rest);cloth.measure();cloth.reset();tracker.reset();cut=true
 }
 function solve(time,key,held){
  const dt=time-last,reset=held||key!==pose||!(dt>=0&&dt<=.14);
  last=held?undefined:time;pose=key;
  wall.build(reset||!cut);
  if(!cut)draft();
  for(let i=0;i<mass.length;i++){
   const a=3*i,u=rest[a]-cx,z=rest[a+2]-cz,y=rest[a+1];
   const angle=Math.atan2(u,z),r=max(hypot(u,z),wall.at(angle,y)+air+.003+(i>=N?.012:0));
   v.set(cx+sin(angle)*r,max(y,wall.floorAt(cx+sin(angle)*r,cz+cos(angle)*r,1)+.01),cz+cos(angle)*r).applyMatrix4(wall.matrix).toArray(goal,a);
   v.set(u,0,z).transformDirection(wall.matrix).toArray(normal,a)
  }
  cloth.step(time,key,held);
  if(!reset&&dt>0){
   const r=block.reaction,f=cloth.stats.substeps/(dt*dt);
   for(let i=0;i<r.length;i+=3)if(r[i]||r[i+1]||r[i+2])
    bust.contact(rest[i],rest[i+1],rest[i+2],r[i]*f,r[i+1]*f,r[i+2]*f)
  }
  for(let l=0;l<count;l++)for(const part of panels[l])part.paint(x.subarray(l*N*3));
  group.userData.cloth={...cloth.stats,...block.stats,seams:2*count,hinges:bending.count};
  return group.userData.cloth
 }
 return {group,tracker,solve,refit(){cut=false;last=undefined},dispose(){
  group.removeFromParent();
  for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose()}
 }}
}

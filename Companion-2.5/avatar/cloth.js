// XPBD sheets in world metres. Fitted particles use a moving contact
// envelope. Detached panels use surface obstacles. Zero inverse mass means sewn.
import {sweepPlane,selfSweep,handSweep} from './sweep.js';
import * as T from './three.js';
const {min,max,sqrt}=Math;
// Keep the hot XPBD kernel independent of closures, diagnostics and shader
// packet construction. Divide once for both ends of each constraint.
function constrain(x,rest,pairs,mass,compliance,lambda,inv){
 for(let j=0;j<rest.length;j++){
  const i=pairs[2*j],k=pairs[2*j+1],a=i*3,b=k*3;
  const dx=x[a]-x[b],dy=x[a+1]-x[b+1],dz=x[a+2]-x[b+2];
  const d=sqrt(dx*dx+dy*dy+dz*dz);
  if(d<1e-8||rest[j]<1e-7)continue;
  const alpha=compliance[j]*inv;
  const dl=(rest[j]-d-alpha*lambda[j])/(mass[i]+mass[k]+alpha);
  lambda[j]+=dl;
  const s=dl/d,l=s*mass[i],r=s*mass[k];
  x[a]+=dx*l;x[a+1]+=dy*l;x[a+2]+=dz*l;
  x[b]-=dx*r;x[b+1]-=dy*r;x[b+2]-=dz*r
 }
}

function liveSteps(from,goal,dt,detached,free){
 // Keep exact substeps in fast motion. Correct for timestamp quantization
 // on a 30/60 Hz monitor without losing real time from the integrator.
 let max2=0;
 for(let i=0;i<goal.length;i+=3){
  const x=goal[i]-from[i],y=goal[i+1]-from[i+1],z=goal[i+2]-from[i+2];
  max2=max(max2,x*x+y*y+z*z)
 }
 if(max2>dt*dt*1.44)return Math.ceil(dt*(detached?180:90)-1e-7);
 // The fitted charts have only 1–3 mm of free slip. Detached cloth
 // needs smaller steps than a reinforced panel with a moving lining.
 const hz=detached?91:free?56:44;
 return max(1,Math.round(dt*hz))
}
export function sheet(w,h,{wrap=false,stretch=.000018,bend=.001,damping=6,follow=42,thickness=0,physics,free=false,obstacle,detached=false,rows=h,metric,flex:curvature}={}){
 if(free)follow=0;
 const count=w*h,buf=()=>new Float64Array(count*3);
 const x=buf(),v=buf(),old=buf(),goal=buf(),from=buf(),normal=buf(),anchor=buf(),reaction=buf();
 const mass=new Float32Array(count).fill(1),gap=mass.slice(),slide=mass.slice(),lift=mass.slice();
 // Detached vertices have no guide attraction. Leave the GPU search
 // region wider than the entire panel. The CPU tests the actual obstacles.
 if(detached){gap.fill(.5);slide.fill(.5);lift.fill(.5)}
 const sweep=thickness&&selfSweep(w,h,thickness);
 const prevN=buf(),prevAnchor=buf(),oldN=buf(),oldGap=mass.slice();
 let checks=0,collisions=0,continuous=0,obstacleHits=0;
 const ends=[],flex=[],graph=[];
 for(let y=0;y<h;y++)for(let i=0;i<w;i++){
  const a=y*w+i;
  function edge(dx,dy,c){
   if(y+dy>=h||y%rows+dy>=rows||(!wrap&&(i+dx<0||i+dx>=w)))return;
   ends.push(a,(y+dy)*w+(i+dx+w)%w);flex.push(c);graph.push(+(dy<=1&&dx>=0&&dx<=1))
  }
  edge(1,0,stretch);edge(0,1,.75*stretch);
  edge(1,1,stretch*3);edge(-1,1,stretch*3);
  edge(2,0,bend);edge(0,2,bend)
  // Coarser bending links propagate tension across the bias cut within
  // one solve. These join material points and exert no world-space force.
  if(detached&&!wrap){
   edge(4,0,bend*.25);edge(8,0,bend*.5);edge(16,0,bend);
   edge(0,4,bend*.33);edge(0,8,bend*.66)
  }
 }
 const pairs=new Uint32Array(ends),compliance=new Float64Array(flex);
 const rest=new Float64Array(flex.length),lambda=rest.slice();
 const net=physics&&{version:0,x,goal,normal,mass,gap,slide,lift,rest,pairs,compliance,follow,graph,
  start:buf(),predicted:buf(),snapshot:buf(),trial:buf(),correction:buf()};
 const flat=metric&&rest.slice(),initial=metric&&rest.slice();
 let releaseAt,begin,last,pose,ready=false,strain=0,travel=0,contacts=0,substeps=0;
 function measure(){
  for(let j=0;j<rest.length;j++){
   const a=3*pairs[j*2],b=3*pairs[j*2+1];
   rest[j]=Math.hypot(goal[a]-goal[b],goal[a+1]-goal[b+1],goal[a+2]-goal[b+2]);
   if(metric){
    initial[j]=rest[j];
    [flat[j],compliance[j]]=metric(a/3,b/3,rest[j])
   }
  }
  releaseAt=undefined;
  if(net){net.version++;net.stamp=undefined}
  ready=true
 }
 // Interpolate the plane (including changes in orientation and air gap)
 // between previous and current frames. A guide is a one-sided obstacle.
 function advancePlanes(t){
  for(let i=0;i<count;i++){
   const k=3*i;
   for(let j=k;j<k+3;j++)prevN[j]=oldN[j]+t*(normal[j]-oldN[j])
  }
 }
 function sweepGuides(t0,t1){
  if(detached)return;
  for(let i=0;i<count;i++){
   if(!mass[i])continue;
   const a=3*i;
   const g0=oldGap[i]+t0*(gap[i]-oldGap[i]),g1=oldGap[i]+t1*(gap[i]-oldGap[i]);
   let r0=g0,r1=g1,cross=g0+g1,cosine=0;
   for(let j=a;j<a+3;j++){
    const p=old[j]-prevAnchor[j],q=x[j]-anchor[j],m=prevN[j],n=oldN[j]+t1*(normal[j]-oldN[j]);
    r0+=p*m;r1+=q*n;cross+=p*n+q*m;cosine+=m*n
   }
   if(cosine<.2)continue; // reset-sized rotations are handled by the endpoint projection
   const offset=sweepPlane(max(0,r0),r1,cross,cosine);
   if(offset<1e-10)continue;
   continuous++;
   for(let j=a;j<a+3;j++){
    const push=offset*(oldN[j]+t1*(normal[j]-oldN[j]));
    x[j]+=push;reaction[j]+=push
   }
  }
 }
 function contact(){
  for(let i=0;i<count;i++){
   const a=3*i,b=a+1,c=a+2;
   if(!mass[i]){x[a]=anchor[a];x[b]=anchor[b];x[c]=anchor[c];continue}
   if(detached)continue;
   const dx=x[a]-anchor[a],dy=x[b]-anchor[b],dz=x[c]-anchor[c];
   const nx=normal[a],ny=normal[b],nz=normal[c],r=nx*dx+ny*dy+nz*dz;
   const tx=dx-r*nx,ty=dy-r*ny,tz=dz-r*nz;
   const radius2=tx*tx+ty*ty+tz*tz;
   if(r>=-gap[i]&&r<=lift[i]&&radius2<=slide[i]*slide[i])continue;
   const length=sqrt(radius2);
   // Coulomb-like tangential resistance at the collision surface.
   const depth=max(0,-gap[i]-r);
   if(depth>0){
    contacts++;
    // Transfer only the physical sliding impulse. The artistic
    // excursion limits on fitted cells do not contribute pressure.
    const drag=length>1e-10?min(1,.23*depth/length):0;
    reaction[a]+=depth*nx-drag*tx;reaction[b]+=depth*ny-drag*ty;reaction[c]+=depth*nz-drag*tz
   }
   const k=length>1e-10?min(slide[i],max(0,length-.23*depth))/length:0;
   const q=min(lift[i],r+depth);
   x[a]=anchor[a]+tx*k+nx*q;x[b]=anchor[b]+ty*k+ny*q;x[c]=anchor[c]+tz*k+nz*q
  }
 }
 function step(time,key,held=false){
  if(!ready)measure();
  const dt=time-last,reset=held||key!==pose||!(dt>=0&&dt<=.15);
  if(!reset&&dt===0){reaction.fill(0);return}
  reaction.fill(0);pose=key;last=held?undefined:time;contacts=checks=collisions=continuous=obstacleHits=0;
  obstacle?.frame(reset);travel=strain=substeps=0;
  if(reset){releaseAt=undefined;begin=time;x.set(goal);from.set(goal);oldGap.set(gap);oldN.set(normal);v.fill(0);return}
  // Use the denser subdivision on fast or large displacements. A fixed
  // minimum of 90 Hz on slow frames can cause a positive feedback loop.
  const n=physics?.interactive?liveSteps(from,goal,dt,detached,free):Math.ceil(dt*(detached?180:90)-1e-7);
  substeps=n;
  const ds=dt/n,inv=1/(ds*ds),drag=Math.exp(-damping*ds);
  prevAnchor.set(from);
  for(let sub=1;sub<=n;sub++){
   if(!detached)advancePlanes((sub-1)/n);
   // Close the cut from the dressing shape over its first 360 ms.
   // Applying all the ease as an impulse flips the bias on wide layers.
   if(metric&&releaseAt!==1){
    const u=releaseAt=min(1,(time-begin-dt+sub*ds)/.36),release=u*u*(3-2*u);
    if(net)net.version++;
    for(let j=0;j<rest.length;j++)rest[j]=initial[j]+release*(flat[j]-initial[j])
   }
   old.set(x);lambda.fill(0);
   const t=sub/n,decay=drag*ds,dt2=ds*ds;
   for(let j=0;j<x.length;j++){
    anchor[j]=from[j]+(goal[j]-from[j])*t;
    x[j]+=v[j]*decay+dt2*(follow*(anchor[j]-x[j])-(j%3===1?9.81:0))
   }
   if(net&&sub===n)net.predicted.set(x);
   sweepGuides((sub-1)/n,sub/n);
   contact();
   if(net&&sub===n){
    net.inv=inv;net.start.set(x);physics.collect(net)
   }
   for(let iter=0;iter<(curvature?7:4);iter++){
    if(iter<2)curvature?.(x,inv,iter);
    constrain(x,rest,pairs,mass,compliance,lambda,inv);
    if(net&&iter===3&&sub===n&&net.stamp!==undefined){
     const age=time-net.stamp;net.stamp=undefined;
     if(age>0&&age<=.105){
      // Bound lagged information to one local trust region and retain the
      // current guide contact projection as the final operation.
      const share=.84*Math.min(1,.033/age);
      for(let j=0;j<x.length;j++)x[j]+=share*max(-.003,min(.003,net.correction[j]));
      physics.stats.applied++
     }else physics.stats.expired++
    }

    if(!detached&&(iter!==3||sweep||!physics?.interactive))contact()
   }
   if(sweep){
    const result=sweep(old,x,mass);
    checks+=result.checks;collisions+=result.resolved
   }
   if(obstacle)obstacleHits+=obstacle.collide(old,x,mass,(sub-1)/n,sub/n,ds);
   if(!detached){
    sweepGuides((sub-1)/n,t);contact();
    prevAnchor.set(anchor)
   }
   for(let j=0;j<x.length;j++)v[j]=max(-3,min(3,(x[j]-old[j])/ds))
  }
  let edges=0;
  for(let j=0;j<rest.length;j++){
   if(compliance[j]>stretch||rest[j]<.001)continue;
   const a=pairs[2*j]*3,b=pairs[2*j+1]*3;
   const dx=x[a]-x[b],dy=x[a+1]-x[b+1],dz=x[a+2]-x[b+2];
   strain+=max(0,sqrt(dx*dx+dy*dy+dz*dz)/rest[j]-1);edges++
  }
  strain/=max(edges,1);
  for(let j=0;j<x.length;j+=3){
   const dx=x[j]-goal[j],dy=x[j+1]-goal[j+1],dz=x[j+2]-goal[j+2];
   travel=max(travel,sqrt(dx*dx+dy*dy+dz*dz))
  }
  for(let i=0;i<reaction.length;i++)reaction[i]*=inv/n;
  from.set(goal);oldGap.set(gap);oldN.set(normal)
 }
 function correct(world,origin,dt,offset=0){
  for(let i=0;i<world.length/3;i++)if(mass[i+offset])for(let j=0;j<3;j++){
   const k=(i+offset)*3+j,p=world[i*3+j]+origin.getComponent(j);
   v[k]=max(-3,min(3,v[k]+(p-x[k])/dt));x[k]=p
  }
 }
 return {correct,x,goal,normal,reaction,gap,slide,lift,mass,step,measure,reset(){last=undefined},
  get stats(){return {particles:count,travel,strain,contacts,substeps,free,continuous,checks,collisions,obstacleHits}}}
}


// All loose render grids use dense, indexed, unnormalized XYZ buffers.
// Accumulate the area-weighted face vectors directly into the existing
// attribute so repeated contact passes do not revisit generic accessors.
export function panelNormals(g){
 const {position,normal}=g.attributes;
 if(!normal){g.computeVertexNormals();return}
 const ids=g.index.array,p=position.array,n=normal.array;
 n.fill(0);
 for(let i=0;i<ids.length;i+=3){
  const a=3*ids[i],b=3*ids[i+1],c=3*ids[i+2];
  const x=p[c]-p[b],y=p[c+1]-p[b+1],z=p[c+2]-p[b+2];
  const u=p[a]-p[b],v=p[a+1]-p[b+1],w=p[a+2]-p[b+2];
  const dx=y*w-z*v,dy=z*u-x*w,dz=x*v-y*u;
  n[a]+=dx;n[a+1]+=dy;n[a+2]+=dz;
  n[b]+=dx;n[b+1]+=dy;n[b+2]+=dz;
  n[c]+=dx;n[c+1]+=dy;n[c+2]+=dz
 }
 for(let i=0;i<n.length;i+=3){
  const x=n[i],y=n[i+1],z=n[i+2];
  const q=1/(sqrt(x*x+y*y+z*z)||1);
  n[i]=x*q;n[i+1]=y*q;n[i+2]=z*q
 }
 normal.needsUpdate=true
}

// The dense render grid carries the pleat detail. Interpolate particle
// displacements, so reducing solver resolution does not flatten the folds.
export function loose(mesh,sign,physics,tail=false,body,contacts){
 const g=mesh.geometry,{position:p,skinIndex:idx,skinWeight:wt}=g.attributes;
 const cols=tail?37:108,rows=tail?8:32,sx=tail?1:2,sy=2,w=cols/sx+1,h=rows/sy+1;
 const sim=sheet(w,h,tail?{stretch:.000006,bend:.0003,damping:8,free:true,physics}:{stretch:.0000038,bend:.00017,thickness:.00095,obstacle:handSweep(body,sign<0?'right':'left'),free:true,damping:7,physics});
 const {mass,goal,normal,x}=sim;
 const mat=new T.Matrix4(),inv=new T.Matrix4(),m0=mat.clone(),m1=mat.clone();
 const v=new T.Vector3(),n=new T.Vector3();
 const guide=g.clone();
 const src=guide.attributes.position;
 function frame(){
  const {bones,boneInverses}=mesh.skeleton;
  const a=idx.getX(0),b=idx.getY(0);
  m0.multiplyMatrices(bones[a].matrixWorld,boneInverses[a]);
  m1.multiplyMatrices(bones[b].matrixWorld,boneInverses[b])
 }
 function blend(i){
  if(!tail)return m0;
  const t=wt.getY(i);
  for(let k=0;k<16;k++)mat.elements[k]=m0.elements[k]*(1-t)+m1.elements[k]*t;
  return mat
 }
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const a=j*w+i,k=sy*j*(cols+1)+sx*i;
  v.fromBufferAttribute(src,k).toArray(goal,a*3);
  if(tail?i===0:j===0)mass[a]=0
 }
 sim.measure();
 function solve(time,stance,held,seated=+(stance==='sit')){
  frame();
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const a=j*w+i,k=sy*j*(cols+1)+sx*i,u=i/(w-1),d=tail?u:j/(h-1);
   const m=blend(k),theta=.48+u*(Math.PI-.96);
   v.fromBufferAttribute(src,k).applyMatrix4(m).toArray(goal,3*a);
   if(tail)n.set(0,0,1);
   else n.set(sign*Math.sin(theta),seated*.8*Math.cos(Math.PI*u),Math.cos(theta));
   n.transformDirection(m).toArray(normal,3*a);
   // Inner contact envelope follows the lap, hip and swinging leg.
   sim.gap[a]=d*(tail?.001:.0035-.002*seated);
   sim.slide[a]=d*(tail?.008:.014-.01*seated);
   sim.lift[a]=d*(tail?.019:.016-.007*seated)
  }
  sim.step(time,stance,held);
  paint()
 }
 function paint(){
  inv.copy(m0).invert();
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   const k=j*(cols+1)+i,a=(Math.floor(j/sy)*w+Math.floor(i/sx))*3;
   const b=a+3*(i%sx),c=a+3*w*(j%sy),e=c+3*(i%sx);
   for(let q=0;q<3;q++){
    v.setComponent(q,.25*(x[a+q]-goal[a+q]+x[b+q]-goal[b+q]+x[c+q]-goal[c+q]+x[e+q]-goal[e+q]))
   }
   if(tail)inv.copy(blend(k)).invert();
   const r=inv.elements;
   p.setXYZ(k,src.getX(k)+r[0]*v.x+r[4]*v.y+r[8]*v.z,
    src.getY(k)+r[1]*v.x+r[5]*v.y+r[9]*v.z,src.getZ(k)+r[2]*v.x+r[6]*v.y+r[10]*v.z)
  }
  p.needsUpdate=true;panelNormals(g);
  mesh.userData.cloth=sim.stats
 }
 contacts?.attach(sim,w,h,mesh.name,paint,tail?'tail':'hem',mesh,sx,sy);
 g.addEventListener('dispose',()=>guide.dispose());
 return {solve,guide,reset:sim.reset}
}

// Five periodic patterns. Sample actual skinned points in each chart and
// transmit normal lift, in-plane slip and compression to the dense shell.
export function fitted(mesh,bodyContact,physics){
 const g=mesh.geometry,{position,normal,skinIndex,skinWeight,cut}=g.attributes;
 const coords=g.userData.chart;
 delete g.userData.chart;
 const charts=[[48,33,806,1350],[16,24,883,1355],[16,24,883,1355],
  [18,35,118,794],[18,35,118,794]];
 // Native activewear ends at the upper arm. Anchor the sleeve hem
 // there and let the yarn above it move independently of the wrist.
 if(g.userData.native)for(const i of [1,2])charts[i]=[20,12,1236,1364];
 const width=50,height=charts.reduce((r,c)=>r+c[1],1),data=new Uint8Array(width*height*4);
 const uv=new Float32Array(position.count*2);
 const map=new T.DataTexture(data,width,height);
 map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;
 g.setAttribute('weave',new T.BufferAttribute(uv,2));
 g.addEventListener('dispose',()=>map.dispose());
 const frames=mesh.skeleton.bones.map(()=>new T.Matrix4());
 const pt=new T.Vector3(),n=new T.Vector3(),mat=new T.Matrix4();
 let row=1,plan,support,simulations=[];
 function chart([w,h,lo,hi],zone){
  const indices=new Int32Array(w*h).fill(-1),best=new Float64Array(w*h).fill(Infinity);
  const y0=row;row+=h;
  for(let i=0;i<position.count;i++){
   if(coords[2*i]!==zone)continue;
   const y=(cut.getY(i)+894-lo)/(hi-lo)*(h-1);
   if(y<0||y>h-1)continue;
   const u=coords[2*i+1]*w;
   const a=Math.round(y)*w+Math.round(u)%w;
   const error=(u-Math.round(u))**2+(y-Math.round(y))**2;
   if(error<best[a]){best[a]=error;indices[a]=i}
   uv[i*2]=(u+.5)/width;uv[i*2+1]=(y+y0+.5)/height
  }
  // A small gap under an arm or between the thighs can leave a cell
  // empty. Pin it to the closest valid ring instead of sampling the head.
  for(let a=0;a<indices.length;a++)if(indices[a]<0){
   for(let j=0;j<indices.length;j++)if(best[j]<Infinity){
    const du=Math.abs(a%w-j%w);
    if(g.userData.native&&best[j]>.5)continue;
    const d=(g.userData.native?min(du,w-du):du)**2+((a/w|0)-(j/w|0))**2;
    if(d<best[a]){best[a]=d;indices[a]=indices[j]}
   }
  }
  function create(){
   const {position,normal}=support??g.attributes;
   const stiff=plan?.bodice==='corset'&&!zone;
   const elastic=plan?.textile==='rib'||!plan;
   const sim=sheet(w,h,{wrap:true,physics,stretch:stiff?.000005:elastic?.000065:.000021,
    bend:stiff?.00024:.0013,follow:210,damping:13});
   const {x,goal,normal:dir,mass,slide,lift,gap}=sim;
   for(let a=0;a<indices.length;a++){
    const j=indices[a],y=cut.getY(j);
    const pin=a<w||a>=(h-1)*w||best[a]>1.5||(!zone&&Math.abs(y-(plan?.waist??45))<8);
    if(pin)mass[a]=0;
    slide[a]=stiff?.0014:elastic?.0024:.003;
    gap[a]=0;lift[a]=stiff?.002:zone?.0024:elastic?.0035:.006;
    if(!plan){
     // The stretch knit stays close below the hem. Ease into the sewn
     // edge over four rows so a free ring cannot form a hard shelf.
     const ring=Math.floor(a/w),t=min(1,min(ring,h-1-ring)*.25);
     const ease=zone>=3?.0013:zone?.0018:.001+.0022*min(1,max(0,(y-10)/80));
     lift[a]=ease*t*t*(3-2*t);
     if(g.userData.native&&(zone===1||zone===2)){
      slide[a]=.0032;
      lift[a]*=1.65
     }
    }
   }
   function refit(){
    for(let a=0;a<indices.length;a++)pt.fromBufferAttribute(position,indices[a]).toArray(goal,a*3);
    sim.measure();sim.reset()
   }
   refit();
   // Reconstruct lift in material coordinates, independently per chart.
   // Use a periodic stencil across the angular seam. Do not smooth the
   // solver state or transfer corrections back to the pressure solve.
   const linear=new Float32Array(w*h);
   function knit(){
    const stride=width*4,first=y0*stride;
    for(let i=0;i<linear.length;i++){
     const a=first+4*(i%w)+stride*(i/w|0);
     const l=i%w? -4:4*(w-1),r=i%w===w-1?-4*(w-1):4;
     linear[i]=.25*(data[a+l]+2*data[a]+data[a+r])
    }
    for(let i=w;i<linear.length-w;i++){
     const a=first+4*(i%w)+stride*(i/w|0);
     const v=.0625*((i>=2*w?linear[i-2*w]:0)+4*linear[i-w]+6*linear[i]+4*linear[i+w]+(i+2*w<linear.length?linear[i+2*w]:0));
     data[a]=mass[i]?min(Math.round(v),Math.round(40000*lift[i])):0;
     if(i%w===0)data[a+4*w]=data[a]
    }
   }
   const right=new T.Vector3(),up=new T.Vector3(),delta=new T.Vector3(),other=new T.Vector3();
   function solve(time,stance,held){
    for(let a=0;a<indices.length;a++){
     const j=indices[a],p=frames[skinIndex.getX(j)].elements,q=frames[skinIndex.getY(j)].elements,t=skinWeight.getY(j);
     for(let k=0;k<16;k++)mat.elements[k]=p[k]+(q[k]-p[k])*t;
     // The native GNM mesh carries four independent weights. The first
     // pass assigns the remaining mass to X. Redistribute Z and W exactly.
     if(g.userData.native)for(let l=2;l<4;l++){
      const w=skinWeight.array[4*j+l];
      if(!w)continue;
      const other=frames[skinIndex.array[4*j+l]].elements;
      for(let k=0;k<16;k++)mat.elements[k]+=(other[k]-p[k])*w
     }
     const shared=g.attributes.bridge?.getX(j);
     if(shared){
      const other=frames[skinIndex.getZ(j)].elements;
      for(let k=0;k<16;k++)mat.elements[k]+=(other[k]-q[k])*(t*shared)
     }
     pt.fromBufferAttribute(position,j).applyMatrix4(mat).toArray(goal,3*a);
     n.fromBufferAttribute(normal,j).transformDirection(mat).toArray(dir,3*a)
    }
    sim.step(time,stance,held);
    for(let a=0;a<indices.length;a++){
     if(!zone&&bodyContact&&(!support||support.position.getZ(indices[a])-g.attributes.position.getZ(indices[a])<.001)){
      const r=sim.reaction,s=3*a,i=indices[a],p=g.attributes.skinPoint;
      if(r[s]||r[s+1]||r[s+2])bodyContact(p.getX(i),p.getY(i),p.getZ(i),r[s],r[s+1],r[s+2])
     }
     const col=a%w,j=a+1-(col===w-1?w:0),k=a+w<indices.length?a+w:a-w;
     const at=4*((y0+(a/w|0))*width+col);
     n.fromArray(dir,3*a);pt.fromArray(goal,3*a);delta.fromArray(x,3*a).sub(pt);
     right.fromArray(goal,3*j).sub(pt).normalize();
     up.fromArray(goal,3*k).sub(pt).normalize();
     const lift=max(0,n.dot(delta));
     // Encode displacement in a filterable RGBA8 map. The fourth channel
     // shades wrinkles where the weft buckles.
     data[at]=min(255,Math.round(lift*40000));
     data[at+1]=128+Math.round(delta.dot(right)*15000);
     data[at+2]=128+Math.round(delta.dot(up)*(k<a?-15000:15000));
     const strain=other.fromArray(x,3*j).distanceTo(delta.add(pt))/max(.001,pt.distanceTo(other.fromArray(goal,3*j)))-1;
     data[at+3]=max(0,min(255,128+Math.round(310*strain)));
     if(col===0)data.copyWithin(at+4*w,at,at+4)
    }
    if(!plan)knit();
    return sim.stats
   }
   return {solve,refit}
  }
  return create
 }
 const make=charts.map(chart);
 function assign(next,shirt){
  plan=next;support=shirt;
  simulations=make.map(f=>f());
  for(let i=0;i<data.length;i+=4){data[i]=0;data[i+1]=data[i+2]=data[i+3]=128}
  map.needsUpdate=true
 }
 return {map,assign,refit(){for(const panel of simulations)panel.refit()},solve(time,stance,held){
  const {bones,boneInverses}=mesh.skeleton;
  for(let i=0;i<bones.length;i++)frames[i].multiplyMatrices(bones[i].matrixWorld,boneInverses[i]);
  const stats=simulations.map(sim=>sim.solve(time,stance,held));
  map.needsUpdate=true;mesh.userData.panels=stats;
  return stats[0].strain
 }}
}

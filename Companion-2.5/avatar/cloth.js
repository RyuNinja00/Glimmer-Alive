// XPBD sheets in world metres. Fitted particles use a moving contact
// envelope. Detached panels use surface obstacles. Zero inverse mass means sewn.
import {sweepPlane,selfSweep,handSweep} from './sweep.js';
import * as T from './three.js';
const {min,max,sqrt}=Math;
export function sheet(w,h,{wrap=false,stretch=.000018,bend=.001,damping=6,follow=42,thickness=0,physics,free=false,obstacle,detached=false}={}){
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
   if(y+dy>=h||(!wrap&&(i+dx<0||i+dx>=w)))return;
   ends.push(a,(y+dy)*w+(i+dx+w)%w);flex.push(c);graph.push(+(dy<=1&&dx>=0&&dx<=1))
  }
  edge(1,0,stretch);edge(0,1,.75*stretch);
  edge(1,1,stretch*3);edge(-1,1,stretch*3);
  edge(2,0,bend);edge(0,2,bend)
  // Coarser bending links propagate tension across the bias cut within
  // one solve. These join material points and exert no world-space force.
  if(detached){
   edge(4,0,bend*.25);edge(8,0,bend*.5);edge(16,0,bend);
   edge(0,4,bend*.33);edge(0,8,bend*.66)
  }
 }
 const pairs=new Uint32Array(ends),compliance=new Float64Array(flex);
 const rest=new Float64Array(flex.length),lambda=rest.slice();
 const net=physics&&{x,goal,normal,mass,gap,slide,lift,rest,pairs,compliance,follow,graph,
  start:buf(),predicted:buf(),snapshot:buf(),trial:buf(),correction:buf()};
 let last,pose,ready=false,strain=0,travel=0,contacts=0;
 function measure(){
  for(let j=0;j<rest.length;j++){
   const a=3*pairs[j*2],b=3*pairs[j*2+1];
   rest[j]=Math.hypot(goal[a]-goal[b],goal[a+1]-goal[b+1],goal[a+2]-goal[b+2])
  }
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
   const length=sqrt(tx*tx+ty*ty+tz*tz);
   // Coulomb-like tangential resistance at the collision surface.
   const depth=max(0,-gap[i]-r);
   if(depth>0){
    contacts++;
    reaction[a]+=depth*nx;reaction[b]+=depth*ny;reaction[c]+=depth*nz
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
  obstacle?.frame(reset);travel=strain=0;
  if(reset){x.set(goal);from.set(goal);oldGap.set(gap);oldN.set(normal);v.fill(0);return}
  const n=Math.ceil(dt*(detached?180:90)-1e-7),ds=dt/n,inv=1/(ds*ds),drag=Math.exp(-damping*ds);
  prevAnchor.set(from);
  for(let sub=1;sub<=n;sub++){
   advancePlanes((sub-1)/n);
   old.set(x);lambda.fill(0);
   for(let j=0;j<x.length;j++){
    anchor[j]=from[j]+(goal[j]-from[j])*sub/n;
    x[j]+=v[j]*drag*ds+ds*ds*(follow*(anchor[j]-x[j])-(j%3===1?9.81:0))
   }
   if(net&&sub===n)net.predicted.set(x);
   sweepGuides((sub-1)/n,sub/n);
   contact();
   if(net&&sub===n){
    net.inv=inv;net.start.set(x);physics.collect(net)
   }
   for(let iter=0;iter<4;iter++){
    for(let j=0;j<rest.length;j++){
     const i=pairs[2*j],k=pairs[2*j+1],a=i*3,b=k*3;
     const dx=x[a]-x[b],dy=x[a+1]-x[b+1],dz=x[a+2]-x[b+2],d=sqrt(dx*dx+dy*dy+dz*dz);
     if(d<1e-8||rest[j]<1e-7)continue;
     const alpha=compliance[j]*inv;
     const dl=(rest[j]-d-alpha*lambda[j])/(mass[i]+mass[k]+alpha);
     lambda[j]+=dl;
     const l=dl*mass[i]/d,r=dl*mass[k]/d;
     x[a]+=dx*l;x[a+1]+=dy*l;x[a+2]+=dz*l;
     x[b]-=dx*r;x[b+1]-=dy*r;x[b+2]-=dz*r
    }
    if(net&&iter===3&&sub===n&&net.stamp!==undefined){
     const age=time-net.stamp;net.stamp=undefined;
     if(age>0&&age<=.105){
      // Bound lagged information to one local trust region and retain the
      // current guide contact projection as the final operation.
      const share=.84*Math.min(1,.033/age);
      for(let j=0;j<x.length;j++)x[j]+=share*max(-.003,min(.003,net.correction[j]));
      physics.stats.applied++
     }
    }

    contact()
   }
   if(sweep){
    const result=sweep(old,x,mass);
    checks+=result.checks;collisions+=result.resolved
   }
   if(obstacle)obstacleHits+=obstacle.collide(old,x,mass,(sub-1)/n,sub/n);
   sweepGuides((sub-1)/n,sub/n);contact();
   prevAnchor.set(anchor);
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
 return {x,goal,normal,reaction,gap,slide,lift,mass,step,measure,reset(){last=undefined},
  get stats(){return {particles:count,travel,strain,contacts,free,continuous,checks,collisions,obstacleHits}}}
}

// The dense render grid carries the pleat detail. Interpolate particle
// displacements, so reducing solver resolution does not flatten the folds.
export function loose(mesh,sign,physics,tail=false,body){
 const g=mesh.geometry,{position:p,skinIndex:idx,skinWeight:wt}=g.attributes;
 const cols=tail?37:108,rows=tail?8:32,sx=tail?1:2,sy=2,w=cols/sx+1,h=rows/sy+1;
 const sim=sheet(w,h,tail?{stretch:.000006,bend:.0003,damping:8,free:true,physics}:{stretch:.0000038,bend:.00017,thickness:.00095,obstacle:handSweep(body,sign<0?'right':'left'),free:true,damping:7,physics});
 const {mass,goal,normal,x}=sim;
 const mat=new T.Matrix4(),inv=new T.Matrix4(),m0=mat.clone(),m1=mat.clone();
 const v=new T.Vector3(),n=new T.Vector3();
 const guide=tail?g.clone():g;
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
 function solve(time,stance,held){
  frame();
  const seated=stance==='sit';
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const a=j*w+i,k=sy*j*(cols+1)+sx*i,u=i/(w-1),d=tail?u:j/(h-1);
   const m=blend(k),theta=.48+u*(Math.PI-.96);
   v.fromBufferAttribute(src,k).applyMatrix4(m).toArray(goal,3*a);
   if(tail)n.set(0,0,1);
   else n.set(sign*Math.sin(theta),seated?.8*Math.cos(Math.PI*u):0,Math.cos(theta));
   n.transformDirection(m).toArray(normal,3*a);
   // Inner contact envelope follows the lap, hip and swinging leg.
   sim.gap[a]=d*(tail?.001:seated?.0015:.0035);
   sim.slide[a]=d*(tail?.008:seated?.004:.014);
   sim.lift[a]=d*(tail?.019:seated?.009:.016)
  }
  sim.step(time,stance,held);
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
  p.needsUpdate=true;g.computeVertexNormals();
  mesh.userData.cloth=sim.stats
 }
 if(tail)g.addEventListener('dispose',()=>guide.dispose());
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
 const width=50,height=charts.reduce((r,c)=>r+c[1],1),data=new Uint8Array(width*height*4);
 const uv=new Float32Array(position.count*2);
 const map=new T.DataTexture(data,width,height);
 map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;
 g.setAttribute('weave',new T.BufferAttribute(uv,2));
 g.addEventListener('dispose',()=>map.dispose());
 const frames=mesh.skeleton.bones.map(()=>new T.Matrix4());
 const pt=new T.Vector3(),n=new T.Vector3(),mat=new T.Matrix4();
 let row=1,plan,simulations=[];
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
    const d=(a%w-j%w)**2+((a/w|0)-(j/w|0))**2;
    if(d<best[a]){best[a]=d;indices[a]=indices[j]}
   }
  }
  function create(){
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
   }
   function refit(){
    for(let a=0;a<indices.length;a++)pt.fromBufferAttribute(position,indices[a]).toArray(goal,a*3);
    sim.measure();sim.reset()
   }
   refit();
   const right=new T.Vector3(),up=new T.Vector3(),delta=new T.Vector3(),other=new T.Vector3();
   function solve(time,stance,held){
    for(let a=0;a<indices.length;a++){
     const j=indices[a],p=frames[skinIndex.getX(j)].elements,q=frames[skinIndex.getY(j)].elements,t=skinWeight.getY(j);
     for(let k=0;k<16;k++)mat.elements[k]=p[k]+(q[k]-p[k])*t;
     pt.fromBufferAttribute(position,j).applyMatrix4(mat).toArray(goal,3*a);
     n.fromBufferAttribute(normal,j).transformDirection(mat).toArray(dir,3*a)
    }
    sim.step(time,stance,held);
    for(let a=0;a<indices.length;a++){
     if(!zone&&bodyContact){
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
    return sim.stats
   }
   return {solve,refit}
  }
  return create
 }
 const make=charts.map(chart);
 function assign(next){
  plan=next;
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

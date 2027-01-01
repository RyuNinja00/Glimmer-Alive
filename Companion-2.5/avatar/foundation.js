import {attachHands,openWrists} from './hand.js';
// Studio rest surface. Cross sections use millimetres in the capture frame.
// A surface net across the union shares vertices at the wrist, shoulder,
// groin and knuckles. No outfit participates in the field or joint weights.
import {sections as sectionsData} from './sections.js';
import {torsoProfile as trunk} from './tissue.js';
import {bindBust} from './bust.js';
import * as T from './three.js';
import {clamp,mix,smooth,curve as sections} from './rebuild.js';
const {abs,min,max,sqrt,atan2,sin,cos}=Math;
const sq=x=>x*x,bell=x=>Math.exp(-x*x);
// Directional radii of the MakeHuman sections, normalized to their own
// bounding ellipse. Sampling the residual leaves the measured widths,
// joint centres and costume coordinates in the capture frame.
export function radial(kind,y){
 const {lo,r}=sectionsData[kind];
 const t=clamp((y-lo)*.1,0,r.length-1),j=Math.floor(t);
 const a=r[max(0,j-1)],b=r[j],c=r[min(j+1,r.length-1)],d=r[min(j+2,r.length-1)];
 const u=t-j,v=new Float64Array(b.length);
 const cubic=(a,b,c,d,t)=>b+t*.5*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
 for(let i=0;i<v.length;i++)v[i]=.0001*cubic(a[i],b[i],c[i],d[i],u);
 return (x,z)=>{
  const angle=atan2(x,z)*(48/(2*Math.PI)),f=Math.floor(angle),i=f+48;
  return cubic(v[(i-1)%48],v[i%48],v[(i+1)%48],v[(i+2)%48],angle-f)
 }
}
function join(a,b,r){
 const h=max(0,r-abs(a-b));
 return min(a,b)-h*h/(4*r)
}
// Forward offset in mm. The lower arc turns faster than the transition
// into the upper chest. The contour sampler and the body share this curve.
// Cubic B-spline controls at 20 mm. Long upper root and round
// lower arc. A continuous second derivative avoids a point at the peak.
const fullness=[0,0,11,50,65.2,76,78.8,76.4,68,52,36,22,7,0,0];
function projection(y){
 if(y<=1140||y>=1390)return 0;
 const x=(y-1120)/20,i=Math.floor(x),t=x-i,u=1-t;
 const v=(fullness[i-1]*u*u*u+fullness[i]*(4-6*t*t+3*t*t*t)
         +fullness[i+1]*(4-6*u*u+3*u*u*u)+(fullness[i+2]||0)*t*t*t)/6;
 return v*smooth(1140,1165,y)*smooth(1390,1360,y)
}
function torso(y){
 const [rx,rear,front]=trunk(y),cz=(front+rear)*.5,rz=front-cz;
 // A wider, softer upper root tapers toward the clavicle. Round
 // distance to the midline for a continuous medial tangent. Keep a
 // subtle left-right height and projection difference in the rest fit.
 const left=projection(y+1.25),right=projection(y-1.25);
 const high=smooth(1220,1350,y),span=78+high*3,soft=22+high*16;
 const origin=sqrt(span*span+soft*soft),width=62+high*16;
 const crease=12*bell((y-888)/84)+15*bell((y-813)/46),hip=8*bell((y-875)/83);
 function relief(x,cosine,side=0){
  if(cosine<0)return (crease*bell(x/29)-hip*(bell((x-79)/57)+bell((x+79)/57)))*cosine*cosine;
  const u=(sqrt(x*x+soft*soft)-origin)/width;
  const skew=side*smooth(0,56,x);
  const lift=.5*((left*1.012+right*.988)+skew*(left*1.012-right*.988));
  const shape=bell(u)*(1+.33*sq(u))-(.34-.08*high)*bell(x/34);
  return lift*shape*smooth(0,.63,cosine)
 }
 return {rx,rz,cz,relief}
}
// Use the current rest contour, independently of clothing and arm pose.
// The rear and sides carry no displacement.
export function bustWeight(x,y,z){
 const {rx,cz,relief}=torso(1000*y),dx=abs(1000*x+10);
 if(dx>=rx||z*1000<=cz)return 0;
 return max(0,relief(dx,sqrt(1-sq(dx/rx)),Math.sign(x+.01))/77)
}
// Use a wider transition for lateral and vertical motion. The original
// steep forward relief at the outer edge can invert the surface here.
export function spread(x,y,z){
 const {rx,cz}=torso(1000*y),dx=abs(1000*x+10);
 if(dx>=rx||z*1000<=cz)return 0;
 return (.32+.68*smooth(0,70,dx))*smooth(rx,70,dx)*smooth(1.073,1.214,y)*smooth(1.431,1.25,y)
}
export function contour(y,angle){
 const mm=y*1000,{rx,rz,cz,relief}=torso(mm),x=rx*sin(angle),t=cos(angle);
 return new T.Vector3((x-10)*.001,y,(cz+rz*t+relief(abs(x),t,Math.sign(x)))*.001)
}
function limbs(rig,side){
 const point=key=>rig.positions[side+key].toArray().map(v=>v*1000);
 const s=side==='left'?1:-1;
 const [ax,ay,az]=point('UpperArm'),[ex,ey,ez]=point('LowerArm'),[hx,hy,hz]=point('Hand');
 const arm=sections([
  [hy-82,hx, hz,3,3],[hy-72,hx,hz,28,13],[hy-55,hx,hz,36,16],
  [hy-32,hx,hz,33,17],[hy-7,hx,hz,24,16],[hy+9,hx-2*s,hz-3,23,17],
  [hy+42,hx-15*s,hz-17,26,22],[ey-70,ex+s*20,ez+39,38,37],
  [ey-30,ex+s*8,ez+14,42,40],[ey,ex,ez,42,38],
  [ey+36,ex-s*10,ez-10,40,41],[ay-109,ax+19*s,az+25,43,47],
  [ay-51,ax+8*s,az+9,46,52],[ay-8,ax,az,48,58],
  [ay+32,ax-8*s,az-4,47,56],[ay+82,ax-20*s,az-7,45,53]
 ]);
 const [lx,,lz]=point('UpperLeg'),[kx,ky,kz]=point('LowerLeg'),[fx,fy,fz]=point('Foot');
 const leg=sections([
  [-1,fx,12,19,69],[6,fx,22,35,104],[19,fx,28,43,117],[32,fx,25,44,113],
  [52,fx,2,42,88],[80,fx,-25,35,56],[109,fx,fz,33,45],[fy+10,fx,fz,29,41],
  [205,fx-s*6,fz+2,36,42],[260,kx+s*20,kz-13,46,48],
  [ky-149,kx+s*16,kz-12,60,61],[ky-106,kx+s*14,kz-9,61,62],
  [ky-42,kx+s*8,kz-4,55,58],[ky,kx,kz+5,56,60],
  [ky+48,kx-s*3,kz+10,63,66],[ky+128,lx-4*s,lz,74,85],
  [710,lx-2*s,lz+4,86,98],[773,lx+3*s,lz+4,96,104],
  [828,lx+2*s,lz-10,93,108],[881,lx,lz-22,77,83],[924,lx,lz-20,53,65],[986,lx,lz-24,10,18]
 ]);
 return {s,ax,ay,ey,hy,ky,fy,arm,leg}
}

function slice(l,y){
 const {s,arm,leg,hy,ay}=l;
 const [cx,b,rx,rz]=arm(y),[u,v,w,h]=leg(y);
 // Keep an open axillary fold up to the rounded shoulder junction.
 const a=cx+s*8*bell((y-1212)/83);
 const rotation=smooth(99,0,y-hy)*1.09,c=cos(rotation),d=sin(rotation);
 const upper=y>900&&y<1340?radial('arm',y):null,lower=y>87&&y<805?radial('leg',y):null;
 const armScale=.79*smooth(905,989,y)*smooth(1337,1272,y),legScale=.83*smooth(87,142,y)*smooth(801,730,y);
 const crown=sq(max(0,(y-ay)/63));
 function hand(x,z){
  const i=(x-a)*s,k=z-b;
  const tx=(c*i+d*k)/rx,tz=(c*k-d*i)/rz;
  const rho=sqrt(tx*tx+tz*tz+crown);
  const dr=upper&&abs(rho-1)<.7?armScale*upper(tx,tz):0;
  return max((rho-1-dr)*min(rx,rz),hy+8-y)
 }
 return {a,b,u,v,w,h,hand,leg(x,z){
  const tx=(x-u)*s/w,tz=(z-v)/h,rho=sqrt(tx*tx+tz*tz);
  const dr=lower&&abs(rho-1)<.65?legScale*lower(tx,tz):0;
  return max((rho-1-dr)*w,-y,y-984)
 }}
}

function samples(rig){
 const left=limbs(rig,'left'),right=limbs(rig,'right');
 function layer(y){
  const l=slice(left,y),r=slice(right,y),body=torso(y);
  const rib=y>797&&y<1215?radial('trunk',y):null,scale=.38*smooth(797,940,y)*smooth(1210,1135,y);
  const joinArm=2+34*smooth(1190,1320,y)*smooth(1417,1376,y);
  return {l,r,body,field(x,z,core=false){
   const limb=x>-10?l:r,dx=abs(x+10);
   let f=100;
   if(y>736&&dx<223){
    const {rx,rz,cz,relief}=body;
    const t=sqrt(max(0,1-sq(dx/rx)));
    // A large offset can exceed the local half-depth at the outer
    // edge. Use the front branch only, keeping the interior connected.
    const q=z>=cz?max(0,z-cz-relief(dx,t,Math.sign(x+10)))/rz:(z-cz-relief(dx,-t))/rz;
    const rho=sqrt(sq(dx/rx)+q*q);
    const dr=rib&&abs(rho-1)<.65?scale*rib(dx/rx,q)*smooth(1.,.80,abs(q)):0;
    f=max(740-y,(rho-1-dr)*min(rx,rz))
   }
   // Ease the back of the thigh into the pelvis over a wider band.
   // A narrow union leaves a ridge where the rear contour changes lobe.
   if(y<990&&dx<231){
    const rear=29*bell((y-756)/35)*smooth(-6,-83,z);
    f=join(f,limb.leg(x,z),29+11*smooth(720,805,y)+rear)
   }
   if(!core&&y>741&&y<1428&&abs(x-limb.a)<102&&abs(z-limb.b)<103)
    f=join(f,limb.hand(x,z),joinArm);
   return f
  }}
 }
 return {left,right,layer}
}

// A rolling pair of slabs bounds memory use independently of height.
// Each sign-changing grid edge contributes one quad. Traverse in x,z,y.
function net(layer){
 const N=201,D=123,L=N*D,step=3.6,X=-369.41,Z=-181.13;
 const pos=[],tri=[],top=[];
 let prev=new Float32Array(L),curr=prev.slice(),lower=new Int32Array(L),upper=lower.slice();
 const values=new Float32Array(8);
 const edges=[0,1,2,3,4,5,6,7,0,2,1,3,4,6,5,7,0,4,1,5,2,6,3,7];
 prev.fill(99);
 for(let k=0;k<=400;k++){
  const y=-1.82+step*k,{field}=layer(y);
  for(let j=0,m=0;j<D;j++)for(let i=0;i<N;i++,m++)curr[m]=field(X+i*step,Z+j*step);
  // Resolve diagonal contacts in the finger webs and axillae before emitting edges.
  // Only touch the new slab, never change a previously meshed face.
  if(y>737&&y<875||y>1145&&y<1305){
   for(let it=0;it<12;it++){
    let changed=false;
    for(let j=1;j<D;j++)for(let i=1;i<N;i++){
     const m=j*N+i;
     if(Math.abs(curr[m])>6)continue;
     for(const [b,c,d,prevRow] of [[1,N,N+1,false],[1,0,1,true],[N,0,N,true]]){
      const row=prevRow?prev:curr;
      if((curr[m]<0)===(row[m-d]<0)&&(curr[m]<0)!==(curr[m-b]<0)&&(curr[m]<0)!==(row[m-c]<0)){
       // Preserve the air gap between adjacent surfaces.
       curr[curr[m]<0?m:m-b]=.3;changed=true
      }
     }
    }
    if(!changed)break
   }
  }
  for(let j=1;j<D;j++)for(let i=1;i<N;i++){
   const m=j*N+i;
   const inside=curr[m]<0;
   if(inside===(curr[m-1]<0)&&inside===(curr[m-N]<0)&&inside===(curr[m-N-1]<0)&&
    inside===(prev[m]<0)&&inside===(prev[m-1]<0)&&inside===(prev[m-N]<0)&&inside===(prev[m-N-1]<0))continue;
   values[0]=prev[m-N-1];values[1]=prev[m-N];values[2]=prev[m-1];values[3]=prev[m];
   values[4]=curr[m-N-1];values[5]=curr[m-N];values[6]=curr[m-1];values[7]=curr[m];
   let a=0,b=0,c=0,count=0;
   for(let e=0;e<24;e+=2){
    const u=edges[e],v=edges[e+1];
    if((values[u]<0)===(values[v]<0))continue;
    const f=values[u]/(values[u]-values[v]);
    a+=mix(u&1,v&1,f);b+=mix((u>>1)&1,(v>>1)&1,f);c+=mix(u>>2,v>>2,f);count++
   }
   const id=upper[m]=pos.length/3;
   pos.push(X+step*(i-1+a/count),y-step*(1-c/count),Z+step*(j-1+b/count));
   if(k===400&&!(values.slice(4).every(v=>v>=0)||values.slice(4).every(v=>v<0)))top.push(id);
   function quad(f,g,h){
    if(values[0]<0)tri.push(id,f,g,id,g,h);
    else tri.push(id,h,g,id,g,f)
   }
   if((values[0]<0)!==(values[1]<0))quad(lower[m],lower[m-N],upper[m-N]);
   if((values[0]<0)!==(values[2]<0))quad(upper[m-1],lower[m-1],lower[m]);
   if((values[0]<0)!==(values[4]<0))quad(upper[m-N],upper[m-N-1],upper[m-1])
  }
  [prev,curr]=[curr,prev];[lower,upper]=[upper,lower]
 }
 return {pos,tri,top}
}

// Average the sampling noise of the implicit field. Use one positive
// and one smaller negative Laplacian step to limit shrinkage. The final
// collar ring stays fixed and the wrist boundaries are still open.
function polish(pos,tri){
 const n=pos.length/3,totals=new Float64Array(pos.length),weight=new Float32Array(n);
 const count=new Uint8Array(n);
 for(let j=0;j<tri.length;j++)count[tri[j]]++;
 for(let i=0;i<n;i++){
  const x=abs(pos[3*i]+10),y=pos[3*i+1];
  const hand=1-smooth(191,221,x)*smooth(968,916,y);
  const crease=.55+.45*max(smooth(1218,1354,y),smooth(702,766,y)*smooth(973,876,y));
  weight[i]=hand*crease*smooth(1434,1410,y)*smooth(0,21,y)
 }
 for(let pass=0;pass<8;pass++){
  // Round the tip of the axillary fold before unfolding it.
  if(pass===4)for(let i=0;i<n;i++){
   const x=abs(pos[3*i]+10),y=pos[3*i+1];
   weight[i]=smooth(96,124,x)*smooth(182,152,x)*smooth(1174,1214,y)*smooth(1290,1252,y)
  }
  const f=pass>=4?0.48:pass%2?-.39:.60;
  totals.fill(0);
  for(let i=0;i<tri.length;i+=3)for(let j=0;j<3;j++){
   const a=tri[i+j]*3,b=tri[i+(j+1)%3]*3;
   totals[a]+=pos[b];totals[a+1]+=pos[b+1];totals[a+2]+=pos[b+2]
  }
  for(let i=0;i<n;i++)for(let j=i*3;j<i*3+3;j++)
   pos[j]+=weight[i]*f*(totals[j]/count[i]-pos[j])
 }
}

// Relax a neighbourhood in the lifted frame. Equal weighting mixes
// neighbours several mm apart with sub-mm neighbours at the crease.
// Distance weighting keeps the fold rounded while the arm opens.
// Build the compressed adjacency once, outside the live pose loop.
export function unfold(world,rest,tri,mask,indices,passes=174){
 const count=indices.length,slot=new Int32Array(world.length/3).fill(-1);
 const offsets=new Uint32Array(count+1);
 for(let k=0;k<count;k++)slot[indices[k]/3]=k;
 for(let i=0;i<tri.length;i++){
  const k=slot[tri[i]];
  if(k>=0)offsets[k+1]++
 }
 for(let i=0;i<count;i++)offsets[i+1]+=offsets[i];
 const next=offsets.slice(),neighbours=new Uint32Array(offsets[count]),weights=new Float32Array(neighbours.length);
 for(let i=0;i<tri.length;i++){
  const k=slot[tri[i]];
  if(k>=0)neighbours[next[k]++]=tri[i%3===2?i-2:i+1]*3
 }
 const ends=[],limits=[];
 for(let k=0;k<count;k++){
  let sum=0;
  const i=indices[k];
  for(let n=offsets[k];n<offsets[k+1];n++){
   const j=neighbours[n],d=sq(rest[i]-rest[j])+sq(rest[i+1]-rest[j+1])+sq(rest[i+2]-rest[j+2]);
   sum+=weights[n]=1/(d+1e-8)**.87;
   // Only the axillary crease approaches the extension limit. Keep
   // a margin on either side to distribute strain to adjacent rings.
   if((i<j||!mask[j])&&rest[i+1]>1.14&&rest[i+1]<1.32&&abs(rest[i]+.01)<.189){
    ends.push(i,j);limits.push(d*2.1*2.1)
   }
  }
  for(let n=offsets[k];n<offsets[k+1];n++)weights[n]/=sum
 }
 function relax(steps){
  let a=world,b=world.slice();
  for(let step=0;step<steps;step++){
   for(let k=0;k<count;k++){
    const i=indices[k],t=mask[i];
    let x=0,y=0,z=0;
    for(let u=offsets[k];u<offsets[k+1];u++){
     const j=neighbours[u],f=weights[u];x+=f*a[j];y+=f*a[j+1];z+=f*a[j+2]
    }
    b[i]=mix(a[i],x,.78*t);b[i+1]=mix(a[i+1],y,.78*t);b[i+2]=mix(a[i+2],z,.51*t)
   }
   const swap=a;a=b;b=swap
  }
  if(a!==world)world.set(a);
 }
 relax(passes);
 // Alternating Gauss-Seidel passes limit extension without privileging
 // either side. At the boundary the point outside the mask stays put.
 for(let n=0;n<96;n++){
  const inc=n%2?-1:1;
  for(let k=inc>0?0:limits.length-1;k>=0&&k<limits.length;k+=inc){
   const i=ends[k*2],j=ends[k*2+1],x=world[i]-world[j],y=world[i+1]-world[j+1],z=world[i+2]-world[j+2];
   const d=x*x+y*y+z*z;
   if(d<=limits[k])continue;
   const h=(1-sqrt(limits[k]/d))/(mask[i]+mask[j]);
   const f=h*mask[i],g=h*mask[j];
   world[i]-=f*x;world[i+1]-=f*y;world[i+2]-=f*z;
   world[j]+=g*x;world[j+1]+=g*y;world[j+2]+=g*z
  }
 }
 // Diffuse high-frequency kinks from the last limiting pass.
 relax(10)
}

// The legacy pattern stores a pelvis/leg blend. Keep the same two
// weights and split a fraction of the leg matrix across the inseam.
// Use this for CPU mesh queries as well as the two render passes.
const jointMatrix=new T.Matrix4(),startPoint=new T.Vector3(),otherPoint=new T.Vector3();
export class FittedMesh extends T.SkinnedMesh{
 applyBoneTransform(i,v){
  const {bridge,skinIndex,skinWeight}=this.geometry.attributes;
  const w=bridge.getX(i);
  if(!w)return super.applyBoneTransform(i,v);
  const {bones,boneInverses}=this.skeleton;
  startPoint.copy(v).applyMatrix4(this.bindMatrix);
  v.setScalar(0);
  for(let j=0;j<3;j++){
   const id=skinIndex.array[4*i+j];
   const t=j?skinWeight.getY(i)*(j===1?1-w:w):skinWeight.getX(i);
   jointMatrix.multiplyMatrices(bones[id].matrixWorld,boneInverses[id]);
   v.addScaledVector(otherPoint.copy(startPoint).applyMatrix4(jointMatrix),t)
  }
  return v.applyMatrix4(this.bindMatrixInverse)
 }
}

// Share this eased linear ramp with any loose panel suspended from
// the hip. A shorter transition folds the front through the seated lap.
export function thighInfluence(yMM){
 const u=max(0,min(1,(959-yMM)/259));
 return (u<.1?5*u*u:u>.9?.9-5*(1-u)**2:u-.05)/.9
}

export function foundation(rig,base,first){
 const source=samples(rig),{pos,tri,top}=net(source.layer);
 const rims=openWrists(pos,tri,top);
 polish(pos,tri);
 const joints=[],weights=[],cut=[],caps=[],chart=[],bridge=[];
 const ids=Object.fromEntries(rig.skeleton.bones.map((b,i)=>[b.name,i]));
 const {position:p,skinWeight:sw,skinIndex:si}=base.attributes;
 function bind(a,b,f){
  joints.push(ids[a],ids[b],0,0);weights.push(1-f,f,0,0)
 }
 const trunkBones=['hips','spine','chest','upperChest','neck','head'];
 const axis=[959,1017,1179,1296,1431,1520];
 let last,slab;
 for(let i=0;i<pos.length;i+=3){
  const x=pos[i],y=pos[i+1],z=pos[i+2],dx=abs(x+10),s=x>-10?'left':'right';
  if(last!==Math.round(y)){last=Math.round(y);slab=source.layer(last)}
  const m=s==='left'?slab.l:slab.r,l=source[s];
  const {cz,rx,rz}=slab.body;
  // Keep the garment pattern tied to the rib cage as the front changes.
  const front=z>cz&&dx<rx&&y>1140&&y<1390;
  const surface=front?slab.body.relief(dx,sqrt(1-sq(dx/rx)),Math.sign(x+10)):0;
  const angle=atan2(dx/rx,(z-cz-surface)/rz)*150;
  let zone=0;
  const arm=y>741&&y<1438&&dx>72;
  const distance=m.hand(x,z);
  const separate=distance<5&&dx>122&&distance<slab.field(x,z,true);
  const outer=mix(+separate,smooth(124,176,dx),smooth(1191,1222,y));
  if(arm&&(y>1191||separate)){
   zone=dx>142||y<1260&&distance<slab.field(x,z,true)?1:0;
   if(y>l.ey+75){
    // Blend by the armpit crease below the deltoid and gradually
    // spread the transition across the clavicle towards its crest.
    const cap=smooth(98,165,dx+(l.ay-y)*.05);
    const t=mix(outer,cap,smooth(1240,1340,y));
    caps.push([i,t,l.ax,l.ay]);
    bind('upperChest',s+'UpperArm',t)
   }else if(y>l.hy+65){
    if(y>1100)caps.push([i,1,l.ax,l.ay]);
    if(y>l.ey-53)bind(s+'UpperArm',s+'LowerArm0',smooth(73,-53,y-l.ey));
    else{
     const u=3*smooth(l.ey-53,l.hy+65,y),k=min(2,Math.floor(u));
     bind(s+'LowerArm'+k,s+'LowerArm'+(k+1),u-k)
    }
   }else bind(s+'LowerArm3',s+'LowerArmW',min(1,2*smooth(44,-18,y-l.hy)));
  }else if(y<959){
   if(y<800){
    // Keep brief coordinates through the bifurcation. Garters use a
    // second angular chart centred on each thigh.
    zone=2
   }
   // A broad linear ramp with eased ends limits the rotation gradient
   // in the seated fold. At 700 mm all pelvic influence has ended.
   // Near the saddle, carry the two thighs through the same seam.
   if(y>l.ky+158){
    const t=thighInfluence(y);
    const shared=.5*smooth(61,0,dx)*smooth(655,724,y);
    bind('hips',s+'UpperLeg',t);
    if(shared>0){
     bridge.push(i/3,shared);
     joints[joints.length-2]=ids[(s==='left'?'right':'left')+'UpperLeg']
    }
   }
   else if(y>l.fy+126)bind(s+'UpperLeg',s+'LowerLeg',smooth(108,-105,y-l.ky));
   else bind(s+'LowerLeg',s+'Foot',smooth(89,-36,y-l.fy))
  }else{
   if(y>1100&&y<=1191&&dx>72)caps.push([i,0,l.ax,l.ay]);
   // Move the chest blend down towards the armpit, finishing before
   // the arm blend begins. At the top, keep neck rotation local.
   const side=smooth(40,72,dx);
   axis[2]=1179-54*side;axis[3]=1296-105*side;
   let k=0;while(k<4&&y>axis[k+1])k++;
   let t=smooth(axis[k],axis[k+1],y);
   if(k===3)t*=1-side*(1-smooth(1425,1431,y));
   bind(trunkBones[k],trunkBones[k+1],t)
  }
  const theta=zone===1?atan2(x-m.a,z-m.b):zone===2?atan2(x-m.u,z-m.v):Math.sign(x+10)*angle/150;
  chart.push(zone===0?0:(zone===1?1:3)+(x>-10?1:0),.5+theta/(2*Math.PI));
  cut.push(angle,y-894,x+10,zone===2?2+atan2(abs(x-m.u)/m.w,(z-m.v)/m.h)/4:zone)
 }
 const nails=attachHands(rig,rims,pos,tri,ids,joints,weights,cut,chart);
 // Zip the neck boundary to the actual GNM collar, reusing the same weights.
 const form=rig.form,boundary=pos.length/3;
 const angle=i=>form&&i>=boundary?atan2(pos[3*i]-form.nx,pos[3*i+2]-form.nz):
  atan2(pos[3*i]+11,pos[3*i+2]+26);
 top.sort((a,b)=>angle(a)-angle(b));
 const neck=[];
 for(let k=0;k<320;k++){
  const i=first+k;
  neck.push(pos.length/3);pos.push(p.getX(i)*1000,p.getY(i)*1000,p.getZ(i)*1000);
  for(let n=0;n<4;n++){joints.push(si.array[i*4+n]);weights.push(sw.array[i*4+n])}
  chart.push(-1,0);
  cut.push(0,554,0,0)
 }
 neck.sort((a,b)=>angle(a)-angle(b));
 let i=0,j=0;
 while(i<top.length||j<neck.length){
  const a=top[i%top.length],b=neck[j%neck.length];
  if(j===neck.length||i<top.length&&(i+1===top.length?Math.PI:angle(top[i+1]))<=(j+1===neck.length?Math.PI:angle(neck[j+1]))){
   tri.push(b,a,top[++i%top.length])
  }else tri.push(b,a,neck[++j%neck.length])
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos.map(x=>x*.001),3));
 if(form){
  // Keep texture, pattern and pressure coordinates in the chart frame.
  // The collar vertices are already in the fitted GNM frame.
  const p=g.attributes.position,chartPoint=p.clone();
  g.setAttribute('skinPoint',chartPoint);
  for(let i=0;i<boundary;i++){
   const k=3*i,[x,y,z]=form.warp(pos[k],pos[k+1],pos[k+2],cut[4*i+3]===1);
   p.setXYZ(i,x*.001,y*.001,z*.001)
  }
  for(let i=boundary;i<p.count;i++)chartPoint.setY(i,1.447);
  form.bind(rig);rig.form=null;rig.tailored=true;
  for(const cap of caps){
   const joint=rig.positions[cap[2]>0?'leftUpperArm':'rightUpperArm'];
   cap[2]=joint.x*1000;cap[3]=joint.y*1000
  }
 }
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
 g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
 g.userData.chart=new Float32Array(chart);
 g.setAttribute('digit',new T.BufferAttribute(nails,4,true));
 g.setAttribute('cut',new T.Float32BufferAttribute(cut,4));
 g.setIndex(tri);g.computeVertexNormals();
 // Correct the loss of volume under linear skinning at high abduction.
 const collar=g.attributes.normal.array.length-960;
 g.attributes.normal.array.set(base.attributes.normal.array.subarray(first*3,first*3+960),collar);
 const original=g.attributes.position.array.slice(),restNormals=g.attributes.normal.array.slice();
 // Relax both deltoids in the raised frame, then transform the result
 // back through the inverse skin blend. Cache this corrective shape.
 function elevated(){
  const result=original.slice(),mask=new Float32Array(original.length),points=[],indices=[],world=original.slice();
  for(const [i,t,x,y] of caps){
   const q=original[i]*1000,z=original[i+1]*1000,dx=abs(pos[i]+10),sign=Math.sign(x);
   const a=1-t+t*cos(1.46),b=sign*t*sin(1.46),len=a*a+b*b;
   const scale=1/sqrt(len);
   const lift=smooth(78,134,dx)*(1-smooth(146,214,dx))*
    (21+7*smooth(1320,1260,pos[i+1])+3*smooth(1344,1397,pos[i+1]))*smooth(1190,1255,pos[i+1]);
   world[i]=(x+(a*(q-x)-b*(z-y))*scale)*.001;
   world[i+1]=(y+(b*(q-x)+a*(z-y))*scale+lift)*.001;
   const amount=smooth(1110,1230,pos[i+1])*smooth(76,119,dx)*smooth(233,179,dx);
   if(amount>0){
    indices.push(i);mask[i]=amount;
    points.push({i,x:x*.001,y:y*.001,a,b,len})
   }
  }
  unfold(world,original,tri,mask,indices);
  for(const {i,x,y,a,b,len} of points){
   const u=world[i]-x,v=world[i+1]-y;
   result[i]=x+(a*u+b*v)/len;result[i+1]=y+(a*v-b*u)/len;result[i+2]=world[i+2]
  }
  // Evaluate normals in the relaxed frame, then undo skinning for
  // the shader. Rest-space normals alone create a dark fold at the pit.
  const {position:v,normal:n}=g.attributes;
  v.array.set(world);g.computeVertexNormals();
  const corrected=restNormals.slice();
  for(const {i,a,b,len} of points){
   const x=n.array[i],y=n.array[i+1];
   corrected[i]=(a*x+b*y)/len;corrected[i+1]=(a*y-b*x)/len;corrected[i+2]=n.array[i+2]
  }
  v.array.set(original);n.array.set(restNormals);
  return {result,corrected,indices:new Uint32Array(indices)}
 }
 const bust=bindBust(g,bustWeight,spread);
 const blend=new Float32Array(original.length/3);
 for(let i=0;i<bridge.length;i+=2)blend[bridge[i]]=bridge[i+1];
 g.setAttribute('bridge',new T.BufferAttribute(blend,1));
 g.userData.deform=bust.apply;
 // Building the corrective on the first animated frame drops the pose
 // history on slower devices. Prepare it once alongside the rest mesh.
 const {result,corrected,indices}=elevated();
 let raised=0;
 g.userData.reach=amount=>{
  const t=Number(amount);
  if(t===raised)return;
  raised=t;
  const v=g.attributes.position,n=g.attributes.normal;
  // Only shoulder vertices vary in this corrective. Use endpoints from
  // the same two caches for both directions, including interrupted arcs.
  v.array.set(original);n.array.set(restNormals);
  for(const i of indices)for(let j=i;j<i+3;j++){
   v.array[j]=mix(original[j],result[j],t);
   n.array[j]=mix(restNormals[j],corrected[j],t)
  }
  v.needsUpdate=n.needsUpdate=true;
  bust.capture()
 };
 const cache=new Map();
 g.userData.project=(p,angle,margin=4)=>{
  const y=Math.round(p.y*1000);
  if(!cache.has(y))cache.set(y,source.layer(y));
  const {field}=cache.get(y);
  for(let i=0;i<18;i++){
   const gap=field(p.x*1000,p.z*1000,true);
   if(gap>=margin-.1)return i;
   const push=Math.max(.8,margin-gap)*.001;
   p.x+=push*sin(angle);p.z+=push*cos(angle)
  }
  throw Error('Unable to clear the hip. Reduce flare or change length.')
 };
 return g
}

// One rest shape, independently posed front crops and a sliding side contour.
// Head coordinates are in mm. Image observations are relative to eye spacing.
import {packed} from './head-data.js';
import {clamp,pair,profileRows} from './rebuild.js';

const bytes=s=>Uint8Array.from(atob(s),v=>v.charCodeAt(0));
const shorts=s=>new Uint16Array(bytes(s).buffer);
const vector=([scale,s])=>Float32Array.from(new Int8Array(bytes(s).buffer),v=>v*scale);
let cache;
export function template(){
 if(cache)return cache;
 const {count,xyz,parts,directions,morph,lids}=packed;
 const base=Float32Array.from(new Int16Array(bytes(xyz).buffer),v=>v*.01);
 const shapes=Object.values(directions).map(vector);
 const expr=Object.values(morph).map(([ix,...data])=>{
  const v=new Float32Array(base.length),d=vector(data);
  shorts(ix).forEach((n,i)=>v.set(d.subarray(i*3,i*3+3),n*3));return v
 });
 const tris=Object.fromEntries(Object.entries(parts).map(([k,s])=>[k,shorts(s)]));
 const marks=v=>packed.triangles.map((ids,i)=>[0,1,2].map(k=>
  ids.reduce((s,n,j)=>s+packed.weights[i][j]*v[n*3+k],0)));
 const lm=[base,...shapes,expr[0],expr[1]].map(marks);
 return cache={base,shapes,expr,lm,count,tris,lids,regions:bytes(packed.regions)}
}

// 68-point barycentric anchors to the companion's local MediaPipe detector.
// The inner lips and brow endpoints are downweighted to tolerate expression.
const mp=[234,93,132,58,172,136,149,148,152,377,378,365,397,288,361,323,454,
 70,63,66,107,55,285,336,296,293,300,168,197,195,4,98,97,2,326,327,
 33,160,158,133,153,144,362,385,387,263,373,380,61,40,37,0,267,270,291,321,314,17,84,91,
 78,81,13,311,308,402,14,178];
const quantile=(v,q)=>v.slice().sort((a,b)=>a-b)[Math.floor((v.length-1)*q)];
function observation(points,posed=false){
 if(!Array.isArray(points)||!points[477]||!points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)))
  throw Error('Use a clear front portrait with both eyes visible.');
 const e=pair(points);
 if(posed){
  // Iris centres move with gaze. In an off-axis view initialize the
  // camera from the stationary canthi, including approximate depth.
  const eye=(l,r)=>['x','y','z'].map(k=>(points[l][k]+points[r][k])/2);
  const a=eye(33,133),b=eye(362,263);
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
  e.d=Math.hypot(dx,dy,dz);e.angle=Math.atan2(dy,dx);
  e.yaw=Math.atan2(dz,Math.hypot(dx,dy));
  e.x=(a[0]+b[0])/2;e.y=(a[1]+b[1])/2;
  if(!(e.d>=29&&Math.abs(e.angle)<.63&&Math.abs(e.yaw)<.8))
   throw Error('Use a closer portrait with both eyes visible.')
 }
 const q=mp.map(n=>[(points[n].x-e.x)*62/e.d,(points[n].y-e.y)*62/e.d]);
 if(posed){
  const u=Math.cos(e.angle),v=Math.sin(e.angle);
  const [x,y]=q[8],[a,b]=q[30],chin=-v*x+u*y,nose=-v*a+u*b;
  if(!(chin>64&&chin<164&&nose>0&&nose<chin-25&&Math.abs(u*a+v*b)<38))
   throw Error('Use a portrait with nose and chin visible.')
 }else if(!(e.d>=24&&Math.abs(e.angle)<.24&&q[8][1]>76&&q[8][1]<158&&
   Math.abs(q[30][0])<16&&q[30][1]>12&&q[30][1]<q[8][1]-35))
  throw Error('Use a level front portrait with both eyes and chin visible.');
 return {q,e}
}
export function sideData(mask){
 const p=profileRows(mask);
 if(!p)return;
 const span=p.y-p.top;
 let bottom;
 for(let y=Math.round(p.y+.28*span);y<p.y+.6*span;y++){
  if(p.edge(y)>p.x+.35*span){bottom=y;break}
 }
 const scale=clamp(bottom?(bottom-p.y)/82:span/178,span/205,span/143);
 const edge=v=>{
  const y=p.y+(v-35)*scale;
  const x=[-2,-1,0,1,2].map(i=>p.edge(y+i)).filter(Number.isFinite);
  return x.length>=3?(quantile(x,.5)-p.x)/scale-33:NaN
 };
 return {p,scale,edge}
}
// Perspective pinhole in centered crop coordinates. A distance prior keeps
// scale and focal length from explaining the same shape change twice.
function lens(x,k,side=false){
 const yaw=x[k]*.065-(side?Math.PI/2:0),pitch=x[k+1]*.085,roll=x[k+2]*.065;
 const X=Math.cos(yaw),Z=Math.sin(yaw),P=Math.cos(pitch),Q=Math.sin(pitch);
 const C=Math.cos(roll),S=Math.sin(roll);
 const scale=Math.exp(.066*x[k+3]),distance=1100*Math.exp(.47*x[k+4]);
 const project=([a,b,c])=>{
  const h=a*X+c*Z,d=c*X-a*Z,v=d*Q-b*P;
  const m=scale*distance/(distance-d*P-b*Q);
  return [(h*C-v*S)*m+x[k+5]*2,(v*C+h*S)*m+x[k+6]*2]
 };
 return Object.assign(project,{yaw,pitch,roll,scale,distance})
}
function shapeAt(i,x){
 const {base,shapes}=template(),k=i*3;
 const v=[base[k],base[k+1],base[k+2]];
 for(let j=0;j<shapes.length;j++)for(let h=0;h<3;h++)v[h]+=x[j]*shapes[j][k+h];
 return v
}
function mark(i,x,view){
 const {lm,shapes}=template(),v=lm[0][i].slice();
 for(let j=0;j<shapes.length+2;j++){
  const t=j<shapes.length?x[j]:x[j+view*2]*.19;
  for(let h=0;h<3;h++)v[h]+=lm[j+1][i][h]*t
 }
 return v
}
// Match the visible envelope anew on every iteration. Hair, far eye,
// occiput and the single-valued contour below the chin are excluded.
function contour(x,side,project){
 const {regions,base}=template(),pairs=[];
 const band=[];
 for(let i=0;i<regions.length;i++){
  const k=i*3;
  if(!(regions[i]&128)||Math.abs(base[k])>27||base[k+2]<-8||base[k+1]>58)continue;
  band.push([i,...project(shapeAt(i,x))])
 }
 for(let v=-37;v<=105;v+=5){
  let best=Infinity,hit;
  for(const [i,u,y] of band){
   const cost=u+.28*(y-v)**2;
   if(cost<best){hit=[i,y];best=cost}
  }
  if(!hit||Math.abs(hit[1]-v)>5)continue;
  const [i,y]=hit,u=side.edge(y),s=clamp((side.edge(y+2)-side.edge(y-2))*.25,-1,1);
  if(Number.isFinite(u+s))pairs.push([i,u,y,s])
 }
 return pairs
}
// Solve the small damped normal equations. All unknowns use prior units.
function step(r,J){
 const n=J.length,L=new Float64Array(n*n),y=new Float64Array(n);
 function dot(a,b){let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s}
 for(let i=0;i<n;i++){
  for(let j=0;j<=i;j++){
   let v=dot(J[i],J[j]);
   for(let k=0;k<j;k++)v-=L[i*n+k]*L[j*n+k];
   L[i*n+j]=i===j?Math.sqrt(v+.45):v/L[j*n+j]
  }
  let b=-dot(J[i],r);
  for(let j=0;j<i;j++)b-=L[i*n+j]*y[j];
  y[i]=b/L[i*n+i]
 }
 for(let i=n-1;i>=0;i--){
  for(let j=i+1;j<n;j++)y[i]-=L[j*n+i]*y[j];
  y[i]/=L[i*n+i]
 }
 return y
}

export function fitHead(scan){
 const {base,shapes}=template(),n=shapes.length;
 const angled=!!scan.angled;
 const views=[scan.points,scan.front,...(angled&&scan.alternate?[scan.alternate]:[])].map(p=>observation(p,angled));
 const side=sideData(scan.profile);
 const K=n+2*views.length,sideK=K+7*views.length,x=new Float64Array(sideK+(side?7:0));
 const weight=i=>i<8||i>8&&i<17?.35:i<17?1:i<27?.26:i===29?.25:i<48?1:i<60?.76:.32;
 const robust=v=>v/Math.sqrt(1+Math.abs(v)*.18);
 const prior=new Float64Array(x.length);
 // Only the bundled studio example has an authored shape prior.
 if(scan.studio)prior[0]=-.6;
 if(angled)for(const [j,{e}] of views.entries()){
  const k=K+j*7;
  x[k]=prior[k]=e.yaw/.065;x[k+2]=prior[k+2]=e.angle/.065;
  x[k+6]=prior[k+6]=-1.66
 }
 function residuals(x,points){
  const r=Array.from(x,(v,j)=>(v-prior[j])*(j<n?1.55:j<K?.87:angled?[.38,.6,.52,.9,.86,.62,.60][(j-K)%7]:1));
  for(const [j,{q}] of views.entries()){
   const project=lens(x,K+j*7);
   for(let i=0;i<68;i++){
    const [u,v]=project(mark(i,x,j)),w=weight(i)*(angled?[1,.52,.78][j]:j?.39:1);
    r.push(w*robust(u-q[i][0]),w*robust(v-q[i][1]))
   }
  }
  if(side){
   const project=lens(x,sideK,true);
   for(const [i,a,b,s] of points){
    const [u,v]=project(shapeAt(i,x));
    r.push(.75*robust((u-a-s*(v-b))/Math.hypot(1,s)))
   }
   const tip=project(mark(30,x,0));
   r.push(.69*(tip[0]+33),.72*(tip[1]-35))
  }
  return r
 }
 for(let it=0;it<8;it++){
  const points=side?contour(x,side,lens(x,sideK,true)):[];
  const r=residuals(x,points);
  const J=Array.from(x,(_,k)=>{
   const a=x.slice();a[k]+=.001;
   return residuals(a,points).map((v,i)=>(v-r[i])*1000)
  });
  const dx=step(r,J);
  for(let j=0;j<x.length;j++){
   const max=j<n?(j===13?.67:1.05):j<K?1.65:angled?[13,6,11,4.2,2.5,5,7][(j-K)%7]:2.5;
   x[j]=clamp(x[j]+.84*dx[j],j>=n&&j<K&&(j-n)%2?0:-max,max)
  }
 }
 const posed=views.map(({q,e},j)=>{
  const project=lens(x,K+7*j),anchors=q.map(([u,v],i)=>{
   const [a,b]=project(mark(i,x,j));return [a,b,u-a,v-b]
  });
  const errors=anchors.slice(27,60).map(([,,a,b])=>Math.hypot(a,b));
  const p90=quantile(errors,.9);
  if(!(p90<(j?13:9)))throw Error('Use matching neutral photos. Check face angle, eyes and crop.');
  return {project,anchors,e,median:quantile(errors,.5),p90}
 });
 const rest=base.slice();
 for(let i=0;i<rest.length;i+=3)rest.set(shapeAt(i/3,x),i);
 const lateral=side&&lens(x,sideK,true);
 let sideError;
 if(side){
  const pairs=contour(x,side,lateral);
  const r=pairs.map(([i,u])=>Math.abs(lateral(shapeAt(i,x))[0]-u));
  sideError=quantile(r,.9);
  if(pairs.length<15||!(sideError<12))return fitHead({...scan,profile:null})
 }
 return {rest,posed,side,lateral,report:{
  vertices:base.length/3,identity:Array.from(x.slice(0,n)),profileP90:sideError,
  cameras:posed.map(({project:p,e,median,p90})=>({yaw:p.yaw,pitch:p.pitch,roll:p.roll,
   focalPx:p.distance*p.scale*e.d/62,medianPx:median*e.d/62,p90Px:p90*e.d/62})),
  profileFocalPx:side?lateral.distance*lateral.scale*side.scale:null
 }}
}

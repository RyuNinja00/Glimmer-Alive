// Calibrated, weak-perspective cross sections. Image coordinates in pixels.
// The scan and the rig share these measurements but never share image data.
import {triangles,reference} from './facemap.js';
export const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(l,x));
export const mix=(a,b,t)=>a+(b-a)*t;
export function smooth(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
export const center=r=>(r[0]+r[1])*.5,width=r=>r[1]-r[0];
export function curve(rows){
 // Shape-preserving cubic through nonuniform cross sections.
 const slopes=rows.map((v,i)=>v.map((x,k)=>{
  const a=rows[i-1],b=rows[i+1];
  if(!a||!b)return 0;
  const l=(x-a[k])/(v[0]-a[0]),r=(b[k]-x)/(b[0]-v[0]);
  return l*r<=0?0:2*l*r/(l+r)
 }));
 return y=>{
  let i=1;while(i<rows.length-1&&rows[i][0]<y)i++;
  const a=rows[i-1],b=rows[i],h=b[0]-a[0],t=clamp((y-a[0])/h);
  return a.slice(1).map((v,j)=>mix(v,b[j+1],t*t*(3-2*t))+h*t*(1-t)*((1-t)*slopes[i-1][j+1]-t*slopes[i][j+1]))
 }
}
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
function rowsOf(mask,w,h){
 const {bits,w:mw,h:mh}=mask,k=w/mw,rows=[];
 for(let y=0;y<mh;y++){
  const row=[];
  for(let x=0;x<mw;){
   if(!bits[y*mw+x]){x++;continue}
   const a=x++;
   while(x<mw&&bits[y*mw+x])x++;
   if(x-a<Math.max(2,mw*.008))continue;
   if(row.length&&a*k-row.at(-1)[1]<=w*.007)row.at(-1)[1]=k*x;
   else row.push([k*a,k*x])
  }
  rows.push(row)
 }
 const top=rows.findIndex(r=>r.length)*h/mh,end=(rows.findLastIndex(r=>r.length)+1)*h/mh;
 const get=y=>rows[clamp(Math.floor(y*mh/h),0,mh-1)];
 return {get,top,end}
}
const nearest=(r,x)=>r.reduce((p,v)=>!p||Math.abs(center(v)-x)<Math.abs(center(p)-x)?v:p,null);
function spanAt(p,i,j,y){
 const a=p[i],b=p[j];return mix(a.x,b.x,clamp((y-a.y)/Math.max(1,b.y-a.y)))
}
export function axis(b){
 const {w,h,pose:p}=b,{get,top,end}=rowsOf(b.mask,w,h);
 const point=i=>({x:(p[i].x+p[i+1].x)/2,y:(p[i].y+p[i+1].y)/2});
 const s=point(11),hip=point(23),ankle=point(27),knee=point(25),L=ankle.y-s.y;
 if(top<0||end<ankle.y-.02*L||top>s.y-.10*L||L<=0)return null;
 const cx=y=>mix(s.x,hip.x,clamp((y-s.y)/(hip.y-s.y)));
 const arm=(y,sign)=>{
  const i=(p[11].x>p[12].x)===(sign>0)?11:12;
  return y<p[i+2].y?spanAt(p,i,i+2,y):spanAt(p,i+2,i+4,y)
 };
 const core=y=>{
  const x=cx(y),r=get(y);
  let v=r.find(a=>a[0]<=x&&a[1]>=x)||nearest(r,x);
  if(!v)return;
  let [l,u]=v;
  if(y>s.y-.025*L&&y<hip.y+.105*L){
   const t=(y-s.y)/L;
   const q=mix(.051,.027,clamp(t/.4))*L;
   const fade=smooth(-.023,.061,t);
   if(l<arm(y,-1)&&x-l>.138*L)l=mix(l,Math.min(x-.094*L,arm(y,-1)+q*.87),fade);
   if(u>arm(y,1)&&u-x>.138*L)u=mix(u,Math.max(x+.094*L,arm(y,1)-q*.87),fade)
  }
  return [l,u]
 };
 function limb(y,sign,leg){
  const r=get(y),x=cx(y);
  const i=(p[23].x>p[24].x)===(sign>0)?23:24;
  const hint=leg?(y<knee.y?spanAt(p,i,i+2,y):spanAt(p,i+2,i+4,y)):arm(y,sign);
  const item=nearest(r,hint);
  if(!item)return;
  if(leg){
   if(Math.abs(center(item)-hint)>.113*L)return;
   if(item[0]<x&&item[1]>x)return sign<0?[item[0],x+.002*L]:[x-.002*L,item[1]];
   return item
  }
  if(Math.abs(center(item)-hint)<.061*L&&width(item)<.135*L)return item;
  const main=core(y);
  if(!main||y>hip.y+.01*L)return;
  const q=mix(.055,.025,clamp((y-s.y)/(.39*L)))*L;
  if(sign<0&&item[0]<hint+.02*L)return [item[0],Math.min(hint+q,main[0]+.021*L)];
  if(sign>0&&item[1]>hint-.02*L)return [Math.max(hint-q,main[1]-.021*L),item[1]]
 }
 const depth=y=>{
  const hint=y<=s.y?p[0].x*.4+s.x*.6:y<=hip.y?cx(y):y<knee.y?spanAt([hip,knee],0,1,y):spanAt([knee,ankle],0,1,y);
  const runs=get(y).filter(q=>width(q)>.015*L);
  if(!runs.length)return;
  return runs.find(q=>q[0]<=hint&&q[1]>=hint)||nearest(runs,hint)
 };
 return {p,w,h,get,top,end,L,s,hip,knee,ankle,core,depth,limb,cx,
  dir:p[0].x<s.x?1:-1,
  anchors:[top,p[0].y,s.y,hip.y,knee.y,ankle.y,end]}
}
export function match(a,b,y){
 const src=a.anchors,dst=b.anchors;
 for(let i=1;i<src.length;i++)if(y<=src[i])return mix(dst[i-1],dst[i],clamp((y-src[i-1])/Math.max(1,src[i]-src[i-1])));
 return dst.at(-1)
}
export function average(fn,y,r){
 const left=[],right=[];
 for(let i=-3;i<=3;i++){
  const a=fn(y+i*r/3);
  if(a&&width(a)>0){left.push(a[0]);right.push(a[1])}
 }
 return left.length?[median(left),median(right)]:null
}
export function pair(p){
 const l=p[468],r=p[473];
 return {x:(l.x+r.x)/2,y:(l.y+r.y)/2,d:Math.hypot(l.x-r.x,l.y-r.y),angle:Math.atan2(r.y-l.y,r.x-l.x)}
}
// A compact per-feature displacement field. Neutral eyes and mouth are kept
// mobile. Do not copy raw photographs or image-space points into wardrobe data.
const knots=[10,67,297,103,332,109,338,54,284,127,356,234,454,93,323,132,361,58,288,172,397,136,365,148,377,152,150,379,
 33,263,133,362,159,386,145,374,70,300,105,334,107,336,168,6,197,5,1,2,4,98,327,49,279,205,425,50,280,123,352,209,429,
 61,291,0,17,13,14,37,267,84,314,18,199,175,9,8,117,346,101,330,164,195,151,114,343,227,447,187,411,149,378,116,345,147,376,94];
const step=.34/960;
const anchors=knots.map(i=>[(reference[i*3]-390)*step,1.5894566879+(480-reference[i*3+1])*step]);
export const lengths={relief:knots.length*3,sections:54};
function relief(points){
 const e=pair(points),co=Math.cos(e.angle),si=Math.sin(e.angle);
 const scale=386/(points[454].x-points[234].x);
 const out=[];
 for(const i of knots){
  const p=points[i],dx=p.x-e.x,dy=p.y-e.y;
  const px=(dx*co+dy*si)*scale,py=(dy*co-dx*si)*scale;
  const base=i*3;
  const dz=(p.z-(points[468].z+points[473].z)*.5)*scale;
  for(const v of [px-reference[base]+389,reference[base+1]-465-py,reference[base+2]-7-dz])
   out.push(Math.round(clamp(v*step*6100,-100,100))||0)
 }
 return out
}
// Lateral and sagittal curves from the same calibrated orthographic starter.
// Units are fractions of the shoulder-to-ankle distance.
export function sections(a,b,c){
 const out=[];
 for(let i=0;i<27;i++){
  const leg=i>12,t=leg?(i-13)/13:i/12;
  function sample(o,side){
   const y=leg?mix(o.hip.y,o.ankle.y,mix(.16,.955,t)):mix(o.s.y,o.hip.y,t);
   const fn=side?o.depth:leg?z=>o.limb(z,1,true):o.core;
   const r=average(fn,y,o.L*.012);
   return r?width(r)/o.L:0
  }
  const f=sample(a,false),back=c&&sample(c,false);
  out.push(back&&Math.abs(back-f)<.048?mix(f,back,.4):f,sample(b,true))
 }
 return out
}
const neutral=[0.279,0.1906,0.2255,0.2152,0.188,0.2367,0.1892,0.2444,0.1998,0.226,0.212,0.1845,0.219,0.1783,0.2157,0.1798,0.2319,0.186,0.2514,0.1676,0.2725,0.1752,0.2968,0.1968,0.3276,0.1968,0.1685,0.146,0.1379,0.1368,0.1216,0.1307,0.1038,0.126,0.0925,0.1184,0.086,0.1076,0.086,0.1107,0.0892,0.1061,0.0892,0.1153,0.0892,0.1168,0.086,0.1122,0.0762,0.1061,0.0665,0.0968,0.0535,0.103];
export function encodeSections(values){
 let coverage=0;
 const sections=values.map((v,i)=>{
  if(!v||!neutral[i]||v<.53*neutral[i]||v>1.52*neutral[i])return 0;
  coverage++;
  return Math.round(clamp((v/neutral[i]-1)*400,-100,100))||0
 });
 return {sections,coverage}
}
export function reconstruct(rows,reports){
 const get=k=>rows.find(row=>row.slot===k&&!row.warning);
 const good=k=>/^(Proportions|Profile depth|Body|Face|Outline)/.test(reports[k]||'');
 const body=k=>good(k)&&get(k)?.body?axis(get(k).body):null;
 const a=body('front'),b=body('side'),c=body('back');
 const points=good('portrait')?get('portrait')?.landmarks:null;
 const offsets={};
 if(points?.length===478&&points.every(p=>Number.isFinite(p.z))&&Math.abs(pair(points).angle)<.22)
  offsets.relief=relief(points);
 let coverage=0;
 if(a&&b){
  const encoded=encodeSections(sections(a,b,c));
  coverage=encoded.coverage;
  if(coverage>=32)offsets.sections=encoded.sections
 }
 return {a,b,c,offsets,coverage,points,front:get('front')?.landmarks,profile:get('profile')?.profile}
}
// Interpolate displacements with normalized Gaussian weights in rest space.
export function shapeField(a){
 if(!a)return;
 const cols=65,rows=76,xmin=-.096,ymin=1.46,unit=.003;
 const grid=new Float32Array(cols*rows*3);
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const at=(y*cols+x)*3;
  let total=.006;
  const u=x*unit+xmin,v=y*unit+ymin;
  for(let j=0;j<anchors.length;j++){
   const dx=u-anchors[j][0],dy=v-anchors[j][1],d=dx*dx+dy*dy;
   if(d>.0026)continue;
   const t=Math.exp(-d/.00032);
   for(let k=0;k<3;k++)grid[at+k]+=t*a[3*j+k];
   total+=t
  }
  for(let k=0;k<3;k++)grid[at+k]/=total*10000
 }
 return (x,y,z,d)=>{
  const u=(x-xmin)/unit,v=(y-ymin)/unit,i=Math.floor(u),j=Math.floor(v);
  if(i<0||j<0||i>=cols-1||j>=rows-1)return;
  const w=smooth(.065,.12,z)*smooth(0,5,Math.min(u,cols-1-u,v,rows-1-v));
  const s=(j*cols+i)*3;
  function read(n){return mix(mix(grid[n],grid[n+3],u-i),mix(grid[n+cols*3],grid[n+cols*3+3],u-i),v-j)*w}
  d.x+=read(s);d.y+=read(s+1);d.z+=read(s+2)*.72
 }
}
export function contour(a,t,leg,depth){
 const x=clamp(t)*(leg?13:12),i=Math.floor(x);
 const at=k=>a[(clamp(k,0,leg?13:12)+(leg?13:0))*2+depth];
 const avg=j=>(at(j-1)+2*at(j)+at(j+1))/4;
 return mix(avg(i),avg(i+1),x-i)*.00164
}
// Rasterize the canonical triangle topology at a regular grid of samples.
// Missing regions inside the eye sockets get a local smooth approximation.
export function faceGrid(p){
 const w=320,h=360,e=pair(p),scale=116/e.d;
 const grid=new Float32Array(w*h).fill(NaN);
 const pts=p.map(v=>[(v.x-e.x)*scale+160,(v.y-e.y)*scale+147,-v.z*scale]);
 for(let i=0;i<triangles.length;i+=3){
  const [a,b,c]=[pts[triangles[i]],pts[triangles[i+1]],pts[triangles[i+2]]];
  const den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
  if(Math.abs(den)<1e-6)continue;
  for(let y=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])));y<=Math.min(h-1,Math.max(a[1],b[1],c[1]));y++)
   for(let x=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])));x<=Math.min(w-1,Math.max(a[0],b[0],c[0]));x++){
    const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/den;
    const v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/den;
    if(u<-.001||v<-.001||u+v>1.001)continue;
    const z=a[2]*u+b[2]*v+(1-u-v)*c[2],k=y*w+x;
    if(!Number.isFinite(grid[k])||grid[k]<z)grid[k]=z
   }
 }
 // Diffuse only inside small holes and across the perimeter for feathering.
 for(let pass=0;pass<16;pass++){
  const old=grid.slice();
  for(let k=w+1;k<grid.length-w-1;k++)if(!Number.isFinite(old[k])){
   let total=0,n=0;
   for(const j of [k-1,k+1,k+w,k-w])if(Number.isFinite(old[j])){total+=old[j];n++}
   if(n)grid[k]=total/n
  }
 }
 return (x,y)=>{
  const u=(x-e.x)*scale+160,v=(y-e.y)*scale+147;
  if(u<1||u>=w-1||v<1||v>=h-1)return NaN;
  const k=Math.floor(v)*w+Math.floor(u),s=u%1,t=v%1;
  return mix(mix(grid[k],grid[k+1],s),mix(grid[k+w],grid[k+w+1],s),t)/scale
 }
}
// Validate a left-facing head with a supported nose tip. Ignore detached
// blobs and isolated spikes. All tests use foreground distances, so adding
// margins or changing the resolution cannot change the fitted head depth.
export function profileRows(profile){
 if(!profile?.bits||profile.w*profile.h!==profile.bits.length)return;
 const {get,top,end}=rowsOf(profile,profile.w,profile.h);
 const s=end-top;
 if(s<100)return;
 const main=y=>get(y).reduce((p,r)=>!p||width(r)>width(p)?r:p,null);
 const edge=y=>main(y)?.[0];
 const sample=(y,i=0)=>{
  const a=[];
  for(let j=-2;j<=2;j++){
   const q=main(y+j*s*.0035);
   if(q)a.push(q[i])
  }
  if(a.length>=4)return median(a)
 };
 let x=Infinity,y;
 for(let i=Math.round(top+s*.33);i<top+s*.68;i++){
  const v=sample(i);if(v<x){x=v;y=i}
 }
 if(!(x>1&&Number.isFinite(x))||y<top+s*.35||y>top+s*.66)return;
 const span=y-top,extent=sample(y,1)-x;
 const eye=sample(y-.19*span),lip=sample(y+.16*span);
 if(!(extent>.80*span&&extent<1.82*span&&eye-x>.032*span&&eye-x<.34*span&&
    lip-x>.02*span&&lip-x<.28*span))return;
 for(let j=-7;j<=4;j++){
  const r=main(y+span*j*.048);
  if(!r||r[0]<1||r[1]>=profile.w-1||width(r)<extent*.54||width(r)>extent*1.38)return
 }
 const island=main(top+span*.093);
 const gathered=!!(island&&island[0]>x+extent*.58&&width(island)<extent*.55);
 return {edge,x,y,top,end,get,main,extent,gathered}
}

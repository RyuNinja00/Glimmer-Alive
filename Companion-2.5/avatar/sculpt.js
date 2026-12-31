// Calibrate the moving surface in inter-pupil units. All coordinates below
// are in the rest frame. The portrait is only an albedo source.
import * as T from './three.js';
import {clamp,mix,smooth,faceGrid,pair,profileRows} from './rebuild.js';

export function spline(samples,x){
 let i=0;
 while(i<samples.length-2&&x>samples[i+1][0])i++;
 const [a,u]=samples[i],[b,v]=samples[i+1];
 const t=clamp((x-a)/Math.max(.000001,b-a)),s=1-t;
 const [p,l]=samples[Math.max(i-1,0)],[q,h]=samples[Math.min(i+2,samples.length-1)];
 return u*s*s*(1+2*t)+v*t*t*(3-2*t)+(b-a)*t*s*(s*(v-l)/(b-p)-t*(h-u)/(q-a))
}

// Accept clean silhouettes only. On busy backgrounds keep the measured
// section width, and never sample color beyond the outer facial landmarks.
function silhouette(image,e){
 const c=document.createElement('canvas'),w=c.width=image.width,h=c.height=image.height;
 const cv=c.getContext('2d',{willReadFrequently:true});cv.drawImage(image,0,0);
 const data=cv.getImageData(0,0,w,h).data;c.width=c.height=1;
 const memo=new Map();
 function edge(row,side){
  const y=clamp(row,0,h-1);
  const pixel=x=>(w*y+x)*4,start=pixel(side>0?w-1:0);
  const diff=i=>Math.hypot(data[i]-data[start],data[i+1]-data[start+1],data[i+2]-data[start+2]);
  const x0=Math.floor(e.x);
  let n=0,limit=0;
  for(let x=x0;x>=0&&x<w;x+=side){
   if(diff(pixel(x))>39){n=0;limit=x}
   else if(++n>e.d*.095)break
  }
  const extent=side*(limit-e.x)/e.d;
  return extent>.06&&limit>2&&limit<w-3?extent:0
 }
 return v=>{
  const y=Math.round(e.y+v*e.d);
  if(!memo.has(y)){
   const row=side=>{
    const r=[];
    for(let i=-3;i<=3;i++)r.push(edge(y+Math.round(i*e.d*.009),side));
    return r.sort((a,b)=>a-b)[3]
   };
   memo.set(y,[row(-1),row(1)])
  }
  return memo.get(y)
 }
}

export function sculpt(result,scan,image){
 const {geometry:g,groups,eyes:[cx,cy]}=result,{position:p}=g.attributes;
 const points=scan.points,e=pair(points),f=pair(scan.front);
 const a=scan.a,L=Math.min(a.w,a.h,Math.max(Math.hypot(a.p[11].x-a.p[12].x,a.p[11].y-a.p[12].y)*1.19,a.h*.26));
 const unit=clamp(f.d*L/512*1.72/(a.end-a.top),.050,.073);
 const at=i=>[(points[i].x-e.x)/e.d,(points[i].y-e.y)/e.d];
 const chin=at(152)[1],w=image.width,h=image.height;
 const outline=silhouette(image,e),height=faceGrid(points);
 const g0=groups[0],n=(g0.count-2)/g0.rows;
 const pts=new Float32Array(p.count*3),smile=new Float32Array(p.count*3),speech=new Float32Array(p.count*3),brow=new Float32Array(p.count*3);
 const zEye=p.getZ(Math.round((p.getY(0)-cy)/(p.getY(0)-p.getY(n)))*n)-.007;
 const rowData=[];
 const faceZ=(x,v)=>{
  const r=height(e.x+e.d*x,e.y+e.d*v);
  const fallback=.085-.61*x*x;
  const measured=Number.isFinite(r)?clamp((r+points[468].z)/e.d,-1,.59):fallback;
  const k=smooth(-1.02,-.54,v)*(1-smooth(chin-.18,chin+.002,v))*(1-smooth(.77,1.10,Math.abs(x)));
  return mix(fallback,measured*.89,k)
 };
 // Match the close portrait to the original crown and collar. Avoid letting
 // the ears, bun and jaw inflate the width and depth of the whole cranium.
 for(let i=0;i<g0.rows;i++){
  const k=i*n,v=(cy-p.getY(k))/unit;
  if(v>chin+1.15)break;
  const old=(p.getX(k+102)-p.getX(k+n-102))*.5/unit;
  const [l,r]=outline(v);
  const valid=l>.26&&r>.26&&Math.abs(l-r)<.31&&Math.abs((l+r)*.5-old)<.53;
  const jaw=clamp((at(454)[0]-at(234)[0])*.5,.86,1.3);
  const base=jaw*spline([[-2.45,.16],[-1.65,.85],[-.78,1.08],[0,1.04],[.62,1],[1.22,.93],[chin,.74],[chin+.47,.71],[chin+1.2,.91]],v);
  const weight=valid?smooth(-2.32,-1.73,v)*(1-smooth(chin+.21,chin+.69,v)):0;
  rowData.push({v,k,l,r,weight,old,rx:mix(mix(old,base,.76*smooth(-2.22,-1.36,v)),(l+r)/2,weight)})
 }
 const low=at(61),high=at(291),lip=at(13),mw=(high[0]-low[0])*.5;
 const profile=profileRows(scan.profile),sideUV=new Float32Array(p.count*3);
 const central=at(152)[0];
 const atNose=at(1)[1];
 const crown=rowData[0].v;
 // A small high island at the back of the profile indicates gathered hair.
 const topRun=profile?.get(profile.top+(profile.y-profile.top)*.093)[0];
 const gathered=!!(topRun&&topRun[0]>scan.profile.w*.55&&topRun[1]-topRun[0]<scan.profile.w*.4);
 const neckWidth=clamp(rowData.filter(q=>q.v>chin&&q.v<chin+.36).reduce((min,q)=>Math.min(min,q.rx),1),.58,.86);
 for(let i=0;i<rowData.length;i++){
  const row=rowData[i],{k,v,l,r,weight}=row;
  const arc=1-smooth(chin+.35,chin+1.12,v);
  const temper=.032;
  let rx=0,shift=0;
  for(let j=-8;j<=8;j++){
   const q=rowData[clamp(i+j,0,rowData.length-1)],f=(9-Math.abs(j))/81;
   rx+=q.rx*f;shift+=q.weight*(q.r-q.l)*.37*f
  }
  const collar=smooth(chin+.43,chin+1.08,v);
  const neck=smooth(chin-.49,chin+.14,v);
  const rx0=mix(Math.max(.033,mix(rx,row.rx,temper)),neckWidth+.18*collar,neck*(1-collar));
  shift*=1-neck;

  const oldFront=p.getZ(k),back=p.getZ(k+n/2);
  const baseZ=zEye+unit*spline([[crown,-1.64],[-1.87,-1.23],[-1.50,-.67],[-1,-.23],[-.67,.006],[.6,.035],[1.1,.035],[chin-.21,-.012],[chin-.04,-.16],[chin+.15,-.84],[chin+.46,-1.06],[chin+1.1,-1.10]],v);
  const front=mix(oldFront,baseZ,smooth(crown,crown+.37,v)*arc);
  row.rx=rx0;row.shift=shift;
  for(let j=0;j<n;j++){
   const at=k+j,angle=2*Math.PI*j/n-.47*Math.sin(2*Math.PI*j/n);
   const t=Math.cos(angle),s=Math.sin(angle);
   const pinna=smooth(-.17,.09,v)*(1-smooth(.55,.91,v));
   const u=shift+s*(rx0-.152*pinna*(1-Math.exp(-((t-.025)**2)/.031)));
   let z=mix(back,front,.5+t*.5);
   const ear=smooth(-.15,.04,v)*(1-smooth(.69,.87,v))*smooth(1.012,1.28,Math.abs(u));
   const depth=faceZ(u,v);
   const b=smooth(.12,.81,t)*smooth(-1.07,-.54,v)*(1-smooth(chin-.17,chin+.045,v));
   z=mix(z,zEye+unit*depth,b);
   // Curve the underside of the jaw back to the throat.
   const under=smooth(chin-.31,chin+.16,v+.48*u*u)*(1-smooth(chin+.07,chin+.48,v));
   z=mix(z,zEye-unit*(.91+.61*u*u),under*smooth(.05,.93,t));
   z+=unit*ear*.07*Math.max(0,t);
   const x=mix(p.getX(at),cx+unit*u,arc);
   let y=p.getY(at);
   if(gathered){
    // Tuck the high crown under a separate swept knot behind the scalp.
    y-=unit*.32*(1-smooth(crown,crown+.78,v));
    z-=unit*.38*(1-smooth(crown,crown+.80,v))
   }
   p.setXYZ(at,x,y,mix(p.getZ(at),z,arc));
   // The lateral images retain the sides of the head. The close image
   // resolves pores, eyebrows and freckles at its own sampling rate.
   const mask=weight>0?smooth(.06+.38*pinna,.36+.28*pinna,t):smooth(.18,.60,t)*(1-smooth(.94,1.18,Math.abs(u)));
   const ux=weight>0?clamp(u,-Math.max(.075,l-.055),Math.max(.075,r-.055)):u;
   const throat=smooth(chin+.03,chin+.52,v);
   const adjust=throat*clamp((h-e.y)/e.d-chin-.81,-.32,.32);
   const uvx=(e.x+ux*e.d)/w,uvy=(e.y+(v+adjust)*e.d)/h;
   // Hide cross-section quantization at a high neckline. If the portrait
   // already shows a collar, continue its final row onto the first rings
   // of the torso until the full-length scan regains enough resolution.
   if(v>chin+.59&&t>.04){
    const shirt=g.attributes.color;
    const dy=16*n;
    const lower=Math.min(g0.count-3,at+dy);
    const f=smooth(chin+.59,chin+.71,v)*smooth(.04,.40,t)*(1-smooth(chin+.97,chin+1.14,v));
    const sample=(r)=>mix(r.call(shirt,at),r.call(shirt,lower),f);
    shirt.setXYZ(at,sample(shirt.getX),sample(shirt.getY),sample(shirt.getZ))
   }
   const fade=smooth(.002,.022,Math.min(uvx,uvy,1-uvx,1-uvy))*smooth(crown,crown+.33,v)*(1-smooth(chin+.805,chin+.91,v));
   if(profile){
    const P=scan.profile;
    const scale=(profile.y-profile.top)/clamp(atNose-crown,2.6,3.3);
    const py=profile.y+(v-atNose)*scale;
    const px=profile.x+scale*((zEye-z)/unit+.49+.18*pinna);
    const alpha=smooth(.10,.55,Math.abs(s))*(1-smooth(.27+.14*pinna,.61,t))*
     smooth(.012,.15,py/P.h)*(1-smooth(.664,.834,py/P.h))*smooth(.99,.83,px/P.w);
    const sideX=clamp(px/P.w,.002,.998);
    sideUV.set([sideX,1-py/P.h,alpha],at*3)
   }
   pts.set([uvx,1-uvy,fade*mix(mask,smooth(.19,.56,t),throat)],at*3);
   if(t<=0||v<-.87||v>chin+.39)continue;
   const radial=(a,b,c,d)=>Math.exp(-(((u-a)/c)**2+((v-b)/d)**2));
   const m1=radial(low[0],low[1],.31,.29),m2=radial(high[0],high[1],.31,.29);
   const cheek=radial(Math.sign(u)*.64,.62,.38,.32);
   const q=(u-lip[0])/mw,vy=v-lip[1];
   const lower=smooth(-.018,.030,vy)*smooth(-.10,.33,vy+.13);
   const mobile=Math.exp(-(q**4)*.78-vy*vy*6.2);
   const fall=smooth(.08,.54,t);
   const jaw=radial(central,chin-.31,.74,.61)*smooth(.025,.18,vy);
   smile.set([.054*(m2-m1),.102*(m1+m2)+.040*cheek,.038*cheek-.026*(m1+m2)].map(a=>a*unit*fall),at*3);
   speech.set([-.051*q*mobile,.031*mobile-(.115*lower*mobile+.076*jaw),.036*mobile-.046*jaw].map(a=>a*unit*fall),at*3);
   brow[at*3+1]=unit*fall*.086*radial(Math.sign(u)*.49,-.34,.46,.21)
  }
 }
 // Relax only depth so landmarks stay registered to the source texture.
 for(let pass=0;pass<4;pass++){
  const depth=p.array.slice(0,rowData.length*n*3);
  for(let j=n;j<(rowData.length-1)*n;j++){
   const i=j*3+2;
   p.array[i]=.36*depth[i]+.16*(depth[i+n*3]+depth[i-n*3]+depth[i+3]+depth[i-3])
  }
 }
 p.setXYZ(g0.count-2,cx,p.getY(0),.5*(p.getZ(0)+p.getZ(n/2)));
 g.setAttribute('lateral',new T.BufferAttribute(sideUV,3));
 g.setAttribute('capture',new T.BufferAttribute(pts,3));
 g.morphAttributes.position=[smile,speech,brow].map(a=>new T.BufferAttribute(a,3));
 g.morphTargetsRelative=true;
 // Continuous access to the final deformed rest surface for lashes and
 // strand roots. Interpolate adjacent rings and angle samples.
 const point=(v,f)=>{
  const index=clamp((v-crown)/(rowData[1].v-crown),0,rowData.length-1.0001);
  const i=Math.floor(index);
  const pick=row=>{
   const angle=f(row);
   let theta=angle;
   for(let j=0;j<6;j++)theta-=((theta-.47*Math.sin(theta))-angle)/(1-.47*Math.cos(theta));
   const k=(theta*n/(2*Math.PI)+2*n)%n,first=Math.floor(k);
   return new T.Vector3().fromBufferAttribute(p,row.k+first).lerp(new T.Vector3().fromBufferAttribute(p,row.k+(first+1)%n),k-first)
  };
  return pick(rowData[i]).lerp(pick(rowData[i+1]),index-i)
 };
 const front=(u,v)=>point(v,r=>Math.asin(clamp((u-r.shift)/r.rx,-.9999,.9999)));
 return {gathered,cx,cy,unit,crown,at,e,w,h,point,front,lip,mw,chin,zEye}
}

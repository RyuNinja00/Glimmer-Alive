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

// Register the profile in pupil-distance units. The crop height can include
// tied hair above the skull, so fit the nose, chin and scalp independently.
// Reject a noisy contour instead of bending entire rings around stray pixels.
function register(profile,chin,nose,crown,gathered){
 // Fall back to a bounded dome and frontal landmark relief without a
 // reliable close profile. This path never projects the rejected image.
 const {top=0,x=0,y=1,main}=profile||{},span=y-top;
 const edge=(row,k)=>{
  const a=[];
  for(let i=-2;i<=2;i++){
   const r=main?.(row+i);
   if(r)a.push(r[k])
  }
  return a.sort((a,b)=>a-b)[Math.floor(a.length/2)]
 };
 let bottom;
 for(let j=y+Math.round(.30*span);profile&&j<Math.min(y+.6*span,profile.end);j++){
  if(edge(j,0)-x>span*.36){bottom=j;break}
 }
 const scale=clamp(bottom?(bottom-y)/(chin-nose):span*.38,span*.34,span*.43);

 let scalp=top;
 if(gathered){
  while(scalp<top+.34*span&&edge(scalp,0)>x+profile.extent*.50)scalp++;
  scalp=clamp(scalp-3,top+.07*span,top+.23*span)
 }
 const apex=clamp(crown+(gathered?.30:0),-2.32,-1.62);
 const upper=(y-scalp)/(nose-apex);
 const row=v=>y+(v-nose)*(v<nose?upper:scale);
 const zTip=.52;
 // A foreshortened chin in the front portrait must not stretch the
 // profile horizontally. Weight the longer crown-to-nose baseline higher.
 const horizontal=mix(.405*span,scale,.26);
 const column=z=>x+(zTip-z)*horizontal;
 // Below the tip, transition from the mouth to the neck with a smooth
 // under-chin arc. The single-valued silhouette jumps here.
 function at(v){
  const py=row(v),l=edge(py,0),r=edge(py,1);
  const cap=Math.sqrt(clamp(1-(Math.min(0,v+.30)/(apex+.30))**2));
  const dome=-1.46+1.66*cap;
  const lip=mix(nose,chin,.46);
  const jaw=spline([[nose,.52],[mix(nose,lip,.61),.29],[lip,.32],[mix(lip,chin,.40),.18],[chin-.12,.153],
   [chin-.036,-.018],[chin+.044,-.50],[chin+.14,-.76],[chin+.65,-.97],[chin+1,-.94]],v);
  const expected=mix(dome,jaw,smooth(-.28,nose,v));
  const nape=spline([[-.25,-3.12],[.28,-3.03],[chin*.48,-2.87],[chin*.72,-2.59],
   [chin*.87,-2.32],[chin,-2.26],[chin+.54,-2.35],[chin+1,-2.58]],v);
  const rear=mix(-1.46-1.68*cap,nape,smooth(-.64,.15,v));
  const follow=(limit,q,weight)=>Number.isFinite(q)?limit+weight*clamp(zTip-(q-x)/horizontal-limit,-.26,.26):limit;
  const front=follow(expected,l,smooth(apex+.04,apex+.4,v)*(1-smooth(chin-.23,chin-.055,v)+smooth(chin+.06,chin+.20,v)));
  const back=follow(rear,r,smooth(gathered?-.86:apex+.24,-.34,v)*.74);
  return {front,back,py,cap,right:r}
 }
 return {at,column,apex}
}

export function sculpt(result,scan,image){
 const {geometry:g,groups,eyes:[cx,cy]}=result,{position:p}=g.attributes;
 const points=scan.points,e=pair(points),f=pair(scan.front);
 const a=scan.a,L=Math.min(a.w,a.h,Math.max(Math.hypot(a.p[11].x-a.p[12].x,a.p[11].y-a.p[12].y)*1.19,a.h*.26));
 const unit=clamp(f.d*L/512*1.72/(a.end-a.top),.050,.073);
 const at=i=>[(points[i].x-e.x)/e.d,(points[i].y-e.y)/e.d];
 const chin=at(152)[1],w=image.width,h=image.height;
 if(!(chin>1.22&&chin<2.55&&at(1)[1]>.22&&at(1)[1]<chin-.59))
  throw Error('Use a level front portrait with the chin visible.');
 const outline=silhouette(image,e),height=faceGrid(points);
 const g0=groups[0],n=(g0.count-2)/g0.rows;
 const pts=new Float32Array(p.count*3),smile=new Float32Array(p.count*3),speech=new Float32Array(p.count*3),brow=new Float32Array(p.count*3);
 // Estimate the subject's scale independently on every reconstruction.
 // Limit depth using cheek span as well as eye spacing. The hair boundary
 // and the crop width must never act as the ruler for the entire skull.
 const cheekSpan=unit*(at(454)[0]-at(234)[0]);
 const depthUnit=clamp(unit,clamp(cheekSpan*.39,.049,.054),clamp(cheekSpan*.47,.055,.061));
 const eyeRing=clamp(Math.round((p.getY(0)-cy)/(p.getY(0)-p.getY(n))),0,g0.rows-1);
 let zEye=p.getZ(eyeRing*n)-.007;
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
 if(rowData.length<3||rowData[0].v>-.98)throw Error('Use a front view showing the crown, chin and feet.');
 const crown=rowData[0].v;
 const gathered=!!profile?.gathered;
 // Use the high point on the bridge for registration when the detected
 // landmark at the end of the nose sits below the most anterior point.
 const tip=clamp(at(4)[1],atNose-.105,atNose);
 const fit=register(profile,chin,tip,crown,gathered);
 // Anchor to the side view in shoulder space. Bound the nose offset so
 // stray mask pixels cannot move the face away from the neck.
 const b=scan.b,side=b.depth(b.p[0].y);
 if(side){
  const anchor=(b.hip.x-b.p[0].x)*b.dir;
  const protrusion=(b.p[0].x-side[b.dir===1?0:1])*b.dir;
  const world=(anchor+clamp(protrusion,-.007*b.L,.027*b.L))*a.L/b.L*1.72/(a.end-a.top);
  zEye=world-.52*depthUnit
 }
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
  let rx0=mix(Math.max(.033,mix(rx,row.rx,temper)),neckWidth+.18*collar,neck*(1-collar));
  shift*=1-neck;

  const level=v+(fit.apex-crown)*(1-smooth(crown,crown+Math.max(.89,1.68*(fit.apex-crown)),v));
  const section=fit.at(level);
  rx0=mix(rx0,Math.max(.035,section.cap*1.32),1-smooth(fit.apex+.12,-.93,level));
  const mid=faceZ(0,v);
  const cranium=spline([[-.91,.05],[-.4,.18],[.02,.04],[.54,.07],[chin*.59,.04],[chin-.23,-.08],[chin-.04,-.32],[chin+.14,-.80]],v);
  const facial=smooth(-1.01,-.53,v)*(1-smooth(chin-.28,chin+.14,v));
  row.rx=rx0;row.shift=shift;
  for(let j=0;j<n;j++){
   const at=k+j,angle=2*Math.PI*j/n-.47*Math.sin(2*Math.PI*j/n);
   const t=Math.cos(angle),s=Math.sin(angle);
   const pinna=smooth(-.17,.09,v)*(1-smooth(.55,.91,v));
   const u=shift+s*(rx0-.152*pinna*(1-Math.exp(-((t-.025)**2)/.031)));
   const x=mix(p.getX(at),cx+unit*u,arc);
   const y=cy-unit*level,depth=faceZ(u,v);
   const {front,back}=section;
   const shell=mix(back,mix(front,cranium,facial),.5+.5*t);
   // The nose only changes the medial strip. Carrying its silhouette
   // around the whole section would form a ridge across both cheeks.
   const radius=.73-.48*smooth(-.15,.31,v)*(1-smooth(.76,1.08,v));
   const socket=smooth(.48,.80,Math.abs(u))*Math.exp(-((level/.312)**2));
   const relief=depth+(front-mid)*Math.exp(-((u/radius)**2))-.078*socket;
   const support=smooth(.32,.76,t)*(1-smooth(.82,1.11,Math.abs(u)))*
    smooth(-1.13,-.57,level)*(1-smooth(chin-.28,chin+.02,level+.36*u*u));
   const turn=smooth(chin-.48,chin-.18,level)*(1-smooth(chin+.04,chin+.21,level));
   const shape=mix(mix(shell,relief,support),front-1.18*(1-t),turn*smooth(.26,.94,t));
   const z=zEye+depthUnit*clamp(shape,-3.23,.56);
   p.setXYZ(at,x,y,mix(p.getZ(at),z,arc));
   // The lateral images retain the sides of the head. The close image
   // resolves pores, eyebrows and freckles at its own sampling rate.
   let mask=weight>0?smooth(.06+.38*pinna,.36+.28*pinna,t):smooth(.18,.60,t)*(1-smooth(.94,1.18,Math.abs(u)));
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
   const fade=smooth(.008,.029,Math.min(uvx,uvy,1-uvx,1-uvy))*smooth(crown,crown+.33,v)*(1-smooth(chin+.805,chin+.91,v));
   if(profile){
    // Pull the under-jaw footprint inward where a single profile row
    // contains two separate spans of foreground divided by background.
    const fold=smooth(chin-.22,chin-.03,v)*(1-smooth(chin+.04,chin+.28,v));
    const py=section.py+(profile.end-profile.top)*(throat*(.045*t-.090*Math.min(0,t))-.042*fold*smooth(.06,.70,t));
    const column=fit.column((z-zEye)/depthUnit);
    const limit=section.right;
    const inset=profile.extent*(.049+.096*(1-smooth(fit.apex,fit.apex+.54,level)));
    // Keep the nape, crown and seam behind the knot on foreground pixels.
    const margin=Number.isFinite(limit)?Math.max(0,column-limit+inset):0;
    const px=column-(margin+.73*inset)*smooth(.24,.98,-t);
    const cover=(1-smooth(chin+.85,chin+1.105,v))*smooth(.014,.11,py/scan.profile.h)*smooth(.992,.954,py/scan.profile.h)*
     smooth(1,.967,px/scan.profile.w)*smooth(1.01,.89,Math.abs(t));
    const temple=smooth(.37,.85,Math.abs(s));
    const lateral=cover*smooth(.10,.46,Math.abs(s))*(1-smooth(.49,.87,-t));
    sideUV.set([clamp(px/scan.profile.w,.002,.998),clamp(1-py/scan.profile.h),lateral],at*3);
    const jaw=smooth(chin-.73,chin-.21,v);
    mask*=1-temple*smooth(.84-.48*jaw,1.15-.34*jaw,Math.abs(u));
   }
   pts.set([uvx,1-uvy,fade*mix(mask,profile?smooth(.33,.74,t):smooth(.19,.56,t),throat)],at*3);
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
 const knot=gathered?{
  center:new T.Vector3(cx+.018*unit,cy-unit*(fit.apex+.24),zEye-depthUnit*2.73),
  radius:new T.Vector3(.735,.586,.645).multiplyScalar(unit)
 }:null;
 const front=(u,v)=>point(v,r=>Math.asin(clamp((u-r.shift)/r.rx,-.9999,.9999)));
 return {knot,gathered,cx,cy,unit,crown,at,e,w,h,point,front,lip,mw,chin,zEye}
}

// Standing photographs may contain body roll, overlapping legs, high
// heels, bent arms or a flared skirt. Work in each camera independently
// and transfer accepted *ratios* into a new upright rig. These are weak
// perspective estimates for a clothed avatar, not physical measurements.
import {axis,clamp,mix,smooth,width,pair} from './rebuild.js';
import {bands} from './proportions.js';

const {abs,hypot,min,max,round}=Math;
function median(a){
 const v=a.filter(Number.isFinite).sort((x,y)=>x-y),i=v.length>>1;
 return v.length?(v[i]+v[(v.length-1)>>1])*.5:undefined
}
const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2});
const length=(a,b)=>hypot(a.x-b.x,a.y-b.y);
const span=(a,b)=>hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function projection(body){
 if(!body?.pose?.[28]||!body.mask?.bits)return;
 const v=axis(body);
 if(!v)return;
 const {p,L,s,hip,knee,ankle,w,h}=v,world=body.world;
 const seen=i=>p[i].v>.45&&p[i].x>0&&p[i].x<w&&p[i].y>0&&p[i].y<h;
 if(!(L>.39*h&&s.y>.05*h&&ankle.y<h*.984&&hip.y-s.y>.27*L&&hip.y-s.y<.49*L&&
      knee.y-hip.y>.205*L&&ankle.y-knee.y>.18*L&&[11,23,25,27].every(i=>seen(i)||seen(i+1))))return;
 const worldOK=world?.length>=29&&world.every(p=>Number.isFinite(p.x+p.y+p.z));
 const pose=worldOK?world:p;
 const average=i=>mid(pose[i],pose[i+1]);
 const joints=[11,23,25,27].map(average);
 const units=[1,2,3].map(i=>span(joints[i-1],joints[i])).reduce((a,b)=>a+b);
 const turn=(i)=>length(pose[i],pose[i+1])/max(1e-6,span(pose[i],pose[i+1]));
 const chest=turn(11),pelvis=turn(23);
 // Bone chains count the visible bend. Use z as a bounded correction
 // of each 2-D segment to avoid letting a depth error set limb length.
 function bone(i,j){
  const visible=length(p[i],p[j]),len=span(pose[i],pose[j]);
  const correction=worldOK?len/max(length(pose[i],pose[j]),.5*len):1;
  return visible*clamp(correction,1,1.13)
 }
 const both=i=>.5*(bone(i,i+2)+bone(i+1,i+3));
 const segments=[length(s,hip),both(23),both(25)];
 const total=segments.reduce((a,b)=>a+b);
 const ratios=segments.map((l,i)=>mix(l/total,span(joints[i],joints[i+1])/units,worldOK?.36:0));
 const across=i=>mix(length(p[i],p[i+1])/total/max(.6,turn(i)),span(pose[i],pose[i+1])/units,worldOK?.56:.08);
 return {...v,seen,ratios,across,total,chest,pelvis,bone}
}
// Signed segment runs perpendicular to the shoulder to hip axis. This
// prevents a leaning torso from becoming wider in horizontal slices.
function torso(v,t){
 const {s,hip,total,p}=v,dy=hip.y-s.y,dx=hip.x-s.x,r=hypot(dx,dy);
 const c=dy/r,h=dx/r,x=mix(s.x,hip.x,t),y=mix(s.y,hip.y,t);
 const inside=d=>{
  const a=x+d*c,b=y-d*h;
  return a>0&&a<v.w&&b>=0&&b<v.h&&v.get(b).some(q=>a>=q[0]&&a<q[1])
 };
 if(!inside(0))return;
 const arms=[];
 for(const i of [11,12,13,14]){
  if(!v.seen(i)&&!v.seen(i+2))continue;
  const local=j=>[(p[j].x-x)*c-(p[j].y-y)*h,(p[j].x-x)*h+(p[j].y-y)*c];
  const [a,b]=local(i),[u,w]=local(i+2);
  const k=clamp(-b/(w-b||1e-5));
  if(abs(mix(b,w,k))<.034*total)arms.push(mix(a,u,k)/total)
 }
 const sides=[-1,1].map(sign=>{
  let d=0;
  while(d<.28*total&&inside(sign*d))d++;
  let edge=d/total;
  // Only trim an arm if its centre actually meets the outer contour.
  // A forearm crossing in front of the body is not a second waist.
  for(const a of arms){
   if(sign*a<.091||abs(sign*a-edge)>.076)continue;
   edge=min(edge,max(.086,sign*a-mix(.034,.023,clamp(t))))
  }
  return edge
 });
 if(max(...sides)>.255||min(...sides)<.037)return;
 return sides[0]+sides[1]
}

// Locate the valley between the rib cage and hip. A wide, flat
// interval carries less information than taper on both sides.
function waistPoint(v){
 const q=[];
 for(let i=0;i<=24;i++){
  const t=.28+.02*i,span=torso(v,t);
  if(span>.119&&span<.302)q.push({t,span})
 }
 if(q.length<13)return;
 const minSpan=min(...q.map(p=>p.span));
 const valley=q.filter(p=>p.span<=minSpan+.006);
 const t=median(valley.map(p=>p.t));
 if(!(t>.34&&t<.68))return;
 const flank=side=>median(q.filter(p=>side*(p.t-t)>.100).map(p=>p.span));
 const contrast=min(flank(1),flank(-1))-minSpan;
 if(!(contrast>.004))return;
 return {t,w:smooth(.004,.021,contrast)*(1-.65*smooth(5,12,valley.length))}
}
function leg(v,t,nominal){
 const f=v.ratios[1]/(v.ratios[1]+v.ratios[2]);
 const i=t<f?23:25,u=clamp(i===23?t/f:(t-f)/(1-f));
 const centre=j=>mix(v.p[j].x,v.p[j+2].x,u),a=centre(i),b=centre(i+1);
 const y=i===23?mix(v.hip.y,v.knee.y,u):mix(v.knee.y,v.ankle.y,u);
 const runs=v.get(y).filter(r=>r[0]>0&&r[1]<v.w&&width(r)>.028*v.total);
 const find=x=>runs.find(r=>r[0]-.007*v.total<=x&&x<=r[1]+.007*v.total);
 const l=find(a),r=find(b);
 if(!l||!r)return;
 if(l!==r)return {span:(width(l)+width(r))/(2*v.total),weight:.95};
 // With overlapping limbs, the union is one diameter plus projected
 // separation. Blend the joint estimate with a tangent-pair prior.
 // A skirt obscuring the upper thighs gets no direct size constraint.
 const union=width(l)/v.total;
 if(union>nominal*2.34)return;
 const separation=clamp(abs(b-a)/v.total,0,union*.58);
 const near=smooth(.4,.84,v.pelvis);
 const gap=mix(clamp(separation,0,union*.49),union*mix(.46,.5,smooth(.16,.40,t)),near);
 const diameter=union-gap;
 // The side view may contain two nearly touching legs. Treat a
 // merged diameter well beyond a single leg as occluded.
 const excess=smooth(1.12,1.36,diameter/nominal);
 const weight=mix(.46,.72,near)*(1-.94*excess);
 return {span:diameter,weight,merged:true}
}

function sample(v,i,waist){
 const ref=bands[i],legBand=i>12;
 const knee=v.ratios[1]/(v.ratios[1]+v.ratios[2]);
 const t=legBand?(ref[0]>498?knee*(896-ref[0])/398:knee+(1-knee)*(498-ref[0])/362):
  i<=6?waist*i/6:waist+(1-waist)*(i-6)/6;
 const turn=legBand?v.pelvis:mix(v.chest,v.pelvis,t);
 const k=turn*turn,prior=Math.sqrt(k*ref[1]**2+(1-k)*ref[2]**2)/1226;
 const hits=[],weights=[];
 let overlaps=0;
 for(let n=-3;n<=3;n++){
  const f=t+.006*n;
  const q=legBand?leg(v,f,prior):{span:torso(v,f),weight:.78};
  if(!(q?.span>prior*.60&&q.span<prior*1.48))continue;
  hits.push(q.span);weights.push(q.weight);overlaps+=+!!q.merged
 }
 if(hits.length<3)return;
 const value=median(hits),mad=median(hits.map(h=>abs(h-value)));
 let w=median(weights)*(1-.77*smooth(.002,.02,mad));
 if(!legBand&&i<3)w*=.52;
 if(i>=10&&i<=14)w*=.55;
 // A merged sleeve, a flare or a raised hand must not dominate depth.
 w*=1-.91*smooth(1.13,1.37,value/prior);
 return {value,k,w,overlap:overlaps*2>=hits.length}
}

// For an ellipse in weak perspective, projected diameter squared is
// linear in squared transverse and sagittal radii. Solve for the two
// independent relative changes together with a soft anatomical prior.
function section(observations,w,d,pw,pd){
 let a=.22,b=0,c=.24,x=a*pw*pw,y=c*pd*pd;
 for(const r of observations){
  if(!r)continue;
  const size=r.k*w*w+(1-r.k)*d*d;
  const u=r.k*w*w/size,v=1-u,f=r.w;
  const z=r.value*r.value/size;
  a+=f*u*u;b+=f*u*v;c+=f*v*v;x+=f*u*z;y+=f*v*z
 }
 const det=a*c-b*b;
 return [Math.sqrt(clamp((x*c-y*b)/det,.67,1.49)),Math.sqrt(clamp((y*a-x*b)/det,.67,1.49))]
}

// Keep the generated rig separate from the raw scan. In particular,
// never use the posed frame as a substitute for an exportable surface.
export function posedFit(rows,{top='auto',bottom='auto'}={}){
 const item=key=>rows.find(r=>r.slot===key&&!r.warning);
 const a=projection(item('front')?.body),b=projection(item('side')?.body);
 const front=item('front')?.landmarks,points=item('portrait')?.landmarks;
 if(!a||!b||!front?.[477]||!points?.[477]||a.chest<.64||a.pelvis<.61||
    b.chest>.77||b.pelvis>.78||max(a.chest-b.chest,a.pelvis-b.pelvis)<.24)return;
 const other=item('profile')?.landmarks;
 const alternate=other?.[477]&&abs(pair(other).angle)<.58?other:null;
 // Scale conventions match the template. Compute the three lengths
 // independently of stance, footwear, floor and hair mask.
 const ratio=i=>(a.ratios[i]+b.ratios[i])/2;
 const legRatio=ratio(1)+ratio(2);
 if(!(legRatio>.50&&legRatio<.72&&ratio(2)>.205&&ratio(1)>.226))return;
 const face=pair(front);
 const side=max(hypot(a.p[11].x-a.p[12].x,a.p[11].y-a.p[12].y)*1.19,a.h*.26);
 const crop=min(a.w,a.h,side);
 const eyes=face.d*crop/512;
 if(!(eyes>.024*a.total&&eyes<.088*a.total))return;
 const eyeSpan=clamp(mix(60,eyes*1226/a.total,.67),53,65);
 const faceCentre={x:clamp(a.p[0].x-crop/2,0,a.w-crop)+face.x*crop/512,
  y:clamp(a.p[0].y-crop*.55,0,a.h-crop)+face.y*crop/512};
 const head=clamp(length(faceCentre,a.s)/a.total, .146,.224);
 const eye=mix(1719-122*eyeSpan/60,1591,.65),shoulder=clamp(eye-mix(232,head*1226,.20),1327,1393);
 const ankle=133,L=shoulder-ankle;
 const hip=ankle+L*mix(760/1226,legRatio,.87);
 const knee=ankle+(hip-ankle)*mix(362/760,ratio(2)/legRatio,.83);
 const collar=eye-154*clamp((eyeSpan*.64+60*.36)/62,.849,.971);
 const shoulders=clamp(mix(300,L*a.across(11),.77),248,354);
 const pelvis=clamp(mix(190,L*a.across(23),.75),158,223);
 const shoulderScale=shoulders/300,pelvisScale=pelvis/190;
 const valleys=[waistPoint(a),waistPoint(b)];
 let t=.49*.42,totalWeight=.42;
 for(const [j,q] of valleys.entries())if(q){
  const weight=q.w*(j?.42:1);
  t+=weight*q.t;totalWeight+=weight
 }
 const waistAt=clamp(t/totalWeight,.385,.615);
 const waist=mix(shoulder,hip,waistAt);
 const samples=bands.map((_,i)=>[sample(a,i,waistAt),sample(b,i,waistAt)]);
 const ratios=samples.map((obs,i)=>{
  const [,w,d]=bands[i];
  const leg=i>12,waist=mix(shoulderScale,pelvisScale,smooth(1,11,i));
  const frame=leg?mix(pelvisScale,1,smooth(14,23,i)):waist;
  const mode=i>=10?bottom:top;
  const allowance=mode==='loose'?.135:mode==='regular'?.065:mode==='fitted'?.009:mode==='outline'?0:.024;
  const estimate=obs.map(r=>r&&({...r,value:r.value/(1+allowance)}));
  return section(estimate,w/L,d/L,mix(1,frame,.59),mix(1,frame,.33))
 });
 const merged=samples.slice(13).filter(o=>o[0]?.overlap).length;
 const measured=samples.flat().filter(r=>r?.w>.17).length;
 if(measured<15||samples.slice(14,26).filter(o=>o[0]||o[1]).length<5)return;
 // Independent hip and thigh estimates meet under a flared hem. Use
 // the measured taper below it to regularize the unobserved upper leg.
 const thigh=median(ratios.slice(16,20).map(q=>q[0]));
 const calf=median(ratios.slice(20,24).map(q=>q[0]));
 const seat=(pelvis+197*thigh)/375;
 for(let i=10;i<=15;i++){
  const w=smooth(9,12,i)*smooth(16,13,i);
  ratios[i][0]=mix(ratios[i][0],i<13?seat:thigh,w*.73);
  ratios[i][1]=mix(ratios[i][1],mix(1,thigh,.67),w*.58)
 }
 const lengths=[0,1].map(i=>{
  const samples=[];
  for(const v of [a,b])for(const arm of [11,12]){
   const j=arm+2*i;
   if(!v.seen(j)||!v.seen(j+2))continue;
   const l=v.bone(j,j+2)/v.total;
   if(l>.138&&l<.272)samples.push(l)
  }
  return clamp(mix(1,(median(samples)||.21)*L/(i?235:254),.57),.91,1.09)
 });
 // Use the visible widths to regularize the hidden depth of
 // overlapping limbs. Interpolate between neighbouring mask sections.
 for(let i=0;i<ratios.length;i++){
  if(i>12&&(!samples[i][1]||samples[i][1].w<.12))
   ratios[i][1]=mix(ratios[i][1],ratios[i][0],.7);
  if(i>12)ratios[i][0]=mix(ratios[i][0],i<20?thigh:calf,.43);
  if(i<12&&i>0){
   const t=samples[i][1];
   ratios[i][1]=mix(1,ratios[i][1],t?t.w*(i>7?.52:.98):.25)
  }
 }
 // Treat a weak side view as an interval, especially at the ankle
 // where a shoe can merge with an overlapping shin.
 for(let i=23;i<=26;i++)for(let d=0;d<2;d++)
  ratios[i][d]=mix(ratios[i][d],mix(1,calf,.34),smooth(22,26,i)*.88);
 const inner=ratios.flatMap(([x,z],i)=>[bands[i][1]*x/L,bands[i][2]*z/L]);
 const confidence=samples.flatMap(obs=>obs.map(r=>r?.w||0));
 const stance=clamp(215+(pelvis-190)*.82+63*(calf-1),193,248);
 const angled={eye,eyeSpan,collar,shoulder,hip,knee,ankle,shoulders,pelvis,waist,stance,thigh,calf,lengths,
  neckWidth:47*mix(1,shoulderScale,.43),neckDepth:43*mix(1,shoulderScale,.29),measured,merged};
 // Represent just the neutral joint frame. It contains no image, mask,
 // face texture or substitute observations from the studio example.
 const p=Array.from({length:29},()=>({x:0,y:0,v:1}));
 for(const dir of [-1,1]){
  const i=dir>0?11:12;
  p[i]={x:dir*shoulders/2,y:1720-shoulder,v:1};
  p[i+2]={x:p[i].x,y:p[i].y+lengths[0]*240,v:1};
  p[i+4]={x:p[i].x,y:p[i+2].y+lengths[1]*228,v:1};
  p[i+12]={x:dir*pelvis/2,y:1720-hip,v:1};
  p[i+14]={x:dir*pelvis/2,y:1720-knee,v:1};
  p[i+16]={x:dir*stance/2,y:1720-ankle,v:1}
 }
 const frame={w:1720,h:1720,top:0,end:1720,L,p,s:{x:-10,y:1720-shoulder},hip:{x:0,y:1720-hip},
  knee:{x:0,y:1720-knee},ankle:{x:0,y:1720-ankle},limb:()=>null};
 return {a:frame,b,angled,points,front,alternate,tailored:{inner,confidence,eligible:true}}
}

// Keep only a face crop for the angled renderer and optional full fit.
// Work in original pixel coordinates (no resampling). Translate all
// landmarks by the same integer offset, including the two iris sets.
export function portraitCrops(scan,images){
 function crop(source,points){
  const eye=pair(points),r=Math.max(eye.d,.40*length(points[234],points[454]));
  const x=max(0,Math.floor(eye.x-2.34*r)),y=max(0,Math.floor(eye.y-2.82*r));
  const w=min(source.width-x,Math.ceil(4.68*r));
  const bottom=min(source.height,Math.ceil(points[152].y+.45*r));
  if(!(w>=128&&bottom-y>=128&&r>=28&&r<Math.min(source.width,source.height)*.53))
   throw Error('Use a closer view with the full face visible.');
  const image=document.createElement('canvas');
  image.width=w;image.height=bottom-y;
  image.getContext('2d',{willReadFrequently:true}).drawImage(source,-x,-y);
  return {image,points:points.map(p=>({...p,x:p.x-x,y:p.y-y}))}
 }
 const portrait=crop(images.portrait,scan.points);
 const profile=scan.alternate&&images.profile?crop(images.profile,scan.alternate):null;
 const views={portrait:portrait.image};
 if(profile)views.profile=profile.image;
 return {scan:{...scan,points:portrait.points,alternate:profile?.points},images:views}
}

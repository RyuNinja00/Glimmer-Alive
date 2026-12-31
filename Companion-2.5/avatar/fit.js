import {lengths} from './rebuild.js';
// Unitless adjustments in hundredths of the range of each Selene control.
// Store only shape controls and bounded relative offsets.
export const bodyFields={
 shoulders:'Shoulder width',waist:'Waist width',hips:'Hip width',bust:'Chest depth',
 waistDepth:'Waist depth',hipDepth:'Hip depth',torso:'Torso length',legs:'Leg length',
 arms:'Arm length',thighs:'Thigh fullness',calves:'Calf fullness'
};
export const faceFields={
 headShape:'Face width',faceLength:'Face length',jaw:'Jaw width',cheeks:'Cheek fullness',
 eyeSize:'Eye size',eyeSpacing:'Eye spacing',brows:'Brow height',nose:'Nose size',lips:'Lip fullness',chin:'Chin length'
};
const keys=Object.keys({...bodyFields,...faceFields});
export const dense=k=>Object.hasOwn(lengths,k);
export const fixed=(k,locked)=>dense(k)?Object.keys(k==='relief'?faceFields:bodyFields).some(v=>locked(owner(v))):locked(owner(k));
export const owner=k=>k==='hipDepth'?'hips':k==='waistDepth'?'waist':k;
export function cleanFit(o){
 const fit={};
 if(o&&typeof o==='object'&&!Array.isArray(o))for(const k of keys){
  if(Object.hasOwn(o,k)&&Number.isInteger(o[k])&&Math.abs(o[k])<=100)fit[k]=o[k]
 }
 for(const [k,n] of Object.entries(lengths)){
  const a=o?.[k];
  if(Array.isArray(a)&&a.length===n&&a.every(v=>Number.isInteger(v)&&Math.abs(v)<=100))fit[k]=a.slice()
 }
 return fit
}
export function readFit(text){
 if(typeof text!=='string'||text.length>4096)throw Error('Choose a Selene fit file.');
 const data=JSON.parse(text),fit=cleanFit(data?.values);
 if(data?.schema!=='selene-fit-1'||!keys.some(k=>Object.hasOwn(fit,k))||
    Object.keys(fit).length!==Object.keys(data.values).length)throw Error('Invalid fit file.');
 return fit
}
export function mergeFit(look,values,locked=()=>false){
 const next={...look},fit=cleanFit(look.photoFit);
 for(const [k,v] of Object.entries(cleanFit(values))){
  if(fixed(k,locked))continue;
  fit[k]=v;
  if(!dense(k)&&k===owner(k))next[k]='original'
 }
 if(Object.keys(fit).length)next.photoFit=fit;
 return next
}
export const fitKey=fit=>fit?[...keys,'relief','sections'].map(k=>fit[k]??'').join(','):'';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const quantile=(list,q=.5)=>{
 const valid=list.filter(Number.isFinite).sort((a,b)=>a-b);
 return valid[Math.round((valid.length-1)*q)]
};
function adjust(out,key,ratio,center,range,gain=1){
 if(Number.isFinite(ratio)&&ratio>0){
  const v=(ratio-center)/range;
  out[key]=Math.round(100*gain*clamp(v,-1,1))
 }
}

// Geometry only. Neutral reference ratios use the adult starter as a guide.
// Reject large yaw, compensate for roll with distances, and ignore open lips.
export function measureFace(p,cropped=false){
 if(!p?.[477])throw Error('Try a clear front portrait.');
 const d=(a,b)=>distance(p[a],p[b]);
 const w=d(234,454),h=d(10,152),between=d(468,473);
 if(!(w>=76&&h/w>.78&&h/w<1.76&&between/w>.29&&between/w<.63)||
   Math.abs(d(1,234)-d(1,454))>.23*w||Math.abs(p[468].y-p[473].y)>.25*between)
  throw Error('Look straight ahead in a closer portrait.');
 const result={},gain=cropped?.66:1;
 const set=(key,v,base,range)=>adjust(result,key,v,base,range,gain);
 const base=cropped?1.11:1.17;
 set('faceLength',h/w,base,.20);
 set('headShape',w/h,1/base,.16);
 set('jaw',d(136,365)/w,.675,.11);
 set('cheeks',w/d(103,332),cropped?1.46:1.40,.28);
 set('eyeSize',(d(33,133)+d(263,362))/(2*w),cropped?.196:.217,.06);
 set('eyeSpacing',between/w,cropped?.445:.47,.075);
 set('brows',(d(105,159)+d(334,386))/(2*w),.175,.064);
 set('nose',(d(98,327)+d(5,168))/(2*w),cropped?.195:.22,.065);
 if(d(13,14)<.045*w){
  set('lips',(d(0,13)+d(14,17))/w,.135,.066);
  set('chin',d(17,152)/h,.195,.067)
 }
 return result
}

// Slice the foreground component containing a skeletal anchor. Do not include
// disjoint arms or span the gap between the legs. Reject edge-clipped runs.
function section(b,cx,y){
 const mask=b.mask,{w,h,bits}=mask;
 const col=Math.round(cx*w/b.w),row=Math.round(y*h/b.h);
 if(col<1||col>=w-1||row<0||row>=h)return;
 const base=row*w;
 if(!bits[base+col])return;
 let a=col,z=col;
 while(a>0&&bits[base+a-1])a--;
 while(z<w-1&&bits[base+z+1])z++;
 if(a===0||z===w-1)return;
 return {left:a*b.w/w,right:(z+1)*b.w/w,width:(z-a+1)*b.w/w}
}
function bodyView(b,side){
 const {pose:p,w,h}=b;
 if(!p?.[28]||!b.mask?.bits||!(w>0&&h>0))throw Error('No visible figure.');
 const s=mid(p[11],p[12]),hip=mid(p[23],p[24]),ankle=mid(p[27],p[28]);
 const L=ankle.y-s.y,trunk=hip.y-s.y,span=Math.abs(p[11].x-p[12].x)/L;
 const visible=i=>p[i].v>.48&&p[i].x>0&&p[i].x<w&&p[i].y>0&&p[i].y<h;
 if(!(L>h*.38&&trunk/L>.25&&trunk/L<.51&&s.y>.09*h&&ankle.y<h*.988)||
  ![11,23,25,27].every(i=>side?visible(i)||visible(i+1):visible(i)&&visible(i+1))||
  Math.abs(hip.x-s.x)>.15*L||Math.abs(p[11].y-p[12].y)>.095*L)
  throw Error('Stand upright with shoulders and ankles visible.');
 if(side?span>.138:span<.165)throw Error(side?'Turn fully sideways.':'Use a straight front or back view.');
 const out={};
 function width(from,to,q=.5){
  const runs=[];
  for(let i=0;i<15;i++){
   const t=from+(to-from)*i/14,y=s.y+t*trunk,x=s.x+(hip.x-s.x)*t;
   const run=section(b,x,y);
   if(!run)continue;
   let value=run.width/L;
   if(!side&&t>.35){
    // Estimate the nearer clear contour when one arm joins the torso.
    const small=2*Math.min(x-run.left,run.right-x)/L;
    if(small<.86*value&&small>.13)value=small
   }
   runs.push(value)
  }
  return runs.length>=5?quantile(runs,q):undefined
 }
 if(side){
  // Midpoints from a neutral side render in the fitted outfit, normalized
  // by the shoulder-to-ankle distance. Flared dresses bias all three.
  const chest=width(.20,.35,.76),waist=width(.57,.76,.3),seat=width(.97,1.13,.6);
  if(chest>.122&&chest<.37)adjust(out,'bust',chest,.20,.068);
  if(waist>.095&&waist<.33)adjust(out,'waistDepth',waist,.155,.059);
  if(seat>.13&&seat<.37)adjust(out,'hipDepth',seat,.21,.063);
  if(!Object.keys(out).length)throw Error('Side outline unclear. Try a plain background.');
  return out
 }
 adjust(out,'shoulders',span,.244,.049);
 adjust(out,'legs',1-trunk/L,.625,.078);
 adjust(out,'torso',trunk/L,.375,.083);
 const waist=width(.47,.71,.22),hips=width(.91,1.09,.27);
 if(waist>.115&&waist<.32)adjust(out,'waist',waist,.211,.055);
 if(hips>.17&&hips<.387)adjust(out,'hips',hips,.302,.064);
 const arms=[];
 for(const i of [11,12]){
  if([i,i+2,i+4].every(visible)&&p[i+4].y>p[i+2].y)arms.push((distance(p[i],p[i+2])+distance(p[i+2],p[i+4]))/L)
 }
 if(arms.length)adjust(out,'arms',quantile(arms),.407,.083,.82);
 for(const [key,index,t,base,range] of [['thighs',23,.56,.128,.044],['calves',25,.39,.089,.032]]){
  const widths=[];
  for(const i of [index,index+1]){
   for(let j=-3;j<=3;j++){
    const f=t+.016*j,x=p[i].x+(p[i+2].x-p[i].x)*f,y=p[i].y+(p[i+2].y-p[i].y)*f;
    const size=section(b,x,y)?.width/L;
    if(size>base*.52&&size<base*1.48)widths.push(size)
   }
  }
  if(widths.length>=5)adjust(out,key,quantile(widths),base,range,.8)
 }
 return out
}

export function estimate(results){
 const reports={},angles={},faces={};
 for(const {slot,warning,body,landmarks} of results){
  if(warning){reports[slot]=warning;continue}
  if(body){
   try{
    angles[slot]=bodyView(body,slot==='side');
    reports[slot]=slot==='side'?'Profile depth measured':Object.hasOwn(angles[slot],'waist')?'Proportions measured':'Outline partly hidden'
   }catch(e){reports[slot]=e.message;continue}
  }
  if(slot==='front'||slot==='portrait'){
   try{
    faces[slot]=measureFace(landmarks,slot==='front');
    reports[slot]=body?(angles[slot].waist==null?'Joints and face only':'Body and face measured'):'Face measured'
   }catch(e){reports[slot]=body?'Body only. Add a portrait.':e.message}
  }
 }
 const values={};
 for(const key of Object.keys(bodyFields)){
  const a=angles.front?.[key],b=angles.back?.[key],c=angles.side?.[key];
  const v=c??(a!=null&&b!=null?Math.round(a*.6+b*.4):a??b);
  if(v!=null)values[key]=v
 }
 Object.assign(values,faces.portrait||faces.front||{});
 return {values,reports}
}

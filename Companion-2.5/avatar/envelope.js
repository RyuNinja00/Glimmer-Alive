// A contour outside a shirt or trouser leg is an upper bound. There
// is no unique inverse from a clothed silhouette. Fit width and depth
// independently, using the user's allowance, agreement of opposite
// views, and smoothness along the same body part. All units are relative
// to shoulder-to-ankle distance, never inferred absolute measurements.
import {clamp,mix,smooth,average,width,sections,encodeSections} from './rebuild.js';
import {silhouette} from './bust.js';

export const allowances={auto:'Estimate',fitted:'Close fit',regular:'Regular',loose:'Loose',outline:'Use visible outline'};
// Reference ratios for regularization, not a hard limit on body shape.
// The two pieces of the curve sample trunk and individual leg separately.
const reference=[
 .286,.134,.241,.162,.212,.186,.214,.197,.213,.184,.204,.166,
 .198,.158,.203,.155,.222,.163,.245,.174,.268,.186,.287,.195,.304,.197,
 .152,.161,.140,.154,.129,.146,.115,.129,.104,.113,.097,.104,.093,.098,
 .091,.096,.096,.100,.097,.099,.088,.092,.074,.081,.061,.072,.051,.067
];
const median=list=>{
 const t=list.filter(v=>Number.isFinite(v)&&v>0).sort((a,b)=>a-b);
 return t.length?(t[t.length>>1]+t[(t.length-1)>>1])*.5:0
};
const ratio=(a,i)=>a.p?.[i]&&a.p[i+1]?Math.abs(a.p[i].x-a.p[i+1].x)/a.L:0;
export const sectionY=(a,i)=>i<13?mix(a.s.y,a.hip.y,i/12):mix(a.hip.y,a.ankle.y,.16+.795*(i-13)/13);
function evidence(a,b,c){
 const measured=sections(a,b,c),seen=measured.slice(),weights=seen.map(x=>x?1:0);
 const merged=[];
 for(let i=0;i<27;i++){
  const spans=[],leg=i>12;
  for(const v of [a,c]){
   if(!v)continue;
   const y=sectionY(v,i);
   if(leg&&v.get(y).some(w=>w[0]<v.cx(y)&&w[1]>v.cx(y))){
    if(v===a)merged.push(i);
    continue
   }
   for(const sign of leg?[-1,1]:[0]){
    const get=leg?y=>v.limb(y,sign,true):v.core;
    const range=average(get,y,v.L*.009);
    if(range&&range[0]>0&&range[1]<v.w)spans.push(width(range)/v.L)
   }
  }
  const w=median(spans);
  if(w){
   const spread=Math.max(...spans)-Math.min(...spans);
   const compatible=spans.filter(v=>Math.abs(v-w)<.17*w);
   // When only two disagree, a merged arm or a second leg can make
   // one of them much wider. Prefer the nearer supported boundary.
   seen[2*i]=compatible.length?median(compatible):Math.min(...spans);
   weights[2*i]=(spans.length===1?.8:1)*(1-.8*smooth(.07,.30,spread/w))
  }else weights[2*i]=0;
  const y=sectionY(b,i),r=average(b.depth,y,b.L*.009);
  if(!r||r[0]<=0||r[1]>=b.w)weights[2*i+1]=0;
  for(let j=i*2;j<i*2+2;j++){
   const size=seen[j]/reference[j];
   if(size<.52||size>1.75)weights[j]=0
  }
 }
 // Forearms commonly merge with the forward edge near the waistband.
 // Look for an outward excursion relative to both neighbouring clear
 // regions, only where the side-view wrist / elbow chain overlaps.
 let masked=0;
 const ys=[13,14,15,16].map(k=>b.p[k]?.y).filter(Number.isFinite);
 for(let i=8;i<=11&&ys.length>=2;i++){
  const y=sectionY(b,i);
  if(y<Math.min(...ys)-.02*b.L||y>Math.max(...ys)+.03*b.L)continue;
  const j=2*i+1;
  const bound=mix(seen[15],seen[25],(i-7)/5);
  if(!bound||seen[j]-bound<.012)continue;
  const edge=b.dir>0?0:1;
  const front=i=>b.depth(sectionY(b,i))?.[edge];
  const diff=(mix(front(7),front(12),(i-7)/5)-front(i))*b.dir/b.L;
  if(!(diff>.011))continue;
  seen[j]=Math.min(seen[j],bound+.005);
  weights[j]=.36;masked++
 }
 return {measured,seen,weights,masked,merged}
}

function ease(mode,automatic){
 return mode==='auto'?automatic:mode==='outline'?0:mode==='fitted'?.028:mode==='regular'?.54:1
}
function solveCurve(axis,start,end,seen,weights,prior,loose,inner){
 const x=[],target=[],support=[],gain=[];
 for(let i=start;i<=end;i++){
  const j=2*i+axis;
  const w=weights[j],leg=start!==0;
  // In an untucked shirt the waist can have much more ease than the
  // shoulder. Preserve the independent lateral and sagittal allowances.
  const extra=leg?mix(.153,.26,smooth(14,22,i))*(1-.52*smooth(23,26,i)):
   .117+.127*Math.exp(-(((i-6.7)/2.8)**2))+.012*axis;
  const base=prior*reference[j];
  target[i]=w?seen[j]/((1+extra*loose)*base):1;
  support[i]=base;x[i]=target[i];
  gain[i]=w*(1-.46*loose)
 }
 // Bounded Gauss-Seidel on section ratios. A missing observation
 // interpolates the local trend, but is never exported as a measurement.
 for(let pass=0;pass<18;pass++)for(let i=start;i<=end;i++){
  const j=2*i+axis,w=gain[i];
  const priorWeight=.005+.061*loose+.075*(1-w);
  let num=w*target[i]+priorWeight,den=w+priorWeight;
  for(const n of [i-1,i+1]){
   if(n<start||n>end)continue;
   const k=(.026+.37*loose+.18*(1-w))*Math.min(1,.19/Math.max(.01,Math.abs(x[n]-x[i])));
   num+=k*x[n];den+=k
  }
  x[i]=clamp(num/den,.54,1.68);
  if(weights[j])x[i]=Math.min(x[i],seen[j]/support[i]);
  inner[j]=x[i]*support[i]
 }
}
export function bodyEnvelope(scan,{top='auto',bottom='auto'}={}){
 if(!Object.hasOwn(allowances,top)||!Object.hasOwn(allowances,bottom))
  throw Error('Choose a clothing fit for both regions.');
 const {a,b,c}=scan;
 if(!a||!b||!scan.offsets?.sections)return;
 const {measured,seen,weights,masked,merged}=evidence(a,b,c);
 const shoulder=median([ratio(a,11),c&&ratio(c,11)])||.244;
 const hip=median([ratio(a,23),c&&ratio(c,23)])||.155;
 const frame=clamp(.66*shoulder/.244+.34*hip/.155,.79,1.24);
 const waist=median([seen[10],seen[12],seen[14]]),broad=median([seen[4],seen[6],seen[8]]);
 // A straight shirt side or untapered trouser cuff alone is weak
 // evidence. Require a second cue, and cap automatic compensation
 // below the explicit loose-clothing setting.
 const straight=smooth(.86,1.02,waist/Math.max(.13,broad));
 const belt=smooth(.648,.72,waist/Math.max(.16,seen[24]));
 const cuff=smooth(.63,.77,seen[52]/Math.max(.06,median([seen[38],seen[42],seen[44]])));
 const taper=smooth(.051,.083,seen[52]/frame);
 const upper=ease(top,.028+.55*Math.sqrt(straight*belt));
 const lower=ease(bottom,.028+(weights[52]&&merged.length<5?.55*Math.sqrt(cuff*taper):0));
 const inner=seen.slice();
 for(const axis of [0,1]){
  solveCurve(axis,0,12,seen,weights,frame,upper,inner);
  solveCurve(axis,13,26,seen,weights,frame,lower,inner)
 }
 const confidence=weights.map((w,j)=>w*(1-.46*(j<26?upper:lower)));
 const data=inner.map((v,j)=>{
  if((j<26?top:bottom)==='outline')return inner[j]=measured[j];
  return weights[j]?v:0
 });
 const eligible=confidence.slice(0,26).filter(v=>v>.26).length>=17&&
  confidence.slice(26).filter(v=>v>.26).length>=16&&merged.length<5;
 const status=merged.length>=5?'Joined leg outlines':masked&&top!=='outline'?'Profile arm overlap corrected':
  confidence.filter(v=>v<.38).length>8?'Partial outlines':'Consistent outlines';
 const summary={measured,inner,confidence,upper,lower,top,bottom,status,eligible,merged:merged.length,masked};
 const proposed=encodeSections(data);
 if(proposed.coverage<32)return;
 summary.sections=proposed.sections;
 summary.profile=silhouette(scan);
 if(summary.profile&&top!=='outline'){
  // An unknown or loose shirt cannot establish front projection.
  if(upper>.68||confidence[7]<.52||!confidence[8]){
   summary.profile={width:summary.profile.width}
  }else if(summary.profile.size){
   summary.profile.size=Math.round(clamp(summary.profile.size-60*upper,50,145))
  }
 }
 return summary
}

// Apply only to the reviewed estimates. Preserve face and length
// controls, and do not add a slider when its source view failed.
export function fittedValues(values,e){
 if(!e)return {...values};
 const next={...values,sections:e.sections.slice()};
 const groups=[
  ['waist',[10,12,14],.055],['hips',[22,24],.064],['bust',[5,7,9],.068],
  ['waistDepth',[13,15,17],.059],['hipDepth',[23,25],.063],
  ['thighs',[30,32,34],.044],['calves',[42,44,46],.032]
 ];
 for(const [key,ids,range] of groups){
  if(!Number.isFinite(values[key])||(ids[0]<26?e.top:e.bottom)==='outline')continue;
  const supported=ids.filter(j=>e.confidence[j]>.26&&e.measured[j]>0);
  if(supported.length<2){delete next[key];continue}
  const delta=supported.reduce((s,j)=>s+e.inner[j]-e.measured[j],0)/supported.length;
  const gain=key==='thighs'||key==='calves'?.8:1;
  next[key]=Math.round(clamp(values[key]+gain*100*delta/range,-100,100))||0
 }
 return next
}

// Local conditioning of the GNM Body v4 identity distribution. See
// tools/gnm_body.py for the material samples and full forward check.
import {mean,covariance} from './body-data.js';
import {bands} from './proportions.js';
import {clamp,mix} from './rebuild.js';
import {refinePosed} from './glb-fit.js';

const n=covariance[0].length;
function dot(a,b){
 let v=0;for(let j=0;j<n;j++)v+=a[j]*b[j];
 return v
}
// C = AAᵀ for the 100 independent body and 61 correlated skeletal
// variables. Solve in observation space. The positive variance floor
// also handles coincident or unobserved measurements.
function solve(delta,variance){
 const L=Array.from({length:n},()=>new Float64Array(n)),x=new Float64Array(n);
 for(let i=0;i<n;i++){
  const row=L[i];
  let v=delta[i];
  for(let j=0;j<=i;j++){
   let s=covariance[i][j];
   for(let k=0;k<j;k++)s-=row[k]*L[j][k];
   if(j===i)row[j]=Math.sqrt(s+variance[i]);
   else{row[j]=s/L[j][j];v-=row[j]*x[j]}
  }
  x[i]=v/row[i]
 }
 for(let i=n-1;i>=0;i--){
  for(let k=i+1;k<n;k++)x[i]-=L[k][i]*x[k];
  x[i]/=L[i][i]
 }
 return x
}

export function bodySolution(scan){
 const m=scan?.angled,e=scan?.tailored;
 if(!m||e?.inner?.length!==54||e.confidence?.length!==54)
  throw Error('Use two standing photos for GNM Body.');
 const L=m.shoulder-m.ankle;
 const delta=[],noise=[];
 for(let k=0;k<54;k++){
  const i=k>>1,leg=i>=13,paired=m.paired?.[i-13];
  const size=e.inner[k]*L,base=bands[i][1+(k&1)];
  // The upper lateral cut on an A-pose runs into the deltoid.
  // Avoid interpreting an armpit or the hem of a skirt as anatomy.
  const shoulder=i<4&&!(k&1),occluded=i>=10&&i<=14;
  const confidence=clamp(e.confidence[k]);
  const sigma=paired?(i>=25?9:4.5):leg?mix(24,5,confidence):mix(47,11,confidence);
  noise.push(shoulder?95:occluded?Math.max(sigma,29):sigma);
  delta.push(clamp(size,.72*base,1.35*base)-mean[k])
 }
 // Transfer relative landmark heights between rigs. Their ankle and
 // shoulder pivots are at different absolute heights above the sole.
 const target=[1720,mean[55]*L/1226,mean[56]*(m.hip-m.ankle)/760,
  mean[57]*(m.knee-m.ankle)/362,mean[58]*m.shoulders/300,mean[59]*m.pelvis/190];
 target.forEach((v,i)=>delta.push(v-mean[54+i]));
 noise.push(5,12,17,12,19,12);
 if(!delta.every(Number.isFinite)||!noise.every(Number.isFinite)||L<1050||L>1400)
  throw Error('Check the joint landmarks and silhouettes before fitting GNM Body.');
 // Robust reweighting prevents one bad mask edge driving an entire limb.
 let predicted,dual;
 for(let pass=0;pass<3;pass++){
  dual=solve(delta,noise.map((s,i)=>s*s*(pass?Math.max(1,Math.abs(delta[i]-predicted[i])/(2*s)):1)));
  predicted=covariance.map(row=>dot(row,dual))
 }
 const norm=Math.sqrt(Math.max(0,dot(predicted,dual)));
 const factor=Math.min(1,8/Math.max(1,norm));
 return {dual:Array.from(dual,v=>v*factor),shape:predicted.map((d,i)=>mean[i]+d*factor)}
}

// Reuse the exact connected mesh, wrist/neck boundaries, expression rig,
// UVs and garment binding. This is a shape transfer, not a topology swap.
export function fitBody(scan,source=null,adjust={}){
 const measured=refinePosed(scan,source),{shape,dual}=bodySolution(measured);
 const m=measured.angled,e=measured.tailored,L=m.shoulder-m.ankle;
 const inner=e.inner.map((v,k)=>{
  const i=k>>1,paired=m.paired?.[i-13],c=clamp(e.confidence[k]);
  const strength=paired?.27:i<4&&!(k&1)?.10:i>=10&&i<=14?.73:mix(.87,.32,c);
  const base=bands[i][1+(k&1)]/L;
  v=clamp(v,.72*base,1.35*base);
  const bound=i>=13?.15:.13;
  return mix(v,clamp(shape[k]/L,v*(1-bound),v*(1+bound)),strength)
 });
 const contour=bands.map((_,i)=>{
  const b=60+5*i;
  const x=shape[2*i]/mean[2*i],z=shape[2*i+1]/mean[2*i+1];
  const dz=clamp(shape[b]-mean[b],-16,16)*.68;
  const corners=[1,2,3,4].map(j=>clamp(shape[b+j]-mean[b+j]*(x+z)*.5,-9,9));
  if(i<13){
   corners[0]=corners[1]=(corners[0]+corners[1])*.5;
   corners[2]=corners[3]=(corners[2]+corners[3])*.5
  }
  return [dz,...corners]
 });
 const hip=mix(m.hip,m.ankle+760*shape[56]/mean[56],.38);
 const knee=mix(m.knee,m.ankle+362*shape[57]/mean[57],m.referenceSections?.12:.37);
 const pelvis=mix(m.pelvis,190*shape[59]/mean[59],.48);
 const shoulders=mix(m.shoulders,300*shape[58]/mean[58],.34);
 const angled={...m,hip,knee,pelvis,shoulders,contour,gnmBody:true};
 // Manual edits have the last word, including at the limits of a slider.
 const proposal={...measured,angled,tailored:{...e,inner}};
 const fit=refinePosed(proposal,null,adjust);
 return {...fit,gnm:{dual,reference:source,proposal:refinePosed(proposal).angled}}
}

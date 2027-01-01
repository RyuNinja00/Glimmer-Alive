// Rebuild the noncommercial gait measurements from the two original
// walk_normal_001.bvh inputs (datasets 1 then 2), without an FBX toolchain.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const expected=[
 '5764cebc2fedabf287880a7f25cb06753e1679675a02a6f033998de041ba8032',
 '30aa8c9251ffdaa9c3ed416953d4e4154ad4132e607987231ea02ad2fde9672d'
];
// These particular BVHs animate all six channels on every joint. The
// translation is the channel value itself, including the bone length,
// rather than a displacement to add to the static OFFSET. See the
// near-constant hip-to-knee and knee-to-ankle lengths in each clip.
function positions(text){
 const [legend,motion]=text.trim().split('MOTION');
 const open=[],joints=[];
 for(const line of legend.split(/\r?\n/)){
  const [key,name,...rest]=line.trim().split(/\s+/);
  if(key==='JOINT'||key==='ROOT'){
   joints.push({name,parent:open.at(-1)});
   open.push(name)
  }
  if(key==='End')open.push(null);
  if(key==='}')open.pop();
  if(key==='CHANNELS'&&(name!=='6'||rest.join(' ')!=='Xposition Yposition Zposition Zrotation Xrotation Yrotation'))
   throw Error('Expected six ZXY channels on the Bandai Namco skeleton')
 }
 const lines=motion.trim().split(/\r?\n/);
 const count=Number(lines.shift().split(':')[1]),dt=Number(lines.shift().split(':')[1]);
 if(count!==lines.length||Math.abs(dt-1/30)>.0001)throw Error('Frame count or rate');
 return lines.map(line=>{
  const values=line.trim().split(/\s+/).map(Number);
  if(values.length!==6*joints.length||!values.every(Number.isFinite))throw Error('Incomplete BVH row');
  const result={},transform={};
  for(const [i,{name,parent}] of joints.entries()){
   const [x,y,z,c,a,b]=values.slice(6*i,6*i+6);
   const co=Math.cos,si=Math.sin,r=Math.PI/180;
   const ca=co(a*r),sa=si(a*r),cb=co(b*r),sb=si(b*r),cc=co(c*r),sc=si(c*r);
   const above=transform[parent]??((x,y,z)=>[x,y,z]);
   result[name]=above(x,y,z);
   transform[name]=(u,v,w)=>{
    const p=u*cb+w*sb,q=w*cb-u*sb;
    const t=v*ca-q*sa;
    return above(x+p*cc-t*sc,y+p*sc+t*cc,z+v*sa+q*ca)
   }
  }
  return result
 })
}

function peaks(frames){
 const extent=frames.map(p=>p.Foot_L[2]-p.Hips[2]);
 const hits=[];
 for(let i=2;i+2<extent.length;i++)if(extent[i]>19&&
    extent[i]===Math.max(...extent.slice(i-2,i+3))&&(!hits.length||i-hits.at(-1)>20))hits.push(i);
 return hits
}
function channels(p){
 const pitch=(a,b)=>Math.atan2(a[2]-b[2],a[1]-b[1]);
 const yaw=(l,r)=>Math.atan2(r[2]-l[2],l[0]-r[0]);
 const roll=(l,r)=>Math.atan2(l[1]-r[1],l[0]-r[0]);
 const v={
  sway:p.Hips[0]-(p.Foot_L[0]+p.Foot_R[0])*.5,
  lift:p.Hips[1],yaw:yaw(p.UpperLeg_L,p.UpperLeg_R),
  roll:roll(p.UpperLeg_L,p.UpperLeg_R),
  turn:yaw(p.UpperArm_L,p.UpperArm_R),rock:roll(p.UpperArm_L,p.UpperArm_R),
  lean:pitch(p.Neck,p.Hips)
 };
 for(const k of ['L','R']){
  const leg=p['UpperLeg_'+k],foot=p['Foot_'+k],toe=p['Toes_'+k];
  const arm=p['UpperArm_'+k],elbow=p['LowerArm_'+k],hand=p['Hand_'+k];
  if(Math.abs(Math.hypot(...leg.map((x,i)=>x-p['LowerLeg_'+k][i]))-39.0811)>.5)
   throw Error('Unexpected leg length. Check translations and Euler order.');
  const knee=p['LowerLeg_'+k],dir=k==='L'?1:-1;
  const angle=(a,b,c)=>{
   const u=a.map((x,i)=>x-b[i]),w=b.map((x,i)=>x-c[i]);
   const d=u.reduce((s,x,i)=>s+x*w[i],0)/(Math.hypot(...u)*Math.hypot(...w));
   return Math.acos(Math.max(-1,Math.min(1,d)))
  };
  v['knee'+k]=angle(leg,knee,foot);
  v['reach'+k]=dir*(hand[0]-arm[0]);
  v['armOut'+k]=dir*(elbow[0]-arm[0]);
  v['heel'+k]=foot[1];v['toe'+k]=toe[1];
  v['stride'+k]=foot[2]-p.Hips[2];
  v['heelRoll'+k]=Math.atan2(foot[1]-toe[1],toe[2]-foot[2]);
  v['swing'+k]=pitch(arm,elbow);
  v['flex'+k]=pitch(elbow,hand)-pitch(arm,elbow);
 }
 return v
}
// Average complete strides only, taking a left ankle forward peak as
// the phase origin. Preserve left-right offsets. A symmetric circular
// filter keeps phase and provides support across the loop boundary.
function average(walks){
 const count=48,arrays=[],durations=[];
 for(const frames of walks){
  const ids=peaks(frames),features=frames.map(channels);
  for(let j=1;j<ids.length;j++){
   const start=ids[j-1],length=ids[j]-start;
   if(length<26||length>44)continue;
   durations.push(length/30);
   for(let i=0;i<count;i++){
    const f=start+length*i/count,b=Math.floor(f),t=f-b;
    const item=arrays[i]??={};
    for(const k of Object.keys(features[b])){
     item[k]=(item[k]||0)+features[b][k]*(1-t)+features[b+1][k]*t
    }
   }
  }
 }
 const samples={};
 for(const k of Object.keys(arrays[0])){
  const at=i=>arrays[(i+count)%count][k]/durations.length;
  samples[k]=arrays.map((_,i)=>(at(i-2)+4*at(i-1)+6*at(i)+4*at(i+1)+at(i+2))/16)
 }
 return {seconds:durations.reduce((a,b)=>a+b)/durations.length,cycles:durations.length,samples}
}
const walks=expected.map((hash,i)=>{
 const data=readFileSync(process.argv[i+2]);
 if(createHash('sha256').update(data).digest('hex')!==hash)throw Error('Expected pinned BVH '+(i+1));
 return positions(data.toString())
});
const {seconds,cycles,samples}=average(walks);
if(cycles!==11)throw Error('Unexpected stride count');
const out=[`// Adapted from the normal walks by Bandai Namco Research Inc. (c) 2022.
// CC BY-NC 4.0 https://creativecommons.org/licenses/by-nc/4.0/
// https://github.com/BandaiNamcoResearchInc/Bandai-Namco-Research-Motiondataset/tree/74ead3ba1ae4696404e6086233779f60de8bf9ef
// Derived by tools/gait.mjs. Phase-aligned, filtered, centered and
// resampled joint measurements, not the original skeleton or captures.
// See AVATAR-SOURCES.md for provenance and the noncommercial terms.
export const duration=${seconds.toFixed(8)};
export const walk={`];
for(const [name,values] of Object.entries(samples)){
 // Centre each angle and height separately, except for foot elevation
 // (relative to the support surface) and pitch (relative to mid-stance).
 const base=name.startsWith('knee')?0:name.startsWith('heelRoll')?.69:/^(heel|toe)/.test(name)?Math.min(...values):values.reduce((a,b)=>a+b)/48;
 const track=values.map(v=>Math.round((v-base)*10000));
 out.push(' '+name+':['+track.join(',')+'],')
}
out.push('};','');
writeFileSync(new URL('../Companion-2.5/avatar/walk-data.js',import.meta.url),out.join('\n'));
console.log('Retargeting data prepared',{cycles,seconds,tracks:Object.keys(samples).length});

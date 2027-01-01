// Independent raster shapes with known contours, folded shirts,
// trouser allowances, a silhouette-merging forearm, and skirts.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {estimate,mergeFit,readFit,faceFields} from '../Companion-2.5/avatar/fit.js';
import {reconstruct,sections} from '../Companion-2.5/avatar/rebuild.js';
import {bodyEnvelope,fittedValues} from '../Companion-2.5/avatar/envelope.js';
function fixture(slot,scale,size,slack,arm=false,skirt=false){
 const side=slot==='side',w=640*scale,h=900*scale,cx=w/2;
 const pose=Array.from({length:33},()=>({x:cx-(side?31*scale:0),y:92*scale,v:1}));
 for(const [k,y,d] of [[11,180,146],[13,297,207],[15,408,285],[23,405,93],[25,595,111],[27,780,128]]){
  for(const j of [0,1])pose[k+j]={x:cx+(j-.5)*scale*(side?9:d*size),y:y*scale,v:1}
 }
 const bits=new Uint8Array(w*h);
 const bell=x=>Math.exp(-x*x);
 for(let row=36*scale;row<h-39*scale;row++){
  const y=row/scale;
  const band=(center,length)=>{
   const a=Math.round(cx+(center-length/2)*scale),b=Math.round(cx+(center+length/2)*scale);
   bits.fill(1,row*w+a,row*w+b)
  };
  if(y<160){band(0,81);continue}
  if(y<=455||skirt&&y<694){
   const wide=120+27*bell((y-181)/31)-17*bell((y-309)/46)+53*bell((y-405)/52);
   const deep=83+38*bell((y-246)/36)+31*bell((y-401)/48);
   const extra=slack*(18+13*bell((y-309)/52)+3*Math.sin((y-177)*.079));
   const size0=(side?deep:wide)*size;
   band(0,skirt&&y>380?220:size0+extra);
   if(arm&&side&&y>338&&y<381)band(-size0*.5-8,36)
  }else{
   const d=34+54*bell((y-453)/122)+23*bell((y-657)/72);
   const width=(side?d+7:d)*size+slack*(14+2*Math.cos(y*.066));
   const gap=(56+(y-490)*.025)*size;
   if(side)band(0,width);
   else{band(-gap,width);band(gap,width)}
  }
 }
 return {slot,body:{w,h,pose,mask:{bits,w,h}}}
}
const scan=items=>reconstruct(items,estimate(items).reports);
const mock=(size=1,slack=0,scale=1,arm=false,skirt=false)=>
 scan(['front','side','back'].map(slot=>fixture(slot,scale,size,slack,arm,skirt)));
const stats=[];
for(const size of [.89,1,1.14])for(const [mode,s] of [['fitted',.03],['regular',.5],['loose',1]]){
 const ref=mock(size,0,3),sample=mock(size,s),cfg={top:mode,bottom:mode};
 const goal=sections(ref.a,ref.b,ref.c),e=bodyEnvelope(sample,cfg);
 assert(e?.eligible,mode+size);
 const kept=goal.map((_,i)=>i).filter(i=>e.confidence[i]>.28);
 const error=a=>kept.reduce((r,i)=>r+Math.abs(goal[i]-a[i]),0)/kept.length;
 const raw=error(e.measured),fit=error(e.inner);
 const dbl=bodyEnvelope(mock(size,s,2),cfg);
 const auto=error(bodyEnvelope(sample).inner);
 assert(kept.length>=50);
 if(mode==='fitted'){
  // Include a second same-resolution target to bound quantization
  // error. Small changes are below the width of a single source pixel.
  const equal=mock(size),same=sections(equal.a,equal.b,equal.c);
  assert(kept.reduce((r,i)=>r+Math.abs(same[i]-e.inner[i]),0)/kept.length<1/600);
  assert(fit<1/600&&auto<1/600)
 }else{
  assert(auto<raw*.72);
  assert(fit<raw*.32&&error(dbl.inner)<raw*.32)
 }
 assert(Math.abs(error(dbl.inner)-fit)<.001);
 stats.push({size,mode,samples:kept.length,...Object.fromEntries(Object.entries({raw,auto,fit}).map(([k,v])=>[k,+v.toFixed(5)]))});
}
console.table(stats);
const a=bodyEnvelope(mock(1,0,1,true));
assert.equal(a.masked,2);assert(a.measured[21]-a.inner[21]>.03);
const skirt=bodyEnvelope(mock(1,0,1,false,true));
assert(skirt.merged>=9&&!skirt.eligible);
assert.equal(bodyEnvelope(scan([fixture('front',1,1,0)])),undefined);
const rows=JSON.parse(readFileSync(new URL('../Companion-2.5/avatar/selene-studio.json',import.meta.url)));
for(const row of rows){
 const m=row.body?.mask||row.profile;
 if(m)m.bits=Uint8Array.from(m.runs.flatMap((n,i)=>Array(n).fill(i%2)))
}
const target=scan(rows),original=structuredClone(target.offsets);
const base={...estimate(rows).values,...target.offsets};
const raw=bodyEnvelope(target,{top:'outline',bottom:'outline'});
assert.deepEqual(fittedValues(base,raw),base);
assert.deepEqual(raw.measured,raw.inner);
assert.throws(()=>bodyEnvelope(target,{top:'unexpected'}));
const e=bodyEnvelope(target);
assert(e.eligible&&e.masked>=1&&e.inner[21]<.20);
assert(e.upper<.08&&e.lower<.08);
const lower=bodyEnvelope(target,{bottom:'loose'});
assert.deepEqual(lower.inner.slice(0,26),e.inner.slice(0,26));
assert(lower.inner[42]<e.inner[42]);
const upper=bodyEnvelope(target,{top:'loose'});
assert.deepEqual(upper.inner.slice(26),e.inner.slice(26));
assert.deepEqual(Object.keys(upper.profile),['width']);
assert(upper.inner[12]<e.inner[12]);
assert.deepEqual(target.offsets,original);
const reviewed=fittedValues(base,upper);
for(const k in faceFields)assert.equal(reviewed[k],base[k]);
const saved=readFit(JSON.stringify({schema:'selene-fit-1',values:reviewed}));
assert.deepEqual(saved,reviewed);
const pinned=mergeFit({waist:'fitted'},reviewed,k=>k==='waist');
assert.equal(pinned.waist,'fitted');
for(const key of ['waist','waistDepth','sections'])assert(!Object.hasOwn(pinned.photoFit,key));
assert.equal(pinned.photoFit.lips,base.lips);
assert(!['measured','confidence','inner','profile','points','mask'].some(k=>Object.hasOwn(saved,k)));
console.log('PASS clothed masks, forearm occlusion, joined outlines, review, locks and numeric fit round trip');

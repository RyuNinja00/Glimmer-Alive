// Studio millimetres and named construction choices. An exported pattern
// contains no source pixels or file metadata.
import {construction,original} from './seam.js';
import {clamp} from './rebuild.js';

export const limits={
 strap:['Strap spacing',76,119],plunge:['Cup edge',27,66],opening:['Lacing width',25,65],
 waist:['Waist height',143,205],flare:['Hip flare',18,72],drop:['Flounce length',90,173],
 band:['Stocking drop',174,278],back:['Back opening',33,96],flower:['Lace repeat',65,130]
};
export const teal={type:'selene-lace-1',color:'#125463',strap:106,plunge:44,opening:49,waist:174,
 flare:46,drop:143,band:219,back:63,flower:83};
export function recipe(input){
 if(input?.type!==teal.type||typeof input.color!=='string'||!/^#[0-9a-f]{6}$/i.test(input.color))
  throw Error('Choose a Selene lace pattern.');
 const clean={type:teal.type,color:input.color};
 for(const [key,[label,min,max]] of Object.entries(limits)){
  const x=input[key];
  if(!Number.isFinite(x)||x<min||x>max)throw Error(label+' is outside the fitted range.');
  clean[key]=Math.round(x)
 }
 if(input.construction!==undefined)clean.construction=construction(input.construction);
 return clean
}
function hsv(r,g,b){
 const hi=Math.max(r,g,b),d=hi-Math.min(r,g,b);
 const h=(!d?0:hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d);
 return [(h+6)%6*60,d/(hi||1),hi]
}
function quant(a,f){
 return a.sort((x,y)=>x-y)[Math.floor((a.length-1)*f)]
}
function mask({width:w,height:h,data},tone,rear=false){
 if(w<100||h<100||w*h>2200000||data.length!==4*w*h)throw Error('Use a clear garment reference.');
 const bins=new Float64Array(36),bits=new Uint8Array(w*h);
 function each(fn){
  for(let j=0;j<bits.length;j++){
   const k=j*4;
   if(data[k+3]<145)continue;
   const [r,g,b]=[data[k],data[k+1],data[k+2]], [a,s,v]=hsv(r,g,b);
   if(v<18||s<.22)continue;
   fn(j,a,s,v,r,g,b)
  }
 }
 if(tone==null){
  each((j,a,s,v)=>{
   const k=Math.floor(a/10),mid=Math.abs(j%w/w-.5);
   // De-emphasise warm skin and the edges of the backdrop.
   bins[k]+=s*s*(mid<.31?1:.35)*(a<48||a>350?.075:1)
  });
  const smooth=bins.map((n,k)=>n+.5*(bins[(k+35)%36]+bins[(k+1)%36]));
  tone=10*smooth.indexOf(Math.max(...smooth))+5
 }
 const rgb=[[],[],[]],rows=Array.from({length:h},()=>[]);
 each((j,a,s,v,r,g,b)=>{
  if(Math.abs((a-tone+540)%360-180)>23||s<.29)return;
  bits[j]=1;
  if(s>.55&&v>37){rgb[0].push(r);rgb[1].push(g);rgb[2].push(b)}
 });
 for(let y=0;y<h;y++){
  const row=rows[y];
  for(let x=0;x<w;x++)if(bits[y*w+x])row.push(x/w)
 }
 const count=rows.reduce((s,r)=>s+r.length,0);
 if(count<.047*w*h||count>.72*w*h||rgb[0].length<.008*w*h)
  throw Error('No distinct fabric region. Use a saturated colour on a plain backdrop.');
 const span=(lo,hi,fn)=>rows.slice(Math.floor(lo*h),Math.floor(hi*h)).map(fn).filter(Number.isFinite);
 const width=r=>r.length>w*.1?r.at(-1)-r[0]:NaN;
 const bust=quant(span(rear?.38:.18,rear?.54:.36,width),.8),waist=rear?bust:quant(span(.37,.51,width),.24);
 const wide=quant(span(.55,.80,width),.92);
 if(![bust,waist,wide].every(v=>v>.16))throw Error('Frame both straps, waist and hips in a single view.');
 const color='#'+rgb.map(c=>quant(c,.68).toString(16).padStart(2,'0')).join('');
 return {tone,span,w,h,rows,bust,waist,wide,color}
}

// Fit from a straight-on crop (shoulders through stocking tops). A second
// front angle contributes width ratios only. The back is measured separately.
export function trace(front,rear,angle){
 const m=mask(front),{span,w,h,rows,bust,waist}=m;
 const p={...teal,color:m.color},measured=['color'];
 function set(k,x){
  if(!Number.isFinite(x))return;
  p[k]=clamp(Math.round(x),...limits[k].slice(1));measured.push(k)
 }
 const straps=span(.055,.2,r=>r.length>=.009*w&&r.length<w*.14&&r[0]<.43&&r.at(-1)>.57?r.at(-1)-r[0]:NaN);
 if(straps.length>h*.024)set('strap',110*quant(straps,.5)/bust);
 const edge=x=>rows.findIndex((row,y)=>y>.10*h&&row.filter(v=>Math.abs(v-x)<.04).length>.014*w);
 const top=edge(.5),outer=Math.min(edge(.35),edge(.65));
 if(top>0&&outer>0)set('plunge',32+240*(top-outer)/h);
 const gap=r=>{
  const l=r.findLast(x=>x<.5),right=r.find(x=>x>.5);
  return r.length>w*.1&&right-l<waist*.68?right-l:NaN
 };
 const gaps=span(.335,.458,gap);
 if(gaps.length>h*.04)set('opening',28+82*quant(gaps,.78)/waist);
 const belt=rows.map((r,y)=>[r.filter(x=>Math.abs(x-.5)<waist*.43).length,y])
  .filter(([,y])=>y>.417*h&&y<.51*h).sort((a,b)=>b[0]-a[0])[0][1];
 set('waist',175+430*(.46-belt/h));
 const views=angle?[m,mask(angle,m.tone)]:[m];
 set('flare',16+views.reduce((s,o)=>s+(o.wide/o.bust-1)*40,0)/views.length);
 const hem=rows.findLastIndex((r,y)=>y<.84*h&&r.length>w*.08&&r.at(-1)-r[0]>bust*1.14);
 if(hem>.56*h)set('drop',(hem/h-.56)*620);
 const band=rows.findIndex((r,y)=>y>Math.max(.785*h,hem+3)&&r.length>.104*w);
 if(band>0)set('band',(band/h-.50)*670);
 if(rear){
  const r=mask(rear,m.tone,true);
  const triangle=r.span(.60,.755,gap);
  if(triangle.length<.025*r.h)throw Error('Back opening unclear. Try another rear view.');
  set('back',40+92*quant(triangle,.78)/r.bust)
 }
 return {pattern:recipe(p),measured}
}

// Crops use the same vertical landmarks as trace(). Return the evidence
// separately so the UI can explain and override ambiguous construction.
export function interpret(front,rear,angle){
 const {pattern,measured}=trace(front,rear,angle);
 const {span,w,h,rows,bust,wide}=mask(front);
 const extent=r=>r.length?r.at(-1)-r[0]:0;
 const fill=(a,b)=>quant(span(a,b,r=>r.length/w/bust),.5);
 const gap=span(.34,.52,r=>r.length/w).filter(x=>x<.042).length/h;
 const waist=fill(.36,.455),legs=fill(.81,.93);
 const side=quant(span(.13,.28,extent),.8);
 const straps=measured.includes('strap'),flare=wide/bust;
 const laceUp=straps&&waist<.76&&gap<.04;
 const plan={
  bodice:gap>=.04?'separates':laceUp?'corset':'fitted',
  neckline:straps?'straps':fill(.09,.16)>.6?'high':'scoop',
  sleeves:!straps&&side>bust*1.12?'short':'bare',
  lower:legs>.78?'shorts':'brief',
  textile:waist<.74?'lace':'matte',overskirt:flare>1.19?'pleats':'none',
  ribbons:'none',stockings:legs>.15&&legs<=.78?'opaque':'none'
 };
 const evidence=['width ratio '+flare.toFixed(2),'waist fill '+Math.round(waist*100)+'%',
  'separation '+Math.round(gap*100)+'%',straps?'paired straps':'strap shape unclear'];
 return {pattern:recipe({...pattern,construction:plan}),evidence,measured}
}

// Only borrow hidden details from a close construction match. The public
// reference needs stronger evidence than the user's own rated examples.
export function complete(result,records){
 const {pattern,measured}=result,keys=measured.filter(k=>Object.hasOwn(limits,k));
 const observed=pattern.construction;
 if(!observed||keys.length<4)return result;
 const known=records.slice();
 if(keys.length>=7&&!known.some(r=>JSON.stringify(r.pattern)===JSON.stringify(teal)))
  known.push({pattern:teal,vote:1,sample:true});
 let best=Infinity,match;
 for(const row of known){
  const cut=row.pattern.construction??original;
  if(row.vote!==1||cut.bodice!==observed.bodice||cut.lower!==observed.lower||cut.overskirt!==observed.overskirt)continue;
  const distance=Math.sqrt(keys.reduce((total,k)=>{
   const [,lo,hi]=limits[k];
   return total+((pattern[k]-row.pattern[k])/(hi-lo))**2
  },0)/keys.length);
  if(distance<best&&distance<=(row.sample?.045:.14)){best=distance;match=row}
 }
 if(!match)return result;
 const cut=match.pattern.construction??original;
 const next={...pattern,construction:{...observed,ribbons:cut.ribbons,stockings:cut.stockings}};
 const borrowed=['bows and hosiery'];
 for(const k of Object.keys(limits))if(!keys.includes(k)){
  next[k]=match.pattern[k];borrowed.push(limits[k][0].toLowerCase())
 }
 const source=match.sample?'the three-view benchmark':'a similar liked pattern';
 return {...result,pattern:recipe(next),borrowed:'Used '+source+' for '+borrowed.join(', ')+'.'}
}

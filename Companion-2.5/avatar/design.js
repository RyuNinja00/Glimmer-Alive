import {tintEyes} from './eyes.js';
import * as T from './three.js';
import {fitPattern,charts,valid} from './panels.js';
export {charts,describe} from './panels.js';
export {editor} from './workbench.js';
import {prepare,tailor,finishCut,cuts,patternFields,activeKeys} from './tailor.js';
import {addAnatomy,anatomy} from './portrait.js';
import {tone,swatch as isSwatch} from './inspiration.js';
export {cuts,patternFields,activeKeys,intimate} from './tailor.js';
export {isSwatch};
export {sample} from './inspiration.js';
export const drawing={contour:/^[0-9]{4}$/,stitches:/^[0-9a-f]{16}$/};
export function accepts(key,values,value){
 if(key==='panels')return valid(value,['body','arms','legs','leftarm','rightarm','leftleg','rightleg']);
 return Object.hasOwn(drawing,key)?typeof value==='string'&&drawing[key].test(value):values.includes(value)
}
const colorOf=v=>tone(v)||shades[v];
const shades={plum:'#783e63',forest:'#255f55',midnight:'#29375c',ivory:'#f4e1c4',rose:'#a85665',saffron:'#c58739',sky:'#557ba3',charcoal:'#393545',onyx:'#1b1823',ruby:'#a42749',lavender:'#a99acf',teal:'#207984',blush:'#edafbf',cobalt:'#3256ad',wine:'#6e223c'};
const tints={espresso:'#45212a',auburn:'#843f2a',black:'#211d29',honey:'#ad7041',silver:'#9c9097',copper:'#ad5237',flax:'#e4c890',plum:'#6a3669',ink:'#172439'};
const C=T.Color;
export function fields(m,material,mappings={},palette=[]){
 const base={expression:['auto','neutral',...['happy','relaxed','surprised','sad','angry'].filter(k=>m.exp[k])],pose:['natural','gentle','inquisitive']};
 if(m.starter)prepare(m);
 m.fabrics=new Set();m.strands=new Set();m.eyeMats=new Set();m.uncertain=new Set();
 for(const o of m.parts){
  const mat=o.material;
  if(!mat.color)continue;
  mat.userData.baseColor??=mat.color.clone();
  const label=mat.name+' '+o.name;
  if(m.starter?mat.name==='iris':/iris/i.test(mat.name))m.eyeMats.add(mat);
  if(m.starter?mat.name.startsWith('cloth_'):/cloth|outfit|tops?|bottom|skirt|dress|shirts?|jacket|hoodie|pants|costume|sweater|onepiece|tshirt/i.test(label))m.fabrics.add(mat);
  if(m.starter?mat.name.startsWith('hair_'):/hair|bangs|fringe/i.test(label))m.strands.add(mat)
 }
 m.materials=[...new Set(m.parts.map(o=>o.material).filter(x=>x.color))];
 if(!m.starter){
  for(const k of ['eyes','spacing','mouth','depth']){
   const v=mappings.alignment?.[k];
   m.rig.calibration[k]=Number.isInteger(v)&&Math.abs(v)<=20?v:0
  }
  m.rig.regions={hair:mappings.hair==='region',eyes:mappings.eyes==='region'};
  const sets=[m.fabrics,m.strands,m.eyeMats],manual=[material,mappings.hair,mappings.eyes];
  for(const mat of m.materials){
   const labels=m.parts.filter(o=>o.material===mat).map(o=>o.name+' '+mat.name);
   const shared=mat.map&&m.materials.some(other=>other!==mat&&other.map?.source===mat.map.source);
   const ambiguous=sets.filter(set=>set.has(mat)).length>1||labels.some(l=>/skin|body|face|atlas/i.test(l));
   if(shared||ambiguous){
    m.uncertain.add(mat);
    for(const set of sets)set.delete(mat)
   }
  }
  manual.forEach((value,i)=>{if(value)sets[i].clear()});
  manual.forEach((value,i)=>{
   if(!value||value==='off'||value==='region'||value==='panels')return;
   const chosen=m.materials[Number(value)];
   if(!chosen)return;
   if(manual.indexOf(value)!==i)throw Error('Use a different material for each channel.');
   for(const set of sets)set.delete(chosen);
   sets[i].add(chosen)
  })
 }
 if(m.starter)Object.assign(base,{garment:['wrap_dress','sweater','jacket','base_layer',...cuts],hairstyle:['waves','bun','bob'],jewelry:['moon_pin','pearls','scarf','none']});
 m.panelFabric=!m.starter&&material==='panels';
 if(m.fabrics.size||m.panelFabric)base.fabric=[...(!m.starter&&!m.panelFabric?['original']:[]),...(m.starter?['wine']:[]),...Object.keys(shades).filter(k=>!m.starter||k!=='wine'),...palette.filter(isSwatch)];
 if(m.strands.size||m.rig.regions?.hair)base.hairTint=['original',...Object.keys(tints)];
 if(base.fabric)Object.assign(base,{motif:['plain','stars','fern','flowers','diamonds','crescent','lace','dots','vertical_stripes','horizontal_stripes','checks','custom'],stitches:['183c7effff7e3c18','183c7edb187e2418'],thread:Object.keys(thread),placement:['scattered','hem','front','all_over'],scale:['medium','delicate','bold'],border:['none','stitched','double_band'],variant:['1','2','3','4','5','6','7','8']});
 if(m.starter)Object.assign(base,patternFields);
 shapeControls(m,base);addAnatomy(m,base);
 base.panels=['[]'];return base
}
export function dress(m,x,ui=true){
 if(m.starter)tailor(m,x);
 shape(m,x);
 if(m.rig.regions){
  m.rig.eyeColor=m.rig.regions.eyes&&eyeColors[x.eyes]?new C(eyeColors[x.eyes]):null;
  m.rig.hairColor=m.rig.regions.hair&&tints[x.hairTint]?new C(tints[x.hairTint]):null
 }
 anatomy(m,x);
 if(m.starter)finishCut(m,x);
 textile(m,x);if(ui)fabricUI(m);
 for(const mat of m.fabrics)mat.color.copy(x.fabric==='original'?mat.userData.baseColor:(m.starter&&mat.map?new C('#ffffff'):new C(colorOf(x.fabric))));
 fitPattern(m,x,thread[x.thread]);
 for(const mat of m.strands)mat.color.copy(x.hairTint==='original'?mat.userData.baseColor:new C(tints[x.hairTint]).multiplyScalar(m.starter?2.6:1));
 tintEyes(m,x)
}

const thread={champagne:'#f8d484',silver:'#e9e5fa',copper:'#f29d71',ink:'#231b38',blush:'#ffd6e0',sage:'#89c2a1'};
function swatch(x,solid,seed=1){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
 const c=canvas.getContext('2d'),fg=thread[x.thread];
 if(solid){c.fillStyle=colorOf(x.fabric)||'#ffffff';c.fillRect(0,0,1024,1024)}
 c.fillStyle=c.strokeStyle=fg;c.lineCap='round';c.lineWidth=2.1;
 function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 function motif(xy,y,a,scale){
  c.save();c.translate(xy,y);c.rotate(a);c.scale(scale,scale);
  if(x.motif==='stars'){
   c.beginPath();for(let i=0;i<8;i++){const v=i*Math.PI/4,d=i%2?4:16;c.lineTo(Math.sin(v)*d,Math.cos(v)*d)}c.closePath();c.fill();c.beginPath();c.arc(14,-13,2.4,0,Math.PI*2);c.fill()
  }else if(x.motif==='fern'){
   c.beginPath();c.moveTo(0,20);c.quadraticCurveTo(5,0,0,-20);c.stroke();
   for(let i=0;i<4;i++)for(const side of [-1,1]){
    const y=14-8*i,w=side*(15-1.8*i);
    c.beginPath();c.moveTo(2,y);c.quadraticCurveTo(w,y-1,w,y-12);c.quadraticCurveTo(4,y-10,2,y);c.fill()
   }
  }else if(x.motif==='flowers'){
   for(let i=0;i<6;i++){c.rotate(Math.PI/3);c.beginPath();c.ellipse(0,10,3.5,6,0,0,2*Math.PI);c.fill()}
   c.beginPath();c.arc(0,0,3,0,2*Math.PI);c.fill()
  }else if(x.motif==='diamonds'){
   c.beginPath();c.moveTo(0,-20);c.lineTo(14,0);c.lineTo(0,20);c.lineTo(-14,0);c.closePath();c.stroke();c.fillRect(-3,-3,6,6)
  }else if(x.motif==='custom'){
   for(let j=0;j<8;j++){
    const row=parseInt(x.stitches.slice(j*2,j*2+2),16);
    for(let i=0;i<8;i++)if(row&(128>>i))c.fillRect((i-4)*8,(j-4)*8,8.15,8.15)
   }
  }else if(x.motif==='dots'){
   c.beginPath();c.arc(0,0,10,0,2*Math.PI);c.fill()
  }else if(x.motif==='lace'){
   c.lineWidth=1.65;
   for(let i=0;i<8;i++){
    c.rotate(Math.PI/4);c.beginPath();c.ellipse(0,17,7,17,0,0,2*Math.PI);c.stroke();
    c.beginPath();c.arc(0,36,2.5,0,2*Math.PI);c.fill()
   }
  }else if(x.motif==='crescent'){
   c.beginPath();c.arc(0,0,17,.75,5.55);c.bezierCurveTo(-9,-14,-9,14,12,12);c.fill()
  }
  c.restore()
 }
 const count={delicate:17,medium:11,bold:7}[x.scale],step=1024/count;
 if(x.finish==='ribbed'){
  c.save();c.globalAlpha=.11;c.fillStyle='#fff';
  for(let i=0;i<1024;i+=12)c.fillRect(i,0,4,1024);
  c.restore()
 }
 if(['vertical_stripes','horizontal_stripes','checks'].includes(x.motif)){
  c.save();c.globalAlpha=x.motif==='checks'?.44:.8;
  for(let k=0;k<count;k++){
   if(x.motif!=='horizontal_stripes')c.fillRect(k*step,0,step*.25,1024);
   if(x.motif!=='vertical_stripes')c.fillRect(0,k*step,1024,step*.25)
  }
  c.restore()
 }else if(x.motif!=='plain')for(let i=0;i<count;i++)for(let j=0;j<count;j++){
  if(x.placement==='hem'&&j<count-2)continue;
  if(x.placement==='front'&&Math.abs((i+.5)/count-.5)>.13)continue;
  let a=(i+.5)*step,b=(j+.5)*step;
  if(x.placement==='scattered'){a+=(rand()-.5)*step*.38;b+=(rand()-.5)*step*.38}
  motif(a,b,(rand()-.5)*(x.placement==='scattered'?1.25:.16),step/105*(.7+rand()*.36))
 }
 if(x.border==='double_band'){
  for(const y of [6,18,1006,1018])c.fillRect(0,y,1024,5)
 }else if(x.border==='stitched'){
  for(let i=0;i<1024;i+=16){c.fillRect(i,9,11,4);c.fillRect(i,1011,11,4)}
 }
 return canvas
}
function textile(m,x){
 if(!x.motif)return;
 const key=[x.motif,x.scale,x.placement,x.border,x.thread,x.fabric,x.variant,x.finish,x.stitches].join('/');
 if(m.lastKey===key)return;
 const seed=+x.variant||1;
 const sw=m.tile=swatch(x,true,seed),overlay=swatch(x,false,seed);
 const shared=new Map();
 for(const mat of m.fabrics){
  const rec=mat.userData;
  if(!('source' in rec))rec.source=mat.map;
  const base=rec.source;
  if(mat.map&&mat.map!==base)mat.map.dispose();
  mat.map=base;
  if(x.motif!=='plain'||x.border!=='none'||x.finish==='ribbed'){
   if(shared.has(base)){mat.map=shared.get(base);mat.needsUpdate=true;continue}
   const sheet=document.createElement('canvas');sheet.width=sheet.height=1024;
   const ctx=sheet.getContext('2d');
   if(base?.image)ctx.drawImage(base.image,0,0,1024,1024);else{ctx.fillStyle='#fff';ctx.fillRect(0,0,1024,1024)}
   if(base?.image)ctx.globalCompositeOperation='source-atop';ctx.drawImage(m.starter?sw:overlay,0,0);
   const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.flipY=false;
   if(base)for(const k of ['wrapS','wrapT','rotation','channel'])map[k]=base[k];
   if(base)for(const k of ['offset','repeat','center'])map[k].copy(base[k]);
   mat.map=map;shared.set(base,map)
  }
  mat.needsUpdate=true
 }
 m.lastKey=key;
 m.cleanup=()=>{for(const mat of m.fabrics){const base=mat.userData.source;if(base&&base!==mat.map){base.dispose();base.image?.close?.()}}}
}
export function fabricUI(m){
 const btn=document.querySelector('#vExportTile');
 if(!btn)return;
 const preview=document.querySelector('#vSwatch');
 if(m.tile)preview.getContext('2d').drawImage(m.tile,0,0,preview.width,preview.height);
 btn.onclick=()=>{const a=document.createElement('a');a.download='Companion-fabric.png';a.href=m.tile.toDataURL('image/png');a.click()}
}

const eyeColors={hazel:'#608475',amber:'#ad6c35',ocean:'#4376a1',umber:'#6f4030',violet:'#78518b'};
function shapeControls(m,fields){
 m.labels={};m.shapeMap={};
 if(m.eyeMats.size||m.rig.regions?.eyes)fields.eyes=['original',...Object.keys(eyeColors)];
 for(const mat of m.eyeMats)mat.userData.baseColor??=mat.color.clone();
 fields.headShape=['original','narrow','soft','wide'];
 Object.assign(fields,{jaw:['original','soft','broad'],shoulders:['original','slim','broad'],waist:['original','fitted','relaxed'],hips:['original','slim','full']});
 if(m.starter)return;
 // Preserve the existing shape1...shapeN identifiers across an upgrade.
 const names=Object.keys(m.exp).filter(k=>!['happy','relaxed','sad','surprised','angry'].includes(k));
 const original=/jaw|chin|cheek|nose|shoulder|waist|hip|shape|muscl|body|width|height|earsize|eyesize|hair|bangs/i;
 const extra=/lip|bust|chest|thigh|calf|torso|neck|arm|leg|brow|face|lash|mouthsize/i;
 const controls=[...names.filter(k=>original.test(k)),...names.filter(k=>!original.test(k)&&extra.test(k))].slice(0,32);
 controls.forEach((name,i)=>{
  const key='shape'+(i+1);m.labels[key]=name.slice(0,50);m.shapeMap[key]=name;fields[key]=['0','0.25','0.5','0.75','1']
 })
}
function shape(m,x){
 for(const mat of m.eyeMats)mat.color.copy(x.eyes==='original'?mat.userData.baseColor:new C(eyeColors[x.eyes]));
 m.extra={};
 for(const [key,name] of Object.entries(m.shapeMap))m.extra[name]=Number(x[key]);
}

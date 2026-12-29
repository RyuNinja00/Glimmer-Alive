import * as T from './three.js';
const shades={plum:'#783e63',forest:'#255f55',midnight:'#29375c',ivory:'#f4e1c4',rose:'#a85665',saffron:'#c58739',sky:'#557ba3',charcoal:'#393545'};
const tints={espresso:'#45212a',auburn:'#843f2a',black:'#211d29',honey:'#ad7041',silver:'#9c9097'};
const C=T.Color;
function extras(m){
 const {bones:b,parts}=m;
 function extra(parent,key,mat,g){
  const o=new T.Mesh(g,new T.MeshStandardMaterial({color:mat==='fabric'?shades.plum:mat==='hair'?tints.espresso:mat,side:T.DoubleSide,roughness:.68}));
  o.name=key+'_extra';o.material.name=mat;parent.add(o);parts.push(o)
 }
 const vec=p=>new T.Vector3(...p);
 function line(key,mat,ps,r){extra(b.chest,key,mat,new T.TubeGeometry(new T.CatmullRomCurve3(ps.map(vec)),24,r,10,false))}
 function ball(parent,key,mat,x,y,z,w,d,h){extra(parent,key,mat,new T.SphereGeometry(1,32,18).scale(w,d,h).translate(x,y,z))}
 function cloth(key,rows,mat='fabric'){
  const p=[],uv=[],indices=[],n=80;
  for(let i=0;i<rows.length;i++){
   const [y,w,d,pleat=0]=rows[i];
   for(let k=0;k<=n;k++){
    const a=(k/n-.5)*2*Math.PI,f=1+pleat*Math.cos(14*a);
    p.push(w*f*Math.sin(a),y-1.20,d*f*Math.cos(a));uv.push(k/n,1-(y-rows[0][0])/(rows.at(-1)[0]-rows[0][0]));
    const t=p.length/3-1;if(i&&k)indices.push(t-n-2,t-n-1,t,t-n-2,t,t-1)
   }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();extra(b.chest,key,mat,g)
 }
 cloth('dress',[[.497,.318,.237,.045],[.54,.316,.233,.041],[.75,.262,.208,.03],[.855,.238,.185,.025],[.93,.214,.16,.02],[1.02,.161,.12],[1.07,.14,.108]]);
 cloth('dress',[[1.03,.16,.12],[1.089,.146,.115]],'#402639');
 cloth('dress',[[.5,.32,.239,.045],[.51,.32,.239,.045]],'#e5b977');
 line('dress','#e6b678',[[-.079,.154,.059],[-.048,.108,.119],[0,.05,.158],[.073,-.013,.152],[.117,-.08,.089],[.117,-.144,.073]],.0038);
 line('jacket','#f4d7b7',[[0,.155,.079],[0,.077,.15],[0,.025,.166],[0,-.015,.161],[0,-.145,.104],[0,-.213,.115],[0,-.285,.146],[0,-.353,.145]],.005);
 for(const s of [-1,1]){
  const points=[[.07,.16,.079],[.15,.113,.09],[.101,.083,.143],[.137,.07,.132],[.024,-.028,.184],[.041,.074,.166],[.055,.116,.113]].map(([x,y,z])=>[x*s,y,z]);
  const flap=new T.BufferGeometry();flap.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));flap.setIndex([0,1,2,0,2,6,6,2,5,5,2,4,2,3,4]);flap.computeVertexNormals();
  extra(b.chest,'jacket','#d5ae88',flap);
  ball(b.head,'bob','hair',s*.106,.082,-.008,.042,.122,.085);
  ball(b.head,'pearls','#fff0ce',s*.116,.039,.041,.011,.014,.012);
 }
 for(const [y,z] of [[-.06,.144],[-.131,.112],[-.20,.115],[-.275,.148]])ball(b.chest,'jacket','#e8ad66',.016,y,z,.01,.01,.008);
 ball(b.head,'cap','hair',0,.216,-.008,.121,.082,.13);
 ball(b.head,'bun','hair',0,.275,-.075,.086,.078,.083);
 ball(b.head,'bun','#efc270',0,.274,-.074,.087,.017,.063);
 cloth('scarf',[[1.328,.141,.124],[1.35,.146,.117],[1.389,.088,.095],[1.406,.081,.085]],'#d89078');
 line('scarf','#df987d',[[.094,.151,.082],[.068,.083,.147],[.063,.016,.167],[.102,-.054,.118]],.029);
}
export function fields(m,material){
 const base={expression:['auto','neutral',...['happy','relaxed','surprised','sad','angry'].filter(k=>m.exp[k])],pose:['natural','gentle','inquisitive']};
 if(m.starter)extras(m);
 m.fabrics=new Set();m.strands=new Set();
 for(const o of m.parts){
  const mat=o.material;
  if(!mat.color)continue;
  mat.userData.baseColor??=mat.color.clone();
  const label=mat.name+' '+o.name;
  if(m.starter?mat.name==='fabric':/cloth|outfit|tops?|bottom|skirt|dress|shirts?|jacket|hoodie|pants|costume|sweater|onepiece|tshirt/i.test(label))m.fabrics.add(mat);
  if(m.starter?['hair','sheen','gloss'].includes(mat.name):/hair|bangs|fringe/i.test(label))m.strands.add(mat)
 }
 m.materials=[...new Set(m.parts.map(o=>o.material).filter(x=>x.color))];
 if(!m.starter&&material){
  m.fabrics.clear();
  const chosen=m.materials[Number(material)];
  if(chosen){m.fabrics.add(chosen);m.strands.delete(chosen)}
 }
 if(m.starter)Object.assign(base,{garment:['sweater','wrap_dress','jacket'],hairstyle:['waves','bun','bob'],jewelry:['moon_pin','pearls','scarf','none']});
 if(m.fabrics.size)base.fabric=[...(!m.starter?['original']:[]),...Object.keys(shades)];
 if(m.strands.size)base.hairTint=[...(!m.starter?['original']:[]),...Object.keys(tints)];
 if(m.fabrics.size)Object.assign(base,{motif:['plain','stars','fern','flowers','diamonds','crescent'],thread:Object.keys(thread),placement:['scattered','hem','front','all_over'],scale:['medium','delicate','bold'],border:['none','stitched','double_band'],variant:['1','2','3','4','5','6','7','8']});
 shapeControls(m,base);return base
}
export function dress(m,x,ui=true){
 shape(m,x);
 if(m.starter){
  const visible={moon:x.jewelry==='moon_pin',stud:x.jewelry==='moon_pin',pearls:x.jewelry==='pearls',scarf:x.jewelry==='scarf',dress:x.garment==='wrap_dress',jacket:x.garment==='jacket',trouser:true,length:x.hairstyle==='waves',wave:x.hairstyle==='waves',bun:x.hairstyle==='bun',bob:x.hairstyle==='bob'};
  for(const o of m.parts){
   const group=o.name.split('_')[0];if(Object.hasOwn(visible,group))o.visible=visible[group];
   if(group==='trouser')o.material.color.set(x.garment==='wrap_dress'?'#372336':'#2e3149');
   if(o.material.name==='trim')o.material.color.set(shades[x.fabric]).multiplyScalar(.53)
  }
 }
 textile(m,x);if(ui)fabricUI(m);
 for(const mat of m.fabrics)mat.color.copy(x.fabric==='original'?mat.userData.baseColor:(m.starter&&mat.map?new C('#ffffff'):new C(shades[x.fabric])));
 for(const mat of m.strands)mat.color.copy(x.hairTint==='original'?mat.userData.baseColor:new C(tints[x.hairTint])).multiplyScalar(mat.name==='sheen'?1.38:mat.name==='gloss'?1.75:1)
}

const thread={champagne:'#f8d484',silver:'#e9e5fa',copper:'#f29d71',ink:'#231b38',blush:'#ffd6e0',sage:'#89c2a1'};
function swatch(x,solid,seed=1){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
 const c=canvas.getContext('2d'),fg=thread[x.thread];
 if(solid){c.fillStyle=shades[x.fabric]||'#ffffff';c.fillRect(0,0,1024,1024)}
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
  }else if(x.motif==='crescent'){
   c.beginPath();c.arc(0,0,17,.75,5.55);c.bezierCurveTo(-9,-14,-9,14,12,12);c.fill()
  }
  c.restore()
 }
 const count={delicate:17,medium:11,bold:7}[x.scale],step=1024/count;
 if(x.motif!=='plain')for(let i=0;i<count;i++)for(let j=0;j<count;j++){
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
 const key=[x.motif,x.scale,x.placement,x.border,x.thread,x.fabric,x.variant].join('/');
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
  if(x.motif!=='plain'||x.border!=='none'){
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
 m.eyeMats=new Set(m.parts.filter(o=>m.starter?o.material.name==='iris':!m.fabrics.has(o.material)&&/iris/i.test(o.material.name)).map(o=>o.material));
 if(m.eyeMats.size)fields.eyes=['original',...Object.keys(eyeColors)];
 for(const mat of m.eyeMats)mat.userData.baseColor??=mat.color.clone();
 fields.headShape=['original','narrow','soft','wide'];
 m.headScale=m.bones.head.scale.clone();
 if(m.starter){
  Object.assign(fields,{jaw:['original','soft','broad'],shoulders:['original','slim','broad'],waist:['original','fitted','relaxed'],hips:['original','slim','full']});
  return
 }
 const controls=Object.keys(m.exp).filter(k=>/jaw|chin|cheek|nose|shoulder|waist|hip|shape|muscl|body|width|height|earsize|eyesize|hair|bangs/i.test(k)&&!['happy','relaxed','sad','surprised','angry'].includes(k)).slice(0,Math.max(0,19-Object.keys(fields).length));
 controls.forEach((name,i)=>{
  const key='shape'+(i+1);m.labels[key]=name.slice(0,50);m.shapeMap[key]=name;fields[key]=['0','0.25','0.5','0.75','1']
 })
}
function shape(m,x){
 const b=m.bones;
 b.head.scale.copy(m.headScale);b.head.scale.x*=({original:1,narrow:.95,soft:1.025,wide:1.055})[x.headShape];
 for(const mat of m.eyeMats)mat.color.copy(x.eyes==='original'?mat.userData.baseColor:new C(eyeColors[x.eyes]));
 m.extra={};
 for(const [key,name] of Object.entries(m.shapeMap))m.extra[name]=Number(x[key]);
 if(!m.starter)return;
 m.extra.jawWidth=({original:0,soft:.45,broad:.96})[x.jaw];
 const shoulder=({original:0,slim:-.045,broad:.09})[x.shoulders],waist=({original:0,fitted:-.10,relaxed:.115})[x.waist],hips=({original:0,slim:-.04,full:.10})[x.hips];
 m.pose=()=>{
  for(const side of ['left','right']){
   const dir=side==='left'?1:-1;
   b[side+'UpperArm'].position.x+=.19*shoulder*dir;
   b[side+'UpperLeg'].position.x+=.089*hips*dir
  }
 };
 const signature=[shoulder,waist,hips].join('/');
 if(m.fitted===signature)return;
 m.fitted=signature;m.lastSit=undefined;
 for(const o of m.parts){
  const group=o.name.split('_')[0];
  if(group==='trouser'){o.scale.x=1+hips;continue}
  if(!['top','jacket','dress','moon','scarf','collar'].includes(group))continue;
  const geo=o.geometry,pos=geo.attributes.position;
  delete o.userData.standing;
  const src=o.userData.base??=pos.array.slice();
  for(let i=0;i<pos.count;i++){
   const h=src[i*3+1]+1.20;
   const wt=(y,r)=>Math.exp(-(((h-y)/r)**2));
   const delta=shoulder*wt(1.32,.105)+waist*wt(1.055,.10)+hips*wt(.86,.137);
   pos.setXYZ(i,src[i*3]*(1+delta),src[i*3+1],src[i*3+2]*(1+delta*.4))
  }
  pos.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere()
 }
}


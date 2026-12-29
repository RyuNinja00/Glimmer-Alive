// Original Mira rig only. Coordinates are in metres in the rest pose, +Z faces the viewer.
// Cut panels against a common torso profile before applying body and seat corrections.
import * as T from './three.js';

export const cuts=['day_dress','slip_dress','skirt_set','lounge_set','underwear','lingerie'];
export const intimate=['underwear','lingerie'];
export const patternFields={
 contour:['0000','1425','5689'],
 neckline:['scoop','sweetheart','v_neck','square','asymmetric'],
 straps:['ribbon','wide','halter','cross_back'],
 cut:['classic','cropped','longline'],
 sleeves:['bare','short','long'],
 rise:['mid','high','low'],
 length:['knee','mini','midi','ankle'],
 flare:['a_line','straight','pleated','full'],
 hem:['level','high_low','petal','diagonal'],
 finish:['cotton','satin','velvet','ribbed'],
 trim:['piping','scalloped','lace','ruffle','clean'],
 accent:['champagne','ink','blush','ivory','silver','matching'],
 edge:['seams','bow','buttons','minimal']
};
const trimColors={champagne:'#eabe78',ink:'#211831',blush:'#ffb7c4',ivory:'#fff3d9',silver:'#d6d7ef'};
export function activeKeys(x){
 const active=new Set(['finish']);
 if(!cuts.includes(x.garment))return active;
 for(const key of ['contour','neckline','straps','trim','accent','edge'])active.add(key);
 if(['skirt_set','lounge_set',...intimate].includes(x.garment)){
  active.add('rise');active.add('cut')
 }
 if(['day_dress','skirt_set','lounge_set'].includes(x.garment))active.add('sleeves');
 if(['day_dress','slip_dress','skirt_set'].includes(x.garment)){
  for(const key of ['flare','length','hem'])active.add(key)
 }
 return active
}

const profile=[
 [.753,.085,.061,0],[.79,.171,.116,0],[.844,.194,.137,0],[.875,.197,.14,0],
 [.92,.188,.134,0],[.963,.162,.113,0],[1.01,.139,.098,0],[1.065,.127,.091,0],
 [1.12,.135,.105,.005],[1.155,.151,.116,.012],[1.205,.17,.132,.021],
 [1.248,.177,.126,.021],[1.29,.18,.107,.011],[1.327,.195,.092,0],
 [1.349,.165,.079,0],[1.362,.124,.071,0],[1.37,.074,.058,0],[1.38,.047,.046,0]
];
const {sin,cos,PI,abs,pow}=Math;
const mix=T.MathUtils.lerp,clamp=T.MathUtils.clamp;
function section(y){
 const i=Math.max(1,profile.findIndex(r=>r[0]>=Math.min(y,1.38)));
 const a=profile[i-1],b=profile[i],t=clamp((y-a[0])/(b[0]-a[0]),0,1);
 return [1,2,3].map(k=>mix(a[k],b[k],t))
}
function surface(a,y,ease=0){
 const [w,d,z]=section(y);
 return [(w+ease)*sin(a),y-1.20,z+(d+ease)*cos(a)]
}
function panel(point,rows=24,cols=80){
 const pts=[],uv=[],ids=[];
 for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
  const u=j/cols,v=i/rows;
  pts.push(...point((u-.5)*2*PI,v));uv.push(u,1-v);
  const k=i*(cols+1)+j;
  if(i&&j)ids.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1)
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(ids);g.computeVertexNormals();
 return g
}

function stitch(m,x){
 const pieces=[],fabric=m.shell.fabric,accent=m.shell.accent,skin=m.shell.skin;
 function add(name,mat,g,bone=m.bones.chest){
  const part=new T.Mesh(g,mat);
  part.name=name+'_tailored';part.frustumCulled=false;
  pieces.push({part,bone});
  return part
 }
 function cord(name,mat,fn,r,segments=32){
  const points=Array.from({length:segments+1},(_,i)=>new T.Vector3(...fn(i/segments)));
  add(name,mat,new T.TubeGeometry(new T.CatmullRomCurve3(points),segments,r,6,false))
 }
 if(x.garment==='base_layer'){
  // Permanent opaque lining for freehand garments. It carries no old outfit,
  // sleeve, trim or surface motif. Keep all body geometry underneath.
  add('top',skin,panel((a,v)=>surface(a,mix(.828,1.38,v)),48));
  add('top',m.shell.lining,panel((a,v)=>{
   const y=mix(.773+.062*sin(a)**2,1.275+.022*sin(a)**2,v);
   const [w,d,z]=section(Math.max(.855,y));
   const ease=.006+.025*(1-v)**6;
   return [(w+ease)*sin(a),y-1.20,z+(d+ease)*cos(a)]
  },42));
  add('top',m.shell.lining,new T.SphereGeometry(1,32,16).scale(.093,.055,.10).translate(0,-.394,0));
  return pieces
 }
 const dress=['day_dress','slip_dress'].includes(x.garment);
 const bra=x.garment==='underwear',bustier=x.garment==='lingerie',shorts=x.garment==='lounge_set';
 const skirt=dress||x.garment==='skirt_set';
 const rise={mid:.949,high:1.009,low:.91}[x.rise];
 const shift={classic:0,cropped:.026,longline:-.026}[x.cut];
 const base=dress?1.028:(bra?1.132:bustier?1.022:1.00)+shift;
 const top=a=>{
  const c=cos(a),front=Math.max(c,0),u=abs(sin(a));
  const y={scoop:1.305-.061*front**3,sweetheart:1.287-.048*Math.exp(-((u/.28)**2)),
   v_neck:1.308-.078*Math.max(0,1-u*1.4),square:1.267,
   asymmetric:1.285+.036*sin(a)}[x.neckline];
  return mix(1.235,y,clamp((c+.1)*2.1,0,1))+(bra||bustier?0:.017)
 };
 const waist=()=>base;
 // Cubic interpolation through four fitted offsets, with zero pressure on the
 // neck and shoulder anchors. The model can draft 10,000 independent profiles.
 const [chest,waistEase,hip,sweep]=Array.from(x.contour,Number);
 function allowance(y){
  const t=clamp((y-1)/.265,0,1);
  const curve=t*t*(3-2*t);
  return (.0038*waistEase*(1-curve)+.002*chest*curve)*clamp((1.30-y)/.10,0,1)
 }
 const bodicePoint=(a,y,extra=0)=>surface(a,y,.008+extra+allowance(y));
 // Each bodice is bounded by its own neckline and hem. The trim follows both.
 function edging(name,fn,dir,mat=accent){
  if(x.trim==='clean')return;
  const width=x.trim==='piping'?.006:x.trim==='lace'?.021:.014;
  const scallop=x.trim==='scalloped'||x.trim==='lace';
  add(name,mat,panel((a,v)=>{
   const [px,py,pz]=fn(a);
   const wave=cos(32*a),frill=x.trim==='ruffle'?.008*(1+wave)*v:0;
   const d=.002+frill;
   return [px+d*sin(a),py+dir*v*width*(scallop?.74+.26*wave:1),pz+d*cos(a)]
  },3,192));
  if(x.trim==='lace'){
   cord(name,fabric,t=>{
    const a=(t-.5)*2*PI,[px,py,pz]=fn(a);
    return [px+.004*sin(a),py+dir*(.008+.005*cos(32*a)),pz+.004*cos(a)]
   },.0017,192)
  }
 }
 add('top',skin,panel((a,v)=>surface(a,mix(.829,1.38,v)),48));
 const bodice=(a,v)=>bodicePoint(a,mix(waist(a),top(a),v));
 add('top',fabric,panel(bodice,36));
 edging('top',a=>bodice(a,1),-1);
 edging('top',a=>bodice(a,0),1);
 for(const sign of [-1,1]){
  const width=x.straps==='wide'?.021:x.straps==='ribbon'?.009:.006;
  const a=sign*.62,front=bodicePoint(a,top(a)-.006,.003),back=bodicePoint(sign*(PI-.62),1.228,.003);
  const h=x.straps==='halter'?.072:.113;
  const points=[front,[sign*.107,.113,.091],[sign*h,.163,.05],[sign*h,.17,0],
   [sign*h,.161,-.055],[sign*.101,.116,-.089],back];
  if(x.straps==='cross_back')points.splice(5,2,[sign*.062,.12,-.111],[0,.091,-.123],[-sign*.065,.059,-.128],[-back[0],back[1],back[2]]);
  if(x.straps==='halter')points.splice(5,2,[sign*.055,.161,-.077],[0,.16,-.083]);
  const seam=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const g=panel((u,v)=>{
   const p=seam.getPoint(v),d=u/PI*width;
   return [p.x+d,p.y,p.z-d*sign*.38*cos(v*PI)]
  },32,4);
  add('top',fabric,g);
  if(x.edge==='seams'||bustier)cord('top',accent,t=>bodicePoint(a,mix(base,top(a),t),.003),.0024)
 }
 if(x.edge==='bow'){
  const y=top(0)-.018;
  for(const s of [-1,1])cord('top',accent,t=>bodicePoint(s*.18*sin(t*PI),y+.013*sin(2*t*PI),.009),.004)
 }
 if(x.edge==='buttons')for(let i=1;i<=4;i++){
  const p=bodicePoint(0,mix(base,top(0),i/5),.005);
  add('top',accent,new T.SphereGeometry(.0058,12,8).translate(...p))
 }
 if(skirt){
  const len={mini:.64,knee:.485,midi:.36,ankle:.195}[x.length];
  const flare={straight:.033,a_line:.099,pleated:.119,full:.181}[x.flare];
  const edge=a=>len+({level:0,high_low:.067*cos(a),petal:.037*cos(6*a),diagonal:.071*sin(a)})[x.hem];
  const band=dress?1.063:rise;
  function drape(a,v){
   const y=mix(edge(a),band,v),t=clamp((.93-y)/(.93-len),0,1.3);
   const [w,d,z]=section(Math.max(.864,y));
   const fold=(x.flare==='pleated'?.016:.003)*cos(18*a)*t;
   const slack=.022+(flare+.01*sweep)*t+fold+.003*hip*(1-t)+allowance(y)*clamp((y-.9)/.10,0,1);
   return [(w+slack)*sin(a),y-1.2,z+(d+slack*.83+.02*t)*cos(a)]
  }
  add('dress',fabric,panel(drape,38,108));
  edging('dress',a=>drape(a,0),1);
  edging('dress',a=>drape(a,1),-1)
 }else{
  const brief=(a,v)=>{
   const u=abs(sin(a)),y=mix(shorts?.764:.765+.096*pow(u,1.45),rise,v);
   const [w,d,z]=section(Math.max(.851,y));
   const slack=.012+.0017*hip+.034*pow(u,2)*pow(1-v,2);
   return [(w+slack*.75)*sin(a),y-1.2,z+(d+slack)*cos(a)]
  };
  add('top',fabric,panel(brief,18));
  edging('top',a=>brief(a,1),-1);
  // A closed fabric gusset follows the pelvis through seated/leg poses.
  add('top',fabric,new T.SphereGeometry(1,32,16).scale(.092,.054,.099).translate(0,-.394,0));
  if(shorts){
   for(const side of ['left','right']){
    const bone=m.bones[side+'UpperLeg'];
    const leg=(a,v)=>[(.109+.001*v)*sin(a),mix(-.192,.025,v),.121*cos(a)];
    add('short',fabric,panel(leg,8,48),bone);
    if(x.trim!=='clean')add('short',accent,panel((a,v)=>[.111*sin(a),-.192+.014*v,.123*cos(a)],2,48),bone)
   }
  }else edging('top',a=>brief(a,0),1)
 }
 return pieces
}

export function prepare(m){
 const find=group=>m.parts.find(o=>o.name.startsWith(group+'_')).material;
 m.shell={skin:find('face'),fabric:find('top'),accent:new T.MeshStandardMaterial({side:T.DoubleSide}),
  lining:new T.MeshStandardMaterial({color:0x352d43,side:T.DoubleSide}),original:m.parts.slice(),pieces:[]};
 for(const o of m.parts)o.userData.originalMaterial=o.material;
 m.releaseCut=()=>{
  // The original trouser material may be detached while a new cut is on.
  // Restore the original bindings so the normal scene cleanup visits it too.
  for(const o of m.shell.original)o.material=o.userData.originalMaterial;
  m.shell.accent.dispose();m.shell.lining.dispose()
 }
}

export function tailor(m,x){
 const custom=x.garment==='base_layer'||cuts.includes(x.garment),s=m.shell;
 const signature=JSON.stringify([x.garment,...Object.keys(patternFields).map(k=>x[k])]);
 if(s.key!==signature){
  const next=custom?stitch(m,x):[];
  for(const {part} of s.pieces){part.removeFromParent();part.geometry.dispose()}
  for(const {part,bone} of next)bone.add(part);
  s.pieces=next;s.key=signature;m.parts=s.original.concat(next.map(v=>v.part));
  m.fitted=null;m.lastSit=undefined
 }
 const [roughness,metalness]={satin:[.26,.22],velvet:[.96,.045],cotton:[.78,0],ribbed:[.65,.06]}[x.finish];
 for(const mat of m.fabrics){mat.roughness=roughness;mat.metalness=metalness}
 s.accent.color.set(trimColors[x.accent]||'#ffffff');
 const sleeves=activeKeys(x).has('sleeves')?x.sleeves:'bare';
 for(const o of s.original){
  const k=o.name.split('_')[0];
  if(k==='top'||k==='collar')o.visible=!custom;
  if(k==='cuff')o.visible=!custom||sleeves==='long';
  if(k==='sleeve'||k==='trouser'){
   const bare=k==='trouser'||sleeves==='bare'||sleeves==='short'&&o.parent.name.includes('LowerArm');
   o.material=custom&&bare?s.skin:o.userData.originalMaterial;
   if(k==='sleeve'&&o.userData.bare!==(custom&&bare)){
    o.userData.bare=custom&&bare;
    const g=o.geometry,p=g.attributes.position,rest=o.userData.armBase??=p.array.slice();
    p.array.set(rest);
    if(o.userData.bare){
     const lower=o.parent.name.includes('LowerArm');
     for(let i=0;i<p.count;i++){
      const t=clamp(abs(p.getX(i))/(lower?.23:.284),0,1);
      const taper=lower?.86-.32*t*t:.90-.06*t;
      p.setXYZ(i,p.getX(i),p.getY(i)*taper,p.getZ(i)*taper)
     }
    }
    p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere()
   }
  }
 }
}

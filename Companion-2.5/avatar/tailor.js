// Fitted meshes share one skeleton. The coverage table is a triangle delta from
// the clothed default, so swapping outfits never exposes an intermediate state.
import * as T from './three.js';
export const cuts=['day_dress','slip_dress','skirt_set','lounge_set','underwear','lingerie'];
export const intimate=['underwear','lingerie'];
export const patternFields={
 contour:['0000','1425','5689'],
 length:['knee','mini','midi','ankle'],
 flare:['a_line','straight','pleated','full'],
 hem:['level','high_low','petal','diagonal'],
 finish:['satin','cotton','velvet','ribbed']
};
const skirt=key=>['wrap_dress','day_dress','slip_dress','skirt_set','lingerie'].includes(key);
export function activeKeys(x){
 const active=new Set(['finish']);
 if(x.garment!=='base_layer')active.add('contour');
 if(skirt(x.garment))for(const k of ['length','flare','hem'])active.add(k);
 return active
}
export function prepare(m){
 if(m.shell)return;
 const body=m.parts.find(o=>o.name==='body');
 if(!body?.isSkinnedMesh||!m.wardrobe)throw Error('Reinstall the bundled Selene model.');
 const cloth=m.rig.parts.filter(e=>e.mat.name.startsWith('cloth_'));
 const hair=m.rig.parts.filter(e=>e.mat.name.startsWith('hair_'));
 const indices=body.geometry.getIndex();
 m.drape=seated=>drape(m,seated);
 m.shell={body,cloth,hair,indices,cache:new Map(),key:''};
}
export function tailor(m,x){
 m.drape(false);
 const s=m.shell,k=x.garment;
 const rule=m.wardrobe.coverage[k];
 if(!rule||!s.cloth.some(e=>e.mat.name.startsWith('cloth_'+k+'_')))throw Error('Unknown outfit');
 if(k!==s.key){
  if(!s.cache.has(k)){
   const skip=new Set(rule.hide),indices=[];
   for(let i=0;i<s.indices.count;i+=3)if(!skip.has(i/3)){
    for(let c=0;c<3;c++)indices.push(s.indices.getX(i+c))
   }
   s.cache.set(k,new Uint32Array(indices.concat(rule.show)))
  }
  // Reuse the GPU index buffer. Replacing that attribute on every change leaks
  // the previous allocation in Three. Keep a separate immutable source copy.
  const g=s.body.geometry;
  if(!s.buffer){
   s.buffer=new T.Uint32BufferAttribute(new Uint32Array(s.indices.count+
    Math.max(...Object.values(m.wardrobe.coverage).map(v=>v.show.length))),1);
   g.setIndex(s.buffer)
  }
  const active=s.cache.get(k);
  s.buffer.array.set(active);s.buffer.array.fill(0,active.length);
  s.buffer.needsUpdate=true;g.setDrawRange(0,active.length);
  for(const e of s.cloth)e.o.visible=e.mat.name.startsWith('cloth_'+k+'_');
  s.key=k;m.rig.envelope=null;
 }
 for(const e of s.hair)e.o.visible=e.mat.name==='hair_'+x.hairstyle;
 for(const mat of m.fabrics){
  mat.roughness=({satin:.51,cotton:.74,velvet:.91,ribbed:.68})[x.finish]??.6;
  mat.metalness=0;
  // Native cloth sheen is energy compensated and follows the light at
  // grazing angles. Keep dark dye legible under the studio rim.
  if(mat.isMeshPhysicalMaterial){
   mat.sheen=({satin:.41,cotton:.085,velvet:.67,ribbed:.16})[x.finish]??.15;
   mat.sheenRoughness=({satin:.38,cotton:.81,velvet:.64,ribbed:.77})[x.finish]??.6;
   mat.sheenColor.setHex(0xb9a3ac)
  }
 }
}
// Never use previously tailored coordinates as the input for a second edit.
// The source is either the current anatomy pass or the exported rest position.
export function finishCut(m,x){
 const s=m.shell,signature=[m.rig.key,x.garment,x.contour,x.length,x.flare,x.hem].join('|');
 jewelry(m,x);
 if(signature===s.signature)return;
 for(const e of s.cloth){
  if(!e.o.visible)continue;
  const g=e.o.geometry;
  if(!e.cut){
   e.cut=e.original.clone();e.cutNormal=e.normal.clone();
   e.floor=Infinity;
   for(let i=0;i<e.original.count;i++)e.floor=Math.min(e.floor,e.original.getY(i))
  }
  // reshape may have reused its last buffer if only the hem changed.
  if(g.attributes.position!==e.cut){
   e.from=g.attributes.position;e.fromNormal=g.attributes.normal
  }
  const hem=skirt(x.garment)&&e.floor<.7;
  const ease=x.garment==='base_layer'?'0000':x.contour||'0000';
  const length=({mini:.08,midi:-.09,ankle:-.24})[x.length]||0;
  const smooth=T.MathUtils.smoothstep;
  for(let i=0;i<e.from.count;i++){
   const p=e.original.getX(i),y=e.original.getY(i),q=e.original.getZ(i)-.017;
   const bell=(h,w)=>Math.exp(-Math.pow((y-h)/w,2));
   const f=hem?1-smooth(y,e.floor,.815):0,angle=Math.atan2(p,q);
   const width=1+(.006*ease[0]*bell(1.17,.091)+.008*ease[1]*bell(1.01,.085)+
    .006*ease[2]*bell(.85,.1))*(1-smooth(Math.abs(p),.17,.25));
   const fold=({full:.24,straight:-.045,pleated:.056*Math.cos(angle*18)})[x.flare]||0;
   const edge=({high_low:.045*Math.cos(angle),petal:.02*Math.sin(angle*8),diagonal:.053*Math.sin(angle)})[x.hem]||0;
   const extra=width-1+f*(fold+.014*ease[3]);
   e.cut.setXYZ(i,e.from.getX(i)+extra*p,e.from.getY(i)+f*(length+edge),e.from.getZ(i)+extra*q)
  }
  g.setAttribute('position',e.cut);e.cut.needsUpdate=true;
  g.setAttribute('normal',e.cutNormal);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere()
 }
 s.signature=signature
}
// Selene's collar profiles are in millimetres around the neck pivot, front to
// back in 10-degree steps. Fit in the captured pose, even during an orbit.
export function jewelry(m,x){
 const r=m.rig,kind=x.jewelry,neck=m.bones.neck;
 const key=[kind,x.garment,r.key].join('|'),old=m.neckpiece;
 if(old?.userData.fit===key)return;
 if(old){
  old.removeFromParent();old.geometry.dispose();old.material.dispose();
  m.neckpiece=null
 }
 if(!neck||!['moon_pin','pearls','scarf'].includes(kind))return;
 const bind=r.joint[r.byBone.get(neck)],v=new T.Vector3(),d=new T.Vector3();
 const {sin,cos,PI}=Math,moon=kind==='moon_pin',silk=kind==='scarf';
 const wool=x.garment==='sweater',sport=x.garment==='lounge_set',jacket=x.garment==='jacket';
 const lapel=[11,16,24,26,26,24,21,21,22,23,23,21,17,14,11,9,8,7,7];
 function fit(px,py,pz){
  v.set(px,py,pz).multiplyScalar(.001).add(bind.p);
  if(r.warp){r.warp(v,d,'surface');v.add(d).sub(bind.delta)}
  return v.applyMatrix4(bind.inverse).clone()
 }
 // Batch the whole piece under one bone and one opaque material.
 const points=[],normals=[],indices=[];
 function add(g,center,scale=1){
  const start=points.length/3,{position:p,normal:n}=g.attributes;
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i).multiplyScalar(scale);
   if(center)v.add(center);
   points.push(v.x,v.y,v.z);normals.push(n.getX(i),n.getY(i),n.getZ(i))
  }
  if(g.index)for(const i of g.index.array)indices.push(start+i);
  else for(let i=0;i<p.count;i++)indices.push(start+i)
 }
 const profile=moon?[85,78,70,62,58,57,56,55,54,54,54,53,51,46,41,38,36,35,34]:
  [65,65,64,62,59,58,57,56,55,54,54,53,51,46,41,38,36,35,34];
 function collar(i){
  const j=Math.abs(i),a=i*PI/18,f=Math.max(0,cos(a)),side=Math.abs(sin(a));
  const pad=wool?16+4*side:jacket?lapel[j]:sport?12*f*f:x.garment==='wrap_dress'?8*Math.max(0,Math.min(1,(j-8)/3)):0;
  const radius=profile[j]+pad+(moon?3.5:7);
  const y=18-f*f*(moon?90*(1-.62*side):62);
  return fit(radius*sin(a),y,12+radius*cos(a))
 }
 const mm=.001/r.unit;
 if(!silk){
  const chain=new T.CatmullRomCurve3(Array.from({length:36},(_,i)=>collar(i<19?i:i-36)),true);
  add(new T.TubeGeometry(chain,96,mm*(moon?1.1:.8),6,true));
  if(moon){
   const bail=collar(0),tilt=-.53;
   add(new T.TorusGeometry(3.3,1,6,14).rotateX(tilt),bail,mm);
   const arc=new T.Shape();
   arc.moveTo(5,13);
   arc.bezierCurveTo(-17,14,-17,-14,5,-13);
   arc.bezierCurveTo(-7,-9,-7,9,5,13);
   const pendant=new T.ExtrudeGeometry(arc,{depth:2,curveSegments:16,bevelSegments:2,bevelSize:.5,bevelThickness:.5});
   pendant.translate(2,-16,-1).rotateX(tilt);
   add(pendant,bail,mm)
  }else{
   const pearl=new T.SphereGeometry(1,9,6),count=Math.round(chain.getLength()/(mm*10.3));
   const radius=chain.getLength()/count*.49;
   for(let i=0;i<count;i++)add(pearl,chain.getPointAt(i/count),radius)
  }
 }else{
  // Bias-cut silk with two soft folds and a small side knot.
  const lower=[71,71,72,70,66,63,65,64,66,70,72,76,74,64,54,47,44,42,41];
  const upper=[61,60,59,58,57,56,54,51,51,49,48,47,44,41,37,34,32,31,30];
  function band(a,t){
   const z=cos(a),c=Math.max(0,z),j=Math.round(Math.abs(a)*18/PI);
   const pad=wool?22:jacket?22+5*Math.abs(sin(a)):sport?15:x.garment==='wrap_dress'&&j>=7?11:4;
   const fold=3*sin(4*PI*t+.9*sin(a));
   const radius=T.MathUtils.lerp(lower[j],upper[j],t)+pad+6+fold;
   const y=T.MathUtils.lerp(-1-52*c*c,27-19*c*c,t)+3*sin(2*a);
   return fit(radius*sin(a),y,12+radius*z)
  }
  function cloth(rows,cols,fn){
   const p=[],idx=[],g=new T.BufferGeometry();
   for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
    const q=fn(j/cols,i/rows),k=p.length/3;
    p.push(q.x,q.y,q.z);
    if(i&&j)idx.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1)
   }
   g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);
   g.computeVertexNormals();add(g)
  }
  cloth(14,36,(u,t)=>band((u*2-1)*PI,t));
  const knot=band(-PI/6,.42);
  add(new T.SphereGeometry(1,14,9).scale(17,20,14).rotateZ(-.48),knot,mm);
  for(const dir of [-1,1])cloth(12,8,(u,t)=>{
   const w=2*u-1,k=t*(dir===1?86:64)+12*t*w*dir;
   return knot.clone().addScaledVector(new T.Vector3(dir*k*.32+w*(10+9*t),-k,
    .64*k+dir*4+3*cos(5*w+2*t)+(jacket?7:0)),mm)
  })
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
 geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geometry.setIndex(indices);
 const material=new T.MeshStandardMaterial(moon?
  {color:0xffc766,metalness:.62,roughness:.22,emissive:0x6b390f}:
  silk?{color:0xaf3959,metalness:.06,roughness:.39,side:T.DoubleSide}:
  {color:0xffeadc,metalness:.08,roughness:.23});
 const part=m.neckpiece=new T.Mesh(geometry,material);
 part.name='jewelry_'+kind;part.userData.fit=key;neck.add(part)
}

// For a seated pose, support the front across the lap and drop the train
// behind the hips. Isolate the altered weights and restore on every refit.
function drape(m,seated){
 const s=m.shell;
 if(s.seated===seated)return;
 s.seated=seated;
 if(!seated){
  if(s.restore){s.restore();s.restore=null}
  return
 }
 const e=s.cloth.find(e=>e.o.visible&&e.floor<.7&&skirt(s.key));
 if(!e)return;
 const g=e.o.geometry,{position,normal,skinWeight,skinIndex}=g.attributes;
 const saved={position,normal,skinWeight,skinIndex};
 const p=position.clone(),ids=skinIndex.clone(),w=skinWeight.clone();
 g.dispose();
 const bone=e.o.skeleton.bones.indexOf(m.bones.hips);
 const rest=m.rig.loc.hips,delta=m.rig.joint[m.rig.byBone.get(m.bones.hips)].delta;
 const knee=m.rig.joint[m.rig.byBone.get(m.bones.leftLowerLeg)];
 const lap=(rest.y+delta.y-knee.p.y-knee.delta.y)/m.rig.unit;
 const hip=rest.y/m.rig.unit,center=rest.z/m.rig.unit;
 const smooth=T.MathUtils.smoothstep,mix=T.MathUtils.lerp;
 for(let i=0;i<p.count;i++){
  const y=e.original.getY(i);
  if(y>=1.043)continue;
  const px=p.getX(i),py=p.getY(i),pz=p.getZ(i);
  const front=smooth((pz-center)/Math.max(Math.hypot(px,pz-center),.001),-.76,.36);
  const across=Math.max(0,hip+.105-py),blend=1-smooth(y,.885,1.043);
  const reach=Math.min(lap+.12,.138+across*.94);
  const fall=Math.max(0,across-lap+.032);
  const side=smooth(Math.abs(px),.15,.31);
  const backY=Math.max(hip-.139,py);
  const knee=Math.exp(-Math.pow((Math.abs(px)-.124)/.067,2));
  const raised=hip+.126+.012*knee-.12*side-.019*across-fall+.006*Math.sin(74*px);
  const targetY=mix(backY,raised,front);
  const targetZ=mix(center-.171,center+reach-.018*side,front);
  const span=1-.018*(1-smooth(y,.74,.94));
  p.setXYZ(i,px*span,mix(py,targetY,blend),mix(pz,targetZ,blend));
  if(y<.956){ids.setXYZW(i,bone,0,0,0);w.setXYZW(i,1,0,0,0)}
 }
 g.setAttribute('position',p);g.setAttribute('skinWeight',w);g.setAttribute('skinIndex',ids);
 g.setAttribute('normal',normal.clone());g.computeVertexNormals();
 s.restore=()=>{
  g.dispose();
  for(const [key,a] of Object.entries(saved))g.setAttribute(key,a)
 }
}

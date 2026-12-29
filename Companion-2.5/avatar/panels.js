// Freehand pattern interpreter. The input is a collection of simple polygons
// in a surface chart. No garment templates, filenames or shader code are read.
import * as T from './three.js';
import {restPositions,formKey} from './form.js';

const {abs,sin,cos,PI}=Math,clamp=T.MathUtils.clamp,mix=T.MathUtils.lerp,V=T.Vector3;
export const empty='[]';
export const palette=/^(fabric|thread|#[a-fA-F0-9]{6})$/;
export function charts(r){
 const names=['body'];
 for(const kind of ['arm','leg']){
  const parts=['left','right'].map(s=>s+kind).filter(k=>r.limbs[k]);
  if(parts.length===2)names.push(kind+'s');
  names.push(...parts)
 }
 return names
}
const fail=message=>{throw Error(message)};
const whole=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max;
const cross=([a,b],[c,d],[x,y])=>(c-a)*(y-b)-(d-b)*(x-a);
function intersect(a,b,c,d){
 for(const k of [0,1])if(Math.max(a[k],b[k])<Math.min(c[k],d[k])||Math.max(c[k],d[k])<Math.min(a[k],b[k]))return false;
 return cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0
}
export function decode(value,allow){
 if(typeof value!=='string'||value.length>2600)fail('The pattern exceeds the drawing budget.');
 const data=JSON.parse(value);
 if(!Array.isArray(data)||data.length>12)fail('Use up to twelve panels.');
 let total=0;
 for(const rec of data){
  if(!Array.isArray(rec)||rec.length!==4)fail('Check the panel format.');
  const [place,color,folds,points]=rec;
  if(!allow.includes(place)||typeof color!=='string'||!palette.test(color)||!whole(folds,20))fail('Check the surface, color or pleats.');
  if(!Array.isArray(points)||points.length<3||points.length>18||(total+=points.length)>108)fail('Use 3–18 corners per panel and up to 108 in all.');
  if(!points.every(p=>Array.isArray(p)&&p.length===3&&whole(p[0],100)&&whole(p[1],100)&&whole(p[2],36)))fail('Use coordinates from 0 to 100 and lift from 0 to 36 cm.');
  let area=0;
  for(let i=0,n=points.length;i<n;i++){
   const a=points[i],b=points[(i+1)%n],prev=points[(i+n-1)%n];
   if(a[0]===b[0]&&a[1]===b[1])fail('Remove duplicate corners.');
   if(!cross(prev,a,b)&&(a[0]-prev[0])*(a[0]-b[0])+(a[1]-prev[1])*(a[1]-b[1])>0)fail('An edge doubles back.');
   area+=a[0]*b[1]-b[0]*a[1];
   for(let j=i+2;j<n;j++)if(!(i===0&&j===n-1)&&intersect(a,b,points[j],points[(j+1)%n]))fail('Edges cross. Move or remove a corner.')
  }
  if(abs(area)<8)fail('Draw a wider panel.')
 }
 return data
}
export function valid(value,places){try{decode(value,places);return true}catch{return false}}
export const describe=value=>{
 if(!value||value===empty)return '';
 const p=JSON.parse(value);
 const zones=[...new Set(p.map(a=>a[0].replace(/^(left|right)/,'$1 ')))].join(', ');
 const shades=[...new Set(p.map(a=>a[1]))].slice(0,4).join(', ');
 return p.length+(p.length===1?' panel':' panels')+(p.some(a=>a[2])?' · pleated · ':' · ')+zones+' · '+shades
};

function along(t,rows){
 let i=1;while(i<rows.length-1&&t>rows[i][0])i++;
 const a=rows[i-1],b=rows[i],f=clamp((t-a[0])/(b[0]-a[0]),0,1);
 return a.slice(1).map((v,j)=>mix(v,b[j+1],f))
}
function levels(s){
 return [[0,s.neck],[15,s.bust],[28,s.waist],[40,s.hips],[50,s.crotch],[72,s.knee],[100,s.ankle]]
}
// Find an envelope from the current export in bind space. A maximum per
// angular cell avoids selecting the hidden side of an existing clothing layer.
function envelope(r){
 if(r.envelope)return r.envelope;
 const s=r.scales,levelsY=levels(s),ring=48;
 const bins=Array.from({length:64},()=>new Float32Array(ring));
 const profiles={};
 for(const [key,l] of Object.entries(r.limbs))profiles[key]=new Float32Array(30);
 const dx=new V(),p=new V();
 for(const e of r.parts){
  if(['hair','brows','eye','mouth'].includes(r.rank.get(e.mat)||e.type))continue;
  const coords=restPositions(e);
  for(let i=0;i<coords.length;i+=3){
   p.fromArray(coords,i);
   const x=p.x-r.hip.x,z=p.z-r.hip.z,y=p.y;
   if(y>s.neck+.015||y<s.ankle-.015)continue;
   const upper=y>s.waist,limb=upper?'arm':'leg';
   let arm=false;
   for(const side of ['left','right']){
    const name=side+limb,l=r.limbs[name];
    if(!l)continue;
    dx.subVectors(p,l.a);
    const length=dx.dot(l.axis),q=length/l.length;
    if(q<-.01||q>1.01)continue;
    const radius=dx.addScaledVector(l.axis,-length).length();
    if(radius>(upper?.103:.132))continue;
    const slot=clamp(Math.round(q*29),0,29);
    profiles[name][slot]=Math.max(profiles[name][slot],radius);
    if(upper&&q>.018)arm=true
   }
   if(arm||abs(x)>.55||abs(z)>.4)continue;
   const row=clamp(Math.round((s.neck-y)/(s.neck-s.ankle)*63),0,63);
   const col=(Math.round((Math.atan2(x,z)/(2*PI)+.5)*ring)+ring)%ring;
   bins[row][col]=Math.max(bins[row][col],Math.hypot(x,z))
  }
 }
 function radius(y,u){
  const i=clamp(Math.round((s.neck-y)/(s.neck-s.ankle)*63),0,63),j=Math.round(u*ring);
  let d=0;
  for(let row=Math.max(0,i-2);row<=Math.min(63,i+2);row++)for(let col=j-2;col<=j+2;col++)
   d=Math.max(d,bins[row][(col+ring)%ring]-.003*abs(row-i)-.003*abs(col-j));
  return d
 }
 // Smooth sparse angular samples once. All pieces share the same chart.
 const values=Array.from({length:64},(_,i)=>Array.from({length:ring},(_,j)=>{
  const y=mix(s.neck,s.ankle,i/63);
  return .50*radius(y,j/ring)+.25*(radius(y,(j+1)/ring)+radius(y,(j-1)/ring))
 }));
 return r.envelope={levelsY,profiles,radius(y,u){
  const t=clamp((s.neck-y)/(s.neck-s.ankle)*63,0,63),i=Math.floor(t),j=Math.floor(u*ring);
  const read=row=>mix(row[j%ring],row[(j+1)%ring],u*ring-j);
  return mix(read(values[i]),read(values[Math.min(i+1,63)]),t-i)
 }}
}
const baseRows=[[0,.085,.064,0],[3,.174,.082,0],[6,.198,.10,0],[10,.18,.126,.019],[15,.177,.135,.022],[20,.151,.116,.01],[28,.13,.095,0],[34,.165,.12,0],[40,.207,.145,0],[47,.219,.148,0],[55,.22,.151,0],[100,.246,.19,0]];
function chart(m,x,place,layer,folds){
 const r=m.rig,env=envelope(r),l=r.limbs[place],s=r.scales;
 const idx=k=>r.byBone.get(m.bones[k]||m.bones.hips);
 const chest=idx('chest' in m.bones?'chest':'spine'),spine=idx('spine'),hip=idx('hips');
 return (u,t,lift)=>{
  const a=(u-.5)*2*PI,c=cos(a),h=sin(a);
  const extra=.009+layer*.0019+lift*.01+(folds?.006*(1-cos(folds*a)):0);
  let p=new V(),ids,weights;
  if(l){
   const leg=l.kind==='leg',f=t/100,blend=T.MathUtils.smoothstep(f,.39,.62);
   const sample=env.profiles[place],j=clamp(Math.round(f*29),0,29);
   const radius=Math.max(leg?along(t,[[0,.113],[19,.108],[50,.081],[70,.078],[100,.059]])[0]:
    along(t,[[0,.079],[22,.068],[54,.06],[100,.042]])[0],
    ...sample.subarray(Math.max(0,j-1),Math.min(30,j+2)))+extra;
   p.copy(f<=.5?l.a:l.b).lerp(f<=.5?l.b:l.c,f<=.5?f*2:f*2-1);
   p.addScaledVector(l.cross,h*radius*(l.side==='left'?1:-1)).addScaledVector(l.front,c*radius);
   ids=[l.ids[0],l.ids[1],0,0];weights=[1-blend,blend,0,0]
  }else{
   const [y]=along(t,env.levelsY),[w,d,z]=along(t,baseRows);
   const width=w*clamp(s.shoulderW/.19,.78,1.24);
   const norm=Math.hypot(width*h,d*c+z);
   const offset=extra+Math.max(0,env.radius(y,u)-norm);
   let px=h*(width+offset),pz=z+c*(d+offset);
   if(m.starter){
    const dist=(a,b,k)=>x[a]===b?k:0;
    const fall=(i,q)=>Math.exp(-(((t-i)/q)**2));
    const delta=(dist('hips','full',.10)+dist('hips','slim',-.04))*fall(40,12)+
     (dist('waist','fitted',-.10)+dist('waist','relaxed',.115))*fall(28,9)+
     (dist('shoulders','slim',-.045)+dist('shoulders','broad',.09))*fall(5,10);
    px*=1+delta;pz*=1+delta*.42+(pz>0?(dist('bust','full',.16)+dist('bust','slim',-.125))*fall(15,8):0)
   }
   p.set(r.hip.x+px,y,r.hip.z+pz);
   const top=1-T.MathUtils.smoothstep(t,18,32),bottom=T.MathUtils.smoothstep(t,32,43);
   ids=[chest,spine,hip,0];weights=[top,1-top-bottom,bottom,0];
   if(t>42&&r.limbs.leftleg&&r.limbs.rightleg){
    // Keep the skirt together when walking by sharing weight between legs.
    const left=r.limbs.leftleg,right=r.limbs.rightleg;
    const bend=T.MathUtils.smoothstep(t,42,56),knee=T.MathUtils.smoothstep(t,66,80);
    const u=.5+.19*h*Math.sign(left.a.x-right.a.x);
    if(knee>0){
     ids=[left.ids[0],right.ids[0],left.ids[1],right.ids[1]];
     weights=[u*(1-knee),(1-u)*(1-knee),u*knee,(1-u)*knee]
    }else{
     ids=[hip,left.ids[0],right.ids[0],0];weights=[1-bend,bend*u,bend*(1-u),0]
    }
   }
  }
  if(!m.starter){
   const move=r.warp(p,new V(),l?'limb':'panel');
   for(let i=0;i<4;i++)if(weights[i])move.addScaledVector(r.joint[ids[i]].delta,-weights[i]);
   p.add(move)
  }
  return {p,ids,weights}
 }
}

// Ear clipping accepts concave hems. Give all edges of a panel the same
// subdivision count so internal diagonals agree when wrapped onto a curved rig.
function build(m,x,place,layer,folds,pts){
 const triangles=T.ShapeUtils.triangulateShape(pts.map(([u,v])=>new T.Vector2(u,v)),[]);
 if(triangles.length!==pts.length-2)fail('Cannot triangulate this outline.');
 const map=chart(m,x,place,layer,folds),xyz=[],uv=[],ids=[],weights=[],faces=[];
 const span=Math.max(...pts.map(p=>p[0]))-Math.min(...pts.map(p=>p[0]));
 const count=clamp(Math.ceil(Math.max(span*.42,folds*2.5,18)),18,48);
 for(const tri of triangles){
  const [a,b,c]=tri.map(i=>pts[i]);
  let prev;
  for(let i=0;i<=count;i++){
   const row=xyz.length/3;
   for(let j=0;j<=count-i;j++){
    const at=k=>(a[k]*(count-i-j)+b[k]*i+c[k]*j)/count;
    const u=at(0)/100,v=at(1),{p,ids:bones,weights:w}=map(u,v,at(2));
    if(!Number.isFinite(p.x+p.y+p.z))fail('Check the avatar proportions.');
    xyz.push(p.x,p.y,p.z);uv.push(u,v/100);ids.push(...bones);weights.push(...w);
    if(i){faces.push(prev+j,prev+j+1,row+j);if(j)faces.push(prev+j,row+j,row+j-1)}
   }
   prev=row
  }
 }
 const g=new T.BufferGeometry();
 for(const [key,data,size] of [['position',xyz,3],['uv',uv,2],['skinWeight',weights,4]])g.setAttribute(key,new T.Float32BufferAttribute(data,size));
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));g.setIndex(faces);g.computeVertexNormals();g.computeBoundingSphere();
 return g
}
function discard(draft){
 if(!draft)return;
 for(const o of draft.meshes){o.removeFromParent();o.geometry.dispose();o.material.dispose()}
 draft.map?.dispose();draft.skeleton?.dispose()
}
export function fitPattern(m,x,thread){
 const sig=[x.panels,formKey(x),x.garment,x.fabric,x.thread,m.lastKey].join('|');
 if(m.draft?.sig===sig)return;
 const panels=decode(x.panels||empty,charts(m.rig)),next={sig,meshes:[]};
 try{
  if(panels.length){
   const j=m.rig.joint;
   next.skeleton=new T.Skeleton(j.map(t=>t.bone),j.map(t=>t.inverse.clone()));
   if(m.tile&&x.fabric&&x.fabric!=='original'){
    next.map=new T.CanvasTexture(m.tile);next.map.colorSpace=T.SRGBColorSpace;next.map.flipY=false
   }
   for(const [i,[where,color,folds,pts]] of panels.entries()){
    const surfaces=where==='arms'||where==='legs'?['left'+where.slice(0,-1),'right'+where.slice(0,-1)]:[where];
    for(const surface of surfaces){
     const geometry=build(m,x,surface,i,folds,pts);
     const map=color==='fabric'?next.map:null;
     const mat=new T.MeshStandardMaterial({map,color:map?'#ffffff':color==='fabric'?'#625174':color==='thread'?thread||'#f3d496':color,
      side:T.DoubleSide,roughness:x.finish==='satin'?.27:x.finish==='velvet'?.96:.65,metalness:x.finish==='satin'?.17:.025});
     const o=new T.SkinnedMesh(geometry,mat);
     o.userData.surface=surface;o.name='Panel '+(i+1)+' '+surface;o.frustumCulled=false;
     o.bind(next.skeleton,new T.Matrix4());next.meshes.push(o)
    }
   }
  }
 }catch(e){discard(next);throw e}
 discard(m.draft);m.draft=next;
 for(const o of next.meshes)m.stage.add(o);
 m.releasePattern=()=>discard(m.draft)
}

// Give the front of a continuous body panel a lap when sitting. Attaching a
// flared skirt entirely to both thighs would rotate the back through the seat.
export function seatPattern(m,seated){
 const draft=m.draft;if(!draft||draft.seated===seated)return;
 draft.seated=seated;
 const r=m.rig,hip=r.hip,hipId=r.byBone.get(m.bones.hips);
 const length=clamp(hip.y-r.scales.knee,.27,.53);
 for(const o of draft.meshes){
  if(o.userData.surface!=='body')continue;
  const g=o.geometry,{position:p,uv,skinIndex:ids,skinWeight:w}=g.attributes;
  if(!seated&&!o.userData.stand)continue;
  if(!seated){
   const data=o.userData.stand;
   p.array.set(data.p);ids.array.set(data.ids);w.array.set(data.w);
   delete o.userData.stand
  }else{
   o.userData.stand={p:p.array.slice(),ids:ids.array.slice(),w:w.array.slice()};
   for(let i=0;i<p.count;i++){
    const v=uv.getY(i)*100;if(v<28)continue;
    const u=uv.getX(i),y=p.getY(i),z=p.getZ(i),x=p.getX(i)-hip.x;
    const c=cos((u-.5)*PI*2),f=T.MathUtils.smoothstep(c,-.58,.25);
    const across=clamp((v-39)/33,0,1),below=clamp((v-72)/28,0,1);
    const blend=T.MathUtils.smoothstep(v,28,41);
    const extra=clamp(z-hip.z-.14,0,.20);
    const lap=hip.y+.131-.024*across-.43*below+extra*.17-.44*x*x-.055*T.MathUtils.smoothstep(v,56,72);
    const front=hip.z+.142+length*Math.min(1,across*1.53)+extra*.58-.19*x*x;
    const back=hip.z-Math.max(.166,abs(z-hip.z));
    p.setXYZ(i,p.getX(i),mix(y,mix(y,lap,f),blend),mix(z,mix(back,front,f),blend));
    if(v>=41){ids.setXYZW(i,hipId,0,0,0);w.setXYZW(i,1,0,0,0)}
   }
  }
  p.needsUpdate=ids.needsUpdate=w.needsUpdate=true;g.computeVertexNormals()
 }
}

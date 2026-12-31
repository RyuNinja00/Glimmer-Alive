import {resolve,original} from './seam.js';
import {dynamics,bindBust} from './bust.js';
import {foundation,contour,bustWeight} from './foundation.js';
import * as T from './three.js';
import {smooth,mix,clamp} from './rebuild.js';
import {recipe} from './couture.js';
import {textile,activewear} from './embroidery.js';

const {sin,cos,PI,exp}=Math;

function grid(cols,rows,at){
 const g=new T.BufferGeometry(),pos=[],uv=[],tri=[],weights=[],indices=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const k=pos.length/3,r=at(i/cols,j/rows);
  pos.push(...r.pos);uv.push(i/cols,j/rows);
  weights.push(1-r.t,r.t,0,0);indices.push(r.a,r.b,0,0);
  if(i&&j)tri.push(k-cols-2,k-1,k,k,k-cols-1,k-cols-2)
 }
 for(const [key,arr,n] of [['position',pos,3],['uv',uv,2],['skinIndex',indices,4],['skinWeight',weights,4]]){
  g.setAttribute(key,new T.BufferAttribute(key==='skinIndex'?new Uint16Array(arr):new Float32Array(arr),n))
 }
 g.setIndex(tri);g.computeVertexNormals();
 return g
}

function flounce(color){
 const m=new T.MeshStandardMaterial({color,roughness:.51,side:T.DoubleSide,transparent:true,opacity:.87,depthWrite:false});
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec2 seam;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nseam=uv;');
  s.fragmentShader='varying vec2 seam;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   float hem=smoothstep(.971,.984,seam.y)+1.-smoothstep(.015,.037,min(seam.x,1.-seam.x));
   float piping=1.-smoothstep(.025,.059,seam.y);
   float t=seam.x*62.832;
   diffuseColor.rgb*=.73+.21*sin(t+.6*seam.y)+.1*cos(t*2.)+.34*piping+.27*hem;
   diffuseColor.a=clamp(.84+hem+piping+.13*sin(t+1.1),.71,1.);
  `)
 };
 return m
}

export function tailor(rig,body,groups){
 const base=body.geometry,first=groups[0].first;
 const {hips,upperChest}=rig.positions,sy=(upperChest.y-hips.y)/.406;
 const head=[];
 for(let j=0;j<base.index.count;j+=3){
  const [a,b,c]=base.index.array.subarray(j,j+3);
  if(Math.min(a,b,c)<first)head.push(a,b,c)
 }
 const tone=new T.Color().fromBufferAttribute(base.attributes.color,first).lerp(new T.Color(0xe8ae91),.43);
 const g=foundation(rig,base,first),sports=activewear(tone);
 const mesh=new T.SkinnedMesh(g,sports);
 mesh.name='Selene foundation';mesh.bind(rig.skeleton,new T.Matrix4());mesh.frustumCulled=false;
 rig.stage.add(mesh);base.setIndex(head);
 const bust=dynamics(rig.bones.upperChest);
 let active,updates=[],followers=[],armClearance=0;
 function deform(){
  g.userData.deform(bust.sides);
  for(const trim of followers)trim.apply(bust.sides)
 }
 function clear(){
  if(!active)return;
  for(const mesh of active.children){mesh.geometry.dispose();mesh.material.dispose()}
  followers=[];bust.garment(null);
  active.removeFromParent();active=null;updates=[];mesh.material.dispose();mesh.material=sports
 }
 function wear(input){
  if(!input){clear();return}
  const design=recipe(input);
  const {plan,notes}=resolve(design.construction??original);
  if(design.construction)design.construction=plan;
  let corrected=0;
  const next=[],trims=[],group=new T.Group();group.name='Lace ensemble';
  function bind(name,g,m){
   const mesh=new T.SkinnedMesh(g,m);
   mesh.name=name;mesh.bind(rig.skeleton,new T.Matrix4());mesh.frustumCulled=false;group.add(mesh);
   return mesh
  }
  try{
   const joint=name=>rig.skeleton.bones.indexOf(rig.bones[name]);
   const sample=contour;
   for(const sign of [-1,1]){
    const side=sign<0?'right':'left',leg=rig.positions[side+'UpperLeg'];
    if(plan.overskirt==='pleats'){
    const panel=grid(108,32,(u,d)=>{
     const sweep=sin(PI*u),theta=.48+u*(PI-.96);
     const start=.081*sweep-.036-.014*u;
     const h=start-.001*design.drop*d*(.85+.14*sweep+.044*sin(20*PI*u+.4));
     const y=hips.y+h*sy;
     const phi=PI*u-.25*cos(PI*u);
     const axis=sample(Math.max(y,hips.y-.066),sign*theta);
     const fold=sin(17*PI*u+.95*d+.63*sin(7*PI*u));
     const flare=.001*design.flare*d**1.42*(.89+.31*fold+.08*cos(40*PI*u));
     const dx=Math.abs(axis.x-hips.x),dz=axis.z;
     // Maintain support over the outside of each thigh as the pelvis tapers.
     const w=smooth(.008,-.100,h);
     const rx=Math.max(dx,Math.abs(leg.x-hips.x)+.102*sin(phi));
     const rz=leg.z+.122*cos(phi);
     axis.x=hips.x+sign*(mix(dx,rx,w)+sin(theta)*(.004+flare));
     axis.z=mix(dz,cos(phi)>0?Math.max(dz,rz):Math.min(dz,rz),w)+cos(theta)*(.004+flare);
     if(g.userData.project(axis,sign*theta,6))corrected++;
     return {pos:[axis.x,y,axis.z],a:joint('hips'),b:joint(side+'UpperLeg'),t:smooth(.045,.192,-h)}
    });
    // Skin the flounce in pelvis space. In the seated pose roll the
    // front over the lap and the back underneath, instead of collapsing
    // the fabric through the hip with a linear joint blend.
    const {position:out,skinWeight:wt,uv}=panel.attributes,rest=out.clone();
    const influence=wt.clone(),bone=rig.bones[side+'UpperLeg'];
    for(let i=0;i<out.count;i++)wt.setXYZW(i,1,0,0,0);
    const p0=new T.Vector3(),theta=new T.Quaternion();
    const anchors=new Map();
    next.push(()=>{
     const seated=bone.rotation.x<-.9;
     for(let i=0;i<out.count;i++){
      p0.fromBufferAttribute(rest,i);
      const u=uv.getX(i),d=uv.getY(i);
      if(seated){
       const front=cos(PI*u),sweep=sin(PI*u),up=smooth(.42,.93,front);
       const ruffle=.007*sin(20*PI*u+.7*d);
       if(!anchors.has(u))anchors.set(u,sample(hips.y+sy*(.057*sweep-.03+.086*up),sign*(.48+u*(PI-.96))));
       const base=anchors.get(u);
       const sideGap=Math.abs(base.x-hips.x)+.009;
       const hemY=hips.y+sy*(-.060+.124*front+ruffle);
       p0.y=mix(base.y,hemY,d)+.007*up*sin(PI*d)-.075*Math.max(0,-front)*sin(PI*d);
       p0.z=mix(base.z+.012*front,leg.z+(.168+.018*front+ruffle)*sy,d);
       p0.z-=.123*Math.max(0,-front)*sin(PI*d);
       const radius=.135+ruffle+.0004*design.flare;
       const edge=Math.abs(leg.x-hips.x)+radius*sweep;
       p0.x=hips.x+sign*(mix(sideGap,edge,d)+.038*sweep*sin(PI*d));
      }else{
       theta.identity().slerp(bone.quaternion,influence.getY(i));
       p0.sub(leg).applyQuaternion(theta).add(leg)
      }
      out.setXYZ(i,p0.x,p0.y,p0.z)
     }
     out.needsUpdate=true;panel.computeVertexNormals()
    });
    const skirt=bind(side+' pleated mesh',panel,flounce(design.color));
    skirt.renderOrder=2;
    }
    if(plan.ribbons==='none')continue;
    for(const y0 of plan.bodice==='corset'?[design.waist,379]:[design.waist]){
     const size=y0===379?.54:1;
     for(const tail of [false,true]){
      const bow=grid(37,8,(u,d)=>{
       const x=tail?(.005+.021*u+.004*sin(7*u)):.004+.032*sin(PI*u);
       const dy=tail?-.075*u+.005*d:.015*sin(2*PI*u)+.006*sin(PI*u);
       const y=hips.y+sy*(y0*.001+size*(dy+(tail?0:(d-.5)*.011)));
       const q=sample(y,sign*size*(x+(tail?(d-.5)*.008:0))/.122);
       q.z+=.004+size*(tail?.004+.004*sin(PI*u):.013*sin(PI*u)+.008*(1-u))+.001*sin(PI*d);
       const near=y0===379;
       return {pos:q.toArray(),a:joint(near?'chest':'spine'),b:joint(near?'upperChest':'chest'),
        t:near?smooth(1.179,1.296,y):smooth(.122,.284,(y-hips.y)/sy)}
      });
      if(y0===379)trims.push(bindBust(bow,bustWeight));
      bind(tail?'Satin tail':'Satin loop',bow,new T.MeshStandardMaterial({color:design.color,side:T.DoubleSide,roughness:.31}))
     }
    }
   }
   group.userData.layer=textile(design,tone,plan);
  }catch(error){
   for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose()}
   throw error
  }
  // Clearance is angular. The wrist travels about half a metre from
  // its pivot, and the peaks extend beyond the mean flare radius.
  clear();armClearance=plan.overskirt==='none'?0:.121+.0031*Math.max(0,design.flare-46);
  updates=next;followers=trims;bust.garment(plan);deform();active=group;rig.stage.add(group);mesh.material=group.userData.layer;
  mesh.userData.fit={corrected,notes,parts:group.children.length};
  return design
 }
 return {wear,clear,mesh,get clearance(){return active?armClearance:0},
  get shape(){return bust.settings},
  setShape(settings){bust.set(settings);deform()},
  pose(time,stance,held){
   g.userData.reach(stance==='reach');
   bust.step(time,stance,held);deform();
   for(const update of updates)update()
  }}
}

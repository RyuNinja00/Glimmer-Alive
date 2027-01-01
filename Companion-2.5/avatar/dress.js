import {nativeSurface} from './native-body.js';
import {knitBridge} from './knit.js';
import {sewnTop} from './garment.js';
import {contacts} from './contact.js';
import {cowl} from './cowl.js';
import {coupling} from './coupling.js';
import {pigment,complexionChart} from './dermis.js';
import {loose,fitted} from './cloth.js';
import {resolve,original} from './seam.js';
import {dynamics,bindBust} from './bust.js';
import {foundation,contour,bustWeight,spread,thighInfluence,FittedMesh} from './foundation.js';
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

export function tailor(rig,body,groups,photo,points,scan){
 const base=body.geometry,first=groups[0].first;
 const {hips,upperChest}=rig.positions,sy=(upperChest.y-hips.y)/.406;
 const head=[];
 for(let j=0;j<base.index.count;j+=3){
  const [a,b,c]=base.index.array.subarray(j,j+3);
  if(Math.min(a,b,c)<first)head.push(a,b,c)
 }
 const collar=new T.Color();
 for(let i=0;i<320;i++)collar.add(new T.Color().fromBufferAttribute(base.attributes.color,first+i));
 collar.multiplyScalar(1/320);
 body.material.uniforms.collarLevel.value=base.attributes.position.getY(first);
 const tone=pigment(photo,points,collar);
 const g=scan?.nativeBody?nativeSurface(rig,base,first,scan):foundation(rig,base,first);
 const sports=activewear(tone,!!rig.native);
 complexionChart(g,base,first);
 const joins=g.attributes.joinTint;
 for(let i=0;i<joins.count-320;i++)if(g.attributes.skinPoint.getY(i)>1.38)joins.setXYZ(i,collar.r,collar.g,collar.b);
 const mesh=new FittedMesh(g,sports);
 mesh.userData.pigment=tone;
 mesh.name='Selene foundation';mesh.bind(rig.skeleton,new T.Matrix4());mesh.frustumCulled=false;
 rig.stage.add(mesh);base.setIndex(head);
 const bust=dynamics(rig.bones.upperChest,{bustWeight,spread});
 const physics=coupling();
 g.addEventListener('dispose',()=>physics.dispose());
 if(globalThis.navigator?.gpu)physics.enable();
 const fabric=fitted(mesh,bust.contact,physics);
 mesh.userData.tissue=()=>bust.sides.map(b=>b.tissue.stats);
 // At the axilla and inseam, sew the outer panel directly to the
 // fitted lining. A second thickness here collides as the arm closes.
 const panels=new T.BufferGeometry(),indices=[],fold=[],cut=g.attributes.cut;
 for(const [name,attr] of Object.entries(g.attributes))panels.setAttribute(name,attr);
 const seam=new Float32Array(cut.count);
 for(let i=0;i<cut.count;i++){
  const y=cut.getY(i),x=Math.abs(cut.getZ(i)),zone=cut.getW(i);
  const armhole=smooth(304,340,y)*smooth(94,118,x)*smooth(191,163,x);
  const inner=smooth(-65,-88,y)*smooth(43,21,x);
  // A narrow ribbed cuff compresses the shell over the wrist.
  // Keep the same sewn edge and ease outward along the forearm.
  const wrist=zone===1?Math.min(smooth(-10,35,y),.085+.915*smooth(46,99,y)):1;
  seam[i]=(1-armhole)*(1-inner)*wrist*smooth(-784,-741,y)*smooth(524,471,y)
 }
 panels.setAttribute('ease',new T.BufferAttribute(seam,1));
 for(let i=0;i<g.index.count;i+=3){
  const a=g.index.array[i],b=g.index.array[i+1],c=g.index.array[i+2];
  if(Math.min(seam[a],seam[b],seam[c])<=.02)continue;
  // The lap compresses against the pelvis when seated. In the hinge
  // keep only the continuously fitted lining with no added thickness.
  if([a,b,c].some(i=>{
   const y=cut.getY(i),x=Math.abs(cut.getZ(i));
   return y<0&&(y>-164||y>-264&&x<46)
  }))fold.push(a,b,c);
  else indices.push(a,b,c)
 }
 const freeCount=indices.length;
 panels.setIndex(indices.concat(fold));
 const shell=new FittedMesh(panels,sports);
 shell.name='Fitted fabric';shell.bind(rig.skeleton,new T.Matrix4());shell.frustumCulled=false;
 rig.stage.add(shell);
 const shirt=knitBridge(g);
 let knit=true;
 function dress(material,plan){
  knit=!plan;
  if(knit)shirt.update();
  panels.setAttribute('position',knit?shirt.position:g.attributes.position);
  panels.setAttribute('normal',knit?shirt.normal:g.attributes.normal);
  if(shell.material!==sports)shell.material.dispose();
  material.uniforms.foldMap={value:fabric.map};material.uniforms.outer={value:false};
  mesh.material=material;
  shell.material=new T.ShaderMaterial({vertexShader:material.vertexShader,fragmentShader:material.fragmentShader,
   uniforms:{...material.uniforms,outer:{value:true}},side:T.DoubleSide});
  physics.reset();fabric.assign(plan,knit?shirt:null)
 }
 dress(sports,null);

 let active,top,collider,updates=[],followers=[],armClearance=0;
 function deform(){
  g.userData.deform(bust.sides);
  if(knit)shirt.update();
  for(const trim of followers)trim.apply(bust.sides)
 }
 function clear(){
  if(top){
   top.dispose();top=null;collider=null;mesh.userData.contact=[];
   bust.garment(null);physics.reset()
  }
  if(!active)return;
  for(const mesh of active.children){mesh.geometry.dispose();mesh.material.dispose()}
  followers=[];collider=null;mesh.userData.contact=[];bust.garment(null);
  active.removeFromParent();active=null;updates=[];mesh.material.dispose();dress(sports,null)
 }
 function wear(input,draped=false,cut){
  if(rig.tailored&&(input||cut))throw Error('Use the studio example for separate patterns.');
  if(cut){
   if(input)throw Error('Choose one outer garment at a time.');
   const next=sewnTop(rig,mesh,shell,fabric.map,physics,bust,cut);
   clear();top=next;rig.stage.add(top.group);collider=top.tracker;
   mesh.userData.fit={parts:top.group.children.length,notes:[],corrected:0};
   // Give the forearm room for the second cut's 12 mm stand-off
   // over a typical 330 mm shoulder-to-forearm lever.
   armClearance=.053+(next.group.userData.spec.layers-1)*Math.atan2(.012,.33);
   physics.reset();return
  }
  if(!input){clear();return}
  const design=recipe(input);
  const {plan,notes}=resolve(design.construction??original);
  if(design.construction)design.construction=plan;
  const tracker=contacts(mesh,rig);
  let corrected=0;
  const next=[],trims=[],upperTrim=[],group=new T.Group();group.name='Lace ensemble';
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
     return {pos:[axis.x,y,axis.z],a:joint('hips'),b:joint(side+'UpperLeg'),t:thighInfluence(1000*y)}
    });
    // Skin the flounce in pelvis space. In the seated pose roll the
    // front over the lap and the back underneath, instead of collapsing
    // the fabric through the hip with a linear joint blend.
    const {position:out,skinWeight:wt,uv}=panel.attributes,rest=out.clone();
    const influence=wt.clone(),bone=rig.bones[side+'UpperLeg'];
    for(let i=0;i<out.count;i++)wt.setXYZW(i,1,0,0,0);
    const p0=new T.Vector3(),theta=new T.Quaternion();
    const anchors=new Map();
    const skirt=bind(side+' pleated mesh',panel,flounce(design.color));
    const drape=loose(skirt,sign,physics,false,mesh,tracker);
    const source=drape.guide.attributes.position;
    const standing=new T.Vector3();
    next.push((time,stance,held,seat=+(bone.rotation.x<-.9))=>{
     for(let i=0;i<out.count;i++){
      p0.fromBufferAttribute(rest,i);
      const u=uv.getX(i),d=uv.getY(i);
      if(seat<1){
       theta.identity().slerp(bone.quaternion,influence.getY(i));
       p0.sub(leg).applyQuaternion(theta).add(leg);
       standing.copy(p0)
      }
      if(seat>0){
       const front=cos(PI*u),sweep=sin(PI*u),up=smooth(.42,.93,front);
       const ruffle=.007*sin(20*PI*u+.7*d);
       if(!anchors.has(u))anchors.set(u,sample(hips.y+sy*(.057*sweep-.03+.086*up),sign*(.48+u*(PI-.96))));
       const base=anchors.get(u);
       const sideGap=Math.abs(base.x-hips.x)+.009;
       // Planted feet turn the upper leg past the original fixed sit.
       // Carry its extra slope over the lap toward the front hem.
       const rise=Math.max(0,-bone.rotation.x-1.40)*.172;
       const hemY=hips.y+sy*(-.060+.124*front+ruffle)+rise*up;
       p0.y=mix(base.y,hemY,d)+.007*up*sin(PI*d)-.075*Math.max(0,-front)*sin(PI*d);
       p0.z=mix(base.z+.012*front,leg.z+(.168+.018*front+ruffle)*sy,d);
       p0.z-=.123*Math.max(0,-front)*sin(PI*d);
       const radius=.135+ruffle+.0004*design.flare;
       const edge=Math.abs(leg.x-hips.x)+radius*sweep;
       p0.x=hips.x+sign*(mix(sideGap,edge,d)+.038*sweep*sin(PI*d));
       if(seat<1){
        const arch=4*seat*(1-seat);
        p0.lerp(standing,1-seat);
        p0.x+=sign*arch*(.017+.048*sweep);
        p0.z+=arch*.057*front;
        p0.y+=arch*.054*up
       }
      }
      source.setXYZ(i,p0.x,p0.y,p0.z)
     }
     drape.solve(time,stance,held,seat)
    });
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
      const ribbon=bind(tail?'Satin tail':'Satin loop',bow,new T.MeshStandardMaterial({color:design.color,side:T.DoubleSide,roughness:.31}));
      const strip=tail?loose(ribbon,sign,physics,true,null,tracker):null;
      if(strip)next.push(strip.solve);
      if(y0===379)upperTrim.push(ribbon);
      if(!tail&&y0===379&&draped)tracker.trim(ribbon);
      if(y0===379)trims.push(bindBust(strip?.guide??bow,bustWeight,spread));
     }
    }
   }
   if(draped)next.push(cowl(mesh,joint('upperChest'),grid,bind,design,physics,shell,fabric.map,upperTrim,tracker));
   group.userData.layer=textile(design,tone,plan);
  }catch(error){
   for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose()}
   throw error
  }
  // Clearance is angular. The wrist travels about half a metre from
  // its pivot, and the peaks extend beyond the mean flare radius.
  clear();armClearance=plan.overskirt==='none'?0:.121+.0031*Math.max(0,design.flare-46);
  updates=next;collider=tracker;followers=trims;bust.garment(plan);deform();active=group;rig.stage.add(group);dress(group.userData.layer,{...plan,waist:design.waist});
  mesh.userData.fit={corrected,notes,parts:group.children.length};
  return design
 }
 return {wear,clear,mesh,physics,get clearance(){return active||top?armClearance:0},
  get shape(){return bust.settings},
  setShape(settings){
   bust.set(settings);physics.reset();collider?.reset();deform();
   fabric.refit();fabric.solve(0,'resize',true);
   if(top){top.refit();top.solve(0,'resize',true)}
   for(const update of updates)update(0,'resize',true)
  },
  pose(time,stance,held,{sit,reach}){
   physics.interactive=typeof stance==='number';
   physics.begin(time,stance,held);
   panels.setDrawRange(0,sit>.08?freeCount:panels.index.count);
   g.userData.reach(reach);
   bust.step(time,stance,held);deform();
   bust.load(fabric.solve(time,stance,held));
   top?.solve(time,stance,held);
   for(const update of updates)update(time,stance,held,sit);
   // Overlap inference with dense CCD. Publish the prediction before
   // contact so a delayed correction never includes a contact impulse.
   physics.submit();
   collider?.solve(time,stance,held,physics.dense)
  }}
}

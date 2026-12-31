import {shapeField,contour} from './rebuild.js';
import {cleanFit,fitKey,owner} from './fit.js';
// Coordinates here are in the normalized, front-facing rest pose. Keep them
// independent of the camera, the current animation frame and local joint axes.
import * as T from './three.js';
const V=T.Vector3,clamp=T.MathUtils.clamp,mix=T.MathUtils.lerp;
const abs=Math.abs,exp=Math.exp;
const smooth=(a,b,v)=>T.MathUtils.smoothstep(v,a,b);
const bell=(v,width)=>exp(-((v/width)**2));
const xyz=(v,a,b,c)=>v.set(a,b,c);
const sides=['left','right'];
const linked=(map,b)=>{while(b&&!map.has(b))b=b.parent;return b};
const point=(o)=>new V().setFromMatrixPosition(o.matrixWorld);
const inverse=(m)=>new T.Matrix3().setFromMatrix4(m).invert();
const limbNames={arm:['UpperArm','LowerArm','Hand'],leg:['UpperLeg','LowerLeg','Foot']};

export function capture(stage,bones,parts,starter){
 stage.updateMatrixWorld(true);
 const joints=Object.keys(bones),byBone=new Map(joints.map((k,i)=>[bones[k],i]));
 const loc=Object.fromEntries(joints.map(k=>[k,point(bones[k])]));
 const joint=joints.map(k=>{
  const bone=bones[k],parent=linked(byBone,bone.parent);
  return {bone,p:loc[k],parent:byBone.get(parent),inverse:bone.matrixWorld.clone().invert(),
   local:inverse(bone.parent.matrixWorld),offset:new V(),delta:new V()}
 });
 const center=(a,b)=>a.clone().lerp(b,.5);
 const hip=loc.hips,head=loc.head,neck=loc.neck||head.clone().add(new V(0,-.074,0));
 const chest=loc.chest||loc.upperChest||hip.clone().lerp(neck,.65);
 const shoulders=loc.leftUpperArm&&loc.rightUpperArm;
 const shoulderY=shoulders?(loc.leftUpperArm.y+loc.rightUpperArm.y)/2:neck.y-.058;
 const shoulderW=shoulders?abs(loc.leftUpperArm.x-loc.rightUpperArm.x)/2:.18;
 const pelvis=loc.leftUpperLeg&&loc.rightUpperLeg?center(loc.leftUpperLeg,loc.rightUpperLeg):hip;
 const knee=loc.leftLowerLeg||hip.clone().add(new V(0,-.4,0));
 const ankle=loc.leftFoot||new V(0,.085,0);
 const bust=mix(hip.y,neck.y,.68),waist=mix(hip.y,neck.y,.345);
 const crotch=pelvis.y-.105;
 const eye=loc.leftEye&&loc.rightEye?center(loc.leftEye,loc.rightEye):head.clone().add(new V(0,.10,.07));
 const half=loc.leftEye&&loc.rightEye?abs(loc.leftEye.x-loc.rightEye.x)*.5:.043;
 const size=clamp(half/.043,.76,1.33);
 const scales={hips:hip.y,waist,bust,neck:neck.y,shoulderY,shoulderW,crotch,knee:knee.y,ankle:ankle.y};
 const limbs={};
 for(const [kind,names] of Object.entries(limbNames))for(const side of sides){
  const names3=names.map(k=>side+k);
  if(!names3.every(n=>loc[n]))continue;
  const [a,b,c]=names3.map(n=>loc[n]),length=a.distanceTo(c),axis=c.clone().sub(a).normalize();
  if(length<.05)continue;
  const cross=new V().crossVectors(axis,new V(0,0,1)).normalize();
  const front=new V().crossVectors(cross,axis).normalize();
  const ids=names3.map(n=>byBone.get(bones[n]));
  limbs[side+kind]={kind,side,a,b,c,length,axis,cross,front,ids};
 }
 const rig={joint,byBone,loc,limbs,scales,hip,head,neck,chest,eye,half,size,starter,
  unit:stage.scale.y,parts:[],rank:new Map(),calibration:{}};
 // Each GLTF primitive may share its input buffers, even when it belongs to
 // different joints. Split editable attributes lazily. Morph deltas stay bound.
 const owners=new Set();
 for(const o of parts){
  if(!o.geometry?.attributes?.position)continue;
  const g=o.geometry;
  if(owners.has(g))o.geometry=g.clone();
  owners.add(g);
  const mat=o.material,label=mat.name+' '+o.name;
  const type=/hair|bang|fringe|ponytail|髪/i.test(label)?'hair':
   /eyebrow|brow|まゆ/i.test(label)?'brows':/iris|eyeline|eyelash|eye.?white|shiro|lash/i.test(label)?'eye':
   /mouth|lips?|kuchi|teeth|tongue/i.test(label)?'mouth':/shoe|boot|sneaker/i.test(label)?'foot':
   /cloth|dress|tops?|bottom|skirt|trouser|jacket|outfit|onepiece|hoodie|shirt|pants|costume|sweater/i.test(mat.name)?'cloth':'surface';
  const entry={o,mat,type,bodyId:byBone.get(linked(byBone,o)),world:o.matrixWorld.clone(),skin:null,
   original:o.geometry.attributes.position,normal:o.geometry.attributes.normal,color:o.geometry.attributes.color};
  if(o.isSkinnedMesh){
   const {bones:bs,boneInverses:inv}=o.skeleton;
   entry.skin=bs.map((b,i)=>({id:byBone.get(linked(byBone,b)),
    transform:b.matrixWorld.clone().multiply(inv[i]).multiply(o.bindMatrix)}));
  }
  rig.parts.push(entry);
 }
 return rig
}

// Convert the source positions through the actual bind matrices. For a skinned
// vertex the weighted transforms also provide its world-to-mesh linear inverse.
function bind(e){
 if(e.rest)return;
 const {original:p,skin,world,o}=e,n=p.count;
 const rest=e.rest=new Float32Array(n*3),v=new V(),w=new T.Matrix4(),inv=new T.Matrix3();
 const {skinIndex:ids,skinWeight:weights}=o.geometry.attributes;
 e.inv=inverse(world);
 if(skin)e.linear=new Float32Array(n*9);
 for(let i=0;i<n;i++){
  v.fromBufferAttribute(p,i);
  if(skin){
   w.elements.fill(0);
   for(let j=0;j<4;j++){
    const weight=weights.getComponent(i,j);
    if(!weight)continue;
    const rec=skin[ids.getComponent(i,j)];
    if(!rec)throw Error('Check the exported skin weights.');
    const a=rec.transform.elements;
    for(let h=0;h<16;h++)w.elements[h]+=weight*a[h]
   }
   if(!w.elements[15])w.copy(world);
   v.applyMatrix4(w);inv.setFromMatrix4(w).invert().toArray(e.linear,i*9)
  }else v.applyMatrix4(world);
  if(!Number.isFinite(v.x+v.y+v.z))throw Error('Check the rest mesh.');
  v.toArray(rest,i*3)
 }
}
export function restPositions(e){bind(e);return e.rest}
const options=(x,less,more,amount)=>x===less?-amount:x===more?amount:0;
const length=x=>options(x,'shorter','longer',.09);
const build=x=>options(x,'slim','full',.105);
const size=x=>options(x,'smaller','larger',.13);
const tints={porcelain:0xffeddf,honey:0xfac795,bronze:0xc78861,umber:0x97563f,espresso:0x69392d,
 berry:0xce456f,nude_rose:0xd99b8f,cherry:0xea3048,mulberry:0x8f3259,
 onyx:0x342b38,sand:0xe0b788,wine:0x99355d,cream:0xfff6db};
const colors=Object.fromEntries(Object.entries(tints).map(([k,v])=>[k,new T.Color(v)]));
const deltaKeys='headSize headShape faceLength chin jaw cheeks brows eyes eyeSize eyeSpacing ears nose lips lipTint hairLength hairVolume skin freckles neck shoulders bust torso waist hips arms armBuild hands legs thighs calves feet shoeTint'.split(' ');
export const formKey=x=>deltaKeys.map(k=>x[k]).join('/')+'|'+fitKey(x.photoFit);
export function deformation(r,x){
 const {hip,neck,head,scales:s,size:S,limbs}=r;
 const fit=r.starter?cleanFit(x.photoFit):{};
 // The native preset takes precedence until the user returns it to Fitted.
 const amount=(k,limit,preset=0)=>fit[k]!=null&&(!x[owner(k)]||x[owner(k)]==='original')?limit*fit[k]/100:preset;
 const field=shapeField(fit.relief),rings=fit.sections;
 const hs=size(x.headSize)*.5,hw=amount('headShape',.07,({narrow:-.065,soft:.025,wide:.072})[x.headShape]||0);
 const faceLen=amount('faceLength',.063,length(x.faceLength)*.7),chin=amount('chin',.09,length(x.chin));
 const cheek=amount('cheeks',.092,options(x.cheeks,'slim','round',.092));
 const jaw=amount('jaw',.12,options(x.jaw,'soft','broad',.12)),ear=size(x.ears);
 const eyes=amount('eyeSize',.13,size(x.eyeSize)),spacing=amount('eyeSpacing',.12,options(x.eyeSpacing,'closer','wider',.12));
 const brows=amount('brows',.009,options(x.brows,'lower','higher',.009));
 const nose=amount('nose',.22,size(x.nose)*1.7),lips=amount('lips',.28,options(x.lips,'fine','full',.28));
 const locks=length(x.hairLength)*2,volume=build(x.hairVolume);
 const shoulder=amount('shoulders',.083,options(x.shoulders,'slim','broad',.083)),bust=amount('bust',.153,build(x.bust)*1.46);
 const waist=amount('waist',.105,options(x.waist,'fitted','relaxed',.105)),hips=amount('hips',.105,build(x.hips));
 const waistZ=amount('waistDepth',.115,waist*.47),hipZ=amount('hipDepth',.11,hips*.56);
 const leg=amount('legs',.09,length(x.legs)),arm=amount('arms',.09,length(x.arms)),torso=amount('torso',.09,length(x.torso));
 const neckLength=length(x.neck)*1.6,armWidth=build(x.armBuild),thigh=amount('thighs',.105,build(x.thighs)),calf=amount('calves',.105,build(x.calves));
 const fingers=size(x.hands),shoe=size(x.feet);
 const lift=(s.hips-s.ankle)*leg+s.ankle*shoe;
 const neckLift=(s.neck-s.hips)*torso,topLift=neckLift+lift;
 const eyeY=r.eye.y+(r.calibration.eyes||0)*.001,mouthY=eyeY-(r.starter?.060*r.unit:.063*S)+(r.calibration.mouth||0)*.001;
 const eyeX=clamp(r.half,.028,.063)+(r.calibration.spacing||0)*.001;
 const faceZ=head.z+(r.calibration.depth||0)*.001;
 const tint=colors[x.skin],lip=colors[x.lipTint],boot=colors[x.shoeTint];
 function transform(v,out,role='',color=null,lipMask){
  const {x:px,y,z:pz}=v,dx=px-hip.x,dz=pz-hip.z,X=abs(dx);
  const side=dx>0?'left':'right';
  // Infer sides from exported geometry. Some authoring programs mirror X.
  const limb=limbs[side+'arm'],other=limbs[(side==='left'?'right':'left')+'arm'];
  const a=limb&&other&&abs(limb.c.x-px)>abs(other.c.x-px)?other:limb||other;
  const hair=role==='hair',top=hair||y>neck.y-.018&&role!=='cloth'&&role!=='limb';
  if(top){
   const xx=px-head.x,zz=pz-faceZ,ax=abs(xx),sign=Math.sign(xx),Y=(y-eyeY)/S,A=ax/S;
   const front=smooth(-.016,.048,zz/S);
   const headMask=hair?1:smooth(neck.y-.018,neck.y+.067,y);
   const eyeMask=front*bell((ax-eyeX)/S,.04)*bell(Y,.031);
   const mouthMask=front*bell(A,.044)*bell((y-mouthY)/S,.021);
   const noseMask=front*bell(A,.019)*bell(Y+.031,.023);
   const cheekMask=front*bell(Y+.041,.038)*smooth(.014,.073,A);
   const earMask=bell(A-.113,.027)*bell(Y+.01,.05)*bell(zz/S,.05);
   const eyePart=role==='eye'?1:eyeMask;
   let u=xx*(hs+hw),w=zz*hs,t=(y-head.y)*hs+(y-eyeY)*faceLen;
   if(hair){
    u+=xx*volume;w+=zz*volume;t+=Math.min(0,y-eyeY-.055*S)*locks;
    if(color&&r.hairColor)color.copy(r.hairColor)
   }else{
    u+=xx*(jaw*bell(Y+.080,.042)+cheek*cheekMask);
    u+=sign*((ax-eyeX)*eyes+eyeX*spacing)*eyePart;
    t+=(y-eyeY)*eyes*eyePart+brows*(role==='brows'?1:front*bell(Y-.038,.014)*bell((ax-eyeX)/S,.048));
    u+=xx*(nose*noseMask+lips*.54*mouthMask);
    w+=.060*S*nose*noseMask+.017*S*lips*mouthMask+.018*cheek*cheekMask;
    t+=chin*Math.min(0,y-eyeY+.043*S)+(y-mouthY)*lips*mouthMask;
    u+=sign*ear*.041*S*earMask;t+=(y-eyeY)*ear*earMask;
    if(color){
     if(tint&&role==='surface')color.copy(tint);
     if(lip&&role!=='eye'&&role!=='brows'){
      // A lip surface can share a face atlas. Keep the color mask much
      // narrower than the deformation kernel around the mouth.
      const vermilion=lipMask??front*bell(A,.024)*bell((y-mouthY)/S,.0054);
      color.lerp(lip,role==='mouth'?1:clamp(vermilion*1.16,0,1))
     }
     if(role==='surface'&&cheekMask>.25&&A<.086&&Y>-.058&&Y<-.013){
      const q=Math.sin(Math.round(A*650)*35+Math.round(Y*710)*22+sign*7);
      if(x.freckles==='strong'&&q>.77)color.multiplyScalar(.46);
      if(x.freckles==='none')color.multiplyScalar(1+.18*cheekMask)
     }
    }
   }
   if(!hair&&r.regions?.hair&&role==='surface'){
    // Optional fallback on a merged head mesh. Keep the moving mask behind
    // the face and above the brows. Leave dedicated face layers untouched.
    const mask=Math.max(smooth(.070,.109,Y),1-smooth(-.064,-.019,zz/S));
    u+=mask*xx*volume;w+=mask*zz*volume;t+=mask*Math.min(0,y-eyeY-.055*S)*locks;
    if(color&&r.hairColor)color.lerp(r.hairColor,mask)
   }
   if(color&&r.eyeColor&&(role==='eye'||role==='surface')){
    const iris=front*bell((ax-eyeX)/S,.014)*bell(Y,.015);
    color.lerp(r.eyeColor,clamp(iris*1.35,0,1))
   }
   xyz(out,u*headMask,topLift+neckLength*clamp(y-neck.y,0,head.y-neck.y)+t*headMask,w*headMask);
   if(field&&!hair)field(px,y,pz,out);
   return out
  }
  if(color&&role==='surface'&&tint)color.copy(tint);
  if(color&&role==='foot'&&boot)color.copy(boot);
  if(a&&role!=='panel'){
   const {axis:b,a:start,c:end,length:len}=a;
   const qx=px-start.x,qy=y-start.y,qz=pz-start.z;
   const d=qx*b.x+qy*b.y+qz*b.z;
   const u=qx-d*b.x,vv=qy-d*b.y,w=qz-d*b.z;
   if(d>-.028&&u*u+vv*vv+w*w<.024&&X>s.shoulderW*.78){
    const f=smooth(-.028,.045,d),hand=smooth(len-.05,len+.014,d);
    const k=mix(armWidth,fingers,hand)*f,step=clamp(d,0,len)*arm+Math.max(0,d-len)*fingers;
    return xyz(out,(start.x-hip.x)*shoulder+step*b.x+u*k,
      lift+(start.y-hip.y)*torso+step*b.y+vv*k,step*b.z+w*k)
   }
  }
  // Smooth sagittal and lateral offsets through the pelvis, respecting
  // the existing leg axes. Keep foot, arm and neck anchors independent.
  function adjustDepthAndWidth(){
   if(!rings)return out;
   const t=(s.shoulderY-y)/(s.shoulderY-hip.y);
   if(t<-.09||y<s.ankle)return out;
   const l=(hip.y-y)/(hip.y-s.ankle),h=smooth(.02,.18,l);
   const fade=smooth(-.09,.14,t)*(1-smooth(.81,1,l));
   const radius=k=>mix(contour(rings,t,false,k),contour(rings,(l-.16)/.795,true,k),h);
   const cx=Math.sign(dx)*.086*h;
   const weight=fade*(1-.78*smooth(.158,.231,X));
   out.x+=(dx-cx)*radius(0)*weight;
   out.z+=dz*radius(1)*weight;
   return out
  }
  if(y<hip.y){
   if(role==='panel'){
    const taper=bell(hip.y-y,.20);
    xyz(out,dx*hips*taper,(Math.max(s.ankle,y)-s.ankle)*leg+Math.min(y,s.ankle)*shoe,dz*(fit.hipDepth==null?hips*.52:hipZ)*taper);return adjustDepthAndWidth()
   }
   const l=limbs.leftleg,h=limbs.rightleg;
   const seg=l&&h?(abs(l.a.x-px)<abs(h.a.x-px)?l:h):l||h;
   const center=seg?seg.a.x-hip.x:Math.sign(dx)*.089;
   const k=smooth(0,.14,hip.y-y),foot=smooth(0,.073,s.ankle+.071-y);
   const width=mix(mix(thigh,calf,smooth(-.06,.06,s.knee-y)),shoe,foot);
   const rad=Math.min(1,X/.065);
   xyz(out,mix(dx*hips,(center*hips+(dx-center)*width)*rad,k),
    (Math.max(s.ankle,y)-s.ankle)*leg+Math.min(y,s.ankle)*shoe,
    dz*mix(hipZ,width,k));return adjustDepthAndWidth()
  }
  const width=hips*bell(y-hip.y,.114)+waist*bell(y-s.waist,.097)+shoulder*bell(y-s.shoulderY,.102);
  const depth=width*.47+(waistZ-waist*.47)*bell(y-s.waist,.097)+
   (fit.hipDepth==null?0:hipZ-hips*.47)*bell(y-hip.y,.114);
  xyz(out,dx*width,lift+torso*(y-hip.y),dz*(depth+(dz>0?bust*bell(y-s.bust,.086):0)));return adjustDepthAndWidth()
 }
 return transform
}

function write(e,r,warp,paint){
 bind(e);
 const {o,rest,original:p,normal,skin,mat}=e,g=o.geometry;
 if(!e.pos){
  e.pos=new T.BufferAttribute(new Float32Array(p.count*3),3);
  if(normal)e.normalEdit=new T.BufferAttribute(new Float32Array(p.count*3),3)
 }
 const role=r.rank.get(mat)||e.type;
 if(paint&&mat.color&&role!=='cloth'&&(role!=='hair'||r.hairColor)&&(role!=='eye'||r.eyeColor)){
  if(!e.rgb)e.rgb=new T.BufferAttribute(new Float32Array(p.count*3),3);
  if(!e.paint){e.paint=mat.clone();e.paint.vertexColors=true;
   e.paint.onBeforeCompile=mat.onBeforeCompile;e.paint.customProgramCacheKey=mat.customProgramCacheKey
  }
  e.paint.color.copy(mat.color);o.material=e.paint;
  g.setAttribute('color',e.rgb)
 }else{
  o.material=mat;
  if(e.color)g.setAttribute('color',e.color);else g.deleteAttribute('color')
 }
 const {skinIndex:ids,skinWeight:weights}=g.attributes;
 const v=new V(),d=new V(),a=new V(),inv=new T.Matrix3(),c=new T.Color();
 const color=o.material===e.paint?c:null;
 for(let i=0;i<p.count;i++){
  if(color)c.setRGB(1,1,1);
  warp(v.fromArray(rest,i*3),d,role,color,r.starter?g.attributes._complexion?.getY(i):undefined);
  if(skin){
   for(let j=0;j<4;j++){
    const w=weights.getComponent(i,j);if(!w)continue;
    const slot=skin[ids.getComponent(i,j)].id;
    if(slot!==undefined)d.addScaledVector(r.joint[slot].delta,-w)
   }
   d.applyMatrix3(inv.fromArray(e.linear,i*9))
  }else{
   if(e.bodyId!==undefined)d.sub(r.joint[e.bodyId].delta);
   d.applyMatrix3(e.inv)
  }
  a.fromBufferAttribute(p,i).add(d);e.pos.setXYZ(i,a.x,a.y,a.z);
  if(color){
   if(e.color)c.setRGB(c.r*e.color.getX(i),c.g*e.color.getY(i),c.b*e.color.getZ(i));
   e.rgb.setXYZ(i,c.r,c.g,c.b)
  }
 }
 e.pos.needsUpdate=true;if(color)e.rgb.needsUpdate=true;
 g.setAttribute('position',e.pos);
 // Preserve the welded normals and their matching morph offsets across UV
 // seams and split wardrobe boundaries on the baked adult body.
 if(normal&&!g.attributes.portraitRest){g.setAttribute('normal',e.normalEdit);g.computeVertexNormals()}
 g.computeBoundingSphere();g.computeBoundingBox()
}
function restore(e){
 if(!e.pos)return;
 const g=e.o.geometry;
 g.setAttribute('position',e.original);
 if(e.normal)g.setAttribute('normal',e.normal);
 if(e.color)g.setAttribute('color',e.color);else g.deleteAttribute('color');
 e.o.material=e.mat;g.computeBoundingSphere();g.computeBoundingBox()
}
export function reshape(m,x){
 const r=m.rig,key=formKey(x)+x.hairTint+JSON.stringify(r.calibration)+(m.starter?x.garment+x.hairstyle:'');
 if(!x.photoFit?.relief&&r.hasPortraitFit)m.portrait?.(null);
 r.hasPortraitFit=!!x.photoFit?.relief;
 if(r.key===key)return;
 const active=!!(r.hairColor||r.eyeColor||r.starter&&Object.values(cleanFit(x.photoFit)).some(Boolean))||deltaKeys.some(k=>k!=='eyes'&&x[k]&&x[k]!=='original');
 const warp=deformation(r,x);
 for(const j of r.joint)warp(j.p,j.delta,j.bone===m.bones.leftEye||j.bone===m.bones.rightEye?'eye':'');
 for(const j of r.joint){
  j.offset.copy(j.delta);
  if(j.parent!==undefined)j.offset.sub(r.joint[j.parent].delta);
  j.offset.applyMatrix3(j.local)
 }
 const paint=!!(r.hairColor||r.eyeColor||colors[x.skin]||colors[x.lipTint]||colors[x.shoeTint]||x.freckles==='strong'||x.freckles==='none');
 for(const e of r.parts){
  if(!e.o.visible)continue;
  if(active)write(e,r,warp,paint);else restore(e)
 }
 m.pose=()=>{for(const j of r.joint)j.bone.position.add(j.offset)};
 r.warp=warp;r.key=key
}
export function releaseForm(m){
 if(!m?.rig)return;
 for(const e of m.rig.parts){
  if(e.paint){e.paint.dispose();e.o.material=e.mat}
 }
}

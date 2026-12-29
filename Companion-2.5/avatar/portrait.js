// Bone scales are relative to the loaded rest pose. Child compensation keeps hands,
// head and feet independent of limb length. Mesh landmarks are specific to Mira.
import * as T from './three.js';
const three=(a,b)=>['original',a,b];
const length=three('shorter','longer'),size=three('smaller','larger'),build=three('slim','full');
const skin={original:'#efad89',porcelain:'#ffdbbe',honey:'#d89560',bronze:'#aa6445',umber:'#79462e',espresso:'#523025'};
const lips={original:'#b54657',berry:'#88354d',nude_rose:'#ba6e63',cherry:'#bf293e',mulberry:'#632d53'};
const shoes={original:'#583945',onyx:'#2a2331',sand:'#c18b65',wine:'#743452',cream:'#e5cdae'};
const scales={stature:length,headSize:size,torso:length,arms:length,armBuild:build,hands:size,legs:length,
 thighs:build,calves:build,feet:size,neck:length};
const face={skin:Object.keys(skin),faceLength:length,eyeSize:size,eyeSpacing:three('closer','wider'),
 brows:three('lower','higher'),nose:size,cheeks:three('slim','round'),chin:length,lips:three('fine','full'),
 lipTint:Object.keys(lips),ears:size,freckles:['original','none','strong'],hairLength:length,hairVolume:build};
const scale=(k,x,range)=>1+([0,-1,1][k.indexOf(x)]||0)*range;
export function addAnatomy(m,fields){
 const b=m.bones;
 fields.headSize=size;
 if(m.starter)Object.assign(fields,{bust:build,...scales,...face,shoeTint:Object.keys(shoes)});
 else{
  // Offer only complete chains on skinned imports. Rigid attachments are not
  // assumed to be compatible with the starter's topology or local axes.
  const skinned=new Set(m.parts.flatMap(o=>o.skeleton?.bones||[]));
  for(const [key,chain] of Object.entries({arms:['UpperArm','LowerArm','Hand'],legs:['UpperLeg','LowerLeg','Foot'],
   hands:['Hand'],feet:['Foot']})){
   if(['left','right'].every(side=>chain.every(k=>skinned.has(b[side+k]))))fields[key]=scales[key]
  }
  if(skinned.has(b.spine)&&skinned.has(b.chest))fields.torso=length;
  if(skinned.has(b.hips))fields.stature=length
 }
 m.restScale=new Map([...m.cache.keys()].map(bone=>[bone,bone.scale.clone()]));
 m.baseHeight=m.stage.scale.y;
 m.baseHead=m.head;
}
export function anatomy(m,x){
 const b=m.bones;
 for(const [bone,base] of m.restScale)bone.scale.copy(base);
 const amount=(k,n)=>scale(scales[k]||face[k],x[k],n);
 const height=amount('stature',.064),leg=amount('legs',.092),arm=amount('arms',.095),torso=amount('torso',.075);
 const hand=amount('hands',.13),foot=amount('feet',.105),neck=amount('neck',.125);
 b.head.scale.multiplyScalar(amount('headSize',.057));
 b.head.scale.x*=({original:1,narrow:.95,soft:1.025,wide:1.055})[x.headShape];
 m.stage.scale.setScalar(m.baseHeight*height);
 const dx=m.starter?.19*({original:0,slim:-.045,broad:.09}[x.shoulders]):0;
 const hip=m.starter?({original:0,slim:-.04,full:.10}[x.hips]):0;
 const thick=amount('thighs',.085)*(1+hip*.55),calf=amount('calves',.10),width=amount('armBuild',.115);
 if(m.starter){
  b.spine.scale.y*=torso;
  b.neck.scale.y*=neck/torso;
  b.head.scale.y/=neck;
 }
 for(const side of ['left','right']){
  const bone=k=>b[side+k];
  bone('Hand')?.scale.multiplyScalar(hand);
  bone('Foot')?.scale.multiplyScalar(foot);
  if(!m.starter)continue;
  bone('Shoulder').scale.y/=torso;
  bone('UpperArm').scale.multiply(new T.Vector3(arm,width,width));
  bone('Hand').scale.divide(new T.Vector3(arm,width,width));
  bone('UpperLeg').scale.multiply(new T.Vector3(thick,leg,thick));
  bone('LowerLeg').scale.multiply(new T.Vector3(calf/thick,1,calf/thick));
  bone('Foot').scale.divide(new T.Vector3(calf,leg,calf))
 }
 m.pose=()=>{
  // view.js restores all cached joint positions before every pose.
  if(m.starter){
   b.hips.position.y+=.763*(leg-1)+.097*(foot-1);
   for(const side of ['left','right']){
    const dir=side==='left'?1:-1;
    b[side+'UpperArm'].position.x+=dx*dir;
    b[side+'UpperLeg'].position.x+=.089*hip*dir;
    b[side+'Eye'].position.x+=dir*.046*(amount('eyeSpacing',.1)-1);
    b[side+'Eye'].position.z-=.021*(amount('eyeSpacing',.1)-1)
   }
  }else{
   for(const side of ['left','right']){
    for(const k of ['LowerArm','Hand'])b[side+k]?.position.multiplyScalar(arm);
    for(const k of ['LowerLeg','Foot'])b[side+k]?.position.multiplyScalar(leg)
   }
   if(b.chest)b.chest.position.multiplyScalar(torso);
   if(x.legs)b.hips.position.y+=.76*(leg-1)/m.baseHeight
  }
 };
 if(!m.starter)return;
 b.head.scale.y*=amount('faceLength',.048);
 const eye=amount('eyeSize',.105),spacing=amount('eyeSpacing',.1),chin=amount('chin',.09);
 for(const o of m.shell.original){
  const k=o.name.split('_')[0],mat=o.material,name=mat.name;
  if(name==='skin')mat.color.set(skin[x.skin]);
  if(name==='lips'||name==='lipLight')mat.color.set(lips[x.lipTint]).multiplyScalar(name==='lipLight'?1.37:1);
  if(name==='shoes')mat.color.set(shoes[x.shoeTint]);
  if(o.parent!==b.head&&o.parent!==b.leftEye&&o.parent!==b.rightEye)continue;
  const g=o.geometry;
  if(!g.boundingBox)g.computeBoundingBox();
  const center=g.boundingBox.getCenter(new T.Vector3());
  const sign=Math.sign(center.x),dx=sign*.046*(spacing-1);
  function stretch(a,c,d,origin=center){
   o.scale.set(a,c,d);
   o.position.copy(origin).multiply(new T.Vector3(1-a,1-c,1-d))
  }
  if(['eye','eyeliner'].includes(k)){
   const attached=o.parent!==b.head;
   stretch(eye,eye,1,attached?new T.Vector3():new T.Vector3(sign*.046,.109,.099));
   if(!attached){o.position.x+=dx;o.position.z-=.021*(spacing-1)}
  }else if(k==='brow'){
   o.position.y=({original:0,lower:-.005,higher:.007})[x.brows];
   o.position.x=dx;o.position.z=-.021*(spacing-1)
  }else if(k==='nose'||k==='warm'&&Math.abs(center.x)<.02){
   const f=amount('nose',.23);stretch(f,f,f,new T.Vector3(0,.075,.108))
  }else if(k==='skin'||k==='warm'){
   const f=amount('ears',.16);stretch(f,f,f)
  }else if(k==='lip'||k==='smile'){
   const f=amount('lips',.21);stretch(1+(f-1)*.6,f,1,new T.Vector3(0,.04,.108));
   o.position.y-=.025*(chin-1)
  }else if(k==='freckle'){
   o.visible=x.freckles!=='none';
   const f=x.freckles==='strong'?1.55:1;stretch(f,f,f)
  }else if(k==='face'){
   const pos=g.attributes.position,base=o.userData.faceBase??=pos.array.slice();
   for(let i=0;i<pos.count;i++){
    const y=base[3*i+1],weight=Math.exp(-(((y-.065)/.035)**2));
    pos.setXYZ(i,base[3*i]*(1+(amount('cheeks',.055)-1)*weight),y+Math.min(0,y-.07)*(chin-1),base[3*i+2])
   }
   pos.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere()
  }else if(['length','wave','bob','bun','crown','cap'].includes(k)){
   const f=amount('hairVolume',.072);
   stretch(f,['length','wave','bob'].includes(k)?amount('hairLength',.18):1,f,new T.Vector3(0,.18,0))
  }
 }
}

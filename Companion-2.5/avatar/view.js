import {prepareSkin} from './skin.js';
import {prepareEyes,updateEyes} from './eyes.js';
import {prepareHair,updateHair} from './hair.js';
import * as T from './three.js';
import {glide,frameDue,capturePose,details,attention,moveBody,moveFace,orbitGaze,focus} from './motion.js';
import {capture,releaseForm} from './form.js';
import {seatPattern} from './panels.js';
import {GLTFLoader} from './loader.js';
const clamp=T.MathUtils.clamp;
const aliases={joy:'happy',sorrow:'sad',fun:'relaxed',a:'aa',i:'ih',u:'ou',e:'ee',o:'oh',blink_l:'blinkLeft',blink_r:'blinkRight',
 lookleft:'lookLeft',lookright:'lookRight',lookup:'lookUp',lookdown:'lookDown'};
const movement={blink_left:'blinkLeft',blink_right:'blinkRight',eyeBlinkLeft:'blinkLeft',eyeBlinkRight:'blinkRight',
 look_left:'lookLeft',look_right:'lookRight',look_up:'lookUp',look_down:'lookDown'};
function verify(buf){
 const h=new DataView(buf);
 if(buf.byteLength>67108864||h.getUint32(0,true)!==0x46546c67||h.getUint32(4,true)!==2||h.getUint32(8,true)!==buf.byteLength)throw Error('Export a binary .vrm first.');
 const n=h.getUint32(12,true);
 if(n>12582912)throw Error('Too much metadata.');
 const j=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,n)));
 const e=j.extensions||{};
 if(!(e.VRMC_vrm||e.VRM)||!j.meshes?.length||j.buffers?.length!==1)throw Error('No VRM avatar detected.');
 if([...j.buffers,...(j.images||[])].some(x=>'uri' in x))throw Error('Embedded files only.');
 if((j.images?.length||0)>128||j.nodes?.length>5000||(j.accessors||[]).reduce((a,x)=>a+x.count,0)>26000000)throw Error('Reduce textures or mesh complexity before importing.');
 return j;
}
// Limit decoded texture uploads while the model shares the graphics card.
function fitTextures(parts){
 const sources=new Set();
 for(const obj of parts)for(const map of Object.values(obj.material))
  if(map?.isTexture&&map.image?.width&&map.image.height)sources.add(map.source);
 const pixels=[...sources].reduce((sum,s)=>sum+s.data.width*s.data.height,0);
 const ratio=Math.min(1,Math.sqrt((12*1024*1024)/Math.max(pixels,1)));
 let resized=false,total=0;
 for(const src of sources){
  const im=src.data,w=im.width,h=im.height;
  const scale=Math.min(ratio,2048/w,2048/h);
  if(scale<1){
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.floor(w*scale));canvas.height=Math.max(1,Math.floor(h*scale));
   const g=canvas.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(im,0,0,canvas.width,canvas.height);
   src.data=canvas;src.needsUpdate=true;resized=true
  }
  total+=src.data.width*src.data.height
 }
 return {resized,mib:Math.ceil(total*16/3/1048576)}
}
export async function parse(buf,starter){
 const json=verify(buf),e=json.extensions,v=e.VRMC_vrm||e.VRM;
 const manager=new T.LoadingManager();
 manager.setURLModifier(s=>{if(!s.startsWith('blob:'))throw Error('External model content blocked.');return s});
 const g=await new GLTFLoader(manager).parseAsync(buf,'');
 const root=g.scene,objects=new Map(),meshes=new Map(),parts=[],cache=new Map();
 // Only the packaged model can supply local wardrobe variants. An imported
 // file always renders its own default scene and never drives wardrobe code.
 const wardrobe=starter?json.asset.extras?.atelier:null;
 if(wardrobe){
  for(const key of Object.keys(wardrobe.variants)){
   const index=Number(key);
   if(json.scenes[json.scene].nodes.includes(index))continue;
   const slot=await g.parser.getDependency('node',index);
   slot.visible=false;root.add(slot)
  }
 }
 root.traverse(o=>{
  const link=g.parser.associations.get(o)||{};
  if(link.nodes!==undefined)objects.set(link.nodes,o);
  if(o.isMesh){
   parts.push(o);
   if(link.meshes!==undefined){if(!meshes.has(link.meshes))meshes.set(link.meshes,[]);meshes.get(link.meshes).push(o)}
   o.frustumCulled=false;
   const m=o.material;o.userData={};if(m)m.userData={};
   if(wardrobe&&m.name.startsWith('cloth_')&&m.isMeshStandardMaterial&&!m.isMeshPhysicalMaterial){
    const cloth=new T.MeshPhysicalMaterial();
    T.MeshStandardMaterial.prototype.copy.call(cloth,m);
    cloth.defines={STANDARD:'',PHYSICAL:''};
    o.material=cloth;m.dispose()
   }
   if(wardrobe&&/^eye(brow|lashes)/.test(m.name)){
    m.transparent=true;m.depthWrite=false;m.alphaTest=.015;m.roughness=.86;
    o.renderOrder=2
   }
   if(wardrobe&&m.name.startsWith('hair_')){
    m.alphaToCoverage=true;m.alphaTest=.23
   }
   // Preserve authored PBR factors and maps, including metal accessories.
   // VRM 0.x exports without any metallic data often carry only a diffuse tint.
   const authored=json.materials?.[g.parser.associations.get(m)?.materials]?.pbrMetallicRoughness;
   if(e.VRM&&m?.isMeshStandardMaterial&&authored?.metallicFactor==null&&!m.metalnessMap)m.metalness=0;
  }
 });
 // Keep the left and right smile controls independent for the gentle,
 // asymmetric expression. The bindings follow every contributing mesh.
 const bones={};
 for(const [k,rec] of Object.entries(v.humanoid?.humanBones||{})){
  const obj=objects.get(rec.node);
  if(obj){bones[rec.bone||k]=obj;cache.set(obj,{q:obj.quaternion.clone(),p:obj.position.clone()})}
 }
 if(!bones.head||!bones.hips||!parts.length){release(root);throw Error('A humanoid VRM with hips and head is required.')}
 const exp=Object.create(null);
 function add(key,obj,i,weight){
  if(!obj?.morphTargetInfluences||!(i in obj.morphTargetInfluences))return;
  (exp[key]??=[]).push({obj,i,weight});
 }
 for(const [k,expression] of Object.entries({...v.expressions?.preset,...v.expressions?.custom})){
  for(const b of expression.morphTargetBinds||[])objects.get(b.node)?.traverse(o=>add(k,o,b.index,b.weight??1))
 }
 for(const group of v.blendShapeMaster?.blendShapeGroups||[]){
  const k=group.presetName==='unknown'?group.name:group.presetName;
  for(const b of group.binds||[])for(const o of meshes.get(b.mesh)||[])add(Object.hasOwn(aliases,k)?aliases[k]:k,o,b.index,b.weight/100)
 }
 // Preserve prepared shape keys even when the author omitted an expression binding.
 {
  const used=new Map();
  for(const binds of Object.values(exp))for(const {obj,i} of binds){if(!used.has(obj))used.set(obj,new Set());used.get(obj).add(i)}
  for(const obj of parts)for(const [name,i] of Object.entries(obj.morphTargetDictionary||{})){
   if(used.get(obj)?.has(i))continue;
   if(Object.hasOwn(movement,name))add(movement[name],obj,i,1);
   else if(/jaw|chin|cheek|nose|shoulder|waist|hip|shape|muscl|body|width|height|earsize|eyesize|hair|bangs|lip|bust|chest|thigh|calf|torso|neck|arm|leg|brow|face|lash|mouthsize/i.test(name))add(name,obj,i,1)
  }
 }
 if(wardrobe){
  for(const o of parts)for(const key of details){
   const i=o.morphTargetDictionary?.[key];if(i!==undefined)add(key,o,i,1)
  }
 }
 if(!e.VRMC_vrm)root.rotation.y=Math.PI;
 const box=new T.Box3().setFromObject(root,true),height=box.max.y-box.min.y;
 if(!Number.isFinite(height)||height<.01||height>100){release(root);throw Error('Check the model scale and geometry.')}
 const stage=new T.Group();stage.add(root);stage.scale.setScalar(1.72/height);root.position.y-=box.min.y;
 stage.updateMatrixWorld(true);
 const head=bones.head.getWorldPosition(new T.Vector3()).y;
 const rig=capture(stage,bones,parts,starter);
 // Rotate arms in world space, allowing for different local bone axes.
 for(const side of ['left','right']){
  const b=bones[side+'UpperArm'],c=bones[side+'LowerArm'];if(!b||!c)continue;
  const axis=c.getWorldPosition(new T.Vector3()).sub(b.getWorldPosition(new T.Vector3())).normalize();
  if(Math.abs(axis.x)<.7)continue;
  const delta=new T.Quaternion().setFromUnitVectors(axis,new T.Vector3(.23*Math.sign(axis.x),-.97,.046).normalize());
  const inv=b.parent.getWorldQuaternion(new T.Quaternion()).invert();
  b.quaternion.premultiply(inv.multiply(delta).multiply(b.parent.getWorldQuaternion(new T.Quaternion())));
  cache.get(b).q.copy(b.quaternion)
 }
 // Exported joints need not use the same local axes as the stage.
 for(const [bone,c] of cache){
  const inv=bone.getWorldQuaternion(new T.Quaternion()).invert();
  c.axes=[new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1)].map(v=>v.applyQuaternion(inv))
 }
 const model={stage,parts,bones,cache,exp,head,starter,wardrobe,rig,textures:fitTextures(parts),version:e.VRMC_vrm?'1.0':'0.x',extra:{},name:String(v.meta?.name||v.meta?.title||'Imported character').slice(0,60)};
 if(wardrobe){
  prepareSkin(model);prepareEyes(model);prepareHair(model,json);
  if(model.updateHair)model.textures.mib+=Math.ceil(640*640*16/3/1048576)
 }
 return model
}
function release(node){
 const seen=new Set();
 node.traverse(o=>{if(!o.isMesh)return;o.geometry.dispose();o.skeleton?.dispose();for(const m of [].concat(o.material||[])){
  for(const x of Object.values(m))if(x?.isTexture&&!seen.has(x)){seen.add(x);x.dispose();x.image?.close?.()}
  m.dispose()
 }})
}
export function dispose(m){if(m){m.portrait?.(null);m.releasePattern?.();m.releaseHair?.();releaseForm(m);m.cleanup?.();m.releaseCut?.();release(m.stage)}}

// Measure the posed surface once per look or stance, before idle motion. Bounds
// include visible accessories and fitted panels. Some exports share attributes
// across primitives, so ignore vertices outside the active index buffer.
export function measureFrame({stage,bones,wardrobe}){
 stage.updateMatrixWorld(true);
 const position=b=>new T.Vector3().setFromMatrixPosition(b.matrixWorld);
 const pivot=position(bones.hips),head=position(bones.head);
 const eyes=bones.leftEye&&bones.rightEye?
  (position(bones.leftEye).y+position(bones.rightEye).y)/2:head.y+.09;
 let top=-Infinity,bottom=Infinity,radius=0,crown=0;
 const p=new T.Vector3();
 stage.traverseVisible(o=>{
  if(!o.isMesh||!o.geometry.attributes.position||o.material?.visible===false)return;
  const {index,attributes:{position}}=o.geometry,seen=index?new Uint8Array(position.count):null;
  const count=index?index.count:position.count;
  for(let j=0;j<count;j++){
   const i=index?index.getX(j):j;
   if(seen){if(seen[i])continue;seen[i]=1}
   o.getVertexPosition(i,p).applyMatrix4(o.matrixWorld);
   top=Math.max(top,p.y);bottom=Math.min(bottom,p.y);
   radius=Math.max(radius,(p.x-pivot.x)**2+(p.z-pivot.z)**2);
   if(p.y>=head.y-.035)crown=Math.max(crown,(p.x-head.x)**2+(p.z-head.z)**2);
  }
 });
 if(!Number.isFinite(top+bottom+radius+crown+eyes)||top<=bottom)throw Error('Check visible avatar geometry.');
 return {top,bottom,eyes,pivot,head,portrait:!!wardrobe,radius:Math.sqrt(radius),crown:Math.sqrt(crown)}
}

// A cylinder around the resting pose fits every orbit without a zoom pulse.
// In portrait the eyes sit near the upper third unless hair needs more room.
export function frameCamera(camera,bounds,full,yaw,detail=false){
 const {top,bottom,pivot,head,eyes,radius,crown}=bounds;
 const anchor=full?pivot:head,c=Math.cos(yaw),s=Math.sin(yaw);
 const slope=Math.tan(camera.fov*Math.PI/360),horizontal=.92*slope*camera.aspect;
 const widthFit=(full?radius:crown)*Math.hypot(1,1/horizontal);
 const distance=full?Math.max(widthFit,radius+(top-bottom)/(.92*2*slope)):
  Math.max(widthFit,bounds.portrait?(detail?.84:1.23):1.68,crown+(top-eyes)/((detail?.82:.72)*slope));
 const center=full?(top+bottom)/2:Math.max(eyes-(detail?.29:.34)*distance*slope,top-.90*(distance-crown)*slope);
 camera.position.set(c*anchor.x+s*anchor.z,center,distance+c*anchor.z-s*anchor.x)
}

// Each tone has its own combination of supported presets, head roll and pitch.
// No expression is required. An explicit choice always replaces automatic cues.
const tones={
 open:      [{},0,0],
 playful:   [{happy:.40,surprised:.08},-.064,-.018],
 quiet:     [{relaxed:.28},.012,.027],
 tender:    [{relaxed:.27,happy:.22},.054,.015],
 curious:   [{surprised:.24},.073,-.031],
 reflective:[{relaxed:.14,sad:.07},-.023,.042],
 delighted: [{happy:.61,surprised:.12},.024,-.042],
 concerned: [{sad:.24,surprised:.09},.038,.019],
 relieved:  [{relaxed:.38,happy:.11},-.016,.008],
 contrite:  [{sad:.29},-.032,.067]
};
export function expressionTarget(expression,tone,exp){
 const [mix,roll,pitch]=expression==='auto'?
  (Object.hasOwn(tones,tone)?tones[tone]:tones.open):
  [expression&&expression!=='neutral'?{[expression]:expression==='surprised'?.4:.76}:{},0,0];
 const weights={};
 for(const [name,value] of Object.entries(mix)){
  if(exp[name]?.length)weights[name]=value;
 }
 if(expression==='auto'&&!Object.keys(weights).length){
  if(mix.happy&&exp.relaxed?.length)weights.relaxed=mix.happy*.65;
  else if(mix.relaxed&&!mix.sad&&exp.happy?.length)weights.happy=mix.relaxed*.35
 }
 return {weights,roll,pitch,manual:expression!=='auto'}
}
const ease=(value,target,dt,speed)=>value+(target-value)*(1-Math.exp(-speed*dt));
export function presence(random=Math.random,fluid=false){
 return {time:0,random,speeds:fluid?{}:null,microX:0,microY:0,blinkAt:2+random()*3,blinkDuration:.18,glanceAt:2+random()*2,glance:0,
  fixAt:.72+random()*.56,fixX:0,fixY:0,returned:-10,
  eyeX:0,eyeY:0,headX:0,headY:0,roll:0,pitch:0,face:{},mouth:0}
}
export function advancePresence(a,dt,target,x,y,mouth,held){
 if(held){
  if(a.speeds){a.speeds={};a.microX=a.microY=a.fixX=a.fixY=0}
  a.roll=target.roll;a.pitch=target.pitch;a.face={...target.weights};
  a.eyeX=a.eyeY=a.headX=a.headY=a.mouth=0;
  return 0
 }
 dt=clamp(dt,0,.10);
 a.time+=dt;
 const blink=attention(a);
 const glance=a.focusUntil>a.time?0:a.glance;
 if(a.speeds){
  glide(a,'fixX',a.microX,dt,68);glide(a,'fixY',a.microY,dt,66);
  glide(a,'eyeX',x+glance,dt,55);glide(a,'eyeY',y+Math.abs(glance)*.32,dt,51);
  glide(a,'headX',x+glance*.35,dt,10);glide(a,'headY',y*.6,dt,10);
  glide(a,'roll',target.roll,dt,7);glide(a,'pitch',target.pitch,dt,7)
 }else{
  a.eyeX=ease(a.eyeX,x+glance,dt,25);
  a.eyeY=ease(a.eyeY,y+Math.abs(glance)*.32,dt,23);
  a.headX=ease(a.headX,x+glance*.35,dt,5);
  a.headY=ease(a.headY,y*.6,dt,5);
  a.roll=ease(a.roll,target.roll,dt,3.2);
  a.pitch=ease(a.pitch,target.pitch,dt,3.2);
 }
 a.mouth=ease(a.mouth,mouth,dt,mouth>a.mouth?34:21);
 if(target.manual)a.face={...target.weights};
 else for(const name of ['happy','relaxed','sad','surprised','angry'])
  a.face[name]=ease(a.face[name]||0,target.weights[name]||0,dt,5);
 return blink
}
function applyWeights(exp,values){
 for(const list of Object.values(exp))for(const {obj,i} of list)obj.morphTargetInfluences[i]=0;
 for(const [k,v] of Object.entries(values))for(const {obj,i,weight} of exp[k]||[])
  obj.morphTargetInfluences[i]=clamp(obj.morphTargetInfluences[i]+v*weight,0,1)
}
export function viewer(host,fail){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:false});
 const canvas=renderer.domElement;host.replaceChildren(canvas);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(frame);fail('3D rendering paused. Reload the page to retry.')});
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(25,1,.02,50);
 const ambient=new T.HemisphereLight(0xfff3eb,0xe0c3ce,1.24);scene.add(ambient);
 const light=(color,power,x,y,z)=>{const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l);return l};
 const key=light(0xffefda,2.26,3.9,3,4),rim=light(0xffc397,2.33,-2,3,-3),fill=light(0xd0e1ff,.64,-4,1.6,2);
 scene.add(key.target);
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 const shadow=key.shadow;
 shadow.mapSize.set(1024,1024);shadow.bias=-.00018;shadow.normalBias=.0016;shadow.intensity=.58;
 function lighting(m){
  const studio=!!m.wardrobe;
  key.castShadow=renderer.shadowMap.enabled=studio;
  key.target.position.y=studio?1.36:0;
  key.position.set(...(studio?[3.55,4.5,4.2]:[3.9,3,4]));
  key.color.setHex(studio?0xfff2e5:0xffefda);key.intensity=studio?2.87:2.26;
  rim.position.set(...(studio?[-2.5,2.7,-3.8]:[-2,3,-3]));
  rim.color.setHex(studio?0xffbd96:0xffc397);rim.intensity=studio?3.65:2.33;
  fill.intensity=studio?.52:.64;ambient.intensity=studio?.83:1.24;
  if(studio)for(const o of m.parts){
   const name=o.material.name;
   o.receiveShadow=true;
   o.castShadow=/^(body|cloth_|hair_)/.test(name)
  }
 }
 let detail=false,live=null,measuring=false;
 function replaceLive(next){
  if(live===next)return;
  live?.dispose();live=next;dirty=true;blend=null;clock={};last=0;
  a=presence(Math.random,!!m?.wardrobe);
  canvas.dataset.surface=live?'reconstructed':'wardrobe'
 }
 let dirty=true,last=0,full=false,m=null,yaw=0,drag=null,gaze=0,vertical=0,held=false,check='stand',look={},tone='',sound=null,voice=false,frame=0;
 let bounds=null,a=presence(),clock={},blend=null,rendered=false;
 function detach(){
  if(!sound)return;
  const {node,an}=sound;
  node.removeEventListener('ended',detach);
  // Remove just the analysis tap. The caller owns the audible connection.
  try{node.disconnect(an)}catch(e){if(e.name!=='InvalidAccessError')throw e}
  sound=null
 }
 function draw(dt){
  if(!m||!host.clientWidth||!host.clientHeight||document.hidden)return;
  const w=host.clientWidth,h=host.clientHeight,scale=Math.min(1.6,devicePixelRatio,(m.wardrobe?1440:980)/Math.max(w,h));
  if(canvas.width!==Math.floor(w*scale)||canvas.height!==Math.floor(h*scale)){
   dirty=true;renderer.setSize(w*scale,h*scale,false);camera.aspect=w/h;camera.updateProjectionMatrix()
  }
  if(held&&!dirty)return;
  dirty=false;
  const t=held?0:a.time;
  const {bones,cache,exp,stage}=m;
  let mouth=0;
  if(sound&&!held){
   const {an,pcm,spectrum,rate}=sound;
   an.getFloatTimeDomainData(pcm);an.getFloatFrequencyData(spectrum);
   mouth=vowelFrame(a,pcm,spectrum,rate,dt)
  }else if(voice&&!held)mouth=.12+.54*Math.abs(Math.sin(13*t+.55*Math.sin(4*t)));
  const target=expressionTarget(look.expression,tone,exp);
  const orbit=m.wardrobe&&!target.manual&&!held?orbitGaze(yaw):0;
  const blink=advancePresence(a,dt,target,gaze+orbit,vertical,mouth,held);
  const value={...m.extra,...a.face,blink,blinkLeft:exp.blink?0:blink,blinkRight:exp.blink?0:blink};
  if(live){
   live.pose(a,look,check,held,blink,true);
   renderer.render(live.scene,live.frame(camera.aspect,full,detail,yaw,check));
   return
  }
  for(const [b,c] of cache){b.quaternion.copy(c.q);b.position.copy(c.p)}
  m.pose?.();
  const rotate=(bone,axis,angle)=>{if(bone)bone.rotateOnAxis(cache.get(bone).axes[axis],angle)};
  const stance=check;
  const wave=held?.82:Math.sin(t*3.1);
  const seated=stance==='sit',walking=stance==='walk';
  if(stance==='lean')rotate(bones.spine,0,.15);
  if(seated)bones.hips.position.y-=.355/stage.scale.y;
  for(const side of ['left','right']){
   const dir=Math.sign((m.rig.loc[side+'UpperArm']?.x??0)-m.rig.hip.x)||(side==='left'?1:-1),step=wave*dir;
   const arm=bones[side+'UpperArm'],thigh=bones[side+'UpperLeg'],knee=bones[side+'LowerLeg'];
   if(stance==='reach')rotate(arm,2,dir*2.02);
   else if(m.draft?.meshes.length&&arm)rotate(arm,2,dir*(seated?.41:.105));
   if(m.wardrobe){
    if(seated)rotate(arm,0,-.20);
    rotate(bones[side+'LowerArm'],0,seated?-1.10:-.17);
    rotate(bones[side+'Hand'],2,-dir*.065);
    for(const digit of ['Index','Middle','Ring','Little']){
     rotate(bones[side+digit+'Proximal'],2,-dir*.21);
     rotate(bones[side+digit+'Intermediate'],2,-dir*.27)
    }
   }
   if(walking&&!m.wardrobe){rotate(thigh,0,.25*step);rotate(knee,0,.25*Math.max(0,step));rotate(arm,1,.25*wave)}
   if(seated){rotate(thigh,0,-1.48);rotate(knee,0,1.51);rotate(arm,1,-dir*(m.wardrobe?.49:.42))}
  }
  m.drape?.(seated);
  seatPattern(m,seated);
  if(!bounds){
   stage.rotation.y=0;
   applyWeights(exp,m.extra);
   updateHair(m,0,true);
   bounds=measureFrame(m)
  }
  if(m.wardrobe){
   moveBody(m,a,stance,held);
   moveFace(m,a,look,held,value)
  }else{
   const tilt=look.pose==='inquisitive'?.095:look.pose==='gentle'?-.066:0;
   if(bones.chest)bones.chest.position.y+=.003*Math.sin(1.57*t+.14*Math.sin(.53*t))/stage.scale.y;
   rotate(bones.head,1,.024*Math.sin(t*.72)+a.headX);
   rotate(bones.head,2,.017*Math.sin(t*.87)+tilt+(tilt?0:a.roll));
   rotate(bones.head,0,.013*Math.sin(t*1.61)+a.headY+(look.pose==='gentle'?.05:a.pitch));
   const gx=a.eyeX-.55*a.headX,gy=a.eyeY-.5*a.headY;
   if(bones.leftEye&&bones.rightEye){
    for(const k of ['leftEye','rightEye']){
     rotate(bones[k],1,gx);rotate(bones[k],0,gy)
    }
   }else{
    value[gx>=0?'lookLeft':'lookRight']=Math.min(.6,Math.abs(gx)*3.1);
    value[gy>=0?'lookDown':'lookUp']=Math.min(.5,Math.abs(gy)*3.5)
   }
  }
  mixMouth(a,exp,value);
  applyWeights(exp,value);
  updateEyes(m,dt,held);
  stage.rotation.y=yaw+(held||m.wardrobe?0:.021*Math.sin(t*.55));
  frameCamera(camera,bounds,full,yaw,detail);
  if(blend&&!blend(Math.min(dt,.1)))blend=null;
  updateHair(m,dt,held);
  if(m.wardrobe){
   const range=full?1.34:.58;
   const c=shadow.camera;
   if(c.top!==range){
    c.top=c.right=range;c.left=c.bottom=-range;c.near=3;c.far=10;c.updateProjectionMatrix();
   }
   const y=full?.9:1.36;key.target.position.y=y;key.position.y=y+3.14
  }
  renderer.render(scene,camera);rendered=true
 }
 function loop(ts){
  frame=requestAnimationFrame(loop);
  if(measuring||!frameDue(clock,ts,!!m?.wardrobe))return;
  const dt=last&&ts-last>250?(live&&ts-last<2000?.075:0):Math.min((ts-last)*.001,.1);
  last=ts;
  try{draw(dt)}catch(e){cancelAnimationFrame(frame);fail('The renderer stopped. Check model compatibility.')}
 }
 canvas.onpointerdown=e=>{drag=e.clientX;canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{
  dirty=true;
  if(drag!==null){yaw+=(e.clientX-drag)*.012;drag=e.clientX}
  else{
   if(m?.wardrobe&&!held)focus(a);
   gaze=clamp(e.offsetX/canvas.clientWidth-.5,-.5,.5)*.22;
   vertical=clamp(e.offsetY/canvas.clientHeight-.5,-.5,.5)*.14
  }
 };
 canvas.onlostpointercapture=canvas.onpointerup=()=>drag=null;canvas.onpointerleave=()=>{gaze=vertical=0;dirty=true};
 return {
  live:replaceLive,
  // Free rendering time for local detection without changing user pause state.
  measuring(active){measuring=active;if(!active){dirty=true;last=0;clock={}}},
  put(x){replaceLive(null);dirty=true;bounds=null;a=presence(Math.random,!!x.wardrobe);blend=null;rendered=false;clock={};last=0;if(m){scene.remove(m.stage);dispose(m)}m=x;lighting(m);scene.add(m.stage);yaw=0;this.show(true)},
  detail(yes){dirty=true;detail=!!yes},
  show(yes){dirty=true;cancelAnimationFrame(frame);if(yes)frame=requestAnimationFrame(loop)},
  fit(v){
   dirty=true;
   if(v!==check){
    // Sitting switches to a separate lap mesh and weighting immediately.
    blend=!live&&m?.wardrobe&&rendered&&!held&&v!=='sit'&&check!=='sit'?capturePose(m,camera):null;
    bounds=null;check=v
   }
   if(check!=='stand')full=true;
   return full
  },
  look(x,feel){dirty=true;if(look!==x)bounds=null;look=x;tone=feel},
  // SpeechSynthesis supplies start/end events but no PCM for this analyser.
  voice(v){if(v&&!voice&&m?.wardrobe&&!held)focus(a,true);voice=v;if(v)a.vowels=null},
  audio(node,ctx){
   detach();voice=false;a.vowels=null;
   if(m?.wardrobe&&!held)focus(a,true);
   const an=ctx.createAnalyser(),rate=ctx.sampleRate;
   // About 22 ms per window. Keep the spectral resolution similar across devices.
   an.fftSize=2**clamp(Math.round(Math.log2(rate*.022)),5,15);
   an.smoothingTimeConstant=0;
   sound={node,an,rate,pcm:new Float32Array(an.fftSize),spectrum:new Float32Array(an.frequencyBinCount)};
   node.connect(an);node.addEventListener('ended',detach)
  },
  quiet(){detach();voice=false;a.mouth=0;a.vowels=null},pause(){dirty=true;blend=null;return held=!held},zoom(){dirty=true;return full=!full},center(){dirty=true;yaw=gaze=vertical=0},
  close(){replaceLive(null);cancelAnimationFrame(frame);detach();dispose(m);m=null;shadow.dispose();renderer.dispose();canvas.remove()}
 }
}

// Approximate VRM vowels by two broad resonances in Hz. This is an acoustic
// gesture estimate. It has no transcript or phoneme timing information.
const formants={aa:[780,1280],ih:[300,2470],ou:[320,850],ee:[510,1970],oh:[530,990]};
const vowels=Object.keys(formants);
export function vowelFrame(a,pcm,spectrum,rate,dt){
 let sum=0,power=0;
 for(const x of pcm){sum+=x;power+=x*x}
 const rms=Math.sqrt(Math.max(0,power/pcm.length-(sum/pcm.length)**2));
 if(rms<=.006)return 0;
 const hz=rate/(2*spectrum.length);
 // Score the nearest peaks in decibels with a soft distance penalty. A small
 // high-frequency lift compensates for the usual drop across vocal harmonics.
 function peak(center,width,min,max){
  let best=-100;
  for(let i=Math.ceil(min/hz);i<spectrum.length&&i*hz<=max;i++){
   const f=i*hz;
   best=Math.max(best,spectrum[i]+5*Math.log2(f/500)-6*((f-center)/width)**2)
  }
  return best
 }
 const scores={};
 let best=-Infinity,total=0;
 for(const key of vowels){
  const [low,high]=formants[key];
  scores[key]=peak(low,150,180,1050)+peak(high,265,700,3200);
  best=Math.max(best,scores[key])
 }
 if(best<=-155)return 0;
 for(const key of vowels)total+=(scores[key]=Math.exp((scores[key]-best)/4));
 // Smooth articulation separately from the RMS envelope in advancePresence.
 for(const key of vowels){
  const target=scores[key]/total;
  scores[key]=ease(a.vowels?.[key]??target,target,clamp(dt,0,.1),28)
 }
 a.vowels=scores;
 return .84*Math.sqrt(clamp((rms-.006)/.14,0,1))
}

export function mixMouth(a,exp,value){
 if(a.mouth<.003){a.vowels=null;return}
 const fallback=vowels.find(k=>exp[k]?.length);
 const budget=Math.min(.84,a.mouth,Math.max(0,1-(value.jawOpen||0)));
 if(fallback){
  // Put unsupported shapes into one available channel, preferably aa.
  value[fallback]=budget;
  if(a.vowels)for(const key of vowels)if(key!==fallback&&exp[key]?.length){
   value[key]=a.vowels[key]*budget;
   value[fallback]-=value[key]
  }
 }else if(exp.jawOpen?.length&&!value.jawOpen)value.jawOpen=budget*.78;
 else return;
 for(const key of ['happy','relaxed','surprised','sad','angry'])if(value[key])value[key]*=1-budget
}

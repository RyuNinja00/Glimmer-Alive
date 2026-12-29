import * as T from './three.js';
import {capture,releaseForm} from './form.js';
import {seatPattern} from './panels.js';
import {GLTFLoader} from './loader.js';
const clamp=T.MathUtils.clamp;
const aliases={joy:'happy',sorrow:'sad',fun:'relaxed',a:'aa',o:'oh'};
const words={playful:'happy',quiet:'relaxed',tender:'happy',curious:'surprised',reflective:'relaxed',open:'neutral'};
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
 root.traverse(o=>{
  const link=g.parser.associations.get(o)||{};
  if(link.nodes!==undefined)objects.set(link.nodes,o);
  if(o.isMesh){
   parts.push(o);
   if(link.meshes!==undefined){if(!meshes.has(link.meshes))meshes.set(link.meshes,[]);meshes.get(link.meshes).push(o)}
   o.frustumCulled=false;
   const m=o.material;o.userData={};if(m)m.userData={};
   if(m?.color){m.metalness=0;m.roughness=.78}
  }
 });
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
  for(const b of group.binds||[])for(const o of meshes.get(b.mesh)||[])add(aliases[k]||k,o,b.index,b.weight/100)
 }
 // Preserve prepared shape keys even when the author omitted an expression binding.
 if(!starter){
  const used=new Map();
  for(const binds of Object.values(exp))for(const {obj,i} of binds){if(!used.has(obj))used.set(obj,new Set());used.get(obj).add(i)}
  for(const obj of parts)for(const [name,i] of Object.entries(obj.morphTargetDictionary||{})){
   if(!used.get(obj)?.has(i)&&/jaw|chin|cheek|nose|shoulder|waist|hip|shape|muscl|body|width|height|earsize|eyesize|hair|bangs|lip|bust|chest|thigh|calf|torso|neck|arm|leg|brow|face|lash|mouthsize/i.test(name))add(name,obj,i,1)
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
  c.axes=[new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1)].map(v=>starter?v:v.applyQuaternion(inv))
 }
 return {stage,parts,bones,cache,exp,head,starter,rig,textures:fitTextures(parts),version:e.VRMC_vrm?'1.0':'0.x',extra:{},name:String(v.meta?.name||v.meta?.title||'Imported character').slice(0,60)}
}
function release(node){
 const seen=new Set();
 node.traverse(o=>{if(!o.isMesh)return;o.geometry.dispose();o.skeleton?.dispose();for(const m of [].concat(o.material||[])){
  for(const x of Object.values(m))if(x?.isTexture&&!seen.has(x)){seen.add(x);x.dispose();x.image?.close?.()}
  m.dispose()
 }})
}
export function dispose(m){if(m){m.releasePattern?.();releaseForm(m);m.cleanup?.();m.releaseCut?.();release(m.stage)}}
export function viewer(host,fail){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:false});
 const canvas=renderer.domElement;host.replaceChildren(canvas);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(frame);fail('3D rendering paused. Reload the page to retry.')});
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(25,1,.02,50);
 scene.add(new T.HemisphereLight(0xfff4e8,0xecaac3,1.48));
 const light=(color,power,x,y,z)=>{const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l)};
 light(0xffead7,2.03,2,3,4);light(0xffd9bb,2.8,-2,3,-3);light(0xe3e4ff,.52,-4,1,2);
 let dirty=true,last=0,full=false,m=null,yaw=0,drag=null,gaze=0,held=false,check='stand',look={},tone='',sound=null,voice=false,frame=0;
 function draw(ts){
  if(!m||!host.clientWidth||!host.clientHeight||document.hidden)return;
  const w=host.clientWidth,h=host.clientHeight,scale=Math.min(1.5,devicePixelRatio,980/Math.max(w,h));
  if(canvas.width!==Math.floor(w*scale)||canvas.height!==Math.floor(h*scale)){
   dirty=true;renderer.setSize(w*scale,h*scale,false);camera.aspect=w/h;camera.updateProjectionMatrix()
  }
  if(held&&!dirty)return;
  dirty=false;
  const t=held?0:ts*.001;
  const {bones,cache,exp,stage}=m;
  for(const [b,c] of cache){b.quaternion.copy(c.q);b.position.copy(c.p)}
  m.pose?.();
  const rotate=(bone,axis,angle)=>{if(bone)bone.rotateOnAxis(cache.get(bone).axes[axis],angle)};
  const stance=check;
  const wave=held?.82:Math.sin(t*3.1);
  const seated=stance==='sit',walking=stance==='walk';
  if(stance==='lean'&&bones.spine){rotate(bones.spine,0,.15);if(m.starter)bones.spine.position.z+=.024}
  if(seated)bones.hips.position.y-=.355/stage.scale.y;
  for(const side of ['left','right']){
   const dir=Math.sign((m.rig.loc[side+'UpperArm']?.x??0)-m.rig.hip.x)||(side==='left'?1:-1),step=wave*dir;
   const arm=bones[side+'UpperArm'],thigh=bones[side+'UpperLeg'],knee=bones[side+'LowerLeg'];
   if(m.starter&&['base_layer','day_dress','slip_dress','skirt_set','lounge_set','underwear','lingerie'].includes(look.garment))bones[side+'Hand'].rotateX(-dir*.74);
   if(stance==='reach')rotate(arm,2,dir*2.02);
   else if(m.draft?.meshes.length&&arm)rotate(arm,2,dir*(seated?.41:.105));
   if(walking){rotate(thigh,0,.25*step);rotate(knee,0,.25*Math.max(0,step));rotate(arm,1,.25*wave)}
   if(seated){rotate(thigh,0,-1.48);rotate(knee,0,1.51);rotate(arm,1,-dir*.42)}
  }
  seatPattern(m,seated);
  if(m.starter&&m.lastSit!==seated){
   m.lastSit=seated;
   for(const o of m.parts){
    const part=o.name.split('_')[0];
    if(!['dress','top','jacket'].includes(part))continue;
    const pos=o.geometry.attributes.position;
    if(seated){
     const rest=o.userData.standing=pos.array.slice();
     for(let i=0;i<pos.count;i++){
      const [x,y,z]=rest.subarray(i*3,i*3+3),dy=y+.329;
      if(part==='dress'&&dy<.17){
       const f=clamp((z+.043)/.15,0,1),s=clamp((.17-dy)/.5,0,1.86),u=clamp((s-.9)*10,0,1);
       const frontY=.17-.041*s-.135*u-.46*Math.max(0,s-1),frontZ=.13+.415*Math.min(s/.9,1);
       pos.setXYZ(i,x,T.MathUtils.lerp(dy,frontY,f)-.329,T.MathUtils.lerp(z,frontZ-.47*x*x,f));continue
      }
      const a=-1.45*clamp((.156-dy)/.235,0,1)*clamp((z+.23)/.26,0,1);
      pos.setXYZ(i,x,dy*Math.cos(a)-z*Math.sin(a)-.329,dy*Math.sin(a)+z*Math.cos(a))
     }
    }else if(o.userData.standing){pos.array.set(o.userData.standing);delete o.userData.standing}
    pos.needsUpdate=true;o.geometry.computeVertexNormals()
   }
  }

  if(bones.chest)bones.chest.position.y+=.003*Math.sin(2.09*t);
  const tilt=look.pose==='inquisitive'?.095:look.pose==='gentle'?-.066:0;
  rotate(bones.head,1,.045*Math.sin(t*.72)+gaze);rotate(bones.head,2,.027*Math.sin(t*.87)+tilt);
  rotate(bones.head,0,.017*Math.sin(t*1.61)+(look.pose==='gentle'?.05:0));
  for(const k of ['leftEye','rightEye'])if(bones[k])rotate(bones[k],1,gaze*.75);
  const mood=look.expression==='auto'?words[tone]:look.expression;
  let mouth=0;
  if(sound&&!held){const {an,arr}=sound;an.getByteTimeDomainData(arr);let q=0;for(const x of arr)q+=(x-128)**2;mouth=clamp(Math.sqrt(q/arr.length)/18,0,1)}
  if(voice&&!held)mouth=.18+.56*Math.abs(Math.sin(13*t));
  const blink=held?0:Math.max(0,1-Math.abs(t%4.29-2.37)/.105);
  const value={...m.extra,blink,blinkLeft:exp.blink?0:blink,blinkRight:exp.blink?0:blink,aa:mouth};
  if(mood&&mood!=='neutral')value[mood]=mood==='surprised'?.4:.76;
  for(const list of Object.values(exp))for(const {obj,i} of list)obj.morphTargetInfluences[i]=0;
  for(const [k,v] of Object.entries(value))for(const {obj,i,weight} of exp[k]||[])obj.morphTargetInfluences[i]=clamp(obj.morphTargetInfluences[i]+v*weight,0,1);
  stage.rotation.y=yaw+(held?0:.038*Math.sin(t*.55));
  const headY=bones.head.getWorldPosition(new T.Vector3()).y;
  const ratio=clamp(headY/m.baseHead,.89,1.32);
  const framing=ratio/(m.stage.scale.y/m.baseHeight);
  camera.position.set(0,full?.82*ratio:headY-.084,(full?5.08*framing:1.76)*Math.max(1,(full?(stance==='reach'?.72:.52):.73)/camera.aspect));
  renderer.render(scene,camera)
 }
 function loop(ts){frame=requestAnimationFrame(loop);if(ts-last<32)return;last=ts;try{draw(ts)}catch(e){cancelAnimationFrame(frame);fail('The renderer stopped. Check model compatibility.')}}
 canvas.onpointerdown=e=>{drag=e.clientX;canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{dirty=true;if(drag!==null){yaw+=(e.clientX-drag)*.012;drag=e.clientX}else gaze=clamp(e.offsetX/canvas.clientWidth-.5,-.5,.5)*.22};
 canvas.onlostpointercapture=canvas.onpointerup=()=>drag=null;canvas.onpointerleave=()=>{gaze=0;dirty=true};
 return {
  put(x){dirty=true;if(m){scene.remove(m.stage);dispose(m)}m=x;scene.add(m.stage);yaw=0;this.show(true)},
  show(yes){dirty=true;cancelAnimationFrame(frame);if(yes)frame=requestAnimationFrame(loop)},
  fit(v){dirty=true;check=v;if(check!=='stand')full=true;return full},
  look(x,feel){dirty=true;look=x;tone=feel},voice(v){voice=v},audio(node,ctx){const an=ctx.createAnalyser();an.fftSize=256;node.connect(an);sound={an,arr:new Uint8Array(256)};node.addEventListener('ended',()=>{if(sound?.an===an)sound=null})},
  quiet(){sound=null;voice=false},pause(){dirty=true;return held=!held},zoom(){dirty=true;return full=!full},center(){dirty=true;yaw=gaze=0},
  close(){cancelAnimationFrame(frame);dispose(m);m=null;renderer.dispose();canvas.remove()}
 }
}


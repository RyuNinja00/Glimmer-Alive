// Event-driven orbit inspection. Reuse the page's Three.js, keep photo data
// out of the app state and release the extra WebGL context when dismissed.
import * as T from './three.js';
import {surface,glb} from './scan.js';
import {clamp} from './rebuild.js';
export function inspect(scan,images,onError){
 const dialog=document.createElement('dialog');dialog.className='sfInspect';
 const add=(p,tag,label,cls)=>{
  const el=document.createElement(tag);if(label)el.textContent=label;if(cls)el.className=cls;p.append(el);return el
 };
 const top=add(dialog,'div','','siTop');
 add(top,'span','Photo reconstruction');
 const close=add(top,'button','Close');
 const stage=add(dialog,'div','','siStage');
 const status=add(stage,'span','Building surface…','siCount');
 const foot=add(dialog,'div','','siActions');
 const full=add(foot,'button','Full body'),face=add(foot,'button','Portrait'),clay=add(foot,'button','Clay'),reset=add(foot,'button','Center');
 const save=add(foot,'button','Export GLB','siSave');save.disabled=true;
 const note=add(dialog,'p','Drag to rotate. Scroll or pinch to zoom. This static mesh contains facial detail and clothing colors from the photos.');
 let dead=false,renderer,result,mesh,photo,solid,obs,frame;
 function clean(){
  if(dead)return;dead=true;
  cancelAnimationFrame(frame);obs?.disconnect();photo?.dispose();solid?.dispose();
  result?.geometry.dispose();renderer?.dispose();renderer?.forceContextLoss();
  dialog.remove();result=mesh=renderer=null
 }
 close.onclick=()=>dialog.close();dialog.onclose=clean;
 document.body.append(dialog);dialog.showModal();
 frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{
  if(dead)return;
  try{
   result=surface(scan,images);
   renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
   renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
   const canvas=renderer.domElement;stage.prepend(canvas);
   const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,20);
   photo=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
   solid=new T.MeshStandardMaterial({color:0xdab99e,roughness:.86,side:T.DoubleSide});
   mesh=new T.Mesh(result.geometry,photo);
   const lamp=new T.DirectionalLight(0xfff6ec,2.6);lamp.position.set(-2,4,3);
   scene.add(mesh,lamp,new T.HemisphereLight(0xfffaf3,0xf2cedd,1.55));
   let yaw=0,pitch=0,zoom=1,detail=false;
   function draw(){
    if(dead)return;
    const w=stage.clientWidth,h=stage.clientHeight;
    if(!w||!h)return;
    const center=detail?new T.Vector3(result.eyes[0],result.eyes[1]-.019,.005):new T.Vector3(0,.86,0);
    const size=Math.max(detail?.356:1.89,(detail?.278:.73)*h/w)/zoom;
    cam.left=-size*w/h*.5;cam.right=-cam.left;cam.top=size*.5;cam.bottom=-cam.top;cam.updateProjectionMatrix();
    cam.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(4).add(center);
    cam.lookAt(center);renderer.setSize(w,h,false);renderer.render(scene,cam);
    for(const [b,t] of [[full,!detail],[face,detail],[clay,mesh.material===solid]])b.setAttribute('aria-pressed',String(t))
   }
   obs=new ResizeObserver(draw);obs.observe(stage);
   full.onclick=()=>{detail=false;zoom=1;draw()};face.onclick=()=>{detail=true;zoom=1;draw()};
   clay.onclick=()=>{mesh.material=mesh.material===photo?solid:photo;draw()};
   reset.onclick=()=>{yaw=pitch=0;zoom=1;draw()};
   const pointers=new Map(),gap=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)};
   canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})};
   canvas.onpointermove=e=>{
    const p=pointers.get(e.pointerId);if(!p)return;
    const prev=pointers.size===2?gap():0;
    if(pointers.size===1){yaw-=(e.clientX-p.x)*.011;pitch=clamp(pitch+(e.clientY-p.y)*.007,-1.25,1.25)}
    p.x=e.clientX;p.y=e.clientY;
    if(prev>2)zoom=clamp(zoom*gap()/prev,.65,3.5);
    draw()
   };
   canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
   canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.0012),.65,3.5);draw()};
   const n=result.geometry.index.count/3;
   status.textContent=n.toLocaleString()+' triangles · '+(result.back?'Front, side & back':'Front & side')+(result.portrait?' · Portrait':'')+(result.profile&&result.portrait?' + profile':'');
   if(!result.back)note.textContent+=' The missing back is approximated from the front.';
   save.disabled=false;save.onclick=()=>{
    const url=URL.createObjectURL(new Blob([glb(result.geometry)],{type:'model/gltf-binary'}));
    const a=document.createElement('a');a.download='Selene-Surface.glb';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
   };
   draw()
  }catch(e){
   const hint=e.message.match(/^(Keep both|Incomplete views|A full-length)/)?e.message:'Could not build the surface. Check WebGL and try again.';
   clean();onError(hint)
  }
 })});
 return clean
}

import {tailor} from './dress.js';
import * as T from './three.js';
import {surface} from './scan.js';
import {complexion,optics} from './complexion.js';
import {groom} from './fibers.js';
import {rigSurface} from './binding.js';
import {clamp} from './rebuild.js';
import {moveBody,moveFace} from './motion.js';

// A private scene with a separate skeleton. Neither original avatar assets
// nor persistent look settings are mutated by this preview.
export function living(scan,images){
 if(!scan?.a||!scan.b||!scan.offsets.relief||!scan.front?.[477]||!images.portrait)
  throw Error('Use a clear front portrait, front view with face visible and side view.');
 const result=surface(scan,images,{animated:true});
 if(!result.portrait){result.geometry.dispose();throw Error('Use matching front and portrait views.')}
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,15);
 const resources=new Set([result.geometry]);
 let outfit;
 function dispose(){
  outfit?.clear();
  scene.traverse(o=>{
   if(o.geometry)resources.add(o.geometry);
   if(o.material)resources.add(o.material)
  });
  for(const item of resources)item.dispose();
  scene.clear();resources.clear()
 }
 try{
  const face=result.face;
  const rig=rigSurface(result,face,scan);
  const {stage,fixedHead,cache,bones,skeleton,hands}=rig;
  resources.add(skeleton);resources.add(hands);scene.add(stage);
  function bind(geometry,material){
   const mesh=new T.SkinnedMesh(geometry,material);
   mesh.bind(skeleton,new T.Matrix4());mesh.frustumCulled=false;
   stage.add(mesh);return mesh
  }
  const skin=complexion(face,images.portrait,result.profile?images.profile:null);
  const body=bind(result.geometry,skin);
  body.name='Reconstructed Selene';
  const lamp=new T.DirectionalLight(0xfffaf4,1.24);lamp.position.set(-2,3,4);
  scene.add(lamp,new T.HemisphereLight(0xfffaf5,0xc39587,2.36));
  if(scan.studio)outfit=tailor(rig,body,result.groups,skin.uniforms.source.value.image,scan.points);
  else bind(hands,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.78})).name='Articulated hands';
  const eyes=optics(face,fixedHead,body);
  const hair=groom(face,fixedHead);
  const orient=new T.Euler(0,0,0,'YXZ');
  function pose(a,look,stance,held,blink){
   for(const [bone,{p}] of cache){bone.position.copy(p);bone.quaternion.identity()}
   if(stance==='sit')bones.hips.position.y-=.35;
   if(stance==='lean')bones.spine.rotateX(.135);
   if(stance==='sit'||stance==='reach'){
    for(const side of ['left','right']){
     const dir=side==='left'?1:-1;
     if(stance==='reach')bones[side+'UpperArm'].rotateZ(dir*1.46);
     else{
      bones[side+'UpperLeg'].rotateX(-1.43);
      bones[side+'LowerLeg'].rotateX(1.49);
      bones[side+'UpperArm'].rotateX(-.48);
      bones[side+'LowerArm'].rotateX(-.94)
     }
    }
   }
   const value={...a.face,blink};
   moveBody(rig,a,stance,held);moveFace(rig,a,look,held,value);
   orient.setFromQuaternion(bones.leftEye.quaternion);
   const squint=(value.eyeSquintLeft||0)*.28;

   hair?.(held?0:a.time);
   const smile=clamp((a.face.happy||0)*1.21+.12*(a.face.relaxed||0)+.39*(value.mouthSmileLeft||0)-.41*(a.face.sad||0),-.25,1);
   body.morphTargetInfluences[0]=clamp(smile);
   body.morphTargetInfluences[1]=skin.uniforms.open.value=clamp(a.mouth+.28*(a.face.surprised||0));
   body.morphTargetInfluences[2]=clamp(1.31*(a.face.surprised||0)+.52*(value.browOuterUpLeft||0)-.49*(a.face.angry||0),-.42,1);
   const w=body.morphTargetInfluences;
   w[1]*=.84;
   const close=value.blink+.115*w[0]*(1-value.blink);
   w[3]=clamp(close+(.5*blink+.14)*squint);
   w[4]=clamp(close+(.5*blink+.14)*(value.eyeSquintRight||0)*.28);
   w[5]=clamp(.29*w[1]+.38*(a.face.surprised||0));
   w[6]=clamp(.65*(a.face.sad||0)+.5*(a.face.angry||0));
   w[7]=clamp(.32*w[1]);
   eyes(orient.y,orient.x-.039,w[3],w[4]);
   if(outfit){
    if(stance!=='reach'&&stance!=='sit'){
     for(const side of ['left','right']){
      bones[side+'UpperArm'].rotateZ((side==='left'?1:-1)*outfit.clearance)
     }
    }
   }
   stage.updateMatrixWorld(true);
   outfit?.pose(a.time,stance,held)
  }
  const center=new T.Vector3(),target=new T.Vector3();
  function frame(aspect,full,detail,yaw,stance='stand'){
   const seated=stance==='sit';
   const size=full?Math.max(seated?1.60:1.91,(stance==='reach'?1.84:.82)/aspect):
    detail?Math.max(.352,.268/aspect):Math.max(.684,.42/aspect);
   center.set(0,seated?.72:.86,0);
   if(!full){
    // Follow broad pose changes without canceling all head movement.
    target.set(face.cx,face.cy-(detail?.019:.14),.002);
    fixedHead.localToWorld(target);
    center.set(face.cx,face.cy-(detail?.019:.14)-(seated?.35:0),.002).lerp(target,stance==='lean'?.93:.76)
   }
   camera.left=-size*aspect/2;camera.right=-camera.left;
   camera.top=size/2;camera.bottom=-camera.top;
   camera.position.set(-Math.sin(yaw)*4,0,Math.cos(yaw)*4).add(center);
   camera.lookAt(center);camera.updateProjectionMatrix();
   return camera
  }
  function wear(pattern,draped=false){
   if(!outfit)throw Error('Choose the studio example first.');
   return outfit.wear(pattern,draped)
  }
  return {scene,camera,pose,frame,dispose,rig,body,foundation:outfit?.mesh,physics:outfit?.physics,wear,fit:face.fit,
   get studioShape(){return outfit?.shape},
   setStudioShape(settings){
    if(!outfit)throw Error('Choose the studio example first.');
    outfit.setShape(settings)
   }}
 }catch(e){dispose();throw e}
}

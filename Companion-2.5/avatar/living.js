import {tailor} from './dress.js';
import * as T from './three.js';
import {surface} from './scan.js';
import {complexion,optics} from './complexion.js';
import {looseHair} from './tresses.js';
import {groom} from './fibers.js';
import {rigSurface} from './binding.js';
import {clamp} from './rebuild.js';
import {moveBody,moveFace,poseHistory,forearms,seated,ground,supportFoot} from './motion.js';

// A private scene with a separate skeleton. Neither original avatar assets
// nor persistent look settings are mutated by this preview.
export function living(scan,images){
 if(!scan?.a||!scan.b||(!scan.angled&&!scan.offsets.relief)||!scan.front?.[477]||!images.portrait)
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
  if(rig.studio)outfit=tailor(rig,body,result.groups,skin.uniforms.source.value.image,scan.points,scan);
  else bind(hands,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.78})).name='Articulated hands';
  if(outfit){supportFoot(rig,outfit.mesh.geometry.attributes.position);rig.captured=true}
  const shadows=outfit?contactShadows(rig,outfit.mesh.geometry.attributes.position):null;
  const eyes=optics(face,fixedHead,body);
  const hair=groom(face,fixedHead),layers=face.loose&&looseHair(face,fixedHead,rig);
  const orient=new T.Euler(0,0,0,'YXZ');
  // The viewer opts into continuous motion. Direct positioning (including
  // offline fitting and replay) keeps the original exact pose-cut contract.
  const history=poseHistory(cache),horizontal=new T.Vector3(1,0,0);
  let previous,previousGait,stamp,transition,weights={sit:0,reach:0,lean:0,walk:0,captured:0},serial=0;
  function pose(a,look,stance,held,blink,continuous=false){
   const dt=a.time-stamp;
   const cut=!continuous||held||!(a.time>=stamp&&a.time-stamp<=.14);
   if(cut){transition=null;serial++}
   else if(previous!==stance||stance==='walk'&&previousGait!==rig.captured){
    transition={blend:history.start(),from:weights,start:stamp,duration:stance==='sit'||weights.sit>0?.94:.68}
   }
   previous=stance;previousGait=rig.captured;stamp=held?undefined:a.time;
   for(const [bone,{p}] of cache){bone.position.copy(p);bone.quaternion.identity()}
   if(stance==='sit'){
    bones.hips.position.y-=.35;
    if(rig.studio)bones.hips.position.z-=.341
   }
   if(stance==='lean')bones.spine.rotateX(.135);
   if(stance==='sit'||stance==='reach'){
    for(const side of ['left','right']){
     const dir=side==='left'?1:-1;
     if(stance==='reach'){
      const lift=rig.native?.20:0;
      bones[side+'Shoulder'].rotateZ(dir*lift);
      bones[side+'UpperArm'].rotateZ(dir*(1.46-lift))
     }
     else if(!rig.studio){
      bones[side+'UpperLeg'].rotateX(-1.43);
      bones[side+'LowerLeg'].rotateX(1.49);
      bones[side+'UpperArm'].rotateX(-.48);
      bones[side+'LowerArm'].rotateX(-.94)
     }
    }
   }
   const value={...a.face,blink};
   moveBody(rig,a,stance,held,outfit?.clearance>0);moveFace(rig,a,look,held,value);
   if(rig.studio&&stance==='sit'){
    ground(rig,a.time,0);
    seated(rig,outfit.mesh,outfit.clearance>.1)
   }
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
   weights={sit:+(stance==='sit'),reach:+(stance==='reach'),lean:+(stance==='lean'),walk:+(stance==='walk'),captured:+(stance==='walk'&&rig.captured)};
   if(transition){
    const t=clamp((a.time-transition.start)/transition.duration),s=t*t*t*(10+t*(6*t-15));
    transition.blend(a.time-transition.start,s);
    for(const k of Object.keys(weights))weights[k]=transition.from[k]*(1-s)+weights[k]*s;
    // Pass the hands outside the hips when crossing the seated fold.
    const arc=.24*Math.sin(Math.PI*s)**2*Math.abs(transition.from.sit-+(stance==='sit'));
    bones.leftUpperArm.rotateZ(arc);bones.rightUpperArm.rotateZ(-arc);
    // Lead a change in knee height with a short lift of the hands.
    // Evaluate in the shoulder frame before applying arm twist.
    const height=.278*4*s*(1-s)*Math.abs(transition.from.sit-+(stance==='sit'));
    if(height){
     const lift=new T.Quaternion().setFromAxisAngle(horizontal,-height);
     bones.leftUpperArm.quaternion.premultiply(lift);
     bones.rightUpperArm.quaternion.premultiply(lift)
    }
    if(t>=1)transition=null
   }
   if(rig.studio&&transition)ground(rig,a.time,weights.walk,weights.captured);
   if(rig.studio)forearms(rig);
   history.record(dt,cut);
   stage.updateMatrixWorld(true);
   if(layers)layers(a.time,held||cut);
   shadows?.();
   outfit?.pose(a.time,continuous?serial:stance,held,weights);
   if(!held)outfit?.physics.observe?.(performance.now(),outfit.mesh.userData.contact)
  }
  const center=new T.Vector3(),target=new T.Vector3();
  function frame(aspect,full,detail,yaw,stance='stand'){
   const seated=previous===stance?weights.sit:+(stance==='sit');
   const size=full?Math.max(1.91-.31*seated,(.82+1.02*(previous===stance?weights.reach:+(stance==='reach')))/aspect):
    detail?Math.max(.352,.268/aspect):Math.max(.684,.42/aspect);
   center.set(0,.86-.14*seated,rig.studio?-.172*seated:0);
   if(!full){
    // Follow broad pose changes without canceling all head movement.
    target.set(face.cx,face.cy-(detail?.019:.14),.002);
    fixedHead.localToWorld(target);
    center.set(face.cx,face.cy-(detail?.019:.14)-.35*seated,.002).lerp(target,.76+.17*weights.lean)
   }
   camera.left=-size*aspect/2;camera.right=-camera.left;
   camera.top=size/2;camera.bottom=-camera.top;
   camera.position.set(-Math.sin(yaw)*4,0,Math.cos(yaw)*4).add(center);
   camera.lookAt(center);camera.updateProjectionMatrix();
   return camera
  }
  function wear(pattern,draped=false,cut){
   if(!outfit)throw Error('Choose the studio example first.');
   return outfit.wear(pattern,draped,cut)
  }
  return {scene,camera,pose,frame,dispose,rig,body,get motion(){return {...weights,serial,blending:!!transition}},foundation:outfit?.mesh,physics:outfit?.physics,wear,fit:face.fit,
   get captured(){return !!rig.captured},set captured(value){rig.captured=!!value},
   get studioShape(){return outfit?.shape},
   setStudioShape(settings){
    if(!outfit)throw Error('Choose the studio example first.');
    outfit.setShape(settings)
   }}
 }catch(e){dispose();throw e}
}

// A small contact shadow in the transparent preview. Follow the posed
// heel, midfoot and ball individually so the toes keep a shadow during
// heel-off. The orthographic view looks almost parallel to the floor.
// Give the receiver a small apparent depth even at zero elevation.
function contactShadows(rig,p){
 const shapes=[];
 for(const side of ['leftFoot','rightFoot']){
  const origin=rig.positions[side],foot=rig.bones[side];
  let lo=Infinity,hi=-Infinity;
  for(let i=0;i<p.count;i++)if(p.getX(i)*origin.x>0&&p.getY(i)<.035){
   lo=Math.min(lo,p.getZ(i));hi=Math.max(hi,p.getZ(i))
  }
  // Keep all sole samples for the vertical support. A pitch-only
  // lookup misses heel roll and the lateral tilt during a pose blend.
  const samples=[];
  for(let i=0;i<p.count;i++)if(p.getX(i)*origin.x>0&&p.getY(i)<.06)
   samples.push(p.getX(i)-origin.x,p.getY(i)-origin.y,p.getZ(i)-origin.z);
  const sole=Float32Array.from(samples);
  const dz=(hi-lo)/6;
  const rest=Array.from({length:6},(_,i)=>new T.Vector3(0,.038,lo+(i+.5)*dz-origin.z));
  for(let i=0;i<p.count;i++)if(p.getX(i)*origin.x>0&&p.getY(i)<.035){
   const q=rest[Math.min(5,Math.floor((p.getZ(i)-lo)/dz))];
   q.y=Math.min(q.y,p.getY(i))
  }
  for(const r of rest)r.y-=origin.y;
  const marks=rest.map(p=>p.clone());
  const material=new T.ShaderMaterial({
   transparent:true,depthWrite:false,
   uniforms:{sole:{value:marks}},
   vertexShader:`
    varying vec2 plane;
    varying float visibleSide;
    varying vec3 screen;
    void main(){
     vec2 across=normalize(vec2(modelViewMatrix[0].x,modelViewMatrix[2].x));
     float tilt=modelViewMatrix[1].z;
     visibleSide=smoothstep(-.18,0.,tilt);
     plane=position.xy;
     float spread=sqrt(.020+.980*tilt*tilt);
     screen=vec3(across,tilt/spread);
     vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
     center.xy+=position.xy*vec2(1.,spread);
     center.z-=.8;
     gl_Position=projectionMatrix*center;
    }`,
   fragmentShader:`
    uniform vec3 sole[6];
    varying vec2 plane;
    varying float visibleSide;
    varying vec3 screen;
    void main(){
     float nearField=0.,farField=0.;
     for(int i=0;i<6;i++){
      vec2 s=sole[i].xz;
      vec2 d=vec2(dot(s,screen.xy),dot(s,vec2(screen.y,-screen.x))*screen.z)-plane;
      float r=dot(d,d),h=max(0.,sole[i].y);
      nearField=max(nearField,exp(-r/(.00195+.027*h)-54.*h));
      farField+=exp(-r/(.011+.032*h)-12.*h);
     }
     gl_FragColor=vec4(.026,.019,.03,visibleSide*(1.-exp(-.33*nearField-.035*farField)));
     #include <colorspace_fragment>
    }`
  });
  const shade=new T.Mesh(new T.PlaneGeometry(.92,.92),material);
  shade.name='Contact shadow '+side;shade.frustumCulled=false;shade.renderOrder=-10;
  rig.stage.add(shade);
  shapes.push(()=>{
   const center=shade.position.setFromMatrixPosition(foot.matrixWorld);
   center.y=0;center.z+=(hi+lo)*.5-origin.z;
   let low=Infinity;
   for(let i=0;i<marks.length;i++){
    const v=marks[i].copy(rest[i]).applyMatrix4(foot.matrixWorld).sub(center);
    low=Math.min(low,v.y)
   }
   // Match the lowest rendered point even at the toe-off angle.
   const m=foot.matrixWorld.elements;
   let ground=Infinity;
   for(let i=0;i<sole.length;i+=3)
    ground=Math.min(ground,m[1]*sole[i]+m[5]*sole[i+1]+m[9]*sole[i+2]+m[13]);
   for(const v of marks)v.y+=ground-low
   shade.updateMatrixWorld(true)
  })
 }
 return ()=>{for(const update of shapes)update()}
}

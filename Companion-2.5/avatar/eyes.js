// Adapts eye-shading.js from @three-ws/agent-3d, Copyright 2026 three.ws.
// Apache-2.0, see ../ThreeWS-LICENSE.txt. Changes for Selene are described
// in ../NOTICE.md and below. Upstream revision eb26adc99c9f439c9606836071187db5147fec0f.
// Selene's eyes share a single skinned surface and a packed two-eye atlas.
// Extend the standard material so the glTF skin, UVs and blink occlusion remain intact.
import {Quaternion,Vector3} from './three.js';

const varying=`
 varying vec3 eyeRight, eyeUp, eyeMotion;
 varying float eyeSide;
`;
const vertex=`
 // Tangent frame follows each eye joint, including head and camera rotation.
 mat3 eyeBasis=normalMatrix * mat3(skinMatrix);
 eyeRight=normalize(eyeBasis[0]);
 eyeUp=normalize(eyeBasis[1]);
 eyeSide=sign(position.x);
 eyeMotion=eyeSide>0.0?motionL:motionR;
`;
const surface=`
 // Measured centers of the two iris islands. Units below are iris radii.
 vec2 center=eyeSide>0.0?vec2(.705,.297):vec2(.296,.700);
 vec2 radiusUV=vec2(.116*eyeSide,-.116);
 vec2 eye=(vMapUv-center)/radiusUV;
 mat3 eyeFrame=mat3(eyeRight,eyeUp,cross(eyeRight,eyeUp));
 vec3 view=normalize(vViewPosition);
 vec3 ray=view*eyeFrame;

 // The iris lies below the corneal surface. Keep refraction bounded
 // at grazing angles and fade it out at the limbus.
 // Adapt the three.ws refracted ray to Selene's two measured iris islands.
 // Transform directly in the eye frame. This also works near the atlas seam.
 vec3 opticalNormal=normalize(vec3(eye*.56,sqrt(max(.08,1.-.3136*dot(eye,eye)))));
 vec3 transmitted=refract(-ray,opticalNormal,1./1.376);
 float cosR=max(-dot(transmitted,opticalNormal),.20);
 vec2 shift=(transmitted.xy/cosR+opticalNormal.xy)*(.0025/.0059);
 shift*=min(1.,.38/max(length(shift),.00001));
 vec2 iris=eye+shift*(1.-smoothstep(.46,1.03,length(eye)));
 float r=length(iris);
 float aa=clamp(.55*fwidth(r),.018,.15);
 float pupil=.420;
 float pupilEdge=smoothstep(pupil-aa,pupil+aa,r);
 float irisMask=1.0-smoothstep(.93-aa,1.035+aa,r);
 // Reproject the original radial fibers around the wider pupil.
 float sourceRadius=mix(.315,.95,clamp((r-pupil)/(.95-pupil),0.0,1.0));
 vec2 dx=dFdx(vMapUv),dy=dFdy(vMapUv);
 vec3 fibers=textureGrad(map,center+radiusUV*iris*(sourceRadius/max(r,.01)),dx,dy).rgb;
 float grain=dot(fibers,vec3(.29,.60,.11));
 vec3 chosen=diffuse*clamp(.22+grain*5.85,.28,2.35);
 vec3 pigment=mix(fibers*vec3(.67,.88,.96),chosen,eyeTint);
 pigment*=.88+.54*smoothstep(.03,.74,-iris.y);
 // A warm inner collar, velvety pupil and a soft dark limbal ring.
 pigment=mix(pigment,pigment*vec3(1.53,.87,.63),1.0-smoothstep(.45,.68,r));
 pigment=mix(pigment,vec3(.012,.009,.014)+pigment*.075,smoothstep(.78,.949,r));
 pigment=mix(vec3(.003,.002,.004),pigment,pupilEdge);

 // Project into the face frame to keep the lid shadow still as the eyes turn.
 vec2 socket=eye+eyeMotion.xy;
 float sx=socket.x*eyeSide;
 float curve=sx*sx;
 float closed=eyeMotion.z*(1.5-.5*eyeMotion.z);
 float upper=mix(.555+.064*sx-.184*curve,-.68+.135*curve,closed)-socket.y;
 float lower=socket.y+.693-.136*curve;
 float shade=(.37+.63*smoothstep(-.05,.69,upper))*(.53+.47*smoothstep(-.03,.25,lower));
 // Keep the old iris out of the sclera even on minified or oblique views.
 float fillRadius=min(1.36,1.08+2.*max(length(dx),length(dy))/.116);
 vec2 fillUV=center+radiusUV*eye*max(1.,fillRadius/max(length(eye),.0001));
 vec3 whites=mix(vec3(.75,.735,.71),textureGrad(map,fillUV,dx,dy).rgb,.63);
 whites*=mix(vec3(1.),vec3(.69,.40,.35),smoothstep(1.05,1.95,abs(sx)));
 whites*=.58+.42*smoothstep(.03,.78,ray.z);
 diffuseColor.rgb=mix(whites,pigment,irisMask)*shade;
`;
const reflection=`
 // A continuous corneal normal avoids highlights breaking across low-poly facets.
 vec3 cornea=normalize(eyeFrame*vec3(eye*.714,sqrt(max(.06,1.-.51*dot(eye,eye)))));
 vec3 spec=vec3(0.);
 #if NUM_DIR_LIGHTS > 0
  vec3 key=normalize(view+directionalLights[0].direction);
  float width=clamp(length(fwidth(cornea)),.005,.24);
  vec3 delta=(cornea-key)*eyeFrame;
  float d=length(delta*vec3(1.23,.88,1.));
  float glint=1.-smoothstep(.035-width*.46,.073+width*.46,d);
  vec2 pin=delta.xy-vec2(.081,.034);
  glint+=.55*exp(-1700.*dot(pin,pin));
  spec+=directionalLights[0].color*(.81*glint+.113*exp(-d*d*61.));
 #endif
 #if NUM_DIR_LIGHTS > 1
  vec3 fill=normalize(view+directionalLights[NUM_DIR_LIGHTS-1].direction);
  float secondary=length(cornea-fill);
  spec+=directionalLights[NUM_DIR_LIGHTS-1].color*.59*exp(-secondary*secondary*750.);
 #endif
 float sky=smoothstep(.06,.78,reflect(-view,cornea).y);
 // Wide, dim rectangular reflection of the softbox beside the lens.
 vec2 windowXY=abs(reflect(-view,cornea).xy-vec2(-.34,.29));
 float windowMask=1.-smoothstep(.10,.24,max(windowXY.x*1.15,windowXY.y*.71));
 vec2 pane=abs(cornea.xy-vec2(-.133,.101));
 float lightBox=1.-smoothstep(.032,.067+length(fwidth(cornea))*.24,max(pane.x,pane.y*.74));
 spec+=vec3(.53,.53,.51)*lightBox+vec3(.11,.14,.19)*windowMask+vec3(.045,.057,.079)*sky;
 // A weak reflection along the curved, wet lower lid.
 float tear=(1.-smoothstep(.003,.041,abs(lower)))*smoothstep(.16,.49,abs(sx));
 spec+=vec3(.033,.027,.023)*tear*smoothstep(.54,.95,ray.z)*(1.-smoothstep(1.,1.39,abs(sx)));
 outgoingLight=totalDiffuse+totalSpecular*.05+spec*smoothstep(-.077,.066,upper)*smoothstep(-.10,.14,lower);
`;

function program(mat,key,compile){
 mat.customProgramCacheKey=()=>key;
 mat.onBeforeCompile=compile;
 mat.needsUpdate=true
}
function lashShader(shader){
 shader.vertexShader='varying float lashSide;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n lashSide=step(0.,position.x);');
 shader.fragmentShader='varying float lashSide;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
  #include <map_fragment>
  // The upper and lower lash fans occupy separate bands of the atlas.
  vec2 t=vMapUv;
  if(t.y>.48+.20*lashSide){
   float u=t.x+.04*(1.-lashSide);
   float depth=t.y-.207*lashSide-.642+1.2*(u-.65)*(u-.65);
   diffuseColor.a*=.43*(1.-smoothstep(.025,.101,depth));
  }else{
   float root=.163+.81*(t.x-.30)*(t.x-.30);
   float depth=root-t.y+.27*lashSide;
   float liner=(1.-smoothstep(.027,.076,abs(depth)))*smoothstep(.12,.31,t.x)*(1.-smoothstep(.57,.68,t.x));
   float fringe=texture2D(map,t+vec2(.016,0.)).a*(1.-smoothstep(.08,.16,depth));
   diffuseColor.a=max(mix(diffuseColor.a,max(diffuseColor.a,fringe),.66)*.98,liner*.96);
   diffuseColor.rgb=vec3(.013,.005,.011)*liner+diffuseColor.rgb*.6;
   float tip=.035+1.24*(t.x-.37)*(t.x-.37);
   diffuseColor.a*=smoothstep(tip,tip+.034,t.y-.27*lashSide)*smoothstep(.067,.14,t.x);
  }
 `)
}
function browShader(shader){
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
  #include <map_fragment>
  float u=vMapUv.y<.62?vMapUv.x:1.0-vMapUv.x;
  diffuseColor.a*=smoothstep(.046,.164,u)*(1.-smoothstep(.80,.97,u));
  diffuseColor.rgb=diffuseColor.rgb*.72+vec3(.008,.003,.002);
 `)
}

export function prepareEyes(m){
 if(!m?.wardrobe||m.eyeDetail)return;
 const obj=m.parts.find(o=>o.material.name==='iris');
 if(!obj?.isSkinnedMesh||!obj.material.map||!m.bones.leftEye||!m.bones.rightEye)return;
 const mat=obj.material;
 const uniforms={eyeTint:{value:0},motionL:{value:new Vector3()},motionR:{value:new Vector3()}};
 const eyes=['left','right'].map((side,i)=>{
  const bone=m.bones[side+'Eye'],rest=m.cache.get(bone);
  const blink=m.exp[i?'blinkRight':'blinkLeft']?.find(b=>b.obj.material.name==='body');
  return {bone,axes:rest.axes,inverse:rest.q.clone().invert(),blink,motion:i?uniforms.motionR.value:uniforms.motionL.value}
 });
 const brows=m.parts.filter(o=>o.material.name.startsWith('eyebrow'));
 m.eyeDetail={eyes,brows,uniforms,q:new Quaternion(),v:new Vector3()};
 mat.roughness=.39;
 program(mat,'selene-iris',shader=>{
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=varying+'uniform vec3 motionL, motionR;\n'+shader.vertexShader.replace(
   '#include <skinning_vertex>','#include <skinning_vertex>\n'+vertex);
  shader.fragmentShader=varying+'uniform float eyeTint;\n'+shader.fragmentShader.replace(
   '#include <map_fragment>','#include <map_fragment>\n'+surface).replace(
   '#include <opaque_fragment>',reflection+'\n#include <opaque_fragment>')
 });
 for(const {material} of m.parts){
  if(material.name.startsWith('eyelashes'))program(material,'selene-lashes',lashShader)
 }
}

// design.dress already writes the selected color into the material's diffuse uniform.
export function tintEyes(m,x){
 if(!m?.eyeDetail)return;
 m.eyeDetail.uniforms.eyeTint.value=x.eyes&&x.eyes!=='original'?1:0;
 // Face edits may swap in a temporary vertex-colored copy of the brow material.
 for(const {material} of m.eyeDetail.brows){
  if(material.onBeforeCompile!==browShader)program(material,'selene-brows',browShader)
 }
}

export function updateEyes(m,dt,held){
 const detail=m?.eyeDetail;
 if(!detail)return;
 const {q,v}=detail;
 for(const {bone,inverse,axes,blink,motion} of detail.eyes){
  q.multiplyQuaternions(inverse,bone.quaternion);
  v.copy(axes[2]).applyQuaternion(q);
  motion.set(2.22*v.dot(axes[0]),2.22*v.dot(axes[1]),blink?blink.obj.morphTargetInfluences[blink.i]:0)
 }
}

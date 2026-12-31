// Adapts skin-sss.js and skin-detail.js from @three-ws/agent-3d, Copyright 2026 three.ws.
// Apache-2.0, see ../ThreeWS-LICENSE.txt. Changes for Selene are described
// in ../NOTICE.md and below. Upstream revision eb26adc99c9f439c9606836071187db5147fec0f.
// The backlight term adapts three.js r169 SubsurfaceScatteringShader.js
// (MIT, Copyright three.js authors, see LICENSE.txt). Keep the r169 standard
// material's GGX lobe, shadow visibility, atlas and all existing skinning.
import {ShaderChunk} from './three.js';

const varyings=`
 varying vec3 restMM;
 varying vec3 complexion;
`;
const functions=`
 float pigment(vec3 p) {
  uvec3 cell=uvec3(ivec3(p));
  uint v=cell.x*31337u+cell.y*1618033u+cell.z*198491317u;
  v=(v^(v>>13))*2654435761u;
  return float((v^(v>>17))&65535u)/65535.;
 }
 float grain(vec3 p) {
  vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  vec3 e=vec3(1.,0.,0.);
  return mix(mix(mix(pigment(i),pigment(i+e.xyy),f.x),
                 mix(pigment(i+e.yxy),pigment(i+e.xxy),f.x),f.y),
             mix(mix(pigment(i+e.yyx),pigment(i+e.xyx),f.x),
                 mix(pigment(i+e.yxx),pigment(i+1.),f.x),f.y),f.z)-.5;
 }
 float oval(vec2 p,vec2 center,vec2 size){
  vec2 d=(p-center)/size;
  return exp(-dot(d,d));
 }
`;

// Coordinates and occlusion are baked before morphs. A complexion mark
// travels with the original vertex even as the jaw opens or the body changes.
const surface=`
 vec3 pMM=restMM;
 vec2 faceXY=vec2(abs(pMM.x),pMM.y);
 float face=smoothstep(92.,124.,pMM.z)*smoothstep(1365.,1395.,pMM.y);
 float cheek=face*oval(faceXY,vec2(43.,1461.),vec2(20.,13.));
 float socket=face*oval(faceXY,vec2(31.,1494.),vec2(21.,10.));
 float nose=face*oval(faceXY,vec2(1.,1457.),vec2(14.,12.));
 float lip=smoothstep(.06,.91,complexion.g);
 float nail=smoothstep(.14,.8,complexion.b);
 float temple=face*smoothstep(49.,72.,faceXY.x);
 float pores=grain(pMM*1.82)*(1.-smoothstep(.32,.95,length(fwidth(pMM))));
 float detail=grain(pMM*.61)*(1.-smoothstep(.8,2.,length(fwidth(pMM))));
 float mottling=grain(pMM*.14);
 float wet=lip+.74*nail;
 vec3 flush=vec3(1.03,.686,.764);
 diffuseColor.rgb*=mix(vec3(1.),flush,.65*cheek+.34*nose);
 diffuseColor.rgb*=mix(vec3(1.),vec3(.75,.62,.68),socket);
 diffuseColor.rgb*=mix(vec3(1.),vec3(.99,.534,.59),lip);
 diffuseColor.rgb*=mix(vec3(1.),vec3(.92,.76,.78),nail);
 diffuseColor.rgb*=1.-.31*temple;
 // A faint flush diffuses toward the outer cheek. Taper it into the
 // complexion so a change of skin tone retains the underlying pigment.
 float rouge=face*oval(faceXY,vec2(49.,1451.),vec2(18.,14.));
 diffuseColor.rgb*=mix(vec3(1.),vec3(1.05,.835,.865),rouge);
 // Soft contact beneath the hairline and the lower lip.
 float chin=face*oval(faceXY,vec2(0.,1415.),vec2(16.,3.4));
 float fringe=face*smoothstep(1520.,1562.,pMM.y+.14*faceXY.x);
 diffuseColor.rgb*=1.-.17*chin-.48*fringe;
 float crease=face*oval(faceXY,vec2(22.,1428.),vec2(3.8,2.3));
 diffuseColor.rgb*=1.-.26*crease;
 diffuseColor.rgb*=1.+vec3(.021,.046,.042)*mottling+.082*detail+.19*pores;
 float cavity=clamp(1.-complexion.r,0.,1.);
 diffuseColor.rgb*=1.-vec3(.60,.83,.84)*cavity;
`;

const diffuse=`
 // Broaden the terminator much more for red light. Only the diffuse
 // response spreads. Tiny pore highlights stay sharp under the key.
 float nl=dot(geometryNormal,directLight.direction);
 vec3 width=vec3(.134,.040,.018);
 vec3 wrap=.5*(vec3(nl)+sqrt(nl*nl+width));
 reflectedLight.directDiffuse+=directLight.color*wrap*BRDF_Lambert(material.diffuseColor);
 // Adapt the three.ws thin-skin term to this material's direct-light
 // hook. The shadow sample has already been applied to the incident light.
 float thinSkin=pow(1.-saturate(dot(geometryNormal,geometryViewDir)),1.5);
 float behind=pow(saturate(dot(geometryViewDir,-directLight.direction)),3.);
 reflectedLight.directDiffuse+=directLight.color*(.16*thinSkin*behind)*
  material.diffuseColor*vec3(1.,.32,.18);
 vec3 scatteringHalf=normalize(directLight.direction+geometryNormal*.34);
 float scatteringDot=pow(saturate(dot(geometryViewDir,-scatteringHalf)),5.);
 float thin=.025+.09*(1.-complexion.r)+.082*smoothstep(63.,75.,abs(restMM.x))*smoothstep(1370.,1420.,restMM.y);
 reflectedLight.directDiffuse+=scatteringDot*thin*material.diffuseColor*vec3(1.,.22,.10)*directLight.color;
`;
const physical=ShaderChunk.lights_physical_pars_fragment.replace(
 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',diffuse);

function shaderProgram(s){
 s.vertexShader=varyings+'attribute vec4 _complexion;attribute vec3 portraitRest;\n'+s.vertexShader.replace(
  '#include <begin_vertex>','#include <begin_vertex>\n restMM=portraitRest*1000.;complexion=_complexion.rgb;');
 s.fragmentShader=varyings+functions+s.fragmentShader
  .replace('#include <lights_physical_pars_fragment>',physical)
  .replace('#include <map_fragment>','#include <map_fragment>\n'+surface)
  .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(.584-.047*face-.066*cheek-.089*nose-.248*wet+.083*detail+.16*pores+.023*mottling,.25,.8);`)
  .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   vec2 relief=vec2(dFdx(pores),dFdy(pores));
   normal=normalize(normal+vec3(relief*.081,0.));`)
  .replace('#include <aomap_fragment>',`#include <aomap_fragment>
   reflectedLight.indirectDiffuse*=1.-.65*cavity;
   reflectedLight.directSpecular*=1.-.83*cavity;`)
}

export function prepareSkin(m){
 if(!m.wardrobe)return;
 for(const o of m.parts){
  const {geometry:g,material:mat}=o;
  if(!g.attributes._complexion||mat.name!=='body')continue;
  g.setAttribute('portraitRest',g.attributes.position);
  mat.normalScale?.set(.52,-.52);
  mat.customProgramCacheKey=()=>'selene-skin-3';
  mat.onBeforeCompile=shaderProgram
 }
}

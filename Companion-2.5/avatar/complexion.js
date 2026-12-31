import * as T from './three.js';
import {clamp} from './rebuild.js';

const vertexShader=`
 #include <common>
 #include <morphtarget_pars_vertex>
 #include <skinning_pars_vertex>
 attribute vec3 capture,lateral;
 attribute vec2 detail;
 attribute vec4 color;
 varying vec3 portrait,base,norm,side;
 varying vec2 region;
 void main(){
  portrait=capture;side=lateral;region=detail;base=color.rgb;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  norm=normalMatrix*objectNormal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);
 }`;
const fragmentShader=`
 uniform sampler2D source,profile;
 uniform vec2 resolution;
 uniform vec3 gain;
 varying vec3 portrait,base,norm,side;
 varying vec2 region;
 float grain(vec2 p){return fract(sin(dot(p,vec2(41.91,17.77)))*438.575);}
 vec3 safe(vec3 t,vec3 fallback){
  float gray=smoothstep(.28,.57,t.b)*(1.-smoothstep(.04,.18,abs(t.r-t.b)));
  return mix(t,fallback,gray);
 }
 void main(){
  vec3 n=normalize(norm),c=base;
  if(!gl_FrontFacing)n=-n;
  if(side.z>.001)c=mix(c,safe(texture2D(profile,side.xy).rgb*gain,c),side.z);
  if(portrait.z>.001){
   vec2 uv=portrait.xy,px=1./resolution;
   vec3 tex=safe(texture2D(source,uv).rgb,c);
   vec3 low=(texture2D(source,uv+px).rgb+texture2D(source,uv-px).rgb+
    texture2D(source,uv+vec2(px.x,-px.y)).rgb+texture2D(source,uv-vec2(px.x,-px.y)).rgb)*.25;
   tex+=.18*(tex-low);
   tex=mix(tex,base*vec3(.57,.46,.43),region.x*.86);
   c=mix(c,tex,portrait.z);
   float micro=(grain(floor(uv*resolution*2.))-.5)*portrait.z;
   c*=1.+.064*micro;n=normalize(n+vec3(.043*micro,.025*micro,0.));
  }
  float nose=clamp(-region.y,0.,1.);
  c=mix(c,vec3(.036,.012,.009),smoothstep(.04,.70,nose)*.69);
  float skin=smoothstep(.035,.18,c.r-c.b);
  vec3 light=normalize(vec3(-.50,.67,.88));
  float diffuse=dot(n,light),rim=pow(1.-clamp(n.z,0.,1.),3.);
  float lobe=pow(max(0.,dot(n,normalize(light+vec3(0.,0.,1.)))),mix(35.,65.,max(0.,region.y)));
  c*=.875+.166*diffuse;
  c+=skin*(vec3(.025,.006,.004)*max(0.,.36-diffuse)+vec3(.026,.022,.019)*lobe*(1.+region.y));
  c+=vec3(.019,.012,.008)*rim*smoothstep(.06,.33,c.r);
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
  #include <colorspace_fragment>
 }`;
function project(image){
 const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
 c.getContext('2d').drawImage(image,0,0);
 const texture=new T.CanvasTexture(c);
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;return texture
}
export function complexion(face,image,profile){
 const texture=project(image),side=profile?project(profile):texture;
 const uniforms={profile:{value:side},source:{value:texture},resolution:{value:new T.Vector2(face.w,face.h)},
   gain:{value:new T.Vector3(...face.gain.map(v=>v*v))},open:{value:0}};
 const m=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide});
 m.addEventListener('dispose',()=>{for(const map of new Set([texture,side])){map.dispose();map.image.width=map.image.height=1}});
 return m
}

// Two refracting globes. Work in eye-local millimeters so iris depth,
// apparent pupil location and the limbal rim change with the view.
const eyeVertex=`
 varying vec3 point,ray,n;
 void main(){
  point=position*14.5;
  n=normalize(normalMatrix*normal);
  ray=normalize(vec3(0.,0.,-1.)*normalMatrix);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;
const eyeFragment=`
 varying vec3 point,ray,n;
 uniform float closure;
 uniform vec3 iris;
 void main(){
  vec3 N=normalize(n);
  vec3 hit=normalize(point-vec3(0.,0.,smoothstep(9.,14.7,point.z)*7.7));
  vec3 path=refract(normalize(ray),hit,1./1.376);
  vec2 q=point.xy+path.xy*clamp((point.z-13.)/max(.15,-path.z),0.,6.);
  q.y+=1.35; float d=length(q),a=atan(q.y,q.x);
  float fibers=.1*sin(a*51.+d*1.3)+.15*sin(a*118.-d*.64)+.08*cos(223.*a+sin(d));
  vec3 c=iris*(.73+fibers+.31*smoothstep(2.2,4.,d));
  c*=1.-.62*smoothstep(4.5,6.04,d);
  c=mix(vec3(.006,.004,.005),c,smoothstep(2.16,2.57,d));
  vec3 white=mix(vec3(.52,.46,.415),vec3(.29,.16,.12),smoothstep(6.,13.,abs(point.x)));
  c=mix(c,white,max(smoothstep(5.73,6.28,d),1.-smoothstep(9.,12.,point.z)));
  float shade=.85-.54*smoothstep(-1.8,3.3,point.y)-.27*closure;
  c*=shade*(1.-.3*smoothstep(2.5,5.,-point.y));
  float l=dot(N,normalize(vec3(-.22,.19,1.)));
  c+=vec3(.98,.94,.9)*pow(max(0.,l),378.)+.072*pow(max(0.,l),21.);
  c+=vec3(.38)*pow(max(0.,dot(N,normalize(vec3(.41,.29,1.)))),341.);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`;

export function optics(face,root,body){
 const {position}=body.geometry.attributes,targets=body.geometry.morphAttributes.position;
 const updates=face.eyes.map(({center,radius,lids},i)=>{
  const globe=new T.SphereGeometry(1,60,44),p=globe.attributes.position;
  for(let j=0;j<p.count;j++){
   const r=Math.hypot(p.getX(j),p.getY(j));
   if(p.getZ(j)>.83)p.setZ(j,p.getZ(j)+.086*(1-clamp(r/.52)**2)**2)
  }
  globe.computeVertexNormals();
  const pigment=new T.Color().setRGB(...face.iris.map(v=>clamp((v+12)/255,.15,.7)),T.SRGBColorSpace);
  const uniforms={closure:{value:0},iris:{value:new T.Vector3(.112,.058,.027).lerp(new T.Vector3(pigment.r,pigment.g,pigment.b),.48)}};
  const eye=new T.Mesh(globe,new T.ShaderMaterial({uniforms,vertexShader:eyeVertex,fragmentShader:eyeFragment}));
  eye.name='Cornea';eye.position.copy(center);eye.scale.setScalar(radius*.993);root.add(eye);
  function line(name,num,color,opacity){
   const g=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(new Float32Array(num*3),3);
   g.setAttribute('position',pos);
   const m=new T.LineBasicMaterial({color,transparent:true,opacity});
   const mesh=new T.LineSegments(g,m);mesh.name=name;mesh.frustumCulled=false;root.add(mesh);
   return pos
  }
  const lash=line('Lashes',190,0x21110d,.88),wet=line('Tear line',40,0xbd8c78,.4);
  const at=j=>{
   const q=new T.Vector3().fromBufferAttribute(position,j);
   for(const [h,w] of body.morphTargetInfluences.entries())if(w)
    q.addScaledVector(new T.Vector3().fromBufferAttribute(targets[h],j),w);
   return q
  };
  return (yaw,pitch,b)=>{
   const sign=i?-1:1;
   uniforms.closure.value=b;
   eye.rotation.set(clamp(pitch,-.32,.32),clamp(yaw+i*.028,-.46,.46),0,'YXZ');
   const loop=lids[2].map(at);
   for(let j=0;j<76;j++){
    const t=j/4,u=t|0,s=Math.sin(t*Math.PI/19);
    const q=loop[u].clone().lerp(loop[u+1],t-u);
    const len=(.0018+.004*s)*(.8+.22*Math.sin(57*j));
    lash.setXYZ(2*j,q.x,q.y,q.z);
    lash.setXYZ(2*j+1,q.x+len*(.22+t*.022)*sign,q.y+len*(.27+.31*Math.sin(j*11)-.66*b),q.z+len*.79)
   }
   for(let j=0;j<38;j++){
    const q=loop[Math.ceil(j*.5)];
    lash.setXYZ(152+j,q.x,q.y+.00014,q.z+.00027)
   }
   for(let j=0;j<40;j++){
    const q=loop[(20+Math.ceil(j*.5))%40];
    wet.setXYZ(j,q.x,q.y+.00012,q.z+.00014)
   }
   lash.needsUpdate=wet.needsUpdate=true
  }
 });
 const update=(x,y,left,right=left)=>updates.forEach((fn,i)=>fn(x,y,i?right:left));
 update(0,0,0);return update
}

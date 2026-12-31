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
   tex+=.07*(tex-low);
   tex=mix(tex,base*vec3(.46,.36,.30),region.x*.85);
   c=mix(c,tex,portrait.z);
   float micro=(grain(floor(uv*resolution*2.))-.5)*portrait.z;
   c*=1.+.064*micro;n=normalize(n+vec3(.043*micro,.025*micro,0.));
  }
  float nose=clamp(-region.y,0.,1.);
  c=mix(c,vec3(.072,.026,.019),smoothstep(.025,.91,nose)*.47);
  float skin=smoothstep(.035,.18,c.r-c.b);
  vec3 light=normalize(vec3(-.50,.67,.88));
  float diffuse=dot(n,light),rim=pow(1.-clamp(n.z,0.,1.),3.);
  float lobe=pow(max(0.,dot(n,normalize(light+vec3(0.,0.,1.)))),mix(35.,65.,max(0.,region.y)));
  c*=.875+.166*diffuse;
  c*=1.-.137*region.x;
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
  q.y+=1.84; float d=length(q),a=atan(q.y,q.x);
  float fibers=.1*sin(a*51.+d*1.3)+.15*sin(a*118.-d*.64)+.08*cos(223.*a+sin(d));
  float radial=sin(a*19.+.7*sin(a*29.)+d*2.);
  vec3 c=iris*(.82+fibers+.075*radial+.32*smoothstep(2.5,4.8,d));
  c+=vec3(.039,.021,.006)*(1.-smoothstep(2.6,4.,d));
  c*=1.-.62*smoothstep(4.5,6.04,d);
  c=mix(vec3(.003,.002,.004),c,smoothstep(2.45,2.76,d));
  vec3 white=mix(vec3(.436,.394,.366),vec3(.185,.090,.088),smoothstep(6.,13.,abs(point.x)));
  c=mix(c,white,max(smoothstep(5.94,6.57,d),1.-smoothstep(9.,12.,point.z)));
  float lid=point.y+point.x*point.x*.032+closure*6.;
  float shade=.9-.65*smoothstep(-3.1,2.97,lid)-.11*closure;
  c*=shade*(1.-.37*smoothstep(2.7,6.6,-point.y));
  float l=dot(N,normalize(vec3(-.21,.099,1.)));
  c+=vec3(.98,.94,.9)*pow(max(0.,l),664.)+.033*pow(max(0.,l),21.);
  c+=vec3(.82,.89,.99)*pow(max(0.,dot(N,normalize(vec3(.19,.128,1.)))),891.);
  c+=vec3(.012,.016,.018)*pow(max(0.,dot(N,normalize(vec3(.05,-.37,1.)))),52.);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`;

export function optics(face,root,body){
 const {position}=body.geometry.attributes,targets=body.geometry.morphAttributes.position;
 const updates=face.eyes.map(({center,radius,lids},i)=>{
  const globe=new T.SphereGeometry(1,88,60),p=globe.attributes.position;
  for(let j=0;j<p.count;j++){
   const r=Math.hypot(p.getX(j),p.getY(j));
   if(p.getZ(j)>.83)p.setZ(j,p.getZ(j)+.086*(1-clamp(r/.52)**2)**2)
  }
  globe.computeVertexNormals();
  const pigment=new T.Color().setRGB(...face.iris.map(v=>clamp((v+12)/255,.15,.7)),T.SRGBColorSpace);
  const uniforms={closure:{value:0},iris:{value:new T.Vector3(.112,.058,.027).lerp(new T.Vector3(pigment.r,pigment.g,pigment.b),.48)}};
  const eye=new T.Mesh(globe,new T.ShaderMaterial({uniforms,vertexShader:eyeVertex,fragmentShader:eyeFragment}));
  eye.name='Cornea';eye.position.copy(center);eye.scale.setScalar(radius*.993);root.add(eye);
  function line(name,num,color,opacity,palette){
   const g=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(new Float32Array(num*3),3);
   g.setAttribute('position',pos);
   const m=new T.LineBasicMaterial({color,transparent:true,opacity,vertexColors:!!palette});
   if(palette){
    let j=0;
    const c=new T.Float32BufferAttribute(new Float32Array(num*4),4);
    for(const [n,tone,alpha] of palette){
     const rgb=new T.Color(tone);
     for(let i=0;i<n;i++){
      // Taper pigment towards the fine lash ends.
      const step=n===612?i%6:n===168?i%4:0;
      c.setXYZW(j++,rgb.r,rgb.g,rgb.b,alpha*(1-.088*step))
     }
    }
    g.setAttribute('color',c)
   }
   const mesh=new T.LineSegments(g,m);mesh.name=name;mesh.frustumCulled=false;root.add(mesh);
   return pos
  }
  // Root, bend and tip follow the deformed lid at every pose.
  const lash=line('Lashes',820,0xffffff,1,[[612,0x21120d,.76],[168,0x512e24,.39],[40,0x2f1a14,.91]]);
  const wet=line('Tear line',40,0xffd8c3,.15);
  const strands=Array.from({length:144},(_,k)=>{
   const lower=k>=102,j=lower?k-102:k;
   const noise=n=>.5+.5*Math.sin(k*31.419+n*19.2+i*4.71+k*k*.697);
   const t=(j+.25+.46*noise(4))/(lower?42:102);
   const len=face.mm*(lower?3.4:7.3)*Math.pow(Math.sin(t*3.06),.52)*(.37+.78*noise(7));
   return {lower,t:lower?20.9+t*16.6:1.6+17.8*t,len,lift:noise(0)*.425,fan:.07+.55*(lower?1-t:t)+.27*(noise(1)-.5)}
  });
  const at=j=>{
   const q=new T.Vector3().fromBufferAttribute(position,j);
   for(const [h,w] of body.morphTargetInfluences.entries())if(w)
    q.addScaledVector(new T.Vector3().fromBufferAttribute(targets[h],j),w);
   return q
  };
  return (yaw,pitch,b)=>{
   const sign=i?-1:1;
   uniforms.closure.value=b;
   eye.rotation.set(clamp(pitch,-.32,.32),clamp(yaw-sign*.016,-.46,.46),0,'YXZ');
   const loop=lids[2].map(at);
   let u=0,v=612;
   for(const {lower,t,len,lift,fan} of strands){
    const j=Math.floor(t),p=loop[j],r=loop[j+1],s=t-j;
    const x=p.x+s*(r.x-p.x),y=p.y+s*(r.y-p.y),z=p.z+s*(r.z-p.z)+.00022;
    let ax=x,ay=y,az=z;
    const steps=lower?2:3;
    for(let h=1;h<=steps;h++){
     const a=h/steps;
     const bx=x+sign*len*a*fan;
     const by=y+len*a*(lower?-.56-lift+.13*a:lift-.30+.56*a-.76*b);
     const bz=z+len*a*(1.03-.25*a-.23*fan);
     const off=lower?v:u;
     lash.setXYZ(off,ax,ay,az);lash.setXYZ(off+1,bx,by,bz);
     ax=bx;ay=by;az=bz;
     if(lower)v+=2;else u+=2
    }
   }
   for(let j=0;j<40;j++){
    const k=Math.ceil(j*.5),q=loop[(20+k)%40],r=loop[k];
    wet.setXYZ(j,q.x,q.y+.00012,q.z+.00016);
    lash.setXYZ(780+j,r.x,r.y+.00011,r.z+.00035)
   }
   lash.needsUpdate=wet.needsUpdate=true
  }
 });
 const update=(x,y,left,right=left)=>updates.forEach((fn,i)=>fn(x,y,i?right:left));
 update(0,0,0);return update
}

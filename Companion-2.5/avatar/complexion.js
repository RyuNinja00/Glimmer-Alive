import * as T from './three.js';
import {clamp} from './rebuild.js';

const vertexShader=`
 #include <common>
 #include <morphtarget_pars_vertex>
 #include <skinning_pars_vertex>
 attribute vec3 capture,lateral;
 attribute vec3 detail;
 attribute vec4 color;
 varying vec3 portrait,base,norm,side;
 varying vec3 region;
 varying float restY;
 varying vec3 bindPoint;
 void main(){
  bindPoint=position;restY=position.y;portrait=capture;side=lateral;region=detail;base=color.rgb;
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
 uniform float collarLevel;
 uniform vec3 eyeOrigin;
 uniform vec3 units;
 uniform float loose;
 varying vec3 portrait,base,norm,side;
 varying vec3 region;
 varying float restY;
 varying vec3 bindPoint;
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
   tex+=.15*(tex-low);
   tex=mix(tex,base*vec3(.62,.49,.44),region.x*.73);
   c=mix(c,tex,portrait.z);
   float micro=(grain(floor(uv*resolution*2.))-.5)*portrait.z;
   c*=1.+.084*micro;n=normalize(n+vec3(.043*micro,.025*micro,0.));
  }
  float nose=clamp(-region.y,0.,1.);
  // Occlusion follows the fitted folds. Suppress baked highlights
  // and duplicate shadows in the photograph inside the nasal cavity.
  float fold=clamp(region.z,0.,1.);
  float depth=smoothstep(.026,.52,fold);
  float cavity=nose*smoothstep(.052,.30,fold);
  c=mix(c,base*vec3(.63,.49,.42),.72*cavity);
  c=mix(base,c,smoothstep(collarLevel,collarLevel+.022,restY));
  float skin=smoothstep(.035,.18,c.r-c.b);
  vec3 light=normalize(vec3(-.50,.67,.88));
  float diffuse=dot(n,light),rim=pow(1.-clamp(n.z,0.,1.),3.);
  float lobe=pow(max(0.,dot(n,normalize(light+vec3(0.,0.,1.)))),mix(35.,65.,max(0.,region.y)));
  // Keep the relief in eye-relative millimetres. The photo supplies
  // pigment while the rim of the brow, jaw and temples turn with the head.
  vec3 local=(bindPoint-eyeOrigin)*units;
  float temple=smoothstep(40.,81.,abs(local.x))*(1.-smoothstep(50.,98.,-local.z));
  float brow=smoothstep(42.,92.,local.y);
  float hairShade=loose*max(temple*.35+.16*brow,smoothstep(48.,112.,abs(local.x))*.23);
  float jaw=(1.-smoothstep(-119.,-87.,local.y))*smoothstep(9.,58.,-local.z);
  float recess=exp(-dot(vec2((abs(local.x)-29.)*.04,(local.y-3.)*.066),vec2((abs(local.x)-29.)*.04,(local.y-3.)*.066)));
  // Broad wrap for skin, with a little more warm light at the terminator.
  c*=.808+.262*diffuse;
  c*=1.-skin*(.28*jaw+.084*recess+.58*hairShade);
  c+=vec3(.021,.003,.001)*skin*max(0.,.26-diffuse);
  c*=1.-.043*region.x;
  float blocked=clamp(.70*cavity+.29*nose,0.,1.);
  vec3 transmittance=exp(-fold*vec3(.87,1.09,1.24));
  transmittance*=1.-blocked*depth*vec3(.78,.82,.84);
  float specular=(1.-depth)*(1.-.61*region.x);
  c+=skin*(vec3(.025,.006,.004)*max(0.,.36-diffuse)+vec3(.044,.039,.036)*lobe*specular*(1.+region.y));
  c*=transmittance;
  c+=vec3(.019,.012,.008)*rim*specular*smoothstep(.06,.33,c.r);
  c=mix(base*(.875+.166*diffuse)+vec3(.025,.006,.004)*max(0.,.36-diffuse),c,smoothstep(collarLevel,collarLevel+.012,restY));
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
 const uniforms={eyeOrigin:{value:new T.Vector3(face.cx,face.cy,face.zEye)},
  units:{value:new T.Vector3(1/face.mm,1/face.mm,1/face.zScale)},loose:{value:+!!face.loose},collarLevel:{value:-1},profile:{value:side},source:{value:texture},resolution:{value:new T.Vector2(face.w,face.h)},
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
 uniform mat4 orbital;
 uniform vec2 lids[17];
 uniform vec3 iris;
 void main(){
  vec3 N=normalize(n);
  vec3 hit=normalize(point-vec3(0.,0.,smoothstep(9.,14.7,point.z)*7.7));
  vec3 path=refract(normalize(ray),hit,1./1.376);
  vec2 q=point.xy+path.xy*clamp((point.z-13.)/max(.15,-path.z),0.,6.);
  q.y+=1.41; float d=.973*length(q),a=atan(q.y,q.x);
  float fibers=.1*sin(a*51.+d*1.3)+.15*sin(a*118.-d*.64)+.08*cos(223.*a+sin(d));
  float radial=sin(a*19.+.7*sin(a*29.)+d*2.);
  float collarette=1.-smoothstep(.15,.54,abs(d-3.44-.19*radial));
  vec3 c=iris*(.69+.67*fibers+.12*radial+.35*smoothstep(2.5,4.8,d));
  c+=vec3(.029,.013,.004)*collarette;
  c+=vec3(.039,.021,.006)*(1.-smoothstep(2.6,4.,d));
  c*=1.-.62*smoothstep(4.5,6.04,d);
  c=mix(vec3(.003,.002,.004),c,smoothstep(2.28,2.55,d));
  // The cornea rotates inside the aperture. Reconstruct the shadow
  // from the animated eyelid margins in the fixed head frame.
  vec3 head=(orbital*vec4(point,0.)).xyz;
  float u=clamp((head.x/14.5+1.)*8.,0.,15.9999);
  vec2 rim=mix(lids[int(u)],lids[int(u)+1],fract(u));
  float top=max(0.,rim.x-head.y),bottom=max(0.,head.y-rim.y);
  float canthus=smoothstep(6.7,12.7,abs(head.x));
  float vein=1.-smoothstep(.0,.19,abs(sin(2.18*head.y+sin(head.x*.48)+.3*sin(head.x*1.83))));
  vec3 white=mix(vec3(.475,.431,.404),vec3(.174,.080,.073),canthus);
  white*=1.-vec3(.066,.201,.235)*vein*canthus;
  c=mix(c,white,max(smoothstep(5.78,6.5,d),1.-smoothstep(9.,12.,point.z)));
  float shade=(.21+.79*smoothstep(-.2,5.3,top))*(.58+.42*smoothstep(0.,2.35,bottom));
  shade*=.92-.24*closure;
  float sheen=exp(-pow(abs(bottom-.22)*4.1,2.))*smoothstep(.3,1.7,top);
  c=c*shade+vec3(.034,.03,.026)*sheen;
  // Broad reflected softbox and a dimmer pane across the corneal dome.
  // Let the upper lid mask the reflected light during a blink.
  vec3 r=reflect(vec3(0.,0.,-1.),N);
  vec2 box=abs((r.xy-vec2(-.21,.24))*vec2(4.7,7.4));
  float softbox=1.-smoothstep(.69,1.34,max(box.x,box.y));
  float glint=exp(-dot(box,box)*1.48);
  float pane=exp(-dot(r.xy-vec2(.19,.22),r.xy-vec2(.19,.22))*62.);
  float room=exp(-pow(abs(r.y-.18)*4.3,2.))*(1.-smoothstep(.10,.78,abs(r.x)));
  float wetness=smoothstep(0.,1.3,top)*smoothstep(.0,1.2,bottom)*smoothstep(.0,.5,r.z);
  c+=wetness*(vec3(.11,.14,.18)*softbox+vec3(.85,.87,.92)*glint+vec3(.17,.21,.27)*pane+
    vec3(.035,.045,.062)*room);
  c+=vec3(.009,.014,.021)*pow(max(0.,dot(N,normalize(vec3(.05,-.37,1.)))),52.);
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
  const aperture=new Float32Array(34);
  const uniforms={closure:{value:0},orbital:{value:new T.Matrix4()},lids:{value:aperture},iris:{value:new T.Vector3(.112,.058,.027).lerp(new T.Vector3(pigment.r,pigment.g,pigment.b),.48)}};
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
  const lash=line('Lashes',820,0xffffff,1,[[612,0x21120d,.69],[168,0x512e24,.26],[40,0x2f1a14,.91]]);
  const wet=line('Tear line',40,0xffd8c3,.075);
  const strands=Array.from({length:144},(_,k)=>{
   const lower=k>=102,j=lower?k-102:k;
   const noise=n=>.5+.5*Math.sin(k*31.419+n*19.2+i*4.71+k*k*.697);
   const t=(j+.25+.46*noise(4))/(lower?42:102);
   const len=face.mm*(lower?2.35:8.4)*Math.pow(Math.sin(t*3.06),.52)*(.32+.71*noise(7));
   return {lower,t:lower?20.9+t*16.6:1.6+17.8*t,len,lift:noise(0)*.40,fan:.07+.55*(lower?1-t:t)+.27*(noise(1)-.5)}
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
   uniforms.orbital.value.makeRotationFromQuaternion(eye.quaternion);
   const scale=14.5/eye.scale.x;
   for(let h=0;h<=16;h++){
    const x=center.x+(h/8-1)*eye.scale.x;
    let high=-Infinity,low=Infinity;
    for(let j=0;j<40;j++){
     const a=loop[j],b=loop[(j+1)%40];
     if(x<Math.min(a.x,b.x)||x>Math.max(a.x,b.x)||a.x===b.x)continue;
     const y=(a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x)-center.y)*scale;
     high=Math.max(high,y);low=Math.min(low,y)
    }
    aperture[2*h]=Number.isFinite(high)?high:0;
    aperture[2*h+1]=Number.isFinite(low)?low:0
   }
   let u=0,v=612;
   for(const {lower,t,len,lift,fan} of strands){
    const j=Math.floor(t),p=loop[j],r=loop[j+1],s=t-j;
    const x=p.x+s*(r.x-p.x),y=p.y+s*(r.y-p.y),z=p.z+s*(r.z-p.z)+.00022;
    let ax=x,ay=y,az=z;
    const steps=lower?2:3;
    for(let h=1;h<=steps;h++){
     const a=h/steps;
     const bx=x+sign*len*a*fan;
     const by=y+len*a*(lower?-.56-lift+.13*a:lift-.38+.63*a-.69*b);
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

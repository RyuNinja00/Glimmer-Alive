import * as T from './three.js';
import {clamp,smooth,mix} from './rebuild.js';
import {spline} from './sculpt.js';

// Keep texture sampling anchored to the rest pose through all expressions.
// The light in the source is baked. Add only a low-amplitude moving lobe,
// a red diffuse wrap, and soft light along the fine hairs at grazing angles.
const vertexShader=`
 #include <common>
 #include <morphtarget_pars_vertex>
 #include <skinning_pars_vertex>
 attribute vec3 capture,lateral;
 attribute vec4 color;
 varying vec3 portrait,base,norm,dir,side;
 void main(){
  portrait=capture;side=lateral;
  base=color.rgb;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  vec4 eye=modelViewMatrix*vec4(transformed,1.);
  dir=-eye.xyz;
  norm=normalMatrix*objectNormal;
  gl_Position=projectionMatrix*eye;
 }
`;
const fragmentShader=`
 uniform sampler2D source,profile;
 uniform vec2 resolution,scale,origin,lip;
 uniform float mw,open;
 varying vec3 portrait,base,norm,dir,side;
 float grain(vec2 p){
  vec3 v=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
 }
 void main(){
  vec3 n=normalize(norm),v=normalize(dir);
  vec2 uv=portrait.xy;
  vec2 xy=(uv-origin)/scale;
  vec3 c=base;
  if(side.z>.001){
   vec3 col=texture2D(profile,side.xy).rgb;
   float bg=smoothstep(.30,.58,col.b)*(1.-smoothstep(.045,.14,abs(col.r-col.b)));
   c=mix(c,col,side.z*(1.-bg));
  }
  float skin=smoothstep(.02,.12,c.r-c.b);
  if(portrait.z>.001){
   vec2 px=1./resolution;
   vec3 tex=texture2D(source,uv).rgb;
   vec3 low=(texture2D(source,uv+px).rgb+texture2D(source,uv-px).rgb+
    texture2D(source,uv+vec2(px.x,-px.y)).rgb+texture2D(source,uv-vec2(px.x,-px.y)).rgb)*.25;
   tex+=.165*(tex-low);
   vec2 lips=xy-lip;
   float slit=lips.y+.028*pow(abs(lips.x/mw),2.);
   float cavity=1.-smoothstep(.0018,.012,abs(slit)-.022*open*(1.-pow(lips.x/mw,2.)));
   float smile=(1.-smoothstep(.68,.96,abs(lips.x)/mw))*smoothstep(.03,.36,open);
   vec3 teeth=mix(vec3(.039,.009,.008),vec3(.41,.30,.24),smoothstep(.001,.013,-slit)*open);
   tex=mix(tex,teeth,cavity*smile);
   float spill=(1.-smoothstep(.034,.147,abs(tex.r-tex.b)))*smoothstep(.106,.33,tex.b);
   tex=mix(tex,c,spill*smoothstep(.9,1.08,length(xy)));
   if(abs(xy.x)>.91 && xy.y>.25 && xy.y<1.01 && tex.b>.25 && tex.r-tex.b<.23) tex=mix(tex,c,.91);
   c=mix(c,tex,portrait.z);
   if(xy.y<-.40 && length(xy)>1.28){
    float streak=smoothstep(.045,.133,c.b)*(1.-smoothstep(.03,.18,abs(c.r-c.b)));
    c=mix(c,vec3(.024,.018,.017),streak*smoothstep(1.28,1.44,length(xy))*smoothstep(.4,.51,-xy.y));
   }
   skin=mix(skin,smoothstep(.04,.21,tex.r-tex.b),portrait.z);
   vec2 q=xy*372.;
   float micro=(grain(floor(q))-.5)*smoothstep(.04,.8,portrait.z);
   c*=1.+.044*micro*skin;
   n=normalize(n+vec3(.047*micro,.025*micro,0.)*skin);
  }
  vec3 light=normalize(vec3(-.50,.67,.88));
  float diffuse=dot(n,light),rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
  float lobe=pow(max(0.,dot(n,normalize(light+v))),34.);
  float fringe=(1.-smoothstep(.0,.12,portrait.z))*smoothstep(.02,.12,side.z)*smoothstep(.4,.53,-xy.y);
  c=mix(c,vec3(.024,.018,.017),fringe*smoothstep(.105,.27,c.b)*(1.-smoothstep(.068,.14,c.r-c.b)));
  c*=.943+.083*diffuse;
  c+=skin*(vec3(.012,.004,.002)*max(0.,.36-diffuse)+vec3(.019,.016,.014)*lobe);
  c+=vec3(.023,.014,.009)*rim*(.28+.72*skin);
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
  #include <colorspace_fragment>
 }
`;
function project(face,image){
 const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
 c.getContext('2d').drawImage(image,0,0);
 const texture=new T.CanvasTexture(c);
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
 return texture
}
export function complexion(face,image,profile){
 const texture=project(face,image),side=profile?project(face,profile):texture;
 const {w,h,e}=face;
 const uniforms={
  profile:{value:side},source:{value:texture},resolution:{value:new T.Vector2(w,h)},
  origin:{value:new T.Vector2(e.x/w,1-e.y/h)},scale:{value:new T.Vector2(e.d/w,-e.d/h)},
  lip:{value:new T.Vector2(...face.lip)},mw:{value:face.mw},open:{value:0}
 };
 const m=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide});
 m.addEventListener('dispose',()=>{for(const map of new Set([texture,side])){map.dispose();map.image.width=map.image.height=1}});
 return m
}

const cornea=`
 varying vec4 patchUV;
 varying vec3 normalV,eyeV;
 uniform sampler2D source;
 uniform vec2 origin,scale,iris,gaze;
 uniform float closure,radius;
 void main(){
  vec2 xy=patchUV.xy;
  float t=patchUV.z;
  float aperture=patchUV.w;
  float upper=.84*closure,lower=1.-.16*closure;
  vec2 toIris=xy-iris-gaze;
  float radial=length(toIris)/radius;
  vec2 coord=xy-gaze*(1.-smoothstep(.75,1.72,radial));
  vec3 c=texture2D(source,origin+coord*scale).rgb;
  vec3 n=normalize(normalV),v=normalize(eyeV);
  // Shade a convex tear film with two studio catchlights.
  vec3 refl=reflect(-v,n);
  float shell=pow(1.-clamp(dot(v,n),0.,1.),4.);
  float glint=pow(max(0.,dot(refl,normalize(vec3(-.32,.38,.97)))),195.);
  glint+=.46*pow(max(0.,dot(refl,normalize(vec3(.5,.28,1.)))),470.);
  c+=vec3(.72,.76,.81)*(glint*.58+shell*.39);
  c*=.88+.14*smoothstep(upper,upper+.33,t);
  float crease=smoothstep(.025,.16,upper);
  float covered=max(1.-smoothstep(upper-.028,upper+.022,t),smoothstep(lower-.034,lower+.015,t));

  vec2 lid=vec2(xy.x,xy.y-t*aperture-.073+.023*t);
  vec3 skin=texture2D(source,origin+lid*scale).rgb;
  float lashes=1.-smoothstep(.01,.095,abs(t-upper));
  skin=mix(skin,texture2D(source,origin+(lid-vec2(0.,.01))*scale).rgb,.4);
  skin*=1.13+.22*sin(t*3.14)-.21*t;
  skin*=1.-lashes*.85;
  c=mix(c,skin,crease*max(covered,smoothstep(.87,.99,closure)));
  c*=1.-.32*crease*lashes;
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }
`;
const windowVertex=`
 attribute vec4 eyePatch;
 varying vec4 patchUV;
 varying vec3 normalV,eyeV;
 void main(){
  patchUV=eyePatch;
  vec4 eye=modelViewMatrix*vec4(position,1.);
  eyeV=-eye.xyz;normalV=normalMatrix*normal;
  gl_Position=projectionMatrix*eye;
 }
`;

// A curved patch spans each measured canthus pair, with a mobile lash line
// and a continuous lid sweeping over the exposed cornea during closure.
export function optics(face,root,skin){
 const sets=[
  [[33,246,161,160,159,158,157,173,133],[33,7,163,144,145,153,154,155,133],468],
  [[362,398,384,385,386,387,388,466,263],[362,382,381,380,374,373,390,249,263],473]
 ];
 const updates=[];
 for(const [up,down,id] of sets){
  const [x,y]=face.at(id),u=up.map(face.at),l=down.map(face.at),left=u[0][0],span=u[8][0]-left;
  if(span<.26||span>.75)continue;
  const radius=clamp(Math.abs(face.at(id+1)[0]-face.at(id+3)[0])*.5,.066,.145);
  const surface=(s,t)=>{
   const px=left+span*s,hi=spline(u,px),lo=spline(l,px);
   const pad=.019+.020*Math.sin(Math.PI*s);
   const top=hi-pad,bottom=lo+pad*.64;
   const py=mix(top,bottom,t),d=face.front(px,py);
   const dx=(px-x)*face.unit,dy=(py-y)*face.unit;
   const cap=clamp(1-(dx*dx+dy*dy)/.000228);
   d.z+=.00029+.00178*cap;
   return {d,px,py,gap:bottom-top}
  };
  const p=[],a=[],idx=[],ns=40,nt=18;
  for(let j=0;j<=nt;j++)for(let i=0;i<=ns;i++){
   const t=j/nt,{d,px,py,gap}=surface(i/ns,t),k=p.length/3;
   p.push(...d.toArray());a.push(px,py,t,gap);
   if(i*j)idx.push(k-ns-2,k-1,k,k-ns-2,k,k-ns-1)
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('eyePatch',new T.Float32BufferAttribute(a,4));
  g.setIndex(idx);g.computeVertexNormals();
  const {source,scale,origin}=skin.uniforms;
  const uniforms={source,scale,origin,iris:{value:new T.Vector2(x,y)},radius:{value:radius},
   gaze:{value:new T.Vector2()},closure:{value:0}};
  const m=new T.ShaderMaterial({uniforms,vertexShader:windowVertex,fragmentShader:cornea,side:T.DoubleSide});
  const eye=new T.Mesh(g,m);eye.name='Cornea';root.add(eye);
  // Tapered lashes. The ends rotate forward as the upper lid descends.
  const indices=[],count=54,steps=5,vertices=new Float32Array(count*(steps+1)*6);
  const lashes=new T.BufferGeometry(),attr=new T.BufferAttribute(vertices,3);
  lashes.setAttribute('position',attr);
  const roots=[];
  for(let i=0;i<count;i++){
   const s=.022+.956*(i+.31*Math.sin(18.32*i))/count;
   const top=surface(s,.093).d,base=surface(s,.834).d;
   roots.push({s,top,base,mid:surface(s,.48).d});
   for(let j=1;j<=steps;j++){
    const k=2*(i*(steps+1)+j);
    indices.push(k-2,k-1,k,k,k-1,k+1)
   }
  }
  lashes.setIndex(indices);
  const strands=new T.Mesh(lashes,new T.MeshBasicMaterial({color:0x251911,side:T.DoubleSide,transparent:true,opacity:.75,depthWrite:false}));
  strands.name='Lashes';strands.frustumCulled=false;root.add(strands);
  let old=-1;
  updates.push((x,y,b)=>{
   uniforms.gaze.value.set(clamp(x*.19,-.05,.05),clamp(y*.16,-.029,.029));
   uniforms.closure.value=b;
   if(Math.abs(old-b)<.002)return;
   old=b;
   roots.forEach(({s,top,base,mid},i)=>{
    const q=top.clone().lerp(base,b);
    q.z+=4*b*(1-b)*(mid.z-(top.z+base.z)*.5);
    const outer=id===468?1-s:s;
    const size=(.0026+.0035*outer)*(.75+.19*Math.sin(i*13.67))*Math.sin(s*Math.PI)**.35;
    for(let j=0;j<=steps;j++){
     const f=j/steps,k=2*(i*(steps+1)+j);
     const px=q.x+size*f*((s-.5)*1.24+.14*Math.sin(i*5.5));
     const py=q.y+size*f*(.16+.71*f-1.25*b);
     const pz=q.z+.0001+size*f*(1-.39*f+.26*b);
     const half=.000118*(1-f);
     attr.setXYZ(k,px-half,py,pz);attr.setXYZ(k+1,px+half,py,pz)
    }
   });
   attr.needsUpdate=true
  })
 }
 return (...args)=>updates.forEach(fn=>fn(...args))
}

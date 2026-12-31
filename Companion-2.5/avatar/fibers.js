import * as T from './three.js';
import {clamp,mix,smooth} from './rebuild.js';
import {template} from './head-fit.js';

export function hairline(x,y,z){
 const boundary=85-17*smooth(23,56,Math.abs(x))-71*smooth(4,-51,z)-108*smooth(-84,-177,z)
    +1.9*Math.sin(x*.26)+2*Math.cos(z*.16+x*.12);
 return y-boundary
}

// Separate scalp shell. Sample roots from the fitted cranium, never use
// hair volume to move the cranium. Strand tips can move independently.
export function groom(face,root){
 if(!face.hasHair)return;
 const {cx,cy,zEye,mm,zScale,local}=face;
 const {tris,regions,count}=template();
 const pigment=face.hair;
 let seed=1087;
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const positions=[],colors=[],indices=[],drift=[];
 const segments=20;
 const shell=new T.BufferGeometry(),p=new Float32Array(count*3),alpha=new Float32Array(count);
 const tri=[],roots=[];
 for(let i=0;i<count;i++){
  const [x,y,z]=local.subarray(3*i,3*i+3);
  const a=hairline(x,y,z);
  alpha[i]=a;
  if(regions[i]&2||!(regions[i]&128))alpha[i]=-100;
  const v=new T.Vector3(x,y-5,z+84).normalize();
  const h=smooth(-4,28,a)*(6+3*smooth(58,97,y))+.68;
  p.set([cx+(x+h*v.x)*mm,cy+(y+h*v.y)*mm,zEye+(z+h*v.z)*zScale],i*3);
  if(a>-6&&a<10&&alpha[i]>-6)roots.push(i)
 }
 for(let j=0;j<tris.skinHead.length;j+=3){
  const [a,b,c]=tris.skinHead.subarray(j,j+3);
  if(Math.min(alpha[a],alpha[b],alpha[c])>-18)tri.push(a,b,c)
 }
 shell.setAttribute('position',new T.BufferAttribute(p,3));shell.setAttribute('edge',new T.BufferAttribute(alpha,1));
 shell.setIndex(tri);shell.computeVertexNormals();
 const base=new T.Color().setRGB(...pigment.map(c=>clamp((c+6)/255)),T.SRGBColorSpace);
 const cap=new T.Mesh(shell,new T.ShaderMaterial({
  transparent:true,side:T.DoubleSide,uniforms:{dye:{value:base}},
  vertexShader:`attribute float edge; varying float d; varying vec3 v,n;
  void main(){v=position;n=normalMatrix*normal;d=edge;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform vec3 dye; varying float d; varying vec3 v,n;
  void main(){
   float strand=v.y*989.+v.z*713.+8.*sin(v.x*64.+v.z*101.);
   float band=sin(strand)*.3+cos(strand*2.17)*.35;
   float grain=fract(sin(dot(floor(v*3100.),vec3(47.,11.,79.)))*1593.67);
   float alpha=smoothstep(-4.,7.,d+grain*3.+band*4.);if(alpha<.015)discard;
   float shine=pow(max(0.,dot(normalize(n),normalize(vec3(-.39,.75,.49)))),10.);
   gl_FragColor=vec4(dye*(.64+shine*.85+.14*band+.41*grain),alpha);
   #include <colorspace_fragment>
  }`
 }));
 cap.name='Scalp';root.add(cap);
 const pivot=new T.Vector3(cx,cy+.003,zEye-86*zScale);
 const ell=new T.Vector3(80*mm,103*mm,112*zScale);
 const end=new T.Vector3(0,.74,-.69).normalize();
 for(let i=0;i<3800&&roots.length;i++){
  const a=new T.Vector3().fromArray(p,3*roots[Math.floor(rnd()*roots.length)]);
  const raw=a.clone().sub(pivot).divide(ell),start=raw.clone().normalize();
  const color=base.clone().multiplyScalar(.36+rnd()**2*1.63);
  const noise=rnd()*6.28,airy=i>3510?.007*rnd():.002*rnd();
  for(let j=0;j<=segments;j++){
   const t=j/segments,s=Math.sin(t*Math.PI),d=start.clone().lerp(end,t);
   d.x+=.12*s*Math.sign(start.x)+.035*s*Math.cos(noise+4*t);
   const q=d.normalize().multiplyScalar(mix(raw.length(),1,smooth(0,.38,t))+s*airy*14).multiply(ell).add(pivot);
   q.x+=.0012*Math.sin(6*t+noise);q.y+=.003*Math.cos(noise+4*t);
   const k=positions.length/3;
   positions.push(...q.toArray());colors.push(color.r,color.g,color.b,.62*Math.pow(s,.28));
   drift.push(s*airy*.16,noise);if(j)indices.push(k-1,k)
  }
 }
 if(face.gathered){
  // Follow twisted paths around a small asymmetrical knot. Use the same
  // strand buffer for tied hair and for the looser loops near the outline.
  const {center,radius}=face.knot;
  const knot=new T.SphereGeometry(1,48,32);
  const dye=new T.Color().setRGB(...pigment.map(c=>clamp((c*1.28+7)/255)),T.SRGBColorSpace);
  const core=new T.Mesh(knot,new T.MeshBasicMaterial({color:dye}));
  core.name='Hair knot';core.scale.copy(radius);core.position.copy(center);
  root.add(core);
  for(let i=0;i<970;i++){
   const twist=rnd()*6.28,theta=rnd()*6.28,highlight=rnd();
   const tone=highlight>.82?1.42+rnd()*.73:.35+rnd()*.75;
   const ring=1.01+rnd()**4*.154+(i>919?.117:0);
   for(let j=0;j<=segments;j++){
    const t=j/segments,alpha=theta+2.84*t,phi=twist+.55*Math.cos(alpha*1.8)+.64*t;
    const rad=ring+.023*Math.sin(t*8+phi*13);
    const k=positions.length/3;
    positions.push(center.x+radius.x*rad*Math.cos(alpha),
     center.y+radius.y*rad*Math.sin(alpha)*Math.cos(phi),
     center.z+radius.z*rad*Math.sin(alpha)*Math.sin(phi));
    colors.push(dye.r*tone*tone,dye.g*tone*tone,dye.b*tone*tone,.48*Math.sin(Math.PI*t)**.28);
    drift.push(i>940?.0011:.00012,twist);
    if(j)indices.push(k-1,k)
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('pigment',new T.Float32BufferAttribute(colors,4));
 g.setAttribute('drift',new T.Float32BufferAttribute(drift,2));
 g.setIndex(indices);
 const time={value:0},m=new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{time},
  vertexShader:`
   attribute vec4 pigment;
   attribute vec2 drift;
   uniform float time;
   varying vec4 colorV;
   void main(){
    vec3 p=position;
    p.x+=drift.x*(.58*sin(time*1.51+drift.y)+.31*sin(time*2.17));
    p.z+=drift.x*.35*cos(time*1.4+drift.y);
    colorV=pigment;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,
  fragmentShader:`
   varying vec4 colorV;
   void main(){
    gl_FragColor=colorV;
    #include <colorspace_fragment>
   }`
 });
 const strands=new T.LineSegments(g,m);
 strands.name='Crown fibers';strands.renderOrder=3;root.add(strands);
 return t=>{time.value=t}
}

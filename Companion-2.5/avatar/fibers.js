import * as T from './three.js';
import {clamp,mix,smooth} from './rebuild.js';
import {template} from './head-fit.js';

export function hairline(x,y,z){
 const r=Math.abs(x);
 const boundary=82-13*smooth(25,49,r)-10*smooth(46,61,r)
    -64*smooth(3,-57,z)-98*smooth(-87,-172,z)
    -12*Math.exp(-(((z+62)/11)**2))*smooth(47,70,r)
    +1.55*Math.sin(x*.22)+1.52*Math.cos(z*.17+x*.12);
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
  const h=smooth(2,32,a)*(7+6*smooth(58,97,y))+.47;
  p.set([cx+(x+h*v.x)*mm,cy+(y+h*v.y)*mm,zEye+(z+h*v.z)*zScale],i*3);

 }
 for(let j=0;j<tris.skinHead.length;j+=3){
  const [a,b,c]=tris.skinHead.subarray(j,j+3);
  const lo=Math.min(alpha[a],alpha[b],alpha[c]),hi=Math.max(alpha[a],alpha[b],alpha[c]);
  if(lo<-75)continue;
  if(hi>-16)tri.push(a,b,c);
  if(lo<23&&hi>-12){
   const u=new T.Vector3().fromArray(p,a*3),v=new T.Vector3().fromArray(p,b*3),w=new T.Vector3().fromArray(p,c*3);
   // Sample by area so every strand does not spring from a mesh vertex.
   const area=v.clone().sub(u).cross(w.clone().sub(u)).length()/(2*mm*mm);
   for(let h=0;h<Math.floor(area*.52+rnd());h++){
    const i=Math.sqrt(rnd()),j=rnd()*i,d=(1-i)*alpha[a]+(i-j)*alpha[b]+j*alpha[c];
    if(d<-12+19*rnd()||d>21)continue;
    roots.push({point:u.clone().multiplyScalar(1-i).addScaledVector(v,i-j).addScaledVector(w,j),edge:d})
   }
  }
 }
 shell.setAttribute('position',new T.BufferAttribute(p,3));shell.setAttribute('edge',new T.BufferAttribute(alpha,1));
 shell.setIndex(tri);shell.computeVertexNormals();
 const base=new T.Color().setRGB(...pigment.map(c=>clamp((c*1.24+10)/255)),T.SRGBColorSpace);
 const cap=new T.Mesh(shell,new T.ShaderMaterial({
  transparent:true,side:T.DoubleSide,uniforms:{dye:{value:base}},
  vertexShader:`attribute float edge; varying float d; varying vec3 v,n;
  void main(){v=position;n=normalMatrix*normal;d=edge;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform vec3 dye; varying float d; varying vec3 v,n;
  void main(){
   float strand=v.y*1469.+v.z*1113.+18.*sin(v.x*84.+v.z*111.);
   float band=sin(strand)*.3+cos(strand*2.17)*.35;
   float grain=fract(sin(dot(floor(v*3100.),vec3(47.,11.,79.)))*1593.67);
   float alpha=smoothstep(-6.,18.,d+grain*4.+band*7.);if(alpha<.015)discard;
   float shine=pow(max(0.,dot(normalize(n),normalize(vec3(-.39,.75,.49)))),10.);
   gl_FragColor=vec4(dye*(.67+shine*1.12+.20*band+.48*grain),alpha);
   #include <colorspace_fragment>
  }`
 }));
 cap.name='Scalp';root.add(cap);
 const pivot=new T.Vector3(cx,cy+.003,zEye-86*zScale);
 const ell=new T.Vector3(82*mm,111*mm,110*zScale);
 const end=new T.Vector3(0,.74,-.69).normalize();
 // Fit a directional radius field to this head. Following this field
 // keeps fibers close to the shell as the temple and cranium change.
 const side=37,size=side**3,volume=new Float32Array(size),hits=new Float32Array(size);
 const grid=(x,y,z)=>x+side*(y+side*z),mid=18;
 const v=new T.Vector3();
 for(const i of new Set(tri)){
  v.fromArray(p,3*i).sub(pivot).divide(ell);
  const r=v.length();v.normalize();
  const x=mid+v.x*14,y=mid+v.y*14,z=mid+v.z*14;
  for(let a=Math.ceil(x-3);a<x+3;a++)for(let b=Math.ceil(y-3);b<y+3;b++)for(let c=Math.ceil(z-3);c<z+3;c++){
   const q=grid(a,b,c),w=Math.max(0,9-(a-x)**2-(b-y)**2-(c-z)**2)**2;
   volume[q]+=r*w;hits[q]+=w
  }
 }
 for(let i=0;i<size;i++)volume[i]=hits[i]?volume[i]/hits[i]:1;
 function radius(v){
  const x=mid+14*v.x,y=mid+14*v.y,z=mid+14*v.z;
  const i=x|0,j=y|0,k=z|0;
  const row=(j,k)=>mix(volume[grid(i,j,k)],volume[grid(i+1,j,k)],x-i);
  const plane=k=>mix(row(j,k),row(j+1,k),y-j);
  return mix(plane(k),plane(k+1),z-k)
 }
 for(let i=0;i<4700&&roots.length;i++){
  const {point:a,edge}=roots[Math.floor(rnd()*roots.length)];
  const raw=a.clone().sub(pivot).divide(ell),start=raw.clone().normalize();
  const noise=rnd()*6.28,airy=i>4490?.008*rnd():.0024*rnd();
  const wave=14*start.x+14*start.z+3*start.y+.59*Math.sin(noise);
  const tone=(.38+rnd()**2*2.26)*(.97+.26*Math.cos(wave*3.5));
  const color=base.clone().multiplyScalar(tone);
  const tangent=end.clone().addScaledVector(start,-start.dot(end)).normalize(),angle=start.angleTo(end);
  for(let j=0;j<=segments;j++){
   const t=j/segments,s=Math.sin(t*Math.PI);
   const d=start.clone().multiplyScalar(Math.cos(t*angle)).addScaledVector(tangent,Math.sin(t*angle));
   d.x+=s*(.083*Math.sin(3*t+wave)+.024*Math.cos(noise+4*t)+.09*start.x);
   d.y+=s*(.05*Math.cos(wave+3*t)+.018*Math.sin(noise+5*t));
   d.normalize();
   const shellRadius=radius(d),offset=s*airy*12+.013*Math.sin(5*t+wave);
   const ease=smooth(0,.092,t);
   const lift=.018*Math.sin(Math.PI*clamp(3.2*t));
   const q=d.clone().multiplyScalar(mix(raw.length(),shellRadius+.008+offset,ease)+lift).multiply(ell).add(pivot);
   const k=positions.length/3;
   const shine=.85+.84*Math.max(0,d.y*.84+d.z*.37-.38*d.x)**12;
   positions.push(...q.toArray());colors.push(color.r*shine,color.g*shine,color.b*shine,(.20+.40*smooth(-9,12,edge))*Math.pow(s,.30));
   drift.push(s*airy*.16,noise);if(j)indices.push(k-1,k)
  }
 }
 // Short curved vellus hairs. The roots sit just inside the perimeter.
 // Lower density at the forehead, longer and softer around ear and nape.
 for(const {point:q,edge} of roots){
  if(edge>8||rnd()>.48)continue;
  const local=q.clone().sub(pivot).divide(ell).normalize();
  const low=smooth(.74,.05,local.y);
  const tangent=end.clone().addScaledVector(local,-local.dot(end)).normalize();
  const wave=tangent.clone().cross(local).normalize();
  const length=(4+12*low)*(.56+rnd())*mm,phase=rnd()*6.28;
  const tone=.72+1.7*rnd();
  for(let j=0;j<=6;j++){
   const t=j/6,k=positions.length/3;
   const v=q.clone().addScaledVector(tangent,(t-.42)*length)
     .addScaledVector(local,(.088-.16*(t-.6)**2)*length)
     .addScaledVector(wave,.13*length*Math.sin(3*t+phase));
   positions.push(...v.toArray());colors.push(base.r*tone,base.g*tone,base.b*tone,.28*Math.sin(t*Math.PI));
   drift.push(.00027*Math.sin(t*Math.PI),phase);if(j)indices.push(k-1,k)
  }
 }
 if(face.gathered){
  // Follow twisted paths around a small asymmetrical knot. Use the same
  // strand buffer for tied hair and for the looser loops near the outline.
  const {center,radius}=face.knot;
  const knot=new T.SphereGeometry(1,48,32);
  const dye=new T.Color().setRGB(...pigment.map(c=>clamp((c*1.4+11)/255)),T.SRGBColorSpace);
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

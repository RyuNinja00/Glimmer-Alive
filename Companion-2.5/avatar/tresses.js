// Loose hair for fitted portraits. Follow the head at the roots and
// the shoulders below the neck. Layer tapered bundles and individual
// fibres along the same parallel-transported frames.
import * as T from './three.js';
import {clamp,mix,smooth} from './rebuild.js';

const {abs,cos,sin,PI}=Math,V=(...v)=>new T.Vector3(...v);
const tau=2*PI;

// A single glint or a dark background can give a very wrong dye.
// Require agreement between neighbouring patches along the hairline.
// Sample in the eye frame so the test also works for a tilted portrait.
export function sampleHair(rgb,skin){
 const l=c=>.25*(c[0]+c[2]+2*c[1]);
 const value=l(skin),tints=[];
 const good=c=>l(c)<value*.58&&Math.max(...c)-Math.min(...c)<54;
 for(let i=-9;i<=9;i++)for(let j=0;j<=5;j++){
  const x=i*.096,y=-1.45-j*.08+.31*x*x;
  const c=rgb(x,y);
  if(good(c)&&good(rgb(x,y-.08)))tints.push(c)
 }
 if(tints.length<28)return;
 tints.sort((a,b)=>l(a)-l(b));
 const slice=tints.slice(Math.floor(tints.length*.13),Math.ceil(tints.length*.43));
 const dye=[0,1,2].map(i=>clamp(slice.reduce((sum,c)=>sum+c[i],0)/slice.length,9,96));
 let sides=0;
 for(const d of [-1,1]){
  let runs=0;
  for(let j=0;j<=12;j++){
   let width=0;
   for(let i=0;i<9;i++){
    const c=rgb(d*(1.05+i*.11),.31+.114*j);
    if(good(c)&&l(c)<l(dye)*2.6+21)width++
   }
   if(width>=2)runs++
  }
  if(runs>=9)sides+=d===1?2:1
 }
 return {dye,sides}
}

export function looseHair(face,root,rig){
 const {mm,zScale,cx,cy,zEye}=face;
 let seed=37895;
 function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
 const unit=(x,y,z)=>V(cx+x*mm,cy+y*mm,zEye+z*zScale);
 const pigment=new T.Color().setRGB(...face.hair.map(v=>clamp((v*1.03+5)/255)),T.SRGBColorSpace);
 const local=new T.Matrix4(),swing=V(),previous=V(),now=V(),velocity=V(),offset=V();
 const uniforms={pigment:{value:pigment},lower:{value:local},swing:{value:swing}};
 const vertexShader=`
  uniform mat4 lower;
  uniform vec3 swing;
  attribute vec3 strand;
  attribute vec4 lock;
  varying vec3 tangent,axis;
  varying vec4 traits;
  void main(){
   float f=lock.w;
   vec3 p=mix(position,(lower*vec4(position,1.)).xyz,f)+swing*f*f;
   mat3 rotor=normalMatrix*(mat3(1.)*(1.-f)+mat3(lower)*f);
   tangent=normalize(rotor*strand);
   axis=normalize(rotor*normal);
   traits=lock;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`;
 const fragmentShader=`
  uniform vec3 pigment;
  varying vec3 tangent,axis;
  varying vec4 traits;
  void main(){
   vec3 T=normalize(tangent),N=normalize(axis);
   vec3 L=normalize(vec3(-.55,.79,.52));
   vec3 H=normalize(L+vec3(0.,0.,1.));
   float diffuse=.57+.28*dot(N,L)+.19*sqrt(max(0.,1.-pow(abs(dot(T,L)),2.)));
   float angle=dot(T,H);
   float reflectance=.32+.68*max(0.,dot(N,H));
   float shine=exp(-38.*pow(abs(angle-.134),2.))*reflectance;
   float tint=exp(-18.*pow(abs(angle+.175),2.))*reflectance;
   float thread=traits.x;
   float grain=.81+.126*cos(thread)+.09*cos(2.157*thread+.9)+.06*cos(5.63*thread);
   vec3 dye=pigment*(diffuse+.59*shine+1.12*tint)+vec3(.029,.026,.031)*shine;
   gl_FragColor=vec4(dye*grain*traits.y,traits.z);
   #include <colorspace_fragment>
  }`;
 const fields=()=>({p:[],n:[],t:[],lock:[],indices:[]});
 const waves=fields(),lines=fields(),steps=46,ring=12;
 function fibre(group,p,n,t,stripe,tint,alpha){
  const k=group.p.length/3;
  group.p.push(p.x,p.y,p.z);group.n.push(n.x,n.y,n.z);group.t.push(t.x,t.y,t.z);
  group.lock.push(stripe,tint,alpha,smooth(cy-.069,cy-.231,p.y));
  return k
 }
 function bundle(knots,radius,seed,side){
  const path=new T.CatmullRomCurve3(knots.map(a=>unit(...a)));
  const frames=path.getSpacedPoints(steps);
  const curl=random()*tau;
  for(let j=0;j<=steps;j++){
   const t=j/steps,f=smooth(.42,1,t);
   const c=2.83*tau*t+curl;
   frames[j].x+=mix(.012,.007,volume)*f*sin(c);frames[j].z+=mix(.011,.007,volume)*f*cos(c)
  }
  let normal=V(1,0,0);
  const dye=.64+.68*random(),phase=tau*random();
  const turns=.53+random()*.89;
  const section=frames.map((p,j)=>{
   const t=j/steps,dir=frames[Math.min(j+1,steps)].clone().sub(frames[Math.max(0,j-1)]).normalize();
   normal=normal.clone().addScaledVector(dir,-dir.dot(normal)).normalize();
   const binormal=dir.clone().cross(normal);
   const a=.6*sin(.83*tau*t+phase)+turns*t;
   const w=radius*mm*(.79+.23*sin(t*8+phase))*mix(.12,1,smooth(0,.14,t))*(1-.988*smooth(mix(.53,.64,volume),1,t)**1.11);
   const tangent=normal.clone().multiplyScalar(cos(a)).addScaledVector(binormal,sin(a));
   const axis=dir.clone().cross(tangent);
   const arc=angle=>tangent.clone().multiplyScalar(cos(angle)).addScaledVector(axis,sin(angle));
   const point=(angle,lift)=>{
    const r=w*(1+.045*sin(angle*5+t*4))*(1+lift);
    return p.clone().addScaledVector(tangent,r*cos(angle)).addScaledVector(axis,r*sin(angle)*(side?.72:.89))
   };
   for(let i=0;i<=ring;i++){
    const angle=i/ring*tau;
    const k=fibre(waves,point(angle,0),arc(angle),dir,angle*21+.33*seed,dye,1);
    if(j&&i){
     const q=k-ring-1;
     waves.indices.push(q-1,q,k,k,k-1,q-1)
    }
   }
   return {arc,point,dir}
  });
  for(let i=0;i<(volume>.12?51:52);i++){
   const angle=tau*random(),flutter=random(),shine=i<(volume>.12?39:41)?.39+random()**3*3.4:.54+random();
   const drift=(i<(volume>.12?39:41)?.091:.26)*random(),depth=i<(volume>.12?39:41)?.007+.22*random():.14+.52*random();
   for(let j=0;j<=steps;j++){
    const t=j/steps,{arc,point,dir}=section[j];
    const u=angle+drift*sin(t*8+flutter*tau);
    const q=point(u,depth*(.64+.38*sin(t*14+angle)));
    if(i>=(volume>.12?39:41)){
     q.x+=mm*(9*sin(t*6+angle)*sin(PI*t)+18*smooth(.69,1,t)*cos(angle+10*t));
     q.y-=mm*31*flutter*t*t
    }
    const k=fibre(lines,q,arc(u),dir,u*15,shine,(i<(volume>.12?39:41)?.48:.29)*smooth(0,.15,t)*smooth(1,.89,t));
    if(j)lines.indices.push(k-1,k)
   }
  }
 }
 const volume=face.lockVolume||0;
 // Where the static reference shows a broad silhouette on both
 // sides, move the outer locks only. Keep the scalp and ears fitted.
 if(volume>.12){
  const reach=mix(86,119,volume);
  // The part fans into separate wavy panels. The curl is coherent
  // within a panel, with smaller, staggered turns at its lower edge.
  for(let i=0;i<24;i++){
   const u=2*(i+.5)/24-1,k=u*u,s=sin(11*u),v=random(),t=16*s+11*(v-.5);
   bundle([[u*29,90,-105],[u*58,99-26*k,-162+32*k],[u*84,52,-208+50*k],
    [u*104,-22,-222+35*k],[u*110+t*.45,-88,-210+19*k-17*v],
    [u*117+t,-145,-202+38*k+11*s],[u*119-t,-201,-210+24*k-12*s],
    [u*117+t*.38,-241,-202+22*k-22*v],[u*98-t,-266-50*v,-203+26*k+11*s]],
    14+8*v,i,false)
  }
  for(const d of [-1,1])for(let i=0;i<16;i++){
   const u=i/15,v=random(),k=sin(i*2.14+d),q=7*k;
   const fall=d>0&&i<9;
   const x=reach-19+12*v;
   const z=-9-131*u;
   const root=-24+15*u;
   const path=[[root,80+27*sin(PI*u),z-7],
    [root+d*11,87+8*v+17*sin(PI*u)+4*d,z+4],
    [root+d*32,88+6*v+12*sin(PI*u)+6*d,z+12],
    [d*(51+6*k),72+10*v-12*d,z+15],
    [d*(72+10*v),39+6*k-11*d,z+12],
    [d*(x-20+10*u),10+8*k,z-2]];
   if(fall)path.push([x+q-11,-43,z-5],[x+4-q,-86,z+12],
    [x-15+q,-128,-18-66*u],[x+3+9*u-q,-174,-4-65*u],
    [x-13+q,-209,16-51*u],[x-19-9*u-q,-238,43-38*u],
    [x-3+14*u+q,-265-16*v,67-36*u],[x-28-q,-292-35*v,98-41*u]);
   else path.push([d*(x+3+q),-42,-68-91*u],[d*(x-4-q),-85,-85-81*u],
    [d*(x+15+q),-128,-128-49*u],[d*(x+17-q),-163,-132-50*u],
    [d*(x-5+q),-198,-146-37*u],[d*(x+12-q),-239,-136-46*u],
    [d*(x-2+q),-267-40*v,-156-39*u]);
   bundle(path,13+5*v,i*d,true)
  }
 }else{
 // Fan out from the occiput, behind the collar, then sweep around
 // the shoulder girdle. Shorter layers conceal the roots of long locks.
 for(let i=0;i<18;i++){
  const u=2*(i+.5)/18-1,d=u*u,v=random(),s=sin(u*11.3);
  const swing=18*s+10*(v-.5);
  bundle([[u*33,85,-115],[66*u,91-17*d,-160+43*d],
   [82*u,45,-212+63*d-9*v],[92*u,-34,-219+57*d-12*v],
   [101*u+s*4,-113,-200+29*d-19*v],[98*u+s*3,-191,-210+35*d-23*v],
   [110*u+swing,-241-18*v,-217+30*d-16*v],[107*u+swing*.71,-290-58*v,-213+20*d+7*s-12*v],
   [99*u+swing*1.4,-322-64*v+16*d,-210+27*d+11*s]],12.5+7*v,i,false)
 }
 for(const d of [-1,1])for(let i=0;i<11;i++){
  const u=i/10,v=random(),k=sin(i*2.31+d);
  const fall=d>0&&i<7;
  const side=87+13*v,shift=k*7,tip=38*v-19;
  const start=[[-6+d*5,83+7*v,-35-u*92],[-7+d*(10+11*v),84+7*v+22*sin(u*2.59),-40-106*u],
   [d*(53+8*v),69+9*v+13*sin(u*2.94),-42-105*u],[d*(71+16*v),35+8*k,-46-105*u],
   [d*side,3,-58-89*u]];
  if(fall)start.push([side+shift,-53,-70-57*u],[83+shift+v*11,-120,-28-76*u],
   [90+46*u+shift,-168,10-20*u],[78+51*u+10*k,-220,34-29*u],
   [74+74*u-11*k,-268+tip,73-51*u],[64+70*u+10*k,-315+tip+35*u,117-81*u]);
  else start.push([d*(side+shift),-67,-104-45*u],[d*(97+u*11),-127,-142-27*u],
   [d*(102+13*u+shift),-187,-158-19*u],[d*(98+18*u-shift),-253+tip,-181-14*u],
   [d*(92+16*u+shift),-294+tip-29*u,-161-32*u]);
  bundle(start,10+5.4*v,i*d,true)
 }
 }
 for(const [group,soft] of [[waves,false],[lines,true]]){
  const g=new T.BufferGeometry();
  for(const [key,list] of [['position',group.p],['normal',group.n],['strand',group.t],['lock',group.lock]])
   g.setAttribute(key,new T.Float32BufferAttribute(list,key==='lock'?4:3));
  g.setIndex(group.indices);
  const m=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide,transparent:soft,depthWrite:!soft});
  const object=soft?new T.LineSegments(g,m):new T.Mesh(g,m);
  object.name=soft?'Loose fibres':'Shoulder-length hair';
  object.frustumCulled=false;object.renderOrder=soft?4:0;root.add(object)
 }
 const chest=rig.bones.upperChest;
 const bind=rig.skeleton.boneInverses[rig.skeleton.bones.indexOf(chest)];
 const inverse=new T.Matrix4(),direction=new T.Quaternion();
 let last;
 return (time,reset)=>{
  inverse.copy(root.matrixWorld).invert();
  local.multiplyMatrices(inverse,chest.matrixWorld).multiply(bind);
  now.set(cx,cy,zEye-.16).applyMatrix4(root.matrixWorld);
  const dt=time-last;
  if(reset||!(dt>=0&&dt<.14)){
   velocity.setScalar(0);offset.setScalar(0)
  }else if(dt){
   offset.add(previous.sub(now).clampLength(0,.06).multiplyScalar(.31));
   const k=17,decay=Math.exp(-k*dt);
   swing.copy(velocity).addScaledVector(offset,k);
   velocity.addScaledVector(swing,-k*dt).multiplyScalar(decay);
   offset.addScaledVector(swing,dt).multiplyScalar(decay).clampLength(0,.019)
  }
  previous.copy(now);last=time;
  swing.copy(offset).applyQuaternion(direction.setFromRotationMatrix(inverse))
 }
}

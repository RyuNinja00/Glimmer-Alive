import * as T from './three.js';
import {clamp,mix,smooth} from './rebuild.js';
import {template} from './head-fit.js';

export function hairline(x,y,z){
 const r=Math.abs(x);
 const boundary=83-11*smooth(24,49,r)-12*smooth(46,65,r)
    -62*smooth(3,-57,z)-99*smooth(-87,-172,z)
    -8*Math.exp(-(((z+62)/10)**2))*smooth(47,70,r)
    +4*Math.sin(.092*z+.053*x)*smooth(46,70,r)+5*Math.cos(.102*x-.14)*smooth(-116,-143,z)
    +1.15*Math.sin(x*.22)+1.12*Math.cos(z*.17+x*.12)+.64*Math.cos(x*.54-z*.31);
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
   float alpha=smoothstep(-8.,19.,d+grain*5.+band*7.);if(alpha<.015)discard;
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
 for(let i=0;i<5300&&roots.length;i++){
  const {point:a,edge}=roots[Math.floor(rnd()*roots.length)];
  const raw=a.clone().sub(pivot).divide(ell),start=raw.clone().normalize();
  const noise=rnd()*6.28,airy=i>5210?.010*rnd():i>4830?.006*rnd():.0021*rnd();
  const wave=14*start.x+14*start.z+3*start.y+.43*Math.sin(noise);
  const lock=21*start.x-12*start.z+5*start.y;
  const tone=(.36+rnd()**2*2.56)*(1.12+.42*Math.cos(lock)+.23*Math.cos(wave*3.5));
  const color=base.clone().multiplyScalar(tone);
  const tangent=end.clone().addScaledVector(start,-start.dot(end)).normalize(),angle=start.angleTo(end);
  for(let j=0;j<=segments;j++){
   const t=j/segments,s=Math.sin(t*Math.PI);
   const d=start.clone().multiplyScalar(Math.cos(t*angle)).addScaledVector(tangent,Math.sin(t*angle));
   d.x+=s*(.083*Math.sin(3*t+wave)+.024*Math.cos(noise+4*t)+.09*start.x);
   d.y+=s*(.05*Math.cos(wave+3*t)+.018*Math.sin(noise+5*t));
   d.normalize();
   const shellRadius=radius(d),offset=s*airy*11+.018*Math.sin(5*t+wave)+.019*s*Math.cos(lock+5*t);
   const ease=smooth(0,.092,t);
   const lift=(.024+.024*Math.cos(lock))*Math.sin(Math.PI*clamp(3.2*t));
   const q=d.clone().multiplyScalar(mix(raw.length(),shellRadius+.008+offset,ease)+lift).multiply(ell).add(pivot);
   const k=positions.length/3;
   const shine=.8+1.14*Math.max(0,d.y*.84+d.z*.37-.38*d.x)**12;
   positions.push(...q.toArray());colors.push(color.r*shine,color.g*shine,color.b*shine,(.059+.40*smooth(-7,13,edge))*Math.pow(s,.28));
   drift.push(s*airy*.16,noise);if(j)indices.push(k-1,k)
  }
 }
 // Short curved vellus hairs. The roots sit just inside the perimeter.
 // Lower density at the forehead, longer and softer around ear and nape.
 for(const {point:q,edge} of roots){
  if(edge>9||rnd()>.69)continue;
  const local=q.clone().sub(pivot).divide(ell).normalize();
  const low=smooth(.74,.05,local.y);
  const tangent=end.clone().addScaledVector(local,-local.dot(end)).normalize();
  const wave=tangent.clone().cross(local).normalize();
  const length=(8+24*low)*(.31+rnd()*.96)*mm,phase=rnd()*6.28;
  const tone=.72+1.7*rnd();
  for(let j=0;j<=6;j++){
   const t=j/6,k=positions.length/3;
   const v=q.clone().addScaledVector(tangent,(t-.49)*length)
     .addScaledVector(local,(.088-.16*(t-.6)**2)*length)
     .addScaledVector(wave,(.15+.061*low)*length*Math.sin(4.8*t+phase));
   positions.push(...v.toArray());colors.push(base.r*tone,base.g*tone,base.b*tone,.13*Math.sin(t*Math.PI));
   drift.push(.00027*Math.sin(t*Math.PI),phase);if(j)indices.push(k-1,k)
  }
 }
 if(face.gathered){
  // Fold a bundle out from the tie and wrap it around a tilted, oval
  // ring. The opaque core and individual fibres share the same field.
  const {center,radius}=face.knot;
  const tau=2*Math.PI,{cos,sin}=Math;
  const dye=new T.Color().setRGB(...pigment.map(c=>clamp((c*1.4+11)/255)),T.SRGBColorSpace);
  function roll(u,v,fluff=0){
   const clump=.07*cos(7*u+.5)+.034*sin(12*u+.5*sin(3*v));
   const turn=u+.81*v+.27*sin(v+u*2)+.10*sin(3*u-1);
   const r=.541+.513*cos(v)+.05*sin(3*turn)-.056*cos(2*turn);
   const reach=Math.max(.04,r+clump*.7+fluff)*(.97+.08*cos(turn-1.2));
   const x=reach*cos(turn),y=reach*sin(turn);
   const z=(.61+clump+fluff)*sin(v)+.08*cos(3*u+v)+.1*x;
   return [center.x+radius.x*(x+.06*y+.12*z),
    center.y+radius.y*(.84*y+.69*z),
    center.z+radius.z*(.74*y-.81*z)]
  }
  const width=197,height=38,p=[],ink=[],tri=[];
  for(let j=0;j<=height;j++)for(let i=0;i<width;i++){
   const u=tau*i/width,v=tau*(j/height-.5);
   const a=j*width+i,b=j*width+(i+1)%width;
   p.push(...roll(u,v));
   const tone=(.50+.35*cos(v)+.12*sin(v))*(.89+.19*cos(7*u)+.21*rnd());
   ink.push(dye.r*tone,dye.g*tone,dye.b*tone);
   if(j)tri.push(a-width,b-width,b,b,a,a-width)
  }
  const knot=new T.BufferGeometry();
  knot.setAttribute('position',new T.Float32BufferAttribute(p,3));
  knot.setAttribute('color',new T.Float32BufferAttribute(ink,3));
  knot.setIndex(tri);knot.computeVertexNormals();
  const core=new T.Mesh(knot,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  core.name='Hair knot';root.add(core);
  for(let i=0;i<1740;i++){
   const u=rnd()*tau,phase=rnd()*tau;
   const stray=i>1672,air=stray?.056+.125*rnd():.009+.047*rnd()**3;
   const shine=.42+1.71*rnd()**2,step=32;
   const color=.97+.23*cos(7*u+.5)+.19*sin(13*u);
   for(let j=0;j<=step;j++){
    const t=j/step,v=tau*(t-.5),s=sin(Math.PI*t);
    const offset=air*s*(1+.3*sin(v*4+phase));
    const turn=u+(.014+(stray?.055:0))*cos(v*2+phase);
    const tone=shine*color*(.52+.32*cos(v)+.15*sin(v+phase*.2));
    const k=positions.length/3;
    positions.push(...roll(turn,v,offset));
    colors.push(dye.r*tone,dye.g*tone,dye.b*tone,(stray?.21:.52)*s**.35);
    drift.push((stray?.0007:.00009)*s,phase);
    if(j)indices.push(k-1,k)
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('pigment',new T.Float32BufferAttribute(colors,4));
 g.setAttribute('drift',new T.Float32BufferAttribute(drift,2));
 g.setIndex(indices);
 // Gather soft highlights across a bundle instead of a fixed bright
 // line in object space. Never join the tangent at adjacent fiber ends.
 const directions=new Float32Array(positions.length);
 for(let i=0;i<indices.length;i+=2){
  const a=indices[i]*3,b=indices[i+1]*3;
  for(let k=0;k<3;k++){
   const q=positions[b+k]-positions[a+k];
   directions[a+k]+=q;directions[b+k]+=q
  }
 }
 g.setAttribute('strand',new T.BufferAttribute(directions,3));
 const time={value:0},m=new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{time},
  vertexShader:`
   attribute vec4 pigment;
   attribute vec3 strand;
   attribute vec2 drift;
   uniform float time;
   varying vec4 colorV;
   void main(){
    vec3 p=position;
    p.x+=drift.x*(.58*sin(time*1.51+drift.y)+.31*sin(time*2.17));
    p.z+=drift.x*.35*cos(time*1.4+drift.y);
    vec3 tangent=normalize(normalMatrix*strand+vec3(.0000001));
    float angle=dot(tangent,normalize(vec3(-.284,.418,1.)));
    float sheen=exp(-14.*(angle-.13)*(angle-.13));
    float gloss=exp(-53.*(angle+.16)*(angle+.16));
    colorV=vec4(pigment.rgb*(.83+.98*sheen+vec3(.83,.69,.64)*gloss),pigment.a);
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

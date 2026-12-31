import * as T from './three.js';
import {clamp,mix,smooth} from './rebuild.js';

// Trace fine curves over the measured crown. Opacity decreases at both
// ends and only the free lengths receive secondary motion.
export function groom(face,root,image){
 const {unit,cx,cy,point,crown,e}=face;
 let seed=1087;
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const cvs=document.createElement('canvas');cvs.width=image.width;cvs.height=image.height;
 const ctx=cvs.getContext('2d');ctx.drawImage(image,0,0);
 const pixels=ctx.getImageData(0,0,cvs.width,cvs.height).data;
 const sample=(x,y)=>{
  const px=Math.round(e.x+e.d*x),py=Math.round(e.y+e.d*y);
  if(px<0||py<0||px>=image.width||py>=image.height)return null;
  const i=4*(px+py*image.width);
  return [pixels[i],pixels[i+1],pixels[i+2]]
 };
 const skin=sample(0,-.58),pigment=sample(0,-1.61);
 cvs.width=cvs.height=1;
 if(!pigment||!skin||Math.abs(skin[0]-pigment[0])+Math.abs(skin[1]-pigment[1])<52)return;
 const positions=[],colors=[],indices=[],drift=[];
 const color=new T.Color();
 const segments=20;
 for(let i=0;i<2240;i++){
  const side=rnd()<.5?-1:1,temple=i>=1380,wisp=i>=1970;
  const start=temple?1.22+rnd()*.69:rnd()*1.36;
  const v0=temple?-.82+rnd()*.82:-1.32+Math.pow(start/1.39,2)*.79+rnd()*.069;
  const finish=Math.max(crown+.025,temple?v0-.58-rnd()*.93:v0-.49-rnd()*.79);
  const spread=(temple?.32+rnd()*.82:.32*rnd()-.045)*side;
  const ripple=rnd()*6.28,sweep=.06*rnd(),airy=wisp?.018+rnd()*.128:.002+rnd()*.017;
  const fade=wisp?.16+rnd()*.28:.066+rnd()*.23;
  const light=rnd(),tone=light>.91?1.45+rnd()*1.8:.41+rnd()*.81;
  color.setRGB(...pigment.map(c=>clamp((c+3)/255*tone)),T.SRGBColorSpace);
  let prev;
  for(let j=0;j<=segments;j++){
   const t=j/segments,s=Math.sin(t*Math.PI);
   const v=mix(v0,finish,t)+s*.054*Math.sin(ripple+t*3);
   const angle=side*(start+sweep*Math.sin(ripple+t*7))+spread*t*t;
   const pt=point(v,()=>angle);
   const push=unit*(.002+.003*rnd()+airy*s);
   pt.x+=Math.sin(angle)*push;pt.y+=push*smooth(-.71,-2.14,v);pt.z+=Math.cos(angle)*push;
   const x=(pt.x-cx)/unit;
   const px=sample(x,v);
   const hair=px&&Math.abs(px[0]-pigment[0])+Math.abs(px[1]-pigment[1])<Math.abs(px[0]-skin[0])+Math.abs(px[1]-skin[1]);
   if(!temple&&!hair&&t<.48){prev=null;continue}
   const k=positions.length/3;
   positions.push(...pt.toArray());
   colors.push(color.r,color.g,color.b,fade*Math.pow(s,.39));
   drift.push((wisp?.0018:.00018)*s,ripple);
   if(prev!=null)indices.push(prev,k);
   prev=k
  }
 }
 if(face.gathered){
  // Follow twisted paths around a small asymmetrical knot. Use the same
  // strand buffer for tied hair and for the looser loops near the outline.
  const center=new T.Vector3(cx+.018*unit,cy-unit*(crown+.43),face.zEye-unit*2.82);
  const knot=new T.SphereGeometry(1,48,32);
  const dye=new T.Color().setRGB(...pigment.map(c=>clamp((c*1.28+7)/255)),T.SRGBColorSpace);
  const core=new T.Mesh(knot,new T.MeshBasicMaterial({color:dye}));
  core.name='Hair knot';core.scale.set(.735*unit,.457*unit,.56*unit);core.position.copy(center);
  root.add(core);
  for(let i=0;i<970;i++){
   const twist=rnd()*6.28,theta=rnd()*6.28,highlight=rnd();
   const tone=highlight>.82?1.42+rnd()*.73:.35+rnd()*.75;
   const ring=1.01+rnd()**4*.154+(i>919?.117:0);
   for(let j=0;j<=segments;j++){
    const t=j/segments,alpha=theta+2.84*t,phi=twist+.55*Math.cos(alpha*1.8)+.64*t;
    const rad=ring+.023*Math.sin(t*8+phi*13);
    const k=positions.length/3;
    positions.push(center.x+.735*unit*rad*Math.cos(alpha),
     center.y+.457*unit*rad*Math.sin(alpha)*Math.cos(phi),
     center.z+.56*unit*rad*Math.sin(alpha)*Math.sin(phi));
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

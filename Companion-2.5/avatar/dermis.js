import * as T from './three.js';
import {clamp} from './rebuild.js';

// Statistics only. Avoid brows, lips, nose shadow, hair and portrait edges.
// A dark residual relative to the neighbourhood estimates contrast and
// frequency. The locations of individual body marks are not observable.
export function pigment(canvas,points,collar){
 const result={tone:collar.clone(),density:0,grain:.035};
 const w=canvas?.width,h=canvas?.height;
 if(!w||!h||!points?.[454])return result;
 const raw=canvas.getContext('2d').getImageData(0,0,w,h)?.data;
 if(!raw)return result;
 const span=points[454].x-points[234].x,rad=Math.round(span*.087),r=Math.max(1,Math.round(span*.014));
 if(rad<4)return result;
 const samples=[];
 const light=i=>(raw[i]+2*raw[i+1]+raw[i+2])*.25;
 for(const id of [151,50,280]){
  const p=points[id],cx=Math.round(p.x),cy=Math.round(p.y);
  for(let y=cy-rad;y<=cy+rad;y++)for(let x=cx-rad;x<=cx+rad;x++){
   if(x<r||x>=w-r||y<r||y>=h-r||(x-cx)**2+(y-cy)**2>rad*rad)continue;
   const i=(x+y*w)*4,l=light(i);
   if(l<23||l>244||raw[i+3]<240||raw[i+2]>raw[i]+5)continue;
   const local=.25*(light(i-r*4)+light(i+r*4)+light(i-w*r*4)+light(i+w*r*4));
   samples.push({i,l,d:(local-l)/Math.max(60,local)})
  }
 }
 if(samples.length<60)return result;
 samples.sort((a,b)=>a.l-b.l);
 const trimmed=samples.slice(Math.floor(.12*samples.length),Math.floor(.88*samples.length));
 const rgb=[0,1,2].map(c=>trimmed.reduce((s,p)=>s+raw[p.i+c],0)/(255*trimmed.length));
 const noise=trimmed.reduce((s,p)=>s+Math.abs(p.d),0)/trimmed.length;
 const dots=samples.filter(p=>p.d>Math.max(.066,noise*2.5)&&p.d<.27).length;
 result.tone.lerp(new T.Color().setRGB(...rgb,T.SRGBColorSpace),.78);
 result.density=clamp(dots/samples.length*6,0,.55);
 result.grain=clamp(noise*1.9,.014,.084);
 return result
}

export function complexionChart(g,base,first){
 const p=g.attributes.position;
 const colors=new T.BufferAttribute(new Float32Array(p.count*3),3);
 for(let i=0;i<320;i++){
  const c=base.attributes.color,k=first+i;
  colors.setXYZ(p.count-320+i,c.getX(k),c.getY(k),c.getZ(k))
 }
 if(!g.attributes.skinPoint)g.setAttribute('skinPoint',p.clone());
 g.setAttribute('joinTint',colors)
}
export const dermis=`
 uniform vec3 tone;
 uniform float density,grain;
 varying vec3 tissue,collar;
 varying vec4 nail;
 float seed(vec3 p){
  p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
 }
 float mottling(vec3 p){
  vec3 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  vec3 x=vec3(1,0,0),y=x.zxy,z=x.yzx;
  return mix(mix(mix(seed(a),seed(a+x),f.x),mix(seed(a+y),seed(a+y+x),f.x),f.y),
    mix(mix(seed(a+z),seed(a+x+z),f.x),mix(seed(a+y+z),seed(a+x+y+z),f.x),f.y),f.z)-.5;
 }
 vec3 pigment(){
  vec3 p=tissue;
  float px=clamp(length(fwidth(p))*.45,.18,3.);
  float variation=.13*mottling(p*.033)+.085*mottling(p*.146);
  float pores=grain*mottling(p*1.78)*(1.-smoothstep(.34,1.35,px));
  vec3 q=p/6.3,id=floor(q);
  vec3 center=.23+.54*vec3(seed(id+12.),seed(id+45.),seed(id+79.));
  float exposure=.26+.74*smoothstep(815.,1320.,p.y);
  float radius=.32+seed(id+21.)*.93;
  float spot=(1.-smoothstep(radius-.36-px,radius+.36+px,6.3*length(fract(q)-center)))*
    step(seed(id+6.),density*exposure*1.23)*(1.-smoothstep(.8,2.4,px));
  vec3 c=tone*(1.+variation*vec3(.69,1.,1.08)+pores-spot*vec3(.22,.35,.39));
  // Finger coordinates are transported by the same joints as the skin.
  // Tint the distal nail bed, free edge and folds, fading out at distance.
  if(nail.x>.5){
   float s=nail.w*100.,u=nail.y;
   float dorsal=smoothstep(.27,.72,nail.z),palm=1.-smoothstep(-.81,-.13,nail.z);
   float pad=pow(abs(u*1.42),3.)+pow(abs((s-8.2)*.145),2.6);
   float soft=max(.22,px*.30);
   float mask=dorsal*(1.-smoothstep(1.-soft,1.+soft,pad));
   float crescent=smoothstep(11.8,15.,s+.9*u*u),edge=1.-smoothstep(2.6,4.5,s-u*u);
   vec3 bed=mix(c*vec3(1.09,.94,.97),vec3(1.,.81,.77),.088+.19*crescent+.41*edge);
   bed+=vec3(.036,.025,.024)*exp(-7.*pow(abs(u-.19),2.));
   c=mix(c,bed,mask);
   c*=1.-.115*dorsal*exp(-7.*abs(pad-1.2));
   float crease=min(abs(s-20.+u*u),min(abs(s-42.+1.4*u),abs(s-45.-u*u)));
   c*=1.-(.058+.13*palm)*exp(-crease/(.52+.46*px))*(1.-smoothstep(.8,2.3,px));
  }
  return mix(c,collar,smoothstep(1400.,1446.,p.y));
 }
 vec3 joinLight(vec3 c,vec3 n){
  float d=dot(n,normalize(vec3(-.50,.67,.88)));
  vec3 top=collar*(.875+.166*d)+vec3(.025,.006,.004)*max(0.,.36-d);
  return mix(c,top,smoothstep(1400.,1446.,tissue.y));
 }
`;

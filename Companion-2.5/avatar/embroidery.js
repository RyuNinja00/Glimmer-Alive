import {dermis} from './dermis.js';
import {techniques} from './seam.js';
// Original thread artwork. The channels carry the satin stitch, its highlights
// and a low contrast tulle ground. Repeat in rest space so poses cannot swim.
import * as T from './three.js';
function embroidery(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=768;
 const c=canvas.getContext('2d');
 c.scale(6,6);c.fillStyle='black';c.fillRect(0,0,128,128);c.lineCap='round';
 function line(path,color,width){
  c.beginPath();path();c.strokeStyle=color;c.lineWidth=width;c.stroke()
 }
 function cord(path,d){
  line(path,'#430000',d+1.1);line(path,'#cb3900',d);
  c.save();c.translate(-.24,-.24);line(path,'#ffca00',d*.32);c.restore()
 }
 for(let i=-128;i<257;i+=4){
  for(let s of [-1,1])line(()=>{c.moveTo(i,0);c.lineTo(i+s*128,128)},'#170078',.45)
 }
 function leaf(x,y,a,size){
  c.save();c.translate(x,y);c.rotate(a);c.scale(size,size);
  const edge=()=>{c.moveTo(0,0);c.bezierCurveTo(-7,-7,-5,-14,0,-20);c.bezierCurveTo(3,-13,8,-10,0,0)};
  edge();c.fillStyle='#870300';c.fill();
  for(let i=1;i<20;i+=1.18){
   const w=4.8*Math.sin(i*Math.PI/20);
   line(()=>{c.moveTo(-w,-i-1);c.lineTo(0,-i+1);c.lineTo(w,-i-2)},'#ee6900',.71)
  }
  cord(edge,.92);line(()=>{c.moveTo(0,0);c.lineTo(0,-15)},'#360000',.8);c.restore()
 }
 function flower(x,y,a,size,n){
  c.save();c.translate(x,y);c.rotate(a);c.scale(size,size);
  for(let j=0;j<n;j++){
   c.rotate(Math.PI*2/n);
   const petal=()=>{c.moveTo(0,-3);c.bezierCurveTo(-4,-4,-11,-14,-5,-19);
    c.bezierCurveTo(-1,-22,1,-17,4,-20);c.bezierCurveTo(11,-17,6,-8,0,-3)};
   c.beginPath();petal();c.fillStyle='#490000';c.fill();
   for(let k=-4;k<=4;k++)line(()=>{
    c.moveTo(k*.44,-6);c.quadraticCurveTo(k*1.7,-13,k*1.16,-17+1.4*Math.cos(k))
   },k%2?'#cd3c00':'#922500',.68);
   cord(petal,1.55);
   cord(()=>{c.moveTo(-3,-10);c.quadraticCurveTo(0,-7,3,-12)},.78)
  }
  for(const r of [4.6,2.1])cord(()=>c.arc(0,0,r,0,Math.PI*2),1.3);
  c.restore()
 }
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
  c.save();c.translate(i*128,j*128);
  for(let k=0;k<2;k++){
   c.save();c.translate(25+64*k,25+64*k);c.rotate(k*Math.PI);
   cord(()=>{c.moveTo(7,13);c.bezierCurveTo(42,42,0,52,9,79);c.bezierCurveTo(19,105,56,78,36,68);c.bezierCurveTo(26,64,24,76,32,76)},1.42);
   cord(()=>{c.moveTo(13,9);c.bezierCurveTo(38,29,58,0,71,13);c.bezierCurveTo(86,33,53,44,58,26)},1.48);
   leaf(18,34,1.20,1.18);leaf(14,48,-.89,1.13);leaf(12,56,1.7,.88);
   leaf(31,16,.04,1.09);leaf(40,15,2.51,.89);leaf(53,13,.54,.81);
   flower(0,0,.3+k,1.1-k*.18,7-k);flower(46,54,.2,.61,5);
   c.restore()
  }
  c.restore()
 }
 const t=new T.CanvasTexture(canvas);
 t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=6;
 return t
}

const vert=`
 #include <common>
 #include <skinning_pars_vertex>
 attribute vec4 cut;
 attribute vec2 weave;
 attribute float ease;
 attribute vec3 skinPoint,joinTint;
 varying vec3 tissue,collar;
 varying vec2 folds;
 uniform bool outer;
 uniform sampler2D foldMap;
 varying vec4 pattern;
 varying vec3 norm;
 void main(){
  pattern=cut;tissue=skinPoint*1000.;collar=joinTint;
  vec4 cloth=texture2D(foldMap,weave);
  folds=vec2(cloth.r*6.375,cloth.a-.502);
  if(outer)pattern.xy+=(cloth.gb-.502)*17.*ease;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  if(outer)transformed+=normal*(.00085+folds.x*.001)*ease;
  #include <skinning_vertex>
  norm=normalMatrix*objectNormal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);
 }`;

const frag=`
 uniform int bodice,neckline,sleeves,lower,textile,stockings;
 uniform sampler2D lace;
 uniform vec3 dye;
 uniform bool outer;
 varying vec2 folds;
 ${dermis}
 uniform float strap,opening,plunge,waist,band,back,flower;
 varying vec4 pattern;
 varying vec3 norm;
 float aa;
 float inside(float d){return 1.-smoothstep(-aa,aa,d);}
 float stroke(float d,float w){return inside(abs(d)-w);}
 float repeatLine(float x,float period,float width){
  float d=abs(fract(x/period+.5)-.5)*period;
  return mix(stroke(d,width),min(1.,2.*width/period),smoothstep(.28,.8,aa/period));
 }
 vec3 ribbon(float d,float w){
  float x=d/w;
  return dye*(.48+.60*exp(-5.*x*x)+.95*exp(-90.*pow(abs(x-.52),2.))+.55*stroke(abs(d)-w+1.,.4));
 }
 void main(){
  float a=pattern.x,y=pattern.y,x=abs(pattern.z),zone=pattern.w;
  aa=clamp(.54*max(fwidth(y),fwidth(a)),.46,4.);
  vec3 n=normalize(norm);
  if(!gl_FrontFacing)n=-n;
  vec2 st=vec2(a,y);
  float legArc=max(0.,zone-2.)*320.;
  if(zone>1.5&&y< -143.)st.x=legArc*.74;
  vec3 motif=texture2D(lace,st/flower).rgb;
  vec3 small=texture2D(lace,st.yx/flower*1.91+vec2(.34,.18)).rgb;
  float thread=motif.r*.81+motif.g*2.46+small.r*.47;
  float floss=fract(sin(dot(floor(st*1.75),vec2(87.173,31.471)))*25792.2);
  thread*=.79+.41*floss;
  float glint=smoothstep(.5,.94,motif.r)*(.50+motif.g);
  vec3 lining=dye*.092+vec3(.008,.003,.004);
  vec3 silk=lining+dye*(thread*1.30+motif.b*.75+small.b*.17);
  if(textile==1)silk=dye*(.54+.12*cos(1.41*a)+.09*cos(2.82*a));
  if(textile==2)silk=dye*(.73+.23*cos(a*.058+y*.013)+.09*sin(.052*y+n.x*6.));
  if(textile==3)silk=dye*(.68+.07*floss);
  if(textile!=0)glint=textile==2?.91:.04;
  vec3 skin=pigment(),c=skin;
  float cover=0.;
  float sheen=.05;
  if(zone<.5||y< -84.&&y> -99.&&x<200.){
   float b=471.239-a;
   // Two cut cups, a curved cradle and a narrow bridge above the eyelets.
   float arc=clamp((a-100.)/100.,-1.,1.);
   float under=285.+73.*(1.-sqrt(max(0.,1.-arc*arc)));
   float upper=341.+plunge+24.*smoothstep(0.,146.,a)-44.*smoothstep(146.,208.,a);
   upper+=3.2*cos(.34*a)+1.0*cos(1.02*a);
   float edge=mix(upper,337.,smoothstep(165.,223.,a));
   float yoke=mix(274.,270.+7.*cos(.017*b),smoothstep(146.,298.,a));
   float centre=opening*(.72+.56*clamp((y-waist)/(275.-waist),0.,1.));
   float backV=waist-back+back*min(b/108.,1.);
   float side=smoothstep(158.,282.,a);
   float base=waist+1.8*cos(.031*a);
   float leg=-140.+143.*smoothstep(1.,180.,min(a,b))+2.4*cos(a*.25);
   float torso=min(min(a-centre,282.-y),min(242.-a,y-base));
   float cup=min(edge-y,y-yoke);
   float lower=min(mix(base,backV,smoothstep(0.,1.,side))-y,y-leg);
   float coverage=max(max(cup,torso),lower);
   float trim=max(stroke(y-edge+4.,3.7)*step(0.,cup),stroke(y-leg-3.,2.8)*step(0.,lower));
   vec3 cloth=silk*(1.+trim*.58);
   float picot=length(vec2(fract(a/18.+.5)*18.-9.,y-edge+6.));
   cloth+=dye*.92*stroke(picot-6.,1.4);
   cloth*=.78+.29*smoothstep(-.7,.7,n.x)+.14*glint;
   float netting=inside(y-waist)*inside(leg-y);
   cloth+=vec3(.057,.023,.017)*(.51+netting)*(1.-motif.r)*(.28+motif.b);

   float scallop=stroke(y-edge+3.,1.5)+stroke(y-leg-4.,1.6);
   cloth+=dye*1.32*scallop;
   float dart=stroke(a-99.-.22*(y-309.),1.65);
   if(y>=under&&a<187.)cloth=mix(cloth,dye*.43,dart*.71);
   if(y<waist&&a<204.)cloth+=dye*.16;
   if(a>192.&&y>251.)cloth=mix(cloth,dye*(.48+.08*motif.b),smoothstep(192.,240.,a));
   // Soft contact shading around bindings and the top of each cup.
   c*=1.-.15*exp(-abs(coverage)*.33);
   float s=x-strap;
   float fold=exp(-abs(y-443.+.34*x)*.12)*smoothstep(100.,154.,x);
   c*=1.-.18*fold;
   if(y>315.){
    c=mix(c,ribbon(s,5.7),stroke(s,5.7));
    if(a>236.){
     float buckle=max(abs(s)-6.,abs(y-395.)-6.);
     c=mix(c,vec3(.49,.47,.39)+.33*cos(y),stroke(buckle,1.15));
    }
   }
   float wear=inside(-coverage);
   cover=max(wear,step(315.,y)*stroke(s,5.7));
   if(y>260.&&a<195.)cloth*=.78+.26*smoothstep(0.,18.,abs(y-under));
   c=mix(c,cloth,wear);
   sheen+=(.37+glint)*wear;
   if(y>260.){
    c=mix(c,ribbon(y-yoke-3.,3.4),stroke(y-yoke-3.,3.4));
    if(a<195.)c=mix(c,ribbon(y-under,4.),stroke(y-under,4.));
    if(a>222.)c=mix(c,ribbon(y-edge+3.,3.),stroke(y-edge+3.,3.));
    if(b<22.&&cup>0.){
     c=dye*(.44+.55*stroke(b-18.,1.5)+.14*cos(b*.6));
     c+=vec3(.13)*stroke(b-5.,1.65)*repeatLine(y,14.,2.);
    }
   }
   if(y>=base&&y<277.&&a<120.){
    float t=(y-waist)/(274.-waist),row=t*5.;
    float crossD=(abs(fract(row)-.5)*2.-a/centre)*10.;
    c=mix(c,ribbon(crossD,2.54),stroke(crossD,2.54)*inside(a-centre));
    c=mix(c,ribbon(a-centre,4.),stroke(a-centre,4.));
    c+=vec3(.15,.11,.08)*stroke(a-centre,1.65)*repeatLine(row,1.,.085)*.28;
   }
   if(b<111.)c=mix(c,ribbon(y-backV,3.),stroke(y-backV,3.));
   c=mix(c,ribbon(y-base,5.4),stroke(y-base,5.4));
   if(b<6.&&abs(y-base)<6.)c=vec3(.12,.13,.13)+.28*stroke(b-4.,1.6);
   if(y>base&&y<274.)c=mix(c,ribbon(a-175.,2.5),stroke(a-175.,2.5));
   if(y<base&&y>leg)c*=1.-.32*stroke(min(a,b),1.45);
   c*=1.-.26*exp(-abs(y-base+6.)*.23);
   c*=1.-.22*exp(-abs(y-282.)*.105)*step(a,180.);
   c*=1.-.15*smoothstep(192.,235.,a)*(1.-smoothstep(235.,269.,a));
  }else if(zone>1.5){
   a=legArc;
   float cuff=y+band+3.*cos(a*.33);
   float line1=repeatLine(a+(y+band)*.87,15.708,.65);
   float line2=repeatLine(a-(y+band)*.87,15.708,.65);
   float net=max(line1,line2);
   vec3 hosiery=mix(skin*.69+dye*.23,dye*.29,net);
   hosiery=mix(hosiery,dye*.31,1.-smoothstep(29.,102.,pattern.y+875.));
   c=mix(c,hosiery,inside(cuff));cover=inside(cuff);
   float edging=inside(cuff)*inside(-cuff-48.);
   c=mix(c,silk*1.24,edging);
   c=mix(c,ribbon(cuff+45.,2.7),stroke(cuff+45.,2.7));
   float suspender=min(a,251.327-a);
   if(cuff>0.){
    c=mix(c,ribbon(suspender,6.2),stroke(suspender,6.2));
    c=mix(c,vec3(.46,.45,.43)+.31*sin(cuff),stroke(max(abs(suspender)-6.,abs(cuff-16.)-4.2),1.2));
   }
   float clip=length(vec2(suspender,(cuff-4.)*.62));
   c=mix(c,vec3(.52,.5,.44),stroke(clip-4.,1.3));
   // Continue the lined brief where the thigh emerges from the pelvis.
   float seam=-140.+143.*smoothstep(1.,180.,min(pattern.x,471.239-pattern.x));
   c=mix(c,silk,inside(seam-y));cover=max(cover,inside(seam-y));
  }
  if(y> -104.&&y< -19.&&x<195.){
   float d=abs(x-91.)-6.;
   float attachment=-86.+30.*smoothstep(0.,78.,abs(x));
   c=mix(c,ribbon(x-91.,6.),inside(d)*inside(y-attachment));
  }
  bool arm=zone>.5&&zone<1.5&&(y> -76.||x>198.);
  bool thigh=zone>=1.5;
  if(thigh&&y< -99.&&stockings!=0){
   c=skin;cover=stockings==1?inside(y+band):0.;
   if(stockings==1)c=mix(c,dye*(.34+.11*n.z),inside(y+band));
   float bottom=-140.+143.*smoothstep(1.,180.,min(pattern.x,471.239-pattern.x));
   c=mix(c,silk,inside(bottom-y));cover=max(cover,inside(bottom-y));
  }
  if(stockings!=0&&y> -105.&&y< -19.&&x<195.){
   float edge=-140.+143.*smoothstep(1.,180.,min(pattern.x,471.239-pattern.x));
   c=mix(skin,silk,inside(edge-y));
  }
  if(bodice!=0&&y>0.&&!thigh){
   // Independent front/back edges, optional crossed binding and sleeves.
   float front=1.-smoothstep(155.,258.,a);
   float top=380.+.65*(plunge-40.)+17.*sin(.018*a);
   if(neckline==1)top=460.+55.*smoothstep(0.,104.,x);
   if(neckline==2)top=mix(514.,396.+1.29*x,front);
   if(neckline==3)top=535.;
   if(neckline==4)top=448.+.59*pattern.z;
   float edge=top-y;
   if(neckline==0)edge=max(edge,6.-abs(x-strap));
   float hem=waist+57.;
   float boundary=bodice==1?edge:max(min(edge,y-hem),waist-27.-y);
   if(arm){
    float end=sleeves==1?375.:(sleeves==2?285.:12.);
    boundary=sleeves==0?-12.:y-end;
    if(neckline==4&&pattern.z>0.)boundary=y-369.;
   }
   float binding=stroke(boundary-4.,3.8);
   vec3 base=silk*(.83+.12*n.z+.12*n.x);
   if(neckline==2&&!arm){
    float seam=y-396.+1.29*pattern.z;
    base=mix(base,ribbon(seam,7.),stroke(seam,7.)*front*step(waist,seam+y));
   }
   if(bodice==1&&!arm)base=mix(base,ribbon(y-waist,8.),stroke(y-waist,8.));
   c=mix(skin,mix(base,ribbon(boundary-4.,4.),binding),inside(-boundary));
   sheen=(.34+glint)*inside(-boundary);cover=inside(-boundary);
  }
  if(!arm&&lower!=0&&y<waist-26.){
   float hem=y+(lower==1?217.:770.);
   vec3 base=silk*(.71+.17*n.z);
   if(y< -105.)base*=.87+.19*smoothstep(6.,28.,legArc);
   cover=inside(-hem);
   c=mix(skin,mix(base,ribbon(hem-6.,6.),stroke(hem-6.,6.)),inside(-hem));
  }
  vec3 light=normalize(vec3(-.52,.71,.84));
  float spec=pow(max(0.,dot(n,normalize(light+vec3(0.,0.,1.)))),23.);
  float rim=pow(1.-abs(n.z),3.);
  if(zone<.5){
   float bust=exp(-pow(abs((a-96.)/78.),2.)-pow(abs((y-345.)/57.),2.));
   float bridge=exp(-a*.06-abs(y-381.)*.047);
   c*=1.+.22*bust-.41*bridge;
  }
  float diffuse=dot(n,light);
  c*=.66+.42*diffuse+.12*n.z;
  c*=.97+.035*floss;
  if(zone<.5&&y>460.)c*=1.-.21*smoothstep(462.,553.,y);
  if(zone<.5&&y<20.)c*=1.-.13*smoothstep(0.,85.,-y);
  c+=vec3(.021,.009,.006)*rim;
  c*=1.-.09*exp(-abs(y-460.)*.073)*step(zone,.5);
  c*=1.-.17*exp(-abs(y-416.+x*.20)*.18)*step(y,435.)*step(0.,.5-zone)*step(a,194.)*smoothstep(0.,45.,x);
  c+=vec3(.029,.014,.008)*exp(-abs(y-424.+x*.2)*.13)*step(0.,.5-zone)*step(a,194.);
  if(zone>.5&&zone<1.5)c*=.92+.08*smoothstep(0.,125.,y);
  c+=vec3(.48,.85,.94)*(spec*.064+rim*.129)*sheen;
  if(outer){
   if(cover<.52)discard;
   vec2 slope=vec2(dFdx(folds.x),dFdy(folds.x))/max(.6,length(fwidth(tissue))*.55);
   c*=clamp(1.+dot(slope,vec2(.47,-.65))+.12*folds.y,.73,1.24);
  }
  gl_FragColor=vec4(max(mix(joinLight(c,n),c,cover),vec3(.001)),1.);
  #include <colorspace_fragment>
 }`;
export function textile(p,tone,plan){
 const map=embroidery();
 const uniforms={lace:{value:map},tone:{value:tone.tone},grain:{value:tone.grain},density:{value:tone.density},dye:{value:new T.Color(p.color)}};
 for(const [k,items] of Object.entries(techniques))uniforms[k]={value:items.indexOf(plan[k])};
 for(const k of ['strap','opening','plunge','waist','band','back','flower'])uniforms[k]={value:p[k]};
 const m=new T.ShaderMaterial({uniforms,vertexShader:vert,fragmentShader:frag,side:T.DoubleSide});
 m.addEventListener('dispose',()=>{map.dispose();map.image.width=map.image.height=1});
 return m
}

export function activewear(tone){
 return new T.ShaderMaterial({uniforms:{tone:{value:tone.tone},grain:{value:tone.grain},density:{value:tone.density}},side:T.DoubleSide,vertexShader:vert,fragmentShader:`
 varying vec4 pattern;
 varying vec3 norm;
 uniform bool outer;
 varying vec2 folds;
 ${dermis}
 void main(){
  float h=pattern.y;
  bool arm=pattern.w>.5&&pattern.w<1.5&&(h> -76.||abs(pattern.z)>198.);
  vec3 skin=pigment(),c=skin;
  float cover=0.;
  cover=arm?step(342.,h):step(h,524.);
  if(arm?h>342.:h>45.&&h<524.)c=vec3(.018,.064,.078);
  if(!arm&&h<=45.)c=vec3(.025,.029,.063);
  vec3 n=normalize(norm);
  c*=.73+.41*dot(n,normalize(vec3(-.5,.8,.84)))+.12*n.z;
  if(outer){
   if(cover<.52)discard;
   vec2 slope=vec2(dFdx(folds.x),dFdy(folds.x))/max(.6,length(fwidth(tissue))*.55);
   c*=clamp(1.+dot(slope,vec2(.47,-.65))+.12*folds.y,.73,1.24);
  }
  gl_FragColor=vec4(max(mix(joinLight(c,n),c,cover),vec3(.001)),1.);
  #include <colorspace_fragment>
 }`})
}

// No account, network, device or user photos.
import {strict as assert} from 'node:assert';
import {sheet} from '../Companion-2.5/avatar/cloth.js';
import {shape,baseline,silhouette} from '../Companion-2.5/avatar/bust.js';
import {spread} from '../Companion-2.5/avatar/foundation.js';
import {pigment} from '../Companion-2.5/avatar/dermis.js';
import {Color} from '../Companion-2.5/avatar/three.js';

function trial(hz,stretch){
 const s=sheet(8,8,{stretch,bend:stretch*60,follow:35,thickness:.0025});
 for(let i=0;i<64;i++){
  s.goal[3*i]=i%8*.016;s.goal[3*i+1]=-(i>>3)*.016;
  s.mass[i]=+(i>=8);s.normal[3*i+2]=1;
  s.gap[i]=.001;s.slide[i]=.032;s.lift[i]=.036
 }
 let peak=0,contact=0;
 for(let k=0;k<=2*hz;k++){
  const t=k/hz;
  for(let i=0;i<64;i++)s.goal[i*3+2]=t<1?.02*Math.sin(Math.PI*t*4)**2:0;
  s.step(t,'walk');
  assert(s.x.every(Number.isFinite));
  assert(s.x.slice(0,24).every((v,k)=>Math.abs(v-s.goal[k])<1e-12));
  for(let i=0;i<64;i++)assert(s.x[3*i+2]>=s.goal[3*i+2]-.00100001);
  peak=Math.max(peak,s.stats.travel);contact+=s.stats.contacts
 }
 assert(peak>.002&&peak<.05&&contact>0);
 const sag=s.goal[190]-s.x[190];
 assert(sag>0);
 for(const [t,key,held] of [[2.01,'sit',false],[3,'sit',false],[3.01,'sit',true],[0,'walk',false],[NaN,'walk',false]]){
  s.step(t,key,held);assert.deepEqual(s.x,s.goal)
 }
 return {sag,peak}
}
const firm=trial(60,.000006),soft=trial(60,.00011);
assert(soft.sag>firm.sag);
console.log('Suspended panel, m',{firm,soft});
for(const hz of [15,30,120])assert(Math.abs(trial(hz,.00011).sag-soft.sag)<.004);
assert.deepEqual(shape({size:100,motion:true}),baseline);
for(const k of ['width','drop','spacing','fullness']){
 for(const v of [101,-101,NaN,1.3,'22',null])assert.throws(()=>shape({...baseline,[k]:v}))
}
const front={s:{y:0},hip:{y:400},L:1000,core:y=>[0,y<150?224:200]};
const profile=(amount,center=94)=>({...front,depth:y=>[0,161+amount*Math.exp(-(((y-center)/32)**2))]});
assert.deepEqual(silhouette({a:front}),{width:0});
assert.deepEqual(silhouette({a:front,b:profile(0)}),{width:0});
const sample=(amount,center)=>silhouette({a:front,b:profile(amount,center)});
assert(sample(22).size<sample(64).size);
assert(sample(40,121).drop>sample(40,86).drop);
assert(!('spacing' in sample(39)));
const points={234:{x:10},454:{x:160},151:{x:90,y:44},50:{x:52,y:99},280:{x:125,y:99}};
const data=Uint8ClampedArray.from({length:180*150*4},(_,i)=>[197,139,107,255][i%4]);
const photo={width:180,height:150,getContext:()=>({getImageData:()=>({data})})};
const collar=new Color(.42,.26,.14);
const clear=pigment(photo,points,collar);
for(let i=0;i<data.length;i+=76)data.fill(120,i,i+3);
const freckles=pigment(photo,points,collar);
assert(freckles.density>clear.density&&freckles.grain>=clear.grain);
assert.deepEqual(pigment(null,null,collar).tone,collar);
console.log('PASS anchor, contact, gravity, stiffness, rates, reset, silhouette limits and complexion');

// Conservative central differences over the front field at the corners
// of the morphology range including additional travel in both directions.
let minimum=1;
for(let i=1;i<140;i+=2)for(let j=1141;j<1390;j+=2){
 const x=i*.001,y=j*.001,f=(u,v)=>spread(u-.01,v,.195),p=f(x,y);
 if(!p)continue;
 const wx=1000*(f(x+.0005,y)-f(x-.0005,y)),wy=1000*(f(x,y+.0005)-f(x,y-.0005));
 for(const size of [-.5,0,.45])for(const sign of [-1,1]){
  const g=.105*size+.034*sign,h=.174*size;
  const dx=.009*size+x*g-Math.sign(wx)*.012;
  const dy=-.027*size+h*(y-1.237)-Math.sign(wy)*.025;
  const a=1+g*p,b=1+h*p;
  minimum=Math.min(minimum,a*b+dx*wx*b+dy*wy*a)
 }
}
console.log('Minimum lateral / vertical determinant',minimum);
assert(minimum>.12)

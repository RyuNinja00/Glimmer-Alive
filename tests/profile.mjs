// Synthetic studio captures only. Exercise the public reconstruction paths,
// including replacing the entire set and rejecting incompatible profiles.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {estimate} from '../Companion-2.5/avatar/fit.js';
import {profileRows,reconstruct} from '../Companion-2.5/avatar/rebuild.js';
import {living} from '../Companion-2.5/avatar/living.js';
import {surface,glb} from '../Companion-2.5/avatar/scan.js';
import {GLTFLoader} from '../Companion-2.5/avatar/loader.js';

const rows=JSON.parse(readFileSync(new URL('../Companion-2.5/avatar/selene-studio.json',import.meta.url)));
const images={portrait:{width:424,height:518}};
for(const r of rows){
 const m=r.body?.mask||r.profile;
 if(!m)continue;
 images[r.slot]={width:m.w,height:m.h};
 m.bits=new Uint8Array(m.w*m.h);
 let i=0;
 for(const [k,n] of m.runs.entries()){
  if(k%2)m.bits.fill(1,i,i+n);
  i+=n
 }
}
const profile=rows.find(r=>r.slot==='profile').profile;
const capture=r=>reconstruct(r,estimate(r).reports);
const variants=(m,portrait=true)=>{
 const input=rows.filter(r=>r.slot!=='profile'&&(portrait||r.slot!=='portrait'));
 if(m)input.push({slot:'profile',profile:m});
 return capture(input)
};
const pictures=m=>({...images,profile:m?{width:m.w,height:m.h}:undefined});
globalThis.document={createElement(){return {getContext(){return {
 drawImage(){},getImageData(x,y,w,h){
  const data=new Uint8ClampedArray(w*h*4);
  data.fill(161);data.fill(39,0,w*115*4);
  return {data}
 }
}}}}};
function transform({sx=1,sy=1,pad=0,flip=false,loose=false}={}){
 const w=Math.round(profile.w*sx)+2*pad,h=Math.round(profile.h*sy)+2*pad;
 const bits=new Uint8Array(w*h);
 for(let i=pad;i<h-pad;i++)for(let j=pad;j<w-pad;j++){
  const x=Math.floor((j-pad)/sx),y=Math.floor((i-pad)/sy);
  if(loose&&(y<36||y<126&&x>343+y*.32))continue;
  bits[i*w+(flip?w-j-1:j)]=profile.bits[y*profile.w+x]
 }
 return {w,h,bits}
}
function extent(p,lower=1.468,upper=1.74){
 let min=Infinity,max=-Infinity;
 for(let i=0;i<p.count;i++)if(p.getY(i)>lower&&p.getY(i)<upper){
  min=Math.min(min,p.getZ(i));max=Math.max(max,p.getZ(i))
 }
 return max-min
}
function depthCheck(p){
 assert(p.array.every(Number.isFinite));
 const length=extent(p);
 assert(length>.164&&length<.233,'head depth '+length);
 assert(extent(p,0,.055)>.18,'side mask lost the forefoot');
 return length
}
function animated(m,usable,change=()=>{}){
 const s=variants(m),pics=pictures(m);
 if(!m)delete pics.profile;
 change(s);
 const view=living(s,pics);
 try{
  const {position,lateral}=view.body.geometry.attributes;
  assert.equal(lateral.array.some((v,k)=>k%3===2&&v>.2),usable);
  assert(lateral.array.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
  assert.equal(!!view.scene.getObjectByName('Hair knot'),!!profileRows(m)?.gathered);
  const length=depthCheck(position);
  for(const yaw of [-Math.PI/2,Math.PI/2]){
   const c=view.frame(.46,false,true,yaw);
   assert(Math.abs((c.right-c.left)/(c.top-c.bottom)-.46)<1e-6);
   assert(c.right-c.left>length)
  }
  return {length,data:position.array.slice(0,320*3*210)}
 }finally{view.dispose()}
}
const base=animated(profile,true);
assert(base.length>.196&&base.length<.214);
for(const options of [{pad:180},{sx:.78,sy:.78,pad:27},{sx:1.29,sy:1.29}]){
 const test=animated(transform(options),true);
 assert(Math.abs(base.length-test.length)<.003,'crop or pixel density changed depth')
}
assert(!profileRows(transform({loose:true})).gathered);
animated(transform({loose:true}),true);
const wider=animated(transform({sx:1.16}),true);
assert(Math.abs(base.length-wider.length)>.001,'a different outline should change the fit');
const missing=animated(null,false);
for(const m of [transform({sx:1.78}),transform({sx:.48}),transform({flip:true}),{...profile,bits:new Uint8Array(profile.bits.length)}]){
 assert.equal(profileRows(m),undefined);
 assert.deepEqual(animated(m,false).data,missing.data)
}
for(const scale of [.80,1.34]){
 const test=animated(profile,true,s=>{
  const mid=(s.front[468].x+s.front[473].x)/2;
  s.front=s.front.map(p=>({...p,x:mid+(p.x-mid)*scale}))
 });
 assert.notDeepEqual(test.data,base.data)
}
const noise=transform();
noise.bits.fill(1,245*noise.w+10,245*noise.w+100);
assert(Math.abs(animated(noise,true).length-base.length)<.002);
const final=animated(profile,true);
assert.deepEqual(final.data,base.data,'the previous photo set affected a fresh fit');
const still=surface(variants(profile),images),g=still.geometry;
assert.deepEqual(g.attributes.position.array.slice(0,base.data.length),base.data);
assert(!g.attributes.capture&&!g.attributes.lateral&&!g.morphAttributes.position);
const parsed=await new GLTFLoader().parseAsync(glb(g).buffer,'');
const saved=parsed.scene.children[0].geometry;
assert.equal(saved.attributes.position.count,g.attributes.position.count);
assert.deepEqual(saved.attributes.position.array,g.attributes.position.array);
assert(saved.attributes.normal.array.every(Number.isFinite));
saved.dispose();g.dispose();
const raw=surface(variants(null,false),{front:images.front,side:images.side,back:images.back});
assert(extent(raw.geometry.attributes.position)<.245);
raw.geometry.dispose();
console.log('PASS profile refits, photo margins, resolution, hair, nose noise, wide and narrow masks, orientation, missing views, two-view bounds, static GLB and both cameras');

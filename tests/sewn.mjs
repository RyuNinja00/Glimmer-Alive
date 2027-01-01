import assert from 'node:assert/strict';
import {live,state,teal} from './studio-rig.mjs';
import {cutting,fabrics,flexibility,pattern,hinges} from '../Companion-2.5/avatar/garment.js';
const {scene,foundation}=live;
for(const bad of [{grain:91},{grain:-92},{ease:NaN},{ease:15},{ease:'7'},{material:'__proto__'},{layers:3}])
 assert.throws(()=>cutting(bad));
for(const m of Object.values(fabrics)){
 assert.equal(flexibility(m,0,1,0),m.warp);
 assert.equal(flexibility(m,1,0,0),m.weft);
 assert.equal(flexibility(m,1,0,90),m.warp);
 assert(flexibility(m,1,1,0)>m.warp);
 assert(flexibility(m,0,1,0,true)>flexibility(m,0,1,0))
}
live.wear(teal);assert.throws(()=>live.wear(null,false,{ease:40}));
assert(scene.getObjectByName('Lace ensemble'));
const look={expression:'neutral'};
function pose(key,held=false,dt=1/30){
 state.time+=dt;
 live.pose(state,look,key,held,0,true)
}
function sewn(part){
 const g=part.children.map(m=>m.geometry),n=27;
 for(let k=0;k<g.length;k+=2){
  const a=g[k].attributes.position,b=g[k+1].attributes.position;
  assert(a.array.every(Number.isFinite)&&b.array.every(Number.isFinite));
  for(let j=0;j<a.count;j+=n)for(let d=0;d<3;d++){
   assert.equal(a.array[j*3+d],b.array[(j+n-1)*3+d]);
   assert.equal(b.array[j*3+d],a.array[(j+n-1)*3+d])
  }
 }
}
// Opposing cut edges remain the same length in fabric space after
// adding ease and rotating grain, including the cropped hem.
function stitches(part){
 const pieces=part.children.map(p=>p.geometry.attributes.uv);
 const n=27;
 function length(uv,i){return Math.hypot(uv.getX(i+n)-uv.getX(i),uv.getY(i+n)-uv.getY(i))}
 for(let k=0;k<pieces.length;k+=2)for(const edge of [0,n-1]){
  for(let i=0;i<pieces[k].count-n;i+=n){
   const a=length(pieces[k],i+edge),b=length(pieces[k+1],i+n-1-edge);
   assert(Math.abs(a-b)<4e-7&&a>.0001,'Side seam stitch mismatch in the flat cut')
  }
 }
}
// A coherent affine motion in the plane of the cloth cannot do
// bending work. A local out-of-plane fold must do positive work.
{
 const points=new Float64Array(3*52*21),mass=new Float64Array(52*21).fill(1);
 for(let i=0;i<mass.length;i++){
  const t=i%52*Math.PI/26,j=i/52|0;
  points.set([.14*Math.cos(t),1.15-j*.01,.14*Math.sin(t)],3*i)
 }
 const cuts=pattern(points,4);
 const flat=new Float64Array(points.length);
 // Reflect one rectangle onto the other. Both affine maps have
 // coincident seam lines, with no cross-seam hinges in this operator.
 for(let i=0;i<mass.length;i++){
  const u=i%52,v=i/52|0,x=Math.min(u,52-u)*.021,y=v*.01;
  flat.set([1.01*x-.2*y,.1*x+.8*y,.4*x+.9*y],3*i)
 }
 const affine=flat.slice(),hinge=hinges([cuts],fabrics.linen,45,mass);
 for(let i=0;i<4;i++)hinge.project(affine,90**2,i);
 assert(Math.max(...affine.map((x,i)=>Math.abs(x-flat[i])))<1e-12);
 const p=3*(52*10+9)+2;
 affine[p]+=.02;
 for(let i=0;i<4;i++)hinge.project(affine,90**2,i);
 assert(Math.abs(affine[p]-flat[p])<.01)
}
let trials=0;
for(const [material,ease,grain,layers] of [['linen',4,0,1],['linen',14,0,1],['silk',8,45,2],['knit',14,90,2]]){
 live.wear(null,false,{material,grain,ease,layers});
 assert(!scene.getObjectByName('Lace ensemble'));
 const part=scene.getObjectByName('Sewn top');
 assert.equal(part.children.length,2*layers);
 pose('stand',true);sewn(part);stitches(part);
 const uv=part.children[0].geometry.attributes.uv;
 for(const {geometry:g} of part.children){
  const {uv:u}=g.attributes;
  for(let i=0;i<g.index.count;i+=3){
   const [a,b,c]=g.index.array.subarray(i,i+3);
   assert((u.getX(b)-u.getX(a))*(u.getY(c)-u.getY(a))-
    (u.getX(c)-u.getX(a))*(u.getY(b)-u.getY(a))>0,'A wide pattern flipped over during flattening')
  }
 }
 let travel=0,peak=0,contacts=0,slip=0,residual=0,stretch=0;
 for(const [key,n] of [['stand',14],['walk',27],['sit',31],['reach',30],['lean',25]]){
  for(let i=0;i<n;i++){
   pose(key);
   const stats=part.userData.cloth;
   assert(stats.travel<.18,'An incorrect UV component created metre-scale links between adjacent particles');
   assert(stats.hinges>2800*layers-950);
   assert(stats.free&&stats.seams===2*layers);sewn(part);
   assert.equal(stats.particles,52*(21+15*(layers-1)));
   contacts+=stats.inner;slip+=stats.between;
   travel=Math.max(travel,stats.travel);stretch=Math.max(stretch,stats.strain);
   for(const r of foundation.userData.contact){
    peak=Math.max(peak,r.penetrationMM);
    residual=Math.max(residual,r.residualMM)
   }
   trials++
  }
 }
 console.log({material,ease,layers,travel,peak,residual,stretch,contacts,slip});
 assert(travel>.004&&travel<.18);
 assert(contacts>0&& (layers===1?slip===0:slip>0));
 assert(peak<1&&residual<.01);
 const save=uv.array.slice();
 for(const size of [50,145,135]){
  live.setStudioShape({size,motion:true});stitches(part)
 }
 assert.notDeepEqual(uv.array,save);sewn(part);
 live.setStudioShape({size:100,motion:true});
 let disposed=0;
 for(const {geometry} of part.children)geometry.addEventListener('dispose',()=>disposed++);
 live.wear(null);assert.equal(disposed,layers*2);
 assert.equal(scene.getObjectByName('Sewn top'),undefined)
}
live.dispose();
console.log('PASS independent charts, side seams, grain, resizing and layers',trials);

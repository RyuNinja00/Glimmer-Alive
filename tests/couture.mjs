// CPU geometry checks against the bundled figure. Canvas artwork runs in Chromium.
// Shader compilation and real pixel sampling are covered by photofit.cjs.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {estimate} from '../Companion-2.5/avatar/fit.js';
import {reconstruct} from '../Companion-2.5/avatar/rebuild.js';
import {contour} from '../Companion-2.5/avatar/foundation.js';
import {living} from '../Companion-2.5/avatar/living.js';
import {presence} from '../Companion-2.5/avatar/view.js';
import {Vector3} from '../Companion-2.5/avatar/three.js';
const rows=JSON.parse(readFileSync(new URL('../Companion-2.5/avatar/selene-studio.json',import.meta.url)));
const dims={front:[383,1024],side:[335,1024],back:[392,1024],portrait:[424,518],profile:[424,505]};
const images={};
for(const r of rows){
 const [width,height]=dims[r.slot];images[r.slot]={width,height};
 const mask=r.body?.mask||r.profile;
 if(!mask)continue;
 assert.equal(width,mask.w);assert.equal(height,mask.h);
 const runs=mask.runs;
 assert.equal(runs.reduce((a,b)=>a+b),width*height);
 mask.bits=Uint8Array.from(runs.flatMap((len,k)=>Array(len).fill(k%2)))
}
const scan={...reconstruct(rows,estimate(rows).reports),studio:true};
assert.throws(()=>living({...scan,points:null,offsets:{}},images),/clear front portrait/);
assert.throws(()=>living({...scan,b:null},images),/clear front portrait/);
globalThis.document={createElement(name){
 assert.equal(name,'canvas');
 return {getContext(){return {
  drawImage(){},getImageData(x,y,w,h){
   const data=new Uint8ClampedArray(w*h*4);
   data.fill(152);data.fill(41,0,w*120*4);return {data}
  }
 }}}
}};
const live=living(scan,images);
const {body,rig,scene}=live;
import {teal,complete,trace,recipe,limits} from '../Companion-2.5/avatar/couture.js';
import {Ray,Box3} from '../Companion-2.5/avatar/three.js';
const stub=document.createElement;
document.createElement=name=>{
 const result=stub(name);
 result.getContext=()=>new Proxy({},{get:()=>()=>{}});
 return result
};
const initial=body.geometry.index;
const blank={data:new Uint8ClampedArray(180*300*4),width:180,height:300};
assert.throws(()=>trace(blank),/fabric/);
for(const [key,[,min,max]] of Object.entries(limits)){
 for(const x of [min-1,max+1,undefined,NaN,'34'])assert.throws(()=>recipe({...teal,[key]:x}));
}
assert.throws(()=>recipe({...teal,color:'#12345;'}));
assert.deepEqual(recipe({...teal,source:'private'}),teal);
assert.throws(()=>live.wear({}),/pattern/);
assert.equal(body.geometry.index,initial);
// The only open loop is the exact 320-point seam to the GNM neck.
const shared=live.foundation.geometry,rest=shared.attributes.position.array.slice();
const {position:p,skinIndex:si,skinWeight:sw}=shared.attributes;
const edges=new Map(),parent=Uint32Array.from({length:p.count},(_,i)=>i);
function root(x){while(x!==parent[x])x=parent[x]=parent[parent[x]];return x}
for(let i=0;i<shared.index.count;i+=3)for(let j=0;j<3;j++){
 const a=shared.index.getX(i+j),b=shared.index.getX(i+(j+1)%3);
 assert.notEqual(a,b);
 const k=Math.min(a,b)*p.count+Math.max(a,b);
 const e=edges.get(k)||[0,0];e[0]++;e[1]+=a<b?1:-1;edges.set(k,e);
 parent[root(a)]=root(b)
}
let rim=0,winding=0;
for(const [k,[count,sign]] of edges){
 if(count===1){assert(Math.floor(k/p.count)>=p.count-320);rim++}
 else{assert.equal(count,2);if(sign!==0)winding++}
}
console.log('Body',p.count,'vertices, collar',rim,'winding errors',winding,'components',new Set(parent.map(root)).size);
assert.equal(rim,320);assert.equal(winding,0);assert.equal(new Set(parent.map(root)).size,1);
edges.clear();
// Check both sides of the actual surface, independent of the garment.
// The previous body reached z=153 mm. Verify the new forward extent,
// matching pattern support, and the unchanged waist and upper back.
for(const side of [-1,1]){
 let front=-Infinity;
 for(let i=0;i<p.count;i++){
  const dx=(p.getX(i)+.010)*side;
  if(dx>.02&&dx<.113&&p.getY(i)>1.15&&p.getY(i)<1.38)front=Math.max(front,p.getZ(i))
 }
 assert(front>.182&&front<.189);
 const support=contour(1.235,side*.46);
 assert(Math.abs(front-support.z)<.001);
 assert(support.z>contour(1.205,side*.46).z+.011);
 assert(support.z>contour(1.29,side*.46).z+.030)
}
assert(Math.abs(contour(1.100,0).z-.113)<1e-5);
assert(Math.abs(contour(1.260,Math.PI).z+.096)<1e-5);
for(const side of ['left','right']){
 for(const suffix of ['UpperArm','Hand']){
  const joint=rig.skeleton.bones.indexOf(rig.bones[side+suffix]);
  let blended=0;
  for(let i=0;i<p.count;i++)if(si.getY(i)===joint&&sw.getY(i)>.05&&sw.getY(i)<.95)blended++;
  assert(blended>50)
 }
}
live.wear(teal,process.argv.includes('--drape'));
assert(live.foundation.userData.fit.corrected>0);
const ray=new Ray(),hit=new Vector3();
function intersect(a,b,c,tri){
 for(const [s,e] of [[a,b],[b,c],[c,a]]){
  ray.origin.copy(s);ray.direction.subVectors(e,s).normalize();
  if(ray.intersectTriangle(...tri,false,hit)&&hit.distanceToSquared(s)<e.distanceToSquared(s))return true
 }
 return false
}
function posed(mesh){
 const p=mesh.geometry.attributes.position;
 const cache=[];
 return i=>cache[i]??=mesh.applyBoneTransform(i,new Vector3().fromBufferAttribute(p,i))
}
function crossings(parts,others){
 const probe=new Box3(),bounds=new Box3(),cells=new Map(),points=[];
 function bin(tri,cb){
  bounds.setFromPoints(tri);
  const a=bounds.min.multiplyScalar(50).floor(),b=bounds.max.multiplyScalar(50).floor();
  for(let x=a.x;x<=b.x;x++)for(let y=a.y;y<=b.y;y++)for(let z=a.z;z<=b.z;z++)cb((x*200+y)*200+z)
 }
 let top=-Infinity,bottom=Infinity;
 for(const wing of parts){
  const {index,attributes:{uv}}=wing.geometry,at=posed(wing);
  for(let i=0;i<index.count;i+=3){
   const j=index.getX(i),tri=[at(j),at(index.getX(i+1)),at(index.getX(i+2))];
   for(const v of tri){top=Math.max(top,v.y);bottom=Math.min(bottom,v.y)}
   bin(tri,k=>{
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push({tri,j,wing,uv,i,box:new Box3().setFromPoints(tri)})
   })
  }
 }
 for(const mesh of others){
  const vert=posed(mesh),ids=mesh.geometry.index.array,found=new Set();
  for(let i=0;i<ids.length;i+=3){
   const tri=[vert(ids[i]),vert(ids[i+1]),vert(ids[i+2])];
   if(tri.every(v=>v.y>top)||tri.every(v=>v.y<bottom))continue;
   probe.setFromPoints(tri);
   bin(tri,k=>{
    for(const o of cells.get(k)||[]){
     if(!probe.intersectsBox(o.box)||found.has(o))continue;
     if(o.wing===mesh){
      if(i<=o.i)continue;
      const v=ids.subarray(i,i+3);
      if(v.includes(ids[o.i])||v.includes(ids[o.i+1])||v.includes(ids[o.i+2]))continue
     }
     if(intersect(...tri,o.tri)||intersect(...o.tri,tri)){
      found.add(o);points.push([o.wing.name,Math.round(o.uv.getX(o.j)*100),Math.round(o.uv.getY(o.j)*100),ids[i]])
     }
    }
   })
  }
 }
 return points
}
const trials=[teal];
if(process.argv.includes('--limits')){
 for(const flare of [18,72])for(const drop of [90,173])trials.push({...teal,flare,drop})
}
// The slider must be reversible while dressed. Probe a forward-facing
// vertex and the chest ribbon, then recheck the original buffer exactly.
let peak=0;
for(let i=0;i<p.count;i++){
 if(p.getY(i)>1.20&&p.getY(i)<1.27&&Math.abs(p.getX(i))<.11&&p.getZ(i)>p.getZ(peak))peak=i
}
const bow=scene.getObjectByName('Lace ensemble').children.filter(m=>m.name==='Satin loop'&&m.geometry.attributes.position.getY(0)>1.2)[0];
const trim=bow.geometry.attributes.position;
let prev=0,lastBow=0;
for(const size of [50,72,100,127,145]){
 live.setStudioShape({size,motion:true});
 assert.equal(live.studioShape.size,size);
 assert(p.getZ(peak)>prev+.01&&trim.getZ(140)>lastBow);
 prev=p.getZ(peak);lastBow=trim.getZ(140);
 assert(shared.attributes.normal.array.every(Number.isFinite));
 assert.equal(live.foundation.geometry,shared)
}
assert.throws(()=>live.setStudioShape({size:150,motion:false}));
assert.equal(live.studioShape.size,145);
live.setStudioShape({size:100,motion:true});
assert.deepEqual(shared.attributes.position.array,rest);
// Use the animated bones too, so a disconnected solver or an accessory
// that updates only while resizing cannot pass on synthetic traces alone.
const stride=presence(()=>.4,true),look={expression:'auto',pose:'natural'};
if(process.argv.includes('--pressure')){
 const contact=globalThis.__testContact;
 assert(contact,'Use node tests/feedback.mjs');
 const trajectories=[];
 for(const enabled of [false,true]){
  contact.enabled=enabled;contact.count=0;
  live.setStudioShape({size:145,motion:true});
  stride.time=0;live.pose(stride,look,'walk',true,0);
  const sample=[];
  for(let i=0;i<120;i++){
   stride.time=i/60;live.pose(stride,look,'walk',false,0);
   sample.push([p.getX(peak),p.getY(peak),p.getZ(peak)])
  }
  assert(contact.count>0);trajectories.push(sample)
 }
 const [a,b]=trajectories;
 const diff=a.map((pt,i)=>Math.hypot(...pt.map((x,j)=>1000*(x-b[i][j]))));
 const peakDelta=Math.max(...diff);
 console.log('Peak surface difference with torso reaction enabled, mm',peakDelta);
 assert(diff[0]===0&&peakDelta>.0001&&peakDelta<10);
 live.dispose();process.exit(0)
}
if(process.argv.includes('--stress')){
 let probes=0,bodyHits=0,trimHits=0,selfHits=0,travel=0,checks=0,contacts=0,peakStrain=0;
 for(const [size,strap,plunge,width] of [[50,76,27,-100],[145,119,66,100],[100,106,44,0],[145,76,27,100],[50,119,66,-100]]){
  live.setStudioShape({size,width,fullness:width,spacing:-width,drop:width,motion:true});
  live.wear({...teal,strap,plunge},true);
  const parts=scene.getObjectByName('Lace ensemble').children;
  const overlay=scene.getObjectByName('Draped neckline');
  const trims=parts.filter(x=>x.name.startsWith('Satin'));
  let time=.18;
  for(const stance of ['walk','sit','reach','lean','stand']){
   for(let j=0;j<12;j++){
    time+=1/[15,120,30,60][j%4];
    stride.time=time;
    live.pose(stride,look,stance,false,0);
    const stats=overlay.userData.cloth;
    assert(stats.free&&stats.particles===481&&Number.isFinite(stats.travel)&&Number.isFinite(stats.strain));
    travel=Math.max(travel,stats.travel);peakStrain=Math.max(peakStrain,stats.strain);
    checks+=stats.checks;contacts+=stats.obstacleHits;
    if(![0,5,11].includes(j))continue;
    rig.skeleton.update();
    const a=crossings(parts,[live.foundation]),b=crossings([overlay],trims),c=crossings([overlay],[overlay]);
    if(a.length+b.length+c.length)console.log({size,strap,stance,j},a.slice(0,2),b.slice(0,2),c.slice(0,2));
    probes++;bodyHits+=a.length;trimHits+=b.length;selfHits+=c.length
   }
  }
  console.log('Checked',size,strap,{probes,bodyHits,trimHits,selfHits,travel,peakStrain,checks,contacts})
 }
 assert(travel>.003&&travel<.1&&checks>0&&contacts>0&&peakStrain<.25);
 assert.equal(bodyHits+trimHits+selfHits,0);
 live.dispose();process.exit(0)
}
if(process.argv.includes('--stride')){
 const neural=process.argv.includes('--reference');
 if(neural)await live.physics.enable(4,false,(await import('./neural_cpu.mjs')).reference());
 // Two uninterrupted steps, a resize in each direction and settling.
 // Inspect the instant after changing a control as well as the posed frame.
 const parts=scene.getObjectByName('Lace ensemble').children;
 const overlay=parts.find(m=>m.name==='Draped neckline');
 const layers=overlay?[overlay,...parts.filter(m=>m.name.startsWith('Satin'))]:[];
 let probes=0,crossed=0;
 function probe(i,label){
  rig.skeleton.update();
  const result=crossings(parts,[live.foundation]);
  if(overlay)result.push(...crossings([overlay],layers));
  if(result.length)console.log(label,i,result.length,result.slice(0,4));
  probes++;crossed+=result.length
 }
 for(let i=0;i<150;i++){
  if(i>=12&&i<=132&&i%3===0){
   const u=(i-12)/120,p=.5-.5*Math.cos(2*Math.PI*u);
   live.setStudioShape({size:50+Math.round(p*95),motion:true,width:Math.round(p*140-70),
    drop:Math.round(p*160-80),spacing:Math.round(60*Math.sin(u*2*Math.PI)),fullness:Math.round(p*150-75)});
   probe(i,'resize')
  }
  stride.time=i/60;
  live.pose(stride,look,'walk',false,0);probe(i,'posed');
  if(neural)await live.physics.pending
 }
 if(neural){
  const s=live.physics.stats;
  console.log(s);assert(s.applied>100&&s.steps>100&&s.after<s.before,s.status)
 }
 console.log('Continuous walk and resize',{probes,crossed});
 live.dispose();assert.equal(crossed,0);process.exit(0)
}
if(process.argv.includes('--shell')){
 const {shellSweep}=await import('./shell.mjs');
 const quality=Number(process.argv.find(a=>a.startsWith('--iterations='))?.split('=')[1]??4);
 assert([4,10,30].includes(quality));
 const gpu=process.argv.includes('--gpu')?await (await import('./neural.mjs')).gpuTest():
  process.argv.includes('--reference')?(await import('./neural_cpu.mjs')).reference():null;
 try{await shellSweep(live,stride,look,crossings,gpu,quality)}
 finally{live.dispose();await gpu?.close?.()}
 process.exit(0)
}
let travel=0,follow=0,hem=0,panel=0;
const bowRest=trim.getY(140);
for(let i=0;i<90;i++){
 stride.time=i/60;
 live.pose(stride,look,'walk',false,0);
 travel=Math.max(travel,Math.abs(p.getY(peak)-rest[3*peak+1]));
 follow=Math.max(follow,Math.abs(trim.getY(140)-bowRest));
 const drape=scene.getObjectByName('Lace ensemble').children[0].userData.cloth;
 hem=Math.max(hem,drape.travel);
 panel=Math.max(panel,live.foundation.userData.panels[0].travel);
 assert(Number.isFinite(drape.strain)&&drape.strain<.25);
}
console.log('Walking motion, mm',{body:travel*1000,ribbon:follow*1000,pleat:hem*1000,panel:panel*1000});
assert(hem>.004&&hem<.022&&panel>.0001&&panel<.007);
assert(travel>.0003&&travel<.014&&follow>.00001);
live.pose(stride,look,'walk',true,0);
assert.equal(trim.getY(140),bowRest);
assert.deepEqual(p.array,rest);
live.pose(stride,look,'reach',true,0);
for(const size of [145,50,120]){
 live.setStudioShape({size,motion:false});
 rig.skeleton.update();
 assert.equal(crossings(scene.getObjectByName('Lace ensemble').children,[live.foundation]).length,0)
}
live.pose(stride,look,'stand',true,0);
live.setStudioShape({size:100,motion:true});
assert.deepEqual(p.array,rest);
const sizes=process.argv.includes('--sizes')?[50,100,145]:[100];
for(const size of sizes)for(const variant of trials){
 live.setStudioShape({size,motion:true});
 live.wear(variant,process.argv.includes('--drape'));
 const fitted=live.foundation;
 const state=presence(()=>.4,true);
 const parts=scene.getObjectByName('Lace ensemble').children.filter(m=>m!==fitted);
 assert.equal(parts.length,process.argv.includes('--drape')?11:10);
 for(const mesh of [fitted,...parts]){
  assert.equal(mesh.skeleton,rig.skeleton);
  const {skinWeight,position}=mesh.geometry.attributes;
  for(let i=0;i<position.count;i++)assert(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-5)
 }
 let samples=0,total=0;
 for(const stance of ['stand','walk','sit','reach','lean']){
  for(const time of (stance==='walk'?Array.from({length:16},(_,k)=>1.216*k/16):stance==='stand'?[0,1,2,3,4,5,6,7,8,9]:[.32])){
   // Start each sampled stance with a short history so the tissue elements
   // feel actual acceleration even at sparsely sampled timestamps.
   if(state.time>=time||time-state.time>.12||stance!=='walk'){
    for(let j=8;j>0;j--){
     state.time=time-j/60;
     live.pose(state,{pose:'natural',expression:'auto'},stance,false,0)
    }
   }
   state.time=time;
   live.pose(state,{pose:'natural',expression:'auto'},stance,false,0);
   rig.skeleton.update();
   const points=crossings(parts,[fitted]);
   samples++;total+=points.length;
   if(points.length)console.log(stance,time,points.length,points.filter((_,i)=>i%Math.ceil(points.length/6)===0).flat().join(','))
  }
 }
 console.log({size,flare:variant.flare,drop:variant.drop,samples,total});
 assert.equal(total,0);
 let disposed=0;
 for(const mesh of parts)mesh.geometry.addEventListener('dispose',()=>disposed++);
 assert.throws(()=>live.wear({...teal,flare:200}));
 assert.equal(scene.getObjectByName(fitted.name),fitted);
 live.wear({...teal,color:'#aa3434'});assert.equal(disposed,parts.length);assert.equal(fitted,live.foundation);
 assert.equal(scene.getObjectsByProperty('name','Lace ensemble').length,1);
 live.wear(null);assert.equal(body.geometry.index,initial)
}
live.setStudioShape({size:100,motion:true});
import {choices,original,describe,draft,recall,resolve,techniques} from '../Companion-2.5/avatar/seam.js';
const valid={...describe(teal),bodice:'separates',sleeves:'wrist',neckline:'cross_wrap',lower:'leggings',overskirt:'none',dye:'wine'};
for(const key of Object.keys(choices)){
 assert.throws(()=>draft(teal,{...valid,[key]:undefined}));
 assert.throws(()=>draft(teal,{...valid,[key]:'invalid'}))
}
const two=live.wear(draft(teal,valid));
assert.equal(two.construction.ribbons,'none');assert.equal(two.construction.stockings,'none');
assert.equal(live.foundation.userData.fit.parts,0);
assert.equal(two.color,'#8e2948');
assert.throws(()=>live.wear({...teal,construction:{...original,lower:42}}));
assert.equal(shared,live.foundation.geometry);assert.deepEqual(shared.attributes.position.array,rest);
const memory=recall([{pattern:teal,vote:-1},{pattern:two,vote:1}],teal);
assert(memory.likes.includes('bodice=separates'));assert(memory.avoid.includes('bodice=corset'));
assert.equal(memory.favorite,two);
const inferred={pattern:{...teal,construction:{...original,ribbons:'none',stockings:'opaque'}},measured:['color','strap','plunge','waist','drop']};
const rated={pattern:{...teal,flower:72,color:'#af8566'},vote:1};
assert.equal(complete(inferred,[rated]).pattern.flower,72);
assert.equal(complete(inferred,[rated]).pattern.color,teal.color);
assert.equal(complete(inferred,[{...rated,vote:-1}]),inferred);
assert.equal(complete(inferred,[{...rated,pattern:{...rated.pattern,drop:90}}]),inferred);
let combinations=0;
function check(keys,plan){
 if(keys.length){
  for(const value of techniques[keys[0]])check(keys.slice(1),{...plan,[keys[0]]:value});
  return
 }
 const resolved=resolve(plan).plan;
 assert.deepEqual(resolve(resolved).plan,resolved);combinations++
}
check(Object.keys(techniques),{});
console.log('PASS stable body and',combinations,'construction inputs normalized');
live.dispose()

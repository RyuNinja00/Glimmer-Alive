// Orthographic renders of known sections of a synthetic 3D test form.
// No personal images, machine learning models or GPU are needed here.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {estimate,readFit,cleanFit,mergeFit} from '../Companion-2.5/avatar/fit.js';
import {faceGrid,axis,reconstruct,shapeField,lengths} from '../Companion-2.5/avatar/rebuild.js';
import {reference,triangles} from '../Companion-2.5/avatar/facemap.js';
import {surface,glb} from '../Companion-2.5/avatar/scan.js';
import {GLTFLoader} from '../Companion-2.5/avatar/loader.js';
import {parse,dispose} from '../Companion-2.5/avatar/view.js';
import {fields,dress} from '../Companion-2.5/avatar/design.js';

function body(slot,depth=54){
 const side=slot==='side',w=260,h=480,mask={w,h,bits:new Uint8Array(w*h)};
 const pose=Array.from({length:33},()=>({x:side?110:130,y:60,v:1}));
 for(const [k,y,r] of [[11,110,36],[13,167,57],[15,229,69],[23,222,20],[25,312,27],[27,410,32]]){
  for(const j of [0,1])pose[k+j]={x:130+(j?1:-1)*(side?3:r),y,v:1}
 }
 // Three-dimensional elliptical waist, circular forearms and tapered legs.
 for(let y=14;y<450;y++){
  const slice=(x,rx,rz)=>{
   const radius=side?rz:rx,cx=side?130:x;
   mask.bits.fill(1,y*w+Math.round(cx-radius),y*w+Math.round(cx+radius))
  };
  if(y<100)slice(130,y<82?22:16,23);
  else if(y<261)slice(130,y<145?39:y<194?32:47,y<145?32:y<194?depth/2:35);
  for(const k of [-1,1]){
   if(y>=106&&y<264)slice(130+k*(48+(y-106)*.18),10,10);
   if(y>=236)slice(130+k*(22+(y-236)*.05),y<300?20:13,y<300?24:16)
  }
 }
 return {slot,body:{pose,w,h,mask}}
}
const rows=[body('front'),body('side'),body('back')];
const input=rows.map(a=>({width:a.body.w,height:a.body.h}));
const images=Object.fromEntries(rows.map((a,i)=>[a.slot,input[i]]));
const run=r=>reconstruct(r,estimate(r).reports);
const flat=run(rows),wider=run([rows[0],body('side',68),rows[2]]);
assert.equal(flat.offsets.sections.length,54);
assert.notDeepEqual(flat.offsets.sections,wider.offsets.sections);
assert(!run([rows[0]]).offsets.sections);
const wrong=body('front');wrong.slot='side';assert(!run([rows[0],wrong]).b);
const missing=body('front');missing.body.mask.bits.fill(0);assert(!axis(missing.body));
const landmarks=Array.from({length:478},(_,i)=>i<468?
 {x:reference[3*i],y:reference[3*i+1],z:reference[3*i+2]}:{x:i<473?303:475,y:465,z:7});
assert.equal(triangles.length,898*3);assert.equal(reference.length,468*3);
const neutral=run([{slot:'portrait',landmarks}]);
assert.equal(neutral.offsets.relief.length,288);
assert(Math.max(...neutral.offsets.relief.map(Math.abs))<4);
const depth=faceGrid(landmarks);
assert(depth(391,563)>depth(380,465));
landmarks[1].z-=26;landmarks[4].z-=30;
const expression=run([{slot:'portrait',landmarks}]);
const delta={x:0,y:0,z:0};
shapeField(expression.offsets.relief)(0,1.557,.15,delta);
assert(delta.z>0);
const values={...expression.offsets,...flat.offsets,waist:-20,jaw:10};
const preset=JSON.stringify({schema:'selene-fit-1',values});
assert.deepEqual(readFit(preset),values);
assert.throws(()=>readFit(preset.replace('"jaw":10','"jaw":101')));
assert.deepEqual(cleanFit({sections:Array(54).fill(222),relief:[4]}),{});
assert.deepEqual(cleanFit({relief:Array(lengths.relief).fill(null)}),{});
assert(!mergeFit({},values,k=>k==='waist').photoFit.sections);
assert(!mergeFit({},values,k=>k==='lips').photoFit.relief);

globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData(x,y,w,h){return {data:new Uint8Array(w*h*4).fill(92)}}})})};
const result=surface(flat,images),g=result.geometry,P=g.attributes.position,tri=g.index.array;
assert.equal(result.groups.length,5);
assert(P.array.every(Number.isFinite)&&g.attributes.normal.array.every(Number.isFinite));
assert(tri.every(i=>i<P.count));
const last=result.groups[0].count-2;
const span=(p,axis)=>{
 let lo=Infinity,hi=-Infinity;
 for(let i=0;i<last;i++){
  if(Math.abs(P.getY(i)-p)>.011)continue;
  lo=Math.min(lo,P.getComponent(i,axis));hi=Math.max(hi,P.getComponent(i,axis))
 }
 return hi-lo
};
const scale=1.72/(450-14);
const width=span((450-170)*scale,0)/scale,thickness=span((450-170)*scale,2)/scale;
console.log('Known 64 by 54 waist, front and side recovery',width.toFixed(2),thickness.toFixed(2));
assert(Math.abs(width-64)<2&&Math.abs(thickness-54)<2);
const file=glb(g);assert.equal(new DataView(file.buffer).getUint32(8,true),file.length);
const imported=await new GLTFLoader().parseAsync(file.buffer,'');
assert.equal(imported.scene.children[0].geometry.attributes.position.count,P.count);
assert.equal(imported.scene.children[0].geometry.index.count,tri.length);
assert.equal(imported.scene.children[0].geometry.attributes.color.count,P.count);
imported.scene.children[0].geometry.dispose();g.dispose();
delete globalThis.document;
globalThis.self=globalThis;globalThis.ProgressEvent??=class{};
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const bytes=readFileSync(new URL('../Companion-2.5/avatar/selene.vrm',import.meta.url));
for(const starter of [true,false]){
 const m=await parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),starter);
 const x=Object.fromEntries(Object.entries(fields(m)).filter(([k])=>k!=='motif').map(([k,a])=>[k,a[0]]));
 const pos=()=>m.parts.find(o=>o.name==='body').geometry.attributes.position.array;
 dress(m,x,false);const original=pos().slice();
 const sculpt={relief:values.relief,sections:values.sections};
 dress(m,{...x,photoFit:sculpt},false);
 if(starter){
  assert.notDeepEqual(original,pos());const stable=pos().slice();
  for(const garment of fields(m).garment){
   dress(m,{...x,garment,photoFit:sculpt},false);
   for(const part of m.parts.filter(o=>o.visible))assert(part.geometry.attributes.position.array.every(Number.isFinite))
  }
  dress(m,{...x,photoFit:sculpt},false);assert.deepEqual(pos(),stable)
 }else assert.deepEqual(original,pos());
 dress(m,x,false);assert.deepEqual(original,pos());dispose(m)
}
console.log('PASS camera fusion, dense face offsets, pin isolation, GLB round trip, wardrobe, neutral restore and imports')

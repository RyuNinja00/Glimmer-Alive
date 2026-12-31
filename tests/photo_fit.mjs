// Synthetic masks, landmark ratios and the same body mesh used by the app.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cleanFit,estimate,measureFace,readFit,mergeFit} from '../Companion-2.5/avatar/fit.js';
import {parse,dispose} from '../Companion-2.5/avatar/view.js';
import {fields,dress} from '../Companion-2.5/avatar/design.js';

function figure(slot,waist=60,hip=90,scale=1){
 const side=slot==='side',w=230*scale,h=475*scale;
 const pose=Array.from({length:33},()=>({x:114*scale,y:50*scale,v:1}));
 for(const [key,y,width] of [[11,110,side?10:72],[13,175,92],[15,226,100],[23,222,42],[25,305,43],[27,410,45]]){
  for(let j=0;j<2;j++)pose[key+j]={x:(114+(j-.5)*width)*scale,y:y*scale,v:1}
 }
 const bits=new Uint8Array(w*h);
 for(let i=0;i<h;i++){
  const y=i/scale,W=(y<155?74:y<205?waist:hip)*scale;
  bits.fill(1,i*w+114*scale-W/2,i*w+114*scale+W/2)
 }
 return {slot,body:{w,h,pose,mask:{w,h,bits}}}
}
const a=estimate([figure('front')]),b=estimate([figure('front',60,90,2)]);
assert.deepEqual(a.values,b.values);
assert.deepEqual(estimate([figure('front',80,104),figure('back')]).values,
 estimate([figure('back'),figure('front',80,104)]).values);
const bigger=estimate([figure('front',80,104)]).values;
assert(bigger.waist>a.values.waist&&bigger.hips>a.values.hips);
const multi=estimate([figure('front'),figure('side',42,78)]).values;
assert.equal(multi.waist,a.values.waist);
assert(multi.waistDepth<0&&multi.hipDepth>0&&multi.bust>0);
const sideBase=figure('side',46,64);
for(let y=0;y<155;y++){
 const bits=sideBase.body.mask.bits,offset=y*230;
 bits.fill(0,offset,offset+230);bits.fill(1,offset+84,offset+144)
}
assert(Object.values(estimate([sideBase]).values).every(value=>Math.abs(value)<=6));
const wrong=figure('front');wrong.slot='side';
assert.deepEqual(estimate([wrong]).values,{});
const cropped=figure('front');cropped.body.pose[27].v=.1;
assert.deepEqual(estimate([cropped]).values,{});
const mask=figure('front');mask.body.mask.bits.fill(0);
assert.equal(estimate([mask]).values.waist,undefined);
assert.throws(()=>measureFace([]));
assert.deepEqual(cleanFit({hips:200,waist:0,jaw:'hi',name:'x',eyes:1,eyeSize:.25}),{waist:0});
assert.throws(()=>readFit('{"schema":"selene-fit-1","values":{"nose":10,"photo":"x"}}'));
assert.throws(()=>readFit('{"schema":"selene-fit-1","values":{"legs":-101}}'));
assert.equal(readFit('{"schema":"selene-fit-1","values":{"nose":-20}}').nose,-20);
const locked=mergeFit({waist:'relaxed',photoFit:{waist:2}},{waist:70,waistDepth:15,jaw:-5},k=>k==='waist');
assert.equal(locked.waist,'relaxed');assert.deepEqual(locked.photoFit,{waist:2,jaw:-5});
console.log('PASS scale, angle fusion, mask loss, cropped poses, preset validation and fixed controls');

globalThis.self=globalThis;globalThis.ProgressEvent??=class{};
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const src=readFileSync(new URL('../Companion-2.5/avatar/selene.vrm',import.meta.url));
for(const starter of [true,false]){
 const m=await parse(src.buffer.slice(src.byteOffset,src.byteOffset+src.byteLength),starter);
 const x=Object.fromEntries(Object.entries(fields(m)).filter(([k])=>k!=='motif').map(([k,v])=>[k,v[0]]));
 dress(m,x,false);
 const body=m.parts.find(o=>o.name==='body'),coords=o=>o.geometry.attributes.position.array;
 const original=coords(body).slice(),look=mergeFit(x,{waist:45,hipDepth:80,shoulders:-63,jaw:45,nose:-23,legs:37,eyeSpacing:34});
 const gown=m.parts.find(o=>o.visible&&o.material.name.startsWith('cloth_'));
 const cloth=gown&&coords(gown).slice();
 dress(m,look,false);
 const fitted=coords(body).slice();
 assert(fitted.every(Number.isFinite));
 if(starter){
  assert.notDeepEqual(fitted,original);assert.notDeepEqual(coords(gown),cloth);
  assert(m.rig.joint.some(j=>j.delta.length()>.001));
  for(const garment of fields(m).garment){
   dress(m,{...look,garment},false);
   for(const o of m.parts.filter(o=>o.visible))assert(coords(o).every(Number.isFinite))
  }
  dress(m,look,false);assert.deepEqual(coords(body),fitted);
  dress(m,{...x,photoFit:{waistDepth:-90}},false);
  const now=coords(body);let changed=0;
  for(let i=0;i<now.length;i++)if(Math.abs(now[i]-original[i])>1e-6){assert.equal(i%3,2);changed++}
  assert(changed>50)
 }else assert.deepEqual(fitted,original);
 dress(m,x,false);assert.deepEqual(coords(body),original);dispose(m)
}
console.log('PASS continuous mesh, skin, clothing, independent depth, exact reset and import isolation');

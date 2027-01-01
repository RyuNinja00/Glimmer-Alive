// CPU geometry checks against the bundled figure. Canvas artwork runs in Chromium.
// Shader compilation and real pixel sampling are covered by photofit.cjs.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {estimate} from '../Companion-2.5/avatar/fit.js';
import {reconstruct} from '../Companion-2.5/avatar/rebuild.js';
import {living} from '../Companion-2.5/avatar/living.js';
import {presence} from '../Companion-2.5/avatar/view.js';
export const rows=JSON.parse(readFileSync(new URL('../Companion-2.5/avatar/selene-studio.json',import.meta.url)));
const dims={front:[383,1024],side:[335,1024],back:[392,1024],portrait:[424,518],profile:[424,505]};
export const images={};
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
export const live=living(scan,images);
export const state=presence(()=>.42,true);
export {teal} from '../Companion-2.5/avatar/couture.js';
export const swatch=document.createElement;
const stub=swatch;
document.createElement=name=>{
 const result=stub(name);
 result.getContext=()=>new Proxy({},{get:()=>()=>{}});
 return result
};

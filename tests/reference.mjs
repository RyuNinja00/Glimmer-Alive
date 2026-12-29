import {analyse,flatLay} from '../Companion-2.5/avatar/inspiration.js';
import assert from 'node:assert/strict';
const pixels=new Uint8ClampedArray(96*96*4).fill(255);
const rect=(x,y,w,h,color=[26,115,104])=>{
 for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)pixels.set([...color,255],4*(96*j+i))
};
rect(32,10,32,34);
for(let y=44;y<86;y++)rect(32-Math.floor((y-44)/2),y,32+2*Math.floor((y-44)/2),1);
let hit=flatLay(pixels,96,96);
assert.equal(hit.guess,'day_dress');
assert.deepEqual(hit.sample.palette,['swatch_1a7368']);
assert.equal(hit.outline.hem,'flared');
pixels.fill(255);
rect(25,6,4,12);rect(67,6,4,12);rect(19,18,58,17);rect(16,56,64,32);
hit=flatLay(pixels,96,96);
assert.equal(hit.guess,'underwear');assert.equal(hit.outline.pieces,'two');
assert(!JSON.stringify(hit).includes('pixels'));
pixels.fill(255);assert.throws(()=>flatLay(pixels,96,96));
for(let y=0;y<96;y+=12)rect(0,y,96,5);
assert.equal(analyse(pixels,96,96).pattern,'horizontal_stripes');
pixels.fill(0);assert.throws(()=>analyse(pixels,96,96));
console.log('PASS silhouette, two-piece separation, background removal, stripes and rejected samples')

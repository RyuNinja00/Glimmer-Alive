// Optional real-pixel comparison. Only the bundled fictional studio is read.
// ImageMagick supplies raw pixels for the same Canvas stub used by anatomy.mjs.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {estimate} from '../Companion-2.5/avatar/fit.js';
import {reconstruct} from '../Companion-2.5/avatar/rebuild.js';
import {surface} from '../Companion-2.5/avatar/scan.js';
import {template} from '../Companion-2.5/avatar/head-fit.js';
const d=fileURLToPath(new URL('../Companion-2.5/avatar/',import.meta.url)),rows=JSON.parse(readFileSync(d+'selene-studio.json'));
for(const r of rows){
 const m=r.body?.mask||r.profile;
 if(m)m.bits=Uint8Array.from(m.runs.flatMap((n,i)=>Array(n).fill(i%2)))
}
const images={};
for(const [i,k] of ['front','side','back','portrait','profile'].entries()){
 const [x,y,width,height]=[[0,0,383,1024],[384,0,335,1024],[720,0,392,1024],[1112,0,424,518],[1112,519,424,505]][i];
 let data;
 try{data=execFileSync(process.platform==='win32'?'magick':'convert',[d+'selene-studio.png','-crop',width+'x'+height+'+'+x+'+'+y,'+repage','-depth','8','rgba:-'],{maxBuffer:4000000})}
 catch(error){
  if(error.code!=='ENOENT'||!process.env.PYTHON)throw error;
  const read='from PIL import Image; import sys; im=Image.open(sys.argv[1]); sys.stdout.buffer.write(im.crop(tuple(map(int,sys.argv[2:]))).convert("RGBA").tobytes())';
  data=execFileSync(process.env.PYTHON,['-I','-B','-c',read,d+'selene-studio.png',x,y,x+width,y+height].map(String),{maxBuffer:4000000})
 }
 assert.equal(data.length,width*height*4);
 images[k]={width,height,data}
}
globalThis.document={createElement(){return {getContext(){let item;return {drawImage(x){item=x},getImageData(){return item}}}}}};
const scan={...reconstruct(rows,estimate(rows).reports),studio:false /* quick path with silhouette ear alignment */};
const {count,regions}=template();
function run(key){
 const result=surface(key==='missing'?{...scan,profile:null}:scan,images,{animated:true});
 const g=result.geometry,p=g.attributes.position.array.slice(0,3*count);
 const mask=new Set(g.index.array.filter(i=>i<count));
 const offset=result.face.fit.earOffsetMm;
 g.dispose();return {p,mask,offset}
}
const a=run('normal');
const v=images.profile.data;
for(let i=0;i<v.length;i+=4){v[i]=v[i+1]=v[i+2]=Math.round(.299*v[i]+.587*v[i+1]+.114*v[i+2])}
for(const mode of ['gray','missing']){
 const b=run(mode);let moved=0,far=0,ear=0,max=0;
 for(let i of a.mask){
  const d=1000*Math.hypot(...[0,1,2].map(j=>a.p[3*i+j]-b.p[3*i+j]));
  if(d>.001){
   moved++;max=Math.max(max,d);
   if(a.p[3*i]<-.01)far++;
   if(regions[i]&2)ear++
  }
 }
 if(mode==='gray'){
  assert(ear>100&&moved<a.mask.size*.1&&far===0&&max<8)
 }else assert(moved>a.mask.size*.5&&far>1000);
 console.log({mode,active:a.mask.size,moved,far,ear,max,old:a.offset,now:b.offset})
}

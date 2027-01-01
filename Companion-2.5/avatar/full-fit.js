// Offline full-GNM exchange. No local network service, image URLs or executable input.
import {template,sideData} from './head-fit.js';
import {smooth} from './rebuild.js';
import {studioHead} from './studio-head.js';
const count=17821;
const slots=['portrait','profile'];
function pixels(image){
 const {width,height}=image,c=document.createElement('canvas');
 c.width=width;c.height=height;
 const ctx=c.getContext('2d');ctx.drawImage(image,0,0);
 const data=ctx.getImageData(0,0,width,height).data;
 c.width=c.height=1;
 return data
}
function encode(data){
 let out='';
 for(let k=0;k<data.length;k+=24576)out+=btoa(String.fromCharCode(...data.subarray(k,k+24576)));
 return out
}
export function sourceFile(images){
 const frames=slots.map(slot=>{
  const image=images[slot];
  if(!image)throw Error('Choose a front portrait and close profile.');
  return {width:image.width,height:image.height,rgba:encode(pixels(image))}
 });
 return new Blob([JSON.stringify({format:'selene-source-1',frames})],{type:'application/octet-stream'})
}
function invalid(){throw Error('Use a valid full GNM fit for this pair of photos.')}
function unpack(s,n){
 if(typeof s!=='string'||s.length!==4*Math.ceil(n*2/3))invalid();
 const bytes=Uint8Array.from(atob(s),v=>v.charCodeAt(0));
 if(bytes.length!==2*n)invalid();
 return new Int16Array(bytes.buffer)
}
function decode(d){
 if(!d||d.format!=='selene-gnm4-1'||d.vertices!==count||d.landmarks!==729||
    d.steps!==2000||d.expressionDim!==383||!['small','large'].includes(d.detector)||
    !Array.isArray(d.identity)||d.identity.length!==253||!d.identity.every(v=>Number.isFinite(v)&&Math.abs(v)<=25)||
    !Array.isArray(d.views)||d.views.length<2||d.views.length>4)invalid();
 const delta=unpack(d.delta,3*count);
 if(delta.some(x=>Math.abs(x)>7000))invalid();
 const views=d.views.map(({width,height,sha256,medianPx,p90Px,focalPx,used,uv},i)=>{
  if(![width,height].every(v=>Number.isInteger(v)&&v>=128&&v<53000)||
     ![medianPx,p90Px,focalPx,used].every(x=>Number.isFinite(x)&&x>=0)||
     !Number.isInteger(used)||used>729||used<100||p90Px<medianPx||medianPx>Math.max(width,height)*.024||
     p90Px>Math.max(width,height)*.053||!focalPx||!/^[0-9a-f]{64}$/.test(sha256))invalid();
  return {width,height,sha256,medianPx,p90Px,focalPx,used,uv:i<2?unpack(uv,2*count):null}
 });
 return {views,delta,identity:d.identity,detector:d.detector}
}
export async function importFull(file,images){
 if(!file||file.size>510000)invalid();
 const model=decode(JSON.parse(await file.text()));
 for(const [i,slot] of slots.entries()){
  const image=images[slot],v=model.views[i];
  if(!image||image.width!==v.width||image.height!==v.height)invalid();
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',pixels(image)));
  if(Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('')!==v.sha256)invalid()
 }
 return model
}
export function fullHead(scan){
 const data=scan.fullHead||(scan.studio?decode(studioHead):null);
 if(!data)return;
 const {views,delta,identity,detector}=data,side=sideData(scan.profile);
 if(!side&&!scan.angled)throw Error('Use a clear left-facing profile with a visible nose and chin.');
 const {base,tris}=template(),rest=base.slice();
 for(let k=0;k<rest.length;k+=3){
  const w=smooth(-150,-96,base[k+1]);
  for(let j=k;j<k+3;j++)rest[j]+=.01*w*delta[j]
 }
 // Reject spiked displacements and grossly stretched surfaces before scene replacement.
 for(const tri of Object.values(tris)){
  for(let k=0;k<tri.length;k++){
   const a=3*tri[k],b=3*tri[k%3===2?k-2:k+1];
   const dist=p=>Math.hypot(p[a]-p[b],p[a+1]-p[b+1],p[a+2]-p[b+2]);
   if(dist(rest)>dist(base)*2+4)invalid()
  }
 }
 const lookup=({width,height,uv})=>(pt,i)=>[(uv[i*2]/32768+.5)*width,(uv[i*2+1]/32768+.5)*height];
 return {full:true,rest,side,frame:{uv:lookup(views[0]),profile:lookup(views[1]),shift:0},report:{
  full:true,detector,vertices:count,identity,landmarks:729,expressionDim:383,steps:2000,
  cameras:views.map(({uv,...v})=>v),profileP90:side?views[1].p90Px:undefined
 }}
}

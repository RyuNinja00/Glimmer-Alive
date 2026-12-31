// Use a real WebGPU implementation even in CPU CI. No page, API or user
// profile from the installed application is used by this transport.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const load=name=>readFileSync(new URL('../Companion-2.5/avatar/'+name,import.meta.url));
const base64=data=>Buffer.from(data.buffer,data.byteOffset,data.byteLength).toString('base64');

export async function gpuTest(){
 const browser=await chromium.launch({executablePath:process.env.GLIMMER_TEST_CHROMIUM,
  args:process.platform==='win32'?['--enable-gpu']:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const p=await browser.newPage();
  // file: is a secure context for the local GPU API.
  await p.goto(new URL('../README.md',import.meta.url).href);
  const src=load('nedo.js').toString().replace("'./nedo-weights.js'","'data:text/javascript;base64,"+load('nedo-weights.js').toString('base64')+"'");
  const name=await p.evaluate(async code=>{
   const {engine}=await import('data:text/javascript;base64,'+code);
   window.driver=await engine(true);
   return driver.name
  },Buffer.from(src).toString('base64'));
  let previous;
  const gpu={name,memory:0,destroy(){},close:()=>browser.close(),async solve(nodes,edges,n){
   const [data,bytes]=await p.evaluate(async ([x,y,n])=>{
    const unpack=t=>new Float32Array(Uint8Array.from(atob(t),c=>c.charCodeAt(0)).buffer);
    if(y)window.links=unpack(y);
    const a=await driver.solve(unpack(x),window.links,n);
    let s='';const u=new Uint8Array(a.buffer);
    for(let i=0;i<u.length;i+=16384)s+=String.fromCharCode(...u.subarray(i,i+16384));
    return [btoa(s),driver.memory]
   },[base64(nodes),previous===edges?null:base64(edges),n]);
   previous=edges;gpu.memory=bytes;
   const arr=Buffer.from(data,'base64');
   return new Float32Array(arr.buffer,arr.byteOffset,arr.byteLength/4)
  }};
  const nodes=new Float32Array(15*20),edges=new Float32Array(15*8);
  for(let i=0;i<15;i++){
   nodes.set([i*.01,0,0,1,i*.01,.002*Math.cos(i),.001*Math.sin(i),14400,i*.01,0,0,.1,0,0,1,.1,2*i,2,.1,0],20*i);
   edges.set([Math.max(0,i-1),.01,11000,1,Math.min(14,i+1),.01,11000,1],i*8)
  }
  // Independent NumPy calculation on the untransposed checkpoint.
  const expected=[6.31275464e-6,.00244061222,.000170390263,0,5.97663718e-6,.00159120514,.000679668019,0,
    -.0000192417331,-.000815122317,.000851752983,0];
  const actual=await gpu.solve(nodes,edges,3);
  const error=Math.max(...expected.map((v,i)=>Math.abs(v-actual[i])));
  console.log(name,'3-step reference error (m)',error);
  assert(error<1e-7);
  return gpu
 }catch(e){await browser.close();throw e}
}

// The renderer is synchronous. Ship all active sheets as one disjoint
// graph and transfer the accepted correction into the next physics step.
// One outstanding batch, no waiting on WebGPU in the render loop.
import {engine} from './nedo.js';

function layout(parts){
 const edges=[],ranges=[];
 let count=0;
 for(const s of parts){
  const lists=Array.from(s.mass,()=>[]);
  for(let j=0;j<s.rest.length;j++){
   const a=s.pairs[2*j],b=s.pairs[2*j+1],length=s.rest[j];
   if(length<1e-6)continue;
   const k=1/s.compliance[j],msg=s.graph[j];
   lists[a].push(b+count,length,k,msg);lists[b].push(a+count,length,k,msg)
  }
  for(const list of lists){ranges.push(edges.length/4,list.length/4);edges.push(...list)}
  count+=lists.length
 }
 return {parts:parts.slice(),edges:new Float32Array(edges),nodes:new Float32Array(count*20),ranges}
}
function encode({parts,nodes,ranges}){
 let j=0;
 for(const s of parts){
  for(let i=0;i<s.mass.length;i++,j++){
   const p=3*i,k=20*j;
   for(let d=0;d<3;d++){
    nodes[k+d]=s.start[p+d];nodes[k+4+d]=s.predicted[p+d];
    nodes[k+8+d]=s.goal[p+d];nodes[k+12+d]=s.normal[p+d]
   }
   nodes[k+3]=s.mass[i];nodes[k+7]=s.inv;nodes[k+11]=s.slide[i];
   nodes[k+15]=s.gap[i];nodes[k+16]=ranges[2*j];nodes[k+17]=ranges[2*j+1];
   nodes[k+18]=s.lift[i];nodes[k+19]=s.follow
  }
  s.snapshot.set(s.x)
 }
}
function potential(s,nodes,offset,delta,t){
 let sum=0;
 const p=s.trial;
 for(let i=0;i<p.length;i++){
  const k=(offset+(i/3|0)),q=i%3;
  const x=p[i]=nodes[k*20+q]+delta[k*4+q]*t;
  const inertia=x-nodes[k*20+4+q],guide=x-nodes[k*20+8+q];
  sum+=inertia*inertia*nodes[k*20+7]+s.follow*guide*guide
 }
 for(let j=0;j<s.rest.length;j++){
  const a=s.pairs[2*j]*3,b=s.pairs[2*j+1]*3;
  const x=p[a]-p[b],y=p[a+1]-p[b+1],z=p[a+2]-p[b+2];
  const d=Math.sqrt(x*x+y*y+z*z)-s.rest[j];
  sum+=d*d/s.compliance[j]
 }
 return sum
}
function accept(batch,delta,time){
 let offset=0,peak=0,accepted=0,before=0,after=0;
 if(delta.length*5!==batch.nodes.length||!delta.every(Number.isFinite))throw Error('Invalid NeDO result');
 for(const s of batch.parts){
  const base=potential(s,batch.nodes,offset,delta,0);
  let energy=base;
  s.correction.fill(0);
  for(const t of [1,.5,.25,.125]){
   const next=potential(s,batch.nodes,offset,delta,t);
   if(next>=base)continue;
   energy=next;accepted++;
   for(let i=0;i<s.trial.length;i++){
    const move=s.trial[i]-s.snapshot[i];
    s.correction[i]=move;peak=Math.max(peak,Math.abs(move))
   }
   s.stamp=time;break
  }
  before+=base;after+=energy;
  offset+=s.mass.length
 }
 return {accepted,peak,before,after}
}

export function coupling(){
 const stats={status:'Physics fallback',steps:0,applied:0,ms:0,particles:0,mode:4,poses:0,bytes:0,stale:0};
 let gpu,batch,pending,initializing,epoch=0,disposed=false,key,last,parts=[],record=false;
 function reset(){
  epoch++;
  for(const p of batch?.parts??[])p.stamp=undefined;
  batch=null;record=false;last=undefined
 }
 function failed(error){
  reset();gpu?.destroy();gpu=null;stats.bytes=0;
  stats.status='Physics fallback · '+String(error?.message??error).slice(0,110)
 }
 async function enable(mode=4,allowSoftware=false,backend=null){
  if(![0,4,10,30].includes(mode))throw Error('Unknown cloth quality');
  reset();
  Object.assign(stats,{mode,ms:0,particles:0,accepted:0,peak:0,before:0,after:0,bytes:gpu?.memory??0});
  if(disposed)return;
  if(!mode){stats.status='XPBD';return}
  if(!gpu){
   stats.status='Loading NeDO';
   try{
    initializing??=backend??engine(allowSoftware);
    const ready=await initializing;initializing=null;
    if(disposed){ready.destroy();return}
    gpu=ready
   }catch(e){initializing=null;failed(e);return}
  }
  if(stats.mode)stats.status='NeDO · '+gpu.name
 }
 function begin(time,pose,held){
  if(!held)stats.poses++;
  if(held||pose!==key||!(time>=last&&time-last<=.14))reset();
  record=!!gpu&&!!stats.mode&&!held&&!pending&&time>last;
  parts=[];key=pose;last=held?undefined:time
 }
 function collect(s){
  if(record)parts.push(s)
 }
 function submit(){
  if(!record||!parts.length)return;
  const token=epoch,time=last,start=performance.now();
  if(!batch||parts.length!==batch.parts.length||parts.some((v,i)=>v!==batch.parts[i]))batch=layout(parts);
  const job=batch;
  encode(job);
  stats.particles=job.nodes.length/20;
  pending=gpu.solve(job.nodes,job.edges,stats.mode).then(delta=>{
   if(token!==epoch||disposed)return;
   stats.ms=performance.now()-start;stats.bytes=gpu.memory;stats.steps++;
   if(last-time>.09){stats.stale++;return}
   Object.assign(stats,accept(job,delta,time))
  }).catch(e=>{if(!disposed)failed(e)}).finally(()=>{pending=null})
 }
 return {enable,reset,stats,collect,begin,submit,get pending(){return pending},
  dispose(){disposed=true;reset();gpu?.destroy();gpu=null}}
}

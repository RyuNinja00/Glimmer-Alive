// The renderer is synchronous. Ship all active sheets as one disjoint
// graph and transfer the accepted correction into the next physics step.
// One outstanding batch, no waiting on WebGPU in the render loop.
import {engine} from './nedo.js';

// WebGPU map callbacks on a saturated render thread can run several
// frames late. Dispatch and map in a local module worker where possible.
async function backendForScene(allowSoftware){
 if(allowSoftware||!globalThis.Worker||!import.meta.url.startsWith('http'))return engine(allowSoftware);
 let worker,request,graph,failed=false;
 function stop(reason){
  failed=true;worker?.terminate();request?.reject(Error(reason));request=null
 }
 function send(data,transfer=[]){
  if(failed||request)return Promise.reject(Error('Cloth worker unavailable'));
  return new Promise((resolve,reject)=>{
   request={resolve,reject};
   worker.postMessage(data,transfer)
  })
 }
 try{
  worker=new Worker(new URL('./neural-worker.js',import.meta.url),{type:'module',name:'Selene cloth'});
  worker.onerror=()=>stop('Cloth worker failed');
  worker.onmessageerror=()=>stop('Invalid worker response');
  worker.onmessage=({data})=>{
   if(data.error)return stop(data.error);
   request?.resolve(data);request=null
  };
  const {name}=await send({init:true});
  const gpu={name,memory:0,async solve(nodes,edges,mode){
   const data=await send({nodes,edges:graph===edges?null:edges,mode},[nodes.buffer]);
   graph=edges;
   gpu.memory=data.memory;gpu.kernelMS=data.kernelMS;gpu.workerMS=data.workerMS;
   return data
  },destroy(){stop('Closed')}};
  return gpu
 }catch{
  stop('Worker unavailable');
  return engine(false)
 }
}

// CSR adjacency in material-link order. A newly cut or relaxing panel
// can change the number and lengths of links without changing topology.
function layout(parts){
 const count=parts.reduce((n,s)=>n+s.mass.length,0);
 const ranges=new Uint32Array(2*count),at=new Uint32Array(count);
 let offset=0,size=0;
 for(const s of parts){
  for(let j=0;j<s.rest.length;j++)if(s.rest[j]>=1e-6){
   ranges[2*(s.pairs[2*j]+offset)+1]++;
   ranges[2*(s.pairs[2*j+1]+offset)+1]++
  }
  offset+=s.mass.length
 }
 for(let i=0;i<count;i++){
  at[i]=ranges[2*i]=size;size+=ranges[2*i+1]
 }
 const edges=new Float32Array(size*4);
 offset=0;
 for(const s of parts){
  for(let j=0;j<s.rest.length;j++)if(s.rest[j]>=1e-6){
   const a=offset+s.pairs[2*j],b=offset+s.pairs[2*j+1];
   const i=4*at[a]++,k=4*at[b]++;
   edges[i]=b;edges[k]=a;
   edges[i+1]=edges[k+1]=s.rest[j];
   edges[i+2]=edges[k+2]=1/s.compliance[j];
   edges[i+3]=edges[k+3]=s.graph[j]
  }
  offset+=s.mass.length
 }
 return {parts:parts.slice(),versions:parts.map(s=>s.version),edges,nodes:new Float32Array(count*20),ranges}
}
function changed(batch){
 return batch.parts.some((s,i)=>s.version!==batch.versions[i])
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
 const stats={status:'Physics fallback',steps:0,applied:0,ms:0,particles:0,mode:4,poses:0,bytes:0,cancelled:0,stale:0,expired:0,skipped:0,kernelMS:null,workerMS:null,acceptedTotal:0};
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
    initializing??=backend??backendForScene(allowSoftware);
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
  if(pending&&!held&&time>last)stats.skipped++;
  parts=[];key=pose;last=held?undefined:time
 }
 function collect(s){
  if(record)parts.push(s)
 }
 function submit(){
  if(!record||!parts.length)return;
  const token=epoch,time=last,start=performance.now();
  if(!batch||changed(batch)||parts.length!==batch.parts.length||parts.some((v,i)=>v!==batch.parts[i]))batch=layout(parts);
  const job=batch;
  encode(job);
  stats.particles=job.nodes.length/20;
  pending=gpu.solve(job.nodes,job.edges,stats.mode).then(packet=>{
   if(token!==epoch||disposed){stats.cancelled++;return}
   // The worker returns ownership of the exact inputs for the energy
   // check. The direct engine already has them on this thread.
   if(packet.nodes)job.nodes=packet.nodes;
   const delta=packet.result??packet;
   stats.kernelMS=gpu.kernelMS??null;stats.workerMS=gpu.workerMS??null;
   stats.ms=performance.now()-start;stats.bytes=gpu.memory;stats.steps++;api.onBatch?.(stats.ms);
   if(last-time>.09||changed(job)){stats.stale++;return}
   Object.assign(stats,accept(job,delta,time));stats.acceptedTotal+=stats.accepted
  }).catch(e=>{if(!disposed&&epoch===token)failed(e);else stats.cancelled++}).finally(()=>{pending=null})
 }
 const api={enable,reset,stats,collect,begin,submit,get pending(){return pending},
  dispose(){disposed=true;reset();gpu?.destroy();gpu=null}};
 return api
}

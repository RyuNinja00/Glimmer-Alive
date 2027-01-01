// Browser port of the trained NeDO graph optimizer (Apache-2.0, see
// NeDO-LICENSE.txt). The contact model, garment energy and batching are
// Selene-specific. All physical quantities use metres and seconds.
import {offsets as W,packed} from './nedo-weights.js';

const width=168; // vec4 scratch per vertex, shared between successive layers
const stages=[];
function kernel(name,group,body,kind='nodes'){
 stages.push([name,kind]);
 return `@compute @workgroup_size(${group})
 fn ${name}(@builtin(global_invocation_id) id:vec3u,
            @builtin(local_invocation_index) lane:u32,@builtin(workgroup_id) gid:vec3u){
  let i=${typeof kind==='number'?'gid.x*32u+lane/8u':'id.x'};let row=i*${width}u;
  ${body}
 }\n`
}
const point=(name,body)=>kernel(name,64,'if(i>=arrayLength(&nodes)){return;}\n'+body);
function norm(layer,src){
 return point('normalize'+layer,`
  let a=row+${src}u;
  var s=vec4f(0);
  for(var k=0u;k<24u;k++){s+=work[a+k];}
  let mean=dot(s,vec4f(1./96.));
  s=vec4f(0);
  for(var k=0u;k<24u;k++){let d=work[a+k]-mean;s+=d*d;}
  let inv=inverseSqrt(dot(s,vec4f(1./96.))+.00001);
  for(var k=0u;k<24u;k++){
   work[row+24u+k]=(work[a+k]-mean)*inv*w[${W[layer]}u+k]+w[${W[layer]+24}u+k];
  }`)
}
// One 32x32 output tile. Consecutive lanes own adjacent vec4s
// from the same node. Each lane supplies one weight vector to 32
// nodes, and one input vector to all eight output vectors.
function linear(layer,src,dst,n,m,activation='s'){
 const k4=n/4,m4=m/4;
 return kernel('layer'+layer,'8,32',`
  let y=lane%8u;
  let col=gid.y*8u+y;
  var s=w[${W[layer]+n*m4}u+col];
  for(var k=0u;k<${k4}u;k+=8u){
   let valid=k+y<${k4}u&&i<arrayLength(&nodes);
   if(valid){tileX[lane]=work[row+${src}u+k+y];}else{tileX[lane]=vec4f(0);}
   if(4u*k+lane/8u<${n}u){
    tileW[lane]=w[${W[layer]}u+(4u*k+lane/8u)*${m4}u+col];
   }
   workgroupBarrier();
   for(var j=0u;j<min(8u,${k4}u-k);j++){
    let v=tileX[lane-y+j];let base=j*32u+y;
    s+=v.x*tileW[base]+v.y*tileW[base+8u]+v.z*tileW[base+16u]+v.w*tileW[base+24u];
   }
   workgroupBarrier();
  }
  if(i<arrayLength(&nodes)){work[row+${dst}u+col]=${activation};}`,m4/8)
}
const source=`
struct Node {
 start:vec4f, // position, inverse mass flag
 predicted:vec4f, // inertial reference, 1/dt²
 anchor:vec4f, // guide, slide radius
 normal:vec4f, // contact normal, inward limit
 range:vec4f, // first edge, degree, outward limit, guide stiffness
}
struct History { gradient:vec4f,previous:vec4f,update:vec4f }
@group(0) @binding(0) var<storage,read> w:array<vec4f>;
@group(0) @binding(1) var<storage,read> nodes:array<Node>;
@group(0) @binding(2) var<storage,read> edges:array<vec4f>;
@group(0) @binding(3) var<storage,read_write> work:array<vec4f>;
@group(0) @binding(4) var<storage,read_write> hist:array<History>;
@group(0) @binding(5) var<storage,read_write> global:array<vec4f>;
@group(0) @binding(6) var<storage,read_write> result:array<vec4f>;
var<workgroup> tileX:array<vec4f,256>;
var<workgroup> tileW:array<vec4f,256>;
var<workgroup> pool:array<f32,96>;
var<workgroup> hidden:array<f32,96>;
var<workgroup> reduce:array<vec2f,128>;
// Some native tanh implementations lose relative precision close to
// zero. The [7/6] Pade approximation is odd and preserves small inputs.
// Keep the intrinsic in the tails (also avoids polynomial overflow).
fn stable(v:vec4f)->vec4f{
 let x=v*v;
 let rational=v*(135135.+x*(17325.+x*(378.+x)))/(135135.+x*(62370.+x*(3150.+28.*x)));
 return select(tanh(v),rational,abs(v)<vec4f(1.5));
}
fn silu(v:vec4f)->vec4f{return v/(1.+exp(-v));}
fn gelu(v:vec4f)->vec4f{
 // Abramowitz-Stegun approximation of erf, max error below 2e-7.
 let z=abs(v)*.70710678118;let t=1./(1.+.3275911*z);
 let p=(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t;
 return .5*v*(1.+sign(v)*(1.-p*exp(-z*z)));
}
fn sumGroup(l:u32){
 workgroupBarrier();
 for(var j=64u;j>0u;j>>=1u){
  if(l<j){reduce[l]+=reduce[l+j];}
  workgroupBarrier();
 }
}
`+kernel('gradient',128,`
 reduce[lane]=vec2f(0);
 if(i<arrayLength(&nodes)){
  // Subtract world coordinates before adding submillimetre corrections.
  let a=nodes[i];let u=result[i].xyz;
  var g=(a.start.xyz-a.predicted.xyz+u)*a.predicted.w+(a.start.xyz-a.anchor.xyz+u)*a.range.w;
  for(var j=0u;j<u32(a.range.y);j++){
   let e=edges[u32(a.range.x)+j];let b=u32(e.x);
   let d=(a.start.xyz-nodes[b].start.xyz)+(u-result[b].xyz);
   g+=d*e.z*(1.-e.y/max(length(d),.000001));
  }
  g*=a.start.w;
  hist[i].gradient=vec4f(g,0);
  reduce[lane]=vec2f(dot(g,g),3.*a.start.w);
 }
 sumGroup(lane);
 if(lane==0u){global[gid.x+1u]=vec4f(reduce[0],0,0);}
`,'blocks')+kernel('rms',128,`
 var s=vec2f(0);
 for(var j=lane+1u;j<arrayLength(&global);j+=128u){s+=global[j].xy;}
 reduce[lane]=s;sumGroup(lane);
 if(lane==0u){
  if(global[0].w==0.){global[0]=vec4f(vec3f(log(.0001)),0);}
  global[0].w=max(1.e-18,sqrt(reduce[0].x/max(1.,reduce[0].y)));
 }
`,'one')+point('features',`
 let g=hist[i].gradient.xyz/global[0].w;
 let p=hist[i].previous.xyz/global[0].w;
 let q=hist[i].update.xyz/exp(global[0].xyz);
 work[row]=10.*stable(.1*vec4f(g,p.x));
 work[row+1u]=10.*stable(.1*vec4f(p.yz,q.xy));
 work[row+2u]=10.*stable(.1*vec4f(q.z,0,0,0));
`)+linear(0,0,24,12,96,'silu(s)')+linear(1,24,0,96,96)+norm(2,0)+kernel('message','8,32',`
 if(i>=arrayLength(&nodes)){return;}
 let a=nodes[i];
 for(var c=lane%8u;c<24u;c+=8u){
  var s=work[row+24u+c];var num=1.;
  for(var j=0u;j<u32(a.range.y);j++){
   let e=edges[u32(a.range.x)+j];
   if(e.w>0.){s+=work[u32(e.x)*${width}u+24u+c];num+=1.;}
  }
  work[row+48u+c]=s/num;
 }`,1)+linear(3,48,0,96,96,'s+work[row+col]')+norm(4,0)+
 linear(5,24,72,96,384,'gelu(s)')+linear(6,72,0,384,96,'s+work[row+col]')+norm(7,0)+
 linear(8,24,48,96,96,'silu(s)')+kernel('poolBlocks',32,`
 if(lane>=24u){return;}
 var v=vec4f(0);
 let end=min(arrayLength(&nodes),(gid.x+1u)*128u);
 for(var j=gid.x*128u;j<end;j++){v+=work[j*${width}u+24u+lane];}
 work[gid.x*${width}u+72u+lane]=v;
`,'blocks')+kernel('controller',96,`
 let n=arrayLength(&nodes);
 var total=0.;
 for(var j=0u;j<(n+127u)/128u;j++){total+=work[j*${width}u+72u+lane/4u][lane%4u];}
 pool[lane]=total/f32(n);workgroupBarrier();
 var v=w[${W[10]+96*24}u+lane/4u][lane%4u];
 for(var j=0u;j<96u;j++){v+=pool[j]*w[${W[10]}u+j*24u+lane/4u][lane%4u];}
 hidden[lane]=v/(1.+exp(-v));workgroupBarrier();
 if(lane==0u){
  var a=w[${W[11]+96}u].xyz;
  for(var j=0u;j<96u;j++){a+=hidden[j]*w[${W[11]}u+j].xyz;}
  global[0]=vec4f(clamp(global[0].xyz+2.*stable(vec4f(.5*a,0)).xyz-1.,vec3f(-20.),vec3f(log(.0016))),global[0].w);
 }
`,'one')+point('propose',`
 let node=nodes[i];var direction=w[${W[9]+96}u].xyz;
 for(var k=0u;k<96u;k++){direction+=work[row+48u+k/4u][k%4u]*w[${W[9]}u+k].xyz;}
 let d=exp(global[0].xyz)*stable(vec4f(direction,0)).xyz*node.start.w;
 let relative=node.start.xyz-node.anchor.xyz;
 let p=relative+result[i].xyz+d;
 let r=dot(p,node.normal.xyz);
 let t=p-r*node.normal.xyz;
 let delta=t*min(1.,node.anchor.w/max(1.e-10,length(t)))+
    node.normal.xyz*clamp(r,-node.normal.w,node.range.z)-relative;
 let change=delta*node.start.w;
 hist[i].previous=hist[i].gradient;
 hist[i].update=vec4f(change-result[i].xyz,0);
 result[i]=vec4f(change,0);
`);

export async function engine(allowSoftware=false){
 const adapter=await globalThis.navigator?.gpu?.requestAdapter({powerPreference:'high-performance'});
 if(!adapter)throw Error('WebGPU unavailable');
 const info=adapter.info??{};
 if(!allowSoftware&&(info.isFallbackAdapter||/swiftshader|llvmpipe/i.test(info.architecture+' '+info.description)))
  throw Error('Software adapter');
 const timed=adapter.features.has('timestamp-query');
 const device=await adapter.requestDevice({requiredFeatures:timed?['timestamp-query']:[]});
 let kernelMS=null;
 let lost=false;
 device.lost.then(()=>{lost=true});
 const buffer=(size,usage)=>device.createBuffer({size,usage});
 const S=GPUBufferUsage.STORAGE,I=GPUBufferUsage.COPY_DST,O=GPUBufferUsage.COPY_SRC;
 const module=device.createShaderModule({code:source});
 const compilation=await module.getCompilationInfo();
 const errors=compilation.messages.filter(m=>m.type==='error');
 if(errors.length){device.destroy();throw Error(errors.map(e=>e.lineNum+' '+e.message).join('\n'))}
 const layout=device.createBindGroupLayout({entries:Array.from({length:7},(_,binding)=>({
  binding,visibility:GPUShaderStage.COMPUTE,buffer:{type:binding<3?'read-only-storage':'storage'}
 }))});
 const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[layout]});
 const pipelines=await Promise.all(stages.map(([entryPoint])=>device.createComputePipelineAsync({
  layout:pipelineLayout,compute:{module,entryPoint}
 })));
 const raw=Uint8Array.from(atob(packed),v=>v.charCodeAt(0));
 const weights=buffer(raw.byteLength,S|I);device.queue.writeBuffer(weights,0,raw);
 // Resolve both timestamps into the same readback as the positions.
 const stamps=timed&&device.createQuerySet({type:'timestamp',count:2});
 const timer=timed&&buffer(16,GPUBufferUsage.QUERY_RESOLVE|O);
 const descriptor=timed?{timestampWrites:{querySet:stamps,beginningOfPassWriteIndex:0,endOfPassWriteIndex:1}}:{};
 let batch,busy=false;
 function configure(n,edges){
  if(batch&&batch.n===n&&batch.bytes===edges.byteLength)return;
  if(batch)for(const b of batch.buffers)b.destroy();
  const blocks=Math.ceil(n/128);
  const buffers=[buffer(n*80,S|I),buffer(edges.byteLength,S|I),buffer(n*width*16,S),
   buffer(n*48,S|I),buffer((blocks+1)*16,S|I),buffer(n*16,S|O|I)];
  const group=device.createBindGroup({layout,entries:[weights,...buffers].map((b,binding)=>({binding,resource:{buffer:b}}))});
  const read=buffer(n*16+(timed?16:0),GPUBufferUsage.MAP_READ|I);
  buffers.push(read);
  batch={buffers,group,n,blocks,read,bytes:edges.byteLength}
 }
 async function solve(nodes,edges,iterations){
  const n=nodes.length/20;
  if(lost||busy||!Number.isInteger(n)||n<1||n>16384||!Number.isInteger(iterations)||iterations<1||iterations>30)
   throw Error('Unavailable or invalid GPU batch');
  busy=true;
  try{
   configure(n,edges);
   const {buffers,group,blocks,read}=batch;
   device.queue.writeBuffer(buffers[0],0,nodes);
   if(batch.graph!==edges){device.queue.writeBuffer(buffers[1],0,edges);batch.graph=edges}
   const cmd=device.createCommandEncoder();
   for(const i of [3,4,5])cmd.clearBuffer(buffers[i]);
   const pass=cmd.beginComputePass(descriptor);
   pass.setBindGroup(0,group);
   for(let j=0;j<iterations;j++)for(let k=0;k<stages.length;k++){
    pass.setPipeline(pipelines[k]);
    const type=stages[k][1];
    if(typeof type==='number')pass.dispatchWorkgroups(Math.ceil(n/32),type);
    else pass.dispatchWorkgroups(type==='one'?1:type==='blocks'?blocks:Math.ceil(n/64))
   }
   pass.end();
   cmd.copyBufferToBuffer(buffers[5],0,read,0,n*16);
   if(timed){
    cmd.resolveQuerySet(stamps,0,2,timer,0);
    cmd.copyBufferToBuffer(timer,0,read,n*16,16)
   }
   device.queue.submit([cmd.finish()]);
   await read.mapAsync(GPUMapMode.READ);
   try{
    const range=read.getMappedRange();
    if(timed){
     const t=new BigUint64Array(range,n*16,2);
     kernelMS=t[1]>t[0]?Number(t[1]-t[0])/1e6:null
    }
    return new Float32Array(range.slice(0,n*16))
   }finally{read.unmap()}
  }finally{busy=false}
 }
 return {solve,name:[info.vendor,info.architecture,info.description].filter(Boolean).join(' ')||'WebGPU',
  get kernelMS(){return kernelMS},
  get memory(){return weights.size+(timer?.size??0)+(batch?.buffers.reduce((s,b)=>s+b.size,0)??0)},
  destroy(){device.destroy()}}
}

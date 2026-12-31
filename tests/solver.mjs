// Smoke all three budgets, partial tiles and multi-workgroup reduction.
// For Windows the test uses the browser's normal GPU selection.
import assert from 'node:assert/strict';
import {gpuTest} from './neural.mjs';
import {reference} from './neural_cpu.mjs';
const gpu=await gpuTest(),cpu=reference();
try{
 const n=131,nodes=new Float32Array(n*20),edges=new Float32Array(n*8);
 for(let i=0;i<n;i++){
  const x=i*.004;
  nodes.set([x,0,0,+(i%17!==0),x,.002*Math.cos(i),.001*Math.sin(i),14400,x,0,0,.0015,0,0,1,.001,2*i,2,.0005,100],20*i);
  edges.set([Math.max(0,i-1),.004,11000,+(i>0),Math.min(n-1,i+1),.004,11000,+(i<n-1)],i*8)
 }
 for(const steps of [4,10,30]){
  const expected=await cpu.solve(nodes,edges,steps),actual=await gpu.solve(nodes,edges,steps);
  const max=Math.max(...expected.map((v,i)=>Math.abs(v-actual[i])));
  console.log(steps,'iterations. Maximum absolute deviation in metres',max);
  assert(max<2e-6);
  for(let i=0;i<n;i++){
   const [x,y,z]=actual.subarray(i*4,i*4+3);
   if(i%17===0)assert(x===0&&y===0&&z===0);
   assert(Math.hypot(x,y)<=.0015001&&z>=-.0010001&&z<=.0005001)
  }
 }
}finally{cpu.destroy();await gpu.close()}

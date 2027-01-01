// Owned by one live rig. Transfer each node buffer in both directions.
// Retain the graph until cuts, release or refitting change its metric.
import {engine} from './nedo.js';
let solver,graph;
self.onmessage=async({data})=>{
 try{
  if(data.init){
   solver=await engine();
   self.postMessage({name:solver.name});
   return
  }
  graph=data.edges??graph;
  const start=performance.now();
  const result=await solver.solve(data.nodes,graph,data.mode);
  self.postMessage({result,nodes:data.nodes,memory:solver.memory,kernelMS:solver.kernelMS,workerMS:performance.now()-start},[result.buffer,data.nodes.buffer])
 }catch(e){self.postMessage({error:e.message})}
};

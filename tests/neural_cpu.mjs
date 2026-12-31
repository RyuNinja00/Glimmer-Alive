import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export function reference(){
 const worker=spawn(process.env.PYTHON||'python',['-I','-B',fileURLToPath(new URL('./neural_reference.py',import.meta.url))],
  {env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'},stdio:['pipe','pipe','inherit']});
 const chunks=worker.stdout[Symbol.asyncIterator]();
 return {name:'NumPy',memory:0,destroy(){worker.stdin.end()},async solve(nodes,edges,iterations){
  worker.stdin.write(new Uint32Array([nodes.byteLength,edges.byteLength,iterations]));
  worker.stdin.write(nodes);worker.stdin.write(edges);
  const data=Buffer.alloc(nodes.byteLength/5);
  for(let offset=0;offset<data.length;){
   const {done,value}=await chunks.next();
   if(done)throw Error('Reference solver quit');
   offset+=value.copy(data,offset)
  }
  return new Float32Array(data.buffer,data.byteOffset,data.length/4)
 }}
}

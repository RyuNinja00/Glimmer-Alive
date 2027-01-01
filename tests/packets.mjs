// During the dressing interval the sewing pattern relaxes away from
// its 3D starting pose. Never reuse stale edge lengths or apply an
// outstanding correction to a recut pattern, even with identical counts.
import {strict as assert} from 'node:assert';
import {sheet} from '../Companion-2.5/avatar/cloth.js';
import {coupling} from '../Companion-2.5/avatar/coupling.js';
const physics=coupling(),graphs=[];
let resume;
const backend={memory:80,name:'test',destroy(){},async solve(nodes,edges,mode){
 assert.equal(mode,4);
 graphs.push(edges);
 if(wait)await new Promise(resolve=>{resume=resolve});
 return new Float32Array(nodes.length/5)
}};
let factor=1.25,wait=false;
const sim=sheet(4,3,{physics,metric:(i,j,r)=>[r*factor,1e-4]});
for(let i=0;i<12;i++){
 sim.goal[3*i]=.1*(i%4);sim.goal[3*i+1]=-.1*(i>>2);
 sim.normal[3*i+2]=1
}
await physics.enable(4,false,backend);
function tick(t){
 physics.begin(t,7,false);
 sim.step(t,7);
 physics.submit()
}
for(let k=0;k<=32;k++){
 const t=k/60,u=Math.min(1,t/.36);
 tick(t);await physics.pending;
 if(!k)continue;
 const edge=graphs.at(-1);
 assert(Math.abs(edge[1]-.1*(1+(factor-1)*u*u*(3-2*u)))<1e-7,'stale edge at '+k+' / 60 s');
 if(k>22)assert.equal(edge,graphs[21])
}
assert.equal(new Set(graphs).size,22);
wait=true;
tick(33/60);
const before=physics.stats.steps;
factor=.96;sim.measure();
resume();await physics.pending;
assert.equal(physics.stats.stale,1);
assert.equal(physics.stats.steps,before+1);
wait=false;tick(34/60);await physics.pending;
assert(Math.abs(graphs.at(-1)[1]-.096)<1e-7);
wait=true;tick(35/60);physics.reset();resume();await physics.pending;
assert.equal(physics.stats.cancelled,1);
physics.dispose();
console.log('PASS changing seam lengths, stable graph reuse, recut and reset in flight');

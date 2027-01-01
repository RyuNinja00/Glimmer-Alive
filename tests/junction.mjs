// Independent narrow phase for the animated axilla and collar. Include
// neighbouring faces on both sides of each junction, regardless of UV.
import {live,state} from './studio-rig.mjs';
import assert from 'node:assert/strict';
import {Vector3,Ray} from '../Companion-2.5/avatar/three.js';

// --legs checks the rest of the hinge and the inseam. An abrupt
// change of weight pulled a 2.6 mm edge to almost 59 mm. Moving the
// transition up the thigh exposed a fold through the seated lap.
// --lap catches a passing finger on the rising knee when stepping
// away from the seated pose. Include all fingertips and forearms.
const lap=process.argv.includes('--lap');
const legs=process.argv.includes('--legs');
const body=live.foundation,g=body.geometry,p=g.attributes.position,rest=p.clone();
const ids=g.index.array,faces=[],hit=new Vector3(),ray=new Ray();
const bind=[],cache=[];
function selected(i){
 const x=Math.abs(rest.getX(i)+.01),y=rest.getY(i);
 if(lap)return g.attributes.cut.getW(i)===1?y<1.113:y>.43&&y<.932;
 if(legs)return y>.425&&y<.995&&x<.19&&g.attributes.cut.getW(i)!==1;
 return y>1.147&&y<1.44&&x>.042&&x<.23
}
for(let i=0;i<ids.length;i+=3){
 const a=ids[i],b=ids[i+1],c=ids[i+2];
 if(!selected(a)&&!selected(b)&&!selected(c))continue;
 for(const j of [a,b,c]){
  bind[j]??=new Vector3().fromBufferAttribute(rest,j);
  cache[j]??=new Vector3()
 }
 const abc=[a,b,c],d=abc.map((j,k)=>bind[j].distanceTo(bind[abc[(k+1)%3]]));
 faces.push({arm:g.attributes.cut.getW(a)===1,abc,tri:[cache[a],cache[b],cache[c]],d,i})
}
const used=Object.keys(cache).map(Number);
function crossing(a,b,[x,y,z]){
 ray.origin.copy(a);ray.direction.subVectors(b,a).normalize();
 return ray.intersectTriangle(x,y,z,false,hit)&&hit.distanceToSquared(a)<a.distanceToSquared(b)
}
let peak=0,longest=0,probes=0,worst,errors=0;
function check(label){
 probes++;
 for(const id of used)body.applyBoneTransform(id,cache[id].fromBufferAttribute(p,id));
 const cells=new Map();
 for(const face of faces){
  const {tri,d}=face,[a,b,c]=tri;
  for(let i=0;i<3;i++){
   const l=tri[i].distanceTo(tri[(i+1)%3]);
   if(l/d[i]>peak){peak=l/d[i];worst=[label,face.i/3,i]}
   longest=Math.max(l,longest)
  }
  const x0=Math.floor(Math.min(a.x,b.x,c.x)*122),x1=Math.floor(Math.max(a.x,b.x,c.x)*122);
  const y0=Math.floor(Math.min(a.y,b.y,c.y)*122),y1=Math.floor(Math.max(a.y,b.y,c.y)*122);
  const z0=Math.floor(Math.min(a.z,b.z,c.z)*122),z1=Math.floor(Math.max(a.z,b.z,c.z)*122);
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)for(let z=z0;z<=z1;z++){
   const key=(x*512+y)*512+z;
   const bucket=cells.get(key);
   if(!bucket){cells.set(key,[face]);continue}
   for(const other of bucket){
    if(lap&&other.arm===face.arm)continue;
    const t=other.tri;
    if(t.includes(a)||t.includes(b)||t.includes(c))continue;
    for(let k=0;k<3;k++){
     const j=(k+1)%3;
     if(crossing(tri[k],tri[j],t)||crossing(t[k],t[j],tri)){
      if(errors++<4)console.log('Crossing',label,face.abc,other.abc);
      break
     }
    }
   }
   bucket.push(face)
  }
 }
}
const poses=lap?[['stand',1],['sit',24],['reach',24],['sit',24],['walk',24],['sit',24],['stand',24]]:legs?[['stand',1],['walk',23],['sit',11],['walk',15],['lean',8]]:[['stand',1],['reach',7],['sit',10],['walk',21]];
for(const [pose,n] of poses){
 for(let j=0;j<n;j++){
  state.time+=lap?1/24:.106;
  live.pose(state,{expression:'neutral'},pose,false,0,true);
  if(lap&&live.motion.sit<.25)continue;
  live.rig.skeleton.update();check(pose+' '+j)
 }
}
console.log({faces:faces.length,peak,longest,worst,probes,errors});
assert.equal(errors,0);
if(legs)assert(peak<3.5&&longest<.013);
else assert(peak<4.5&&longest<.021);
live.dispose()

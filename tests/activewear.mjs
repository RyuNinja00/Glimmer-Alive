// Physical outline of the fitted knit. Rebuild bilinear displacement
// before skinning, then intersect the posed faces with horizontal planes.
// A single lifted hip ring made the silhouette angular even on a smooth
// body. Check both the studio rig and a fresh fit from the sample photos.
import assert from 'node:assert/strict';
import {live,state,rows,images,swatch} from './studio-rig.mjs';
import {Vector3} from '../Companion-2.5/avatar/three.js';
import {living} from '../Companion-2.5/avatar/living.js';
import {bodyEnvelope} from '../Companion-2.5/avatar/envelope.js';
import {estimate} from '../Companion-2.5/avatar/fit.js';
import {reconstruct} from '../Companion-2.5/avatar/rebuild.js';

document.createElement=swatch;
const scan=reconstruct(rows,estimate(rows).reports);
const personal=living({...scan,tailored:bodyEnvelope(scan)},images);
function inspect(model){
 for(let i=1;i<=24;i++){
  state.time=i/60;
  model.pose(state,{expression:'neutral'},'stand',false,0,true)
 }
 const mesh=model.scene.getObjectByName('Fitted fabric'),g=mesh.geometry,ids=g.index.array;
 const {width,data}=mesh.material.uniforms.foldMap.value.image;
 const {position,normal,weave,cut,ease}=g.attributes;
 const posed=[],n=new Vector3();
 let peak=0;
 for(let i=0;i<position.count;i++){
  if(cut.getW(i)===1||cut.getY(i)>132||cut.getY(i)<-258)continue;
  const x=Math.max(0,weave.getX(i)*width-.5),y=Math.max(0,weave.getY(i)*data.length/(4*width)-.5);
  const f=x%1,h=y%1,k=4*(Math.floor(x)+width*Math.floor(y));
  const sample=j=>data[j]*(1-f)+data[j+4]*f;
  const lift=.000025*(sample(k)*(1-h)+sample(k+4*width)*h);
  assert(lift>=0&&lift<=.006375);
  if(cut.getY(i)<0)peak=Math.max(peak,lift);
  const v=new Vector3().fromBufferAttribute(position,i);
  v.addScaledVector(n.fromBufferAttribute(normal,i),(.00085+lift)*ease.getX(i));
  posed[i]=mesh.applyBoneTransform(i,v).multiplyScalar(1000)
 }
 // Verify that the elastic layer is still moving.
 assert(peak>.0003&&peak<.00133,peak);
 const samples=[];
 for(let i=0;i<g.drawRange.count;i++){
  const a=posed[ids[i]],b=posed[ids[i%3===2?i-2:i+1]];
  if(!a||!b||a.y>=b.y)continue;
  for(let y=5*Math.ceil(a.y/5);y<b.y;y+=5){
   if(y<700||y>950)continue;
   (samples[y]??=[]).push(a.clone().lerp(b,(y-a.y)/(b.y-a.y)))
  }
 }
 const angles=[0,22,45,67,90,112,135,157,180,-90];
 const peaks=angles.map(angle=>{
  const s=Math.sin(angle*Math.PI/180),c=Math.cos(angle*Math.PI/180);
  const arc=samples.map(points=>Math.max(...points.map(v=>v.x*c+v.z*s)));
  let max=0;
  for(let y=705;y<950;y+=5)max=Math.max(max,Math.abs(arc[y+5]+arc[y-5]-2*arc[y]));
  return max
 });
 console.log(model===live?'Studio':'Refit',angles.map((d,i)=>d+'° '+peaks[i].toFixed(3)).join(', '));
 assert(peaks[0]<.55&&peaks[7]<.6&&Math.max(...peaks)<1.2,JSON.stringify(peaks));
 model.dispose()
}
inspect(live);inspect(personal);
console.log('PASS elastic lift and silhouette curvature at 5 mm intervals')

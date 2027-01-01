// Front support and side profile in undeformed garment coordinates.
// Limit kinks in the actual knit, independently of the fragment shader.
import assert from 'node:assert/strict';
import {live,state,teal} from './studio-rig.mjs';
import {spread} from '../Companion-2.5/avatar/foundation.js';
import {baseline,relaxed} from '../Companion-2.5/avatar/bust.js';
const mesh=live.foundation,shirt=live.scene.getObjectByName('Fitted fabric');
const {position:p,skinPoint:r,cut}=mesh.geometry.attributes;
const list=[];
for(let i=0;i<p.count;i++)if(r.getZ(i)>.047&&r.getY(i)>1.065&&r.getY(i)<1.39&&Math.abs(r.getX(i)+.01)<.127&&cut.getW(i)===0)list.push(i);
const fmt=arr=>arr.map(v=>+v.toFixed(2)).join(' ');
function profile(shape){
 live.setStudioShape(shape);
 const {position:q,normal}=shirt.geometry.attributes;
 const shell=shirt.geometry.index.array;
 assert.notEqual(q,p);
 let inner=0,side=0,lift=0,centre=0,tilt=0;
 const Y=[0,0],X=Y.slice(),Z=Y.slice();
 for(const i of list){
  const x=(p.getX(i)+.01)*1e3,y=p.getY(i)*1e3,z=p.getZ(i)*1e3;
  const j=+(x>0);
  if(z>Z[j]){X[j]=x;Y[j]=y;Z[j]=z}
  if(Math.abs(x)<4)centre=Math.max(centre,z);
  inner=Math.max(inner,z);
  assert(q.getZ(i)*1e3>=z);
  assert(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<.001);
  lift=Math.max(lift,q.getZ(i)*1e3-z);
  if(Math.abs(x)<5){
   side=Math.max(side,q.getZ(i)*1e3);
   tilt=Math.max(tilt,Math.abs(normal.getX(i)))
  }
 }
 const support={};
 for(let k=0;k<shell.length;k++){
  const i=shell[k],j=shell[k%3===2?k-2:k+1];
  if(r.getZ(i)<.016||r.getY(i)<1.014||r.getY(i)>1.39||cut.getW(i)!==0)continue;
  const u=q.getY(i)*1e3,v=q.getY(j)*1e3;
  if(v<=u)continue;
  const a=q.getZ(i)*1e3,b=q.getZ(j)*1e3;
  for(let y=Math.ceil(u);y<v;y++)support[y]=Math.max(support[y]??0,a+(b-a)*(y-u)/(v-u))
 }
 let c2=0,gap=0;
 for(let y=1110;y<1350;y++){
  const d=Math.abs(support[y-5]+support[y+5]-2*support[y]);
  if(d>c2){c2=d;gap=y}
 }
 console.log(shape.size,'%, extremal height and projection, knit gap, profile second difference (mm)',fmt([...Y,...Z,lift,c2]));
 assert(c2<1.85,'Abrupt turn at '+gap+' mm');
 assert(lift>12&&lift<65&&inner-side<16&&inner-side>.5);
 assert(tilt<.12,'Vertical ridge along the centre line');
 assert(X[0]<-40&&X[1]>40&&Z[1]-Z[0]>.45&&Z[1]-Z[0]<4);
 return {height:(Y[0]+Y[1])*.5,projection:inner,centre}
}

const original=profile(baseline),full=profile(relaxed);
assert(full.projection>original.projection+13&&full.height<original.height-10);
for(const d of [-100,100])profile({...baseline,size:d>0?145:50,fullness:d,width:d,drop:d,spacing:-d});
live.setStudioShape(relaxed);
function check(){
 const q=shirt.geometry.attributes.position;
 let peak=0;
 for(const i of list){
  const z=q.getZ(i)-p.getZ(i);
  assert(z>=0&&z<.075);
  peak=Math.max(peak,z)
 }
 assert(peak>.028);
 return peak
}
const values=[];
for(const [stance,frames] of [['stand',5],['walk',28],['reach',21],['lean',22],['sit',30]]){
 for(let i=0;i<frames;i++){
  state.time+=1/30;live.pose(state,{expression:'neutral'},stance,false,0,true);
  values.push(check())
 }
}
const travel=Math.max(...values)-Math.min(...values);
assert(travel>.0002);
live.wear(teal);
assert.equal(shirt.geometry.attributes.position,p);
live.wear(null);
check();
live.dispose();
console.log('PASS independent knit support, shape range, motion and outfit switch. Change in air gap (mm)',travel*1000)

// Conservative central differences over the front field at the corners
// of the morphology range including additional travel in both directions.
let minimum=1;
for(let i=1;i<140;i+=2)for(let j=1073;j<1431;j+=2){
 const x=i*.001,y=j*.001,f=(u,v)=>spread(u-.01,v,.195),p=f(x,y);
 if(!p)continue;
 const wx=1000*(f(x+.0005,y)-f(x-.0005,y)),wy=1000*(f(x,y+.0005)-f(x,y-.0005));
 for(const size of [-.5,0,.45])for(const sign of [-1,1]){
  const g=.105*size+.034*sign,h=(size>0?.35:.174)*size;
  const dx=.009*size+x*g-Math.sign(wx)*.012;
  const dy=-.027*size+h*(y-1.237)-Math.sign(wy)*.025;
  const a=1+g*p,b=1+h*p;
  minimum=Math.min(minimum,a*b+dx*wx*b+dy*wy*a)
 }
}
console.log('Minimum lateral / vertical determinant at new height limits',minimum);
assert(minimum>.12)

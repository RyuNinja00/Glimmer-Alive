import {knuckles} from './hand.js';
import {proportions,templateJoints} from './proportions.js';
import {shadeGraft} from './anatomy.js';
import * as T from './three.js';
import {clamp,mix,smooth} from './rebuild.js';

// Derive all motion pivots from the same sections that supplied the mesh.
// The scanner uses screen-left first, the rig uses the subject's left.
export function rigSurface(surface,face,scan){
 const stage=new T.Group(),bones={},cache=new Map(),indices={},positions={};
 const {geometry:g,groups}=surface,{position:p,color}=g.attributes;
 const weights=new Float32Array(4*p.count),joints=new Uint16Array(4*p.count);
 const {a}=scan,unit=1.72/(a.end-a.top),world=y=>(a.end-y)*unit;
 const shoulder=world(a.s.y),hip=world(a.hip.y),chest=mix(hip,shoulder,.61);
 const axes=[new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1)];
 const V=(...a)=>new T.Vector3(...a);
 function joint(name,parent,point){
  const bone=new T.Bone();bone.name=name;
  (bones[parent]||stage).add(bone);bone.position.copy(point);
  if(parent)bone.position.sub(positions[parent]);
  positions[name]=point;indices[name]=cache.size;
  cache.set(bone,{p:bone.position.clone(),axes});bones[name]=bone
 }
 const section=(group,y)=>{
  const n=(group.count-2)/group.rows;
  let row=group.first;
  while(row+n<group.first+group.count-2&&p.getY(row)>y+(scan.angled?1e-6:0))row+=n;
  return row
 };
 const middle=(group,y)=>{
  const i=section(group,y),n=(group.count-2)/group.rows;
  return V().fromBufferAttribute(p,i).lerp(V().fromBufferAttribute(p,i+n/2),.5)
 };
 const core=groups[0];
 const form=scan.tailored?proportions(scan,g,core.first):null;
 const studio=!!(scan.studio||form);
 joint('hips',null,middle(core,hip));
 joint('spine','hips',middle(core,mix(hip,chest,.41)));
 joint('chest','spine',middle(core,chest));
 joint('upperChest','chest',middle(core,mix(chest,shoulder,.67)));
 joint('neck','upperChest',middle(core,shoulder+.059));
 joint('head','neck',V(face.cx,face.cy-face.unit*.77,face.zEye-face.unit*1.65));
 const fixedHead=new T.Group();
 fixedHead.position.copy(positions.head).negate();bones.head.add(fixedHead);
 function blend(i,A,B,t){
  const k=4*i;
  joints[k]=indices[A];joints[k+1]=indices[B];
  weights[k]=1-t;weights[k+1]=t
 }
 const trunk=['hips','spine','chest','upperChest','neck','head'];
 const spans=[hip+.015,mix(hip,chest,.43),chest,mix(chest,shoulder,.86),shoulder+.068,face.cy-face.unit*1.98];
 for(let i=0;i<core.first+core.count;i++){
  const y=p.getY(i);
  let k=0;
  while(k<4&&y>spans[k+1])k++;
  if(i<core.first)blend(i,'neck','head',smooth(face.cy-face.mm*158,face.cy-face.mm*109,y))
  else blend(i,trunk[k],trunk[k+1],smooth(spans[k],Math.max(spans[k]+.021,spans[k+1]),y))
 }
 const cut=new Uint8Array(p.count),digits=[];
 for(const dir of [-1,1]){
  const side=dir>0?'left':'right',arm=groups[dir>0?2:1],leg=groups[dir>0?4:3];
  const j=(a.p[11].x>a.p[12].x)===(dir>0)?11:12;
  const elbow=world(a.p[j+2].y),wrist=world(a.p[j+4].y)+.014;
  const knee=world(a.p[j+14].y),ankle=world(a.p[j+16].y);
  if(!scan.angled&&!(elbow<shoulder-.045&&wrist<elbow-.045&&wrist>hip-.24&&wrist<hip+.25))throw Error('Use a relaxed standing pose with both wrists visible.');
  const hand=scan.angled?V():middle(arm,wrist),upper=scan.angled?V():middle(arm,shoulder-.021);
  const fore=scan.angled?V():middle(arm,elbow);
  if(!scan.angled&&Math.abs(hand.y-wrist)>.049)throw Error('Show both hands with space between the arms and waist.');
  const end=form?V():middle(leg,ankle),thigh=form?V():middle(leg,hip-.102).setY(hip-.033),shin=form?V():middle(leg,knee);
  if(form){
   const ref=templateJoints(dir);
   for(const [i,v] of [upper,fore,hand,thigh,shin,end].entries())v.set(...ref[i]).multiplyScalar(.001)
  }else if(scan.studio){
   // Remove sleeve thickness from the shoulder pivot and account for
   // the palm being forward of the wrist on the profile photograph.
   upper.x-=dir*.013;fore.x+=dir*.005;
   hand.x+=dir*.012;hand.z-=.022
  }
  joint(side+'Shoulder','upperChest',middle(core,shoulder).lerp(upper,.41));
  joint(side+'UpperArm',side+'Shoulder',upper);
  joint(side+'LowerArm',side+'UpperArm',fore);
  joint(side+'Hand',side+'LowerArm',hand);
  joint(side+'UpperLeg','hips',thigh);
  joint(side+'LowerLeg',side+'UpperLeg',shin);
  joint(side+'Foot',side+'LowerLeg',end);
  joint(side+'Eye','head',face.front(dir*.5,0));
  if(arm)for(let i=arm.first;i<arm.first+arm.count;i++){
   const y=p.getY(i),q=y-wrist;
   if(q<-.004)cut[i]=1;
   if(y>elbow+.102)blend(i,'upperChest',side+'UpperArm',smooth(-.036,.09,shoulder-y));
   else if(y>wrist+.076)blend(i,side+'UpperArm',side+'LowerArm',smooth(-.074,.079,elbow-y));
   else blend(i,side+'LowerArm',side+'Hand',smooth(-.052,.021,-q));
   // Soften the wrist transition. The reconstructed sleeve stays untouched.
   if(q<.088){
    const u=clamp((y-hand.y)/(fore.y-hand.y)),v=1-smooth(0,.078,q);
    const x=mix(hand.x,fore.x,u),z=mix(hand.z,fore.z,u);
    p.setXYZ(i,mix(p.getX(i),x+(p.getX(i)-x)*.975,v),y,mix(p.getZ(i),z+(p.getZ(i)-z)*.90,v));
   }
  }
  if(leg)for(let i=leg.first;i<leg.first+leg.count;i++){
   const y=p.getY(i);
   if(y>knee+.16)blend(i,'hips',side+'UpperLeg',smooth(.045,.192,hip-y));
   else if(y>ankle+.126)blend(i,side+'UpperLeg',side+'LowerLeg',smooth(-.108,.105,knee-y));
   else blend(i,side+'LowerLeg',side+'Foot',smooth(-.089,.036,ankle-y))
  }
  if(studio){
   // Helper rotations share the elbow pivot. Only the fitted
   // surface uses them. Keep the original 52 photo bones intact.
   for(let i=0;i<4;i++)joint(side+'LowerArm'+i,side+'LowerArm',fore.clone());
   joint(side+'LowerArmW',side+'LowerArm',hand.clone());
   knuckles(side,dir,hand,joint);
   continue
  }
  const index=section(arm,wrist+.033);
  const rgb=[color.getX(index),color.getY(index),color.getZ(index)];
  const wx=clamp(Math.abs(p.getX(section(arm,wrist)+19)-hand.x),.014,.031);
  const local=(x,y,z)=>V(hand.x+dir*(.64*x-.71*z),hand.y-y*.94,hand.z+.69*x+.63*z);
  // Palm and five independently tapered chains. Cross sections follow
  // the wrist direction and each distal pad curves toward the palm.
  const palm=side+'Hand';
  digits.push({name:palm,rgb,local,rings:[
   [0,-.019,0,wx*.76,.012],[0,-.005,0,wx*.98,.015],[.002,.014,0,.029,.018],
   [.003,.042,.003,.038,.020],[.005,.067,.005,.036,.017],
   [.004,.079,.006,.031,.014],[.004,.083,.006,.012,.008],[.004,.084,.006,0,0]]});
  for(const [k,name] of ['Index','Middle','Ring','Little','Thumb'].entries()){
   const thumb=k===4;
   const base=thumb?.021:.029-.017*k,len=[.077,.086,.08,.062,.065][k],r=[.0091,.0096,.009,.0077,.0115][k];
   const y=thumb?.027:.068+Math.sin(k*1.7)*.003;
   const center=t=>[base+(thumb?.019*t:(1.39-k)*.0038*t)-.012*t*t,y+len*t,.007+(thumb?.023*t:.002*t+.021*t*t)];
   const part=side+name;
   const joints=[part+'Proximal',part+'Intermediate',part+'Distal'];
   for(const [j,v] of [0,.45,.74].entries())joint(joints[j],j?joints[j-1]:palm,local(...center(v)));
   const rings=[[-.085,.59],[0,1],[.21,1],[.40,.87],[.46,.92],[.62,.78],[.74,.80],[.88,.74],[.95,.62],[.99,.34],[1,0]]
    .map(([t,w])=>[...center(t),r*w,r*w*1.04,t]);
   digits.push({name:palm,joints,rgb,local,rings})
  }
 }
 const clean=[];
 for(let i=0;i<g.index.count;i+=3){
  const [a,b,c]=[g.index.array[i],g.index.array[i+1],g.index.array[i+2]];
  if(!(cut[a]||cut[b]||cut[c]))clean.push(a,b,c)
 }
 g.setIndex(clean);
 g.setAttribute('skinIndex',new T.BufferAttribute(joints,4));
 g.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
 g.computeVertexNormals();shadeGraft(g,face);
 const hands=palms(digits,indices);
 stage.updateMatrixWorld(true);
 const skeleton=new T.Skeleton(Object.values(bones));
 return {studio,form,stage,bones,cache,positions,fixedHead,skeleton,hands}
}

function palms(parts,index){
 const p=[],color=[],ids=[],weights=[],tri=[],N=16;
 for(const {name,joints,rgb,local,rings} of parts){
  for(const [j,[x,y,z,rx,rz,t]] of rings.entries()){
   const d=joints?clamp(t*3-.25,0,2.999):0;
   const links=[name,...joints||[]],k=Math.floor(d),b=smooth(.05,.82,d-k);
   for(let h=0;h<N;h++){
    const a=h*2*Math.PI/N;
    const v=local(x+Math.cos(a)*rx,y,z+Math.sin(a)*rz);
    const m=p.length/3,n=m+(h===N-1?1-N:1);
    p.push(...v.toArray());
    const shade=.87+.10*Math.cos(a-1.4)+.047*Math.sin(j*.87);
    color.push(...rgb.map((c,i)=>c*shade*(i===0?1.07:1)));
    ids.push(index[links[k]],index[links[k+1]||name],0,0);
    weights.push(1-b,b,0,0);
    if(j)tri.push(m-N,m,n-N,n-N,m,n)
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(color,3));
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
 g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
 g.setIndex(tri);g.computeVertexNormals();
 return g
}

// The bundled model has axis-aligned joint bases and metre units. Keep its
// procedural posing separate from the generic VRM importer.
import {walk,duration} from './walk-data.js';
import {Vector3,Quaternion,MathUtils} from './three.js';

const {clamp,smoothstep}=MathUtils;
const sides=['left','right'],digits=['Index','Middle','Ring','Little'];
export const details=['mouthSmileLeft','mouthSmileRight','browOuterUpLeft','browOuterUpRight',
 'cheekSquintLeft','cheekSquintRight','eyeSquintLeft','eyeSquintRight','mouthPressLeft','mouthPressRight'];
const pulse=(t,up,hold,down)=>smoothstep(t,0,up)*(1-smoothstep(t,up+hold,up+hold+down));

// Critical branch adapted from Popmotion spring.ts, MIT, see Motion-LICENSES.
// Use seconds and the exact derivative. Retargeting preserves velocity.
export function glide(a,key,target,dt,rate){
 const v=a.speeds[key]||0,d=a[key]-target,k=v+rate*d;
 const fall=Math.exp(-rate*dt);
 a.speeds[key]=(v-rate*k*dt)*fall;
 a[key]=target+(d+k*dt)*fall
}

// Account for fractional refresh periods. Discard missed slots after stalls.
// Sample the display callback independently of the chosen render frequency.
export function frameDue(clock,ts,studio){
 const delay=ts-clock.prev;
 clock.prev=ts;
 if(!Number.isFinite(delay)||delay>250||delay<0){
  clock.due=ts;clock.start=ts;clock.samples=clock.good=clock.bad=0;clock.slow=false
 }else if(studio){
  clock.samples++;
  if(ts-clock.start>=1000){
   const hz=clock.samples*1000/(ts-clock.start);
   clock.good=hz>52?clock.good+1:0;
   clock.bad=hz<39?clock.bad+1:0;
   if(clock.bad>=2)clock.slow=true;
   if(clock.good>=4)clock.slow=false;
   clock.start=ts;clock.samples=0
  }
 }
 if(ts+.5<clock.due)return false;
 const step=1000/(studio&&!clock.slow?60:30);
 clock.due+=step*Math.max(1,1+Math.floor((ts+.5-clock.due)/step));
 return true
}

// Cache only at a pose change. Spherical interpolation takes the short
// arc and the quintic envelope has zero acceleration at both ends.
export function capturePose(m,camera){
 const from=[];
 for(const [bone] of m.cache)from.push([bone,bone.position.clone(),bone.quaternion.clone()]);
 const origin=camera.position.clone();
 let time=0;
 return dt=>{
  time+=dt;
  const t=clamp(time/.42,0,1),mix=(1-t)**3*(1+3*t+6*t*t);
  if(t===1)return false;
  for(const [bone,p,q] of from){
   bone.position.lerp(p,mix);bone.quaternion.slerp(q,mix)
  }
  camera.position.lerp(origin,mix);
  return true
 }
}

// The offset-velocity term of critically damped inertialization, after
// Daniel Holden's Motion-Matching / spring.h (MIT, Motion-LICENSES.txt).
// Combine a finite quintic crossfade with the decaying tangent of the
// actual displayed trajectory. A second interruption samples that blend.
export function poseHistory(cache){
 const samples=Array.from(cache.keys(),bone=>({bone,p:new Vector3(),q:new Quaternion(),
  velocity:new Vector3(),spin:new Vector3()}));
 const inverse=new Quaternion(),delta=new Quaternion();
 function record(dt,reset){
  if(!reset&&!dt)return;
  for(const {bone,p,q,velocity,spin} of samples){
   if(reset){
    velocity.setScalar(0);spin.setScalar(0)
   }else{
    velocity.subVectors(bone.position,p).multiplyScalar(1/dt);
    inverse.copy(q).invert();
    delta.multiplyQuaternions(bone.quaternion,inverse);
    // Quaternion logarithm in the parent's frame, shortest arc.
    const d=delta.w<0?-1:1;
    spin.set(d*delta.x,d*delta.y,d*delta.z);
    const n=spin.length();
    if(n>1e-12)spin.multiplyScalar(2*Math.atan2(n,Math.abs(delta.w))/(n*dt))
   }
   p.copy(bone.position);q.copy(bone.quaternion)
  }
 }
 function start(){
  const from=samples.map(({bone,p,q,velocity,spin})=>({
   bone,p:p.clone(),q:q.clone(),velocity:velocity.clone(),speed:spin.length(),axis:spin.clone().normalize()
  }));
  const rotation=new Quaternion(),turn=new Quaternion();
  return (elapsed,weight)=>{
   const lead=elapsed*Math.exp(-10*elapsed);
   for(const {bone,p,q,velocity,speed,axis} of from){
    bone.position.lerp(p,1-weight).addScaledVector(velocity,lead*(1-weight));
    rotation.copy(q);
    if(speed>1e-10)rotation.premultiply(turn.setFromAxisAngle(axis,speed*lead));
    bone.quaternion.slerp(rotation,1-weight)
   }
  }
 }
 return {record,start}
}

// Interpolating two valid knee bends may still push the feet through
// the floor. Use the blended pelvis and fade the walking targets in
// ankle space. The other poses keep the same two ground contacts.
function proceduralStep(phase,step){
 const lift=step*Math.max(0,-Math.sin(phase))**2;
 return {z:step*.099*Math.cos(phase),lift:.057*lift,pitch:lift*(.15-.29*Math.cos(phase))}
}

export function ground(rig,time,amount,captured=rig.captured?amount:0){
 const hip=rig.bones.hips;
 const shift=hip.position.clone().sub(rig.cache.get(hip).p);
 const feet=captured&&rig.sole?steps(rig,gait(time),captured,time):null;
 // Both clips advance during a switch, even if the user interrupts
 // it. Blend the two target paths before solving the leg chains.
 if(feet&&amount>captured){
  for(const [i,foot] of feet.entries()){
   const other=proceduralStep(time*5.18+Math.PI*i,amount-captured);
   foot.z+=other.z;foot.lift+=other.lift;foot.pitch+=other.pitch
  }
 }
 plant(rig.bones,shift,amount?5.18*time:null,amount,feet)
}


// Related work on twist along a bone by Jacobson & Sorkine (2011)
// https://igl.ethz.ch/projects/skinning/stretchable-twistable-bones/
// Keep twist away from the bending crease. Project a quaternion
// onto the elbow-to-wrist axis and unwrap to the shorter angle.
export function forearms(rig){
 for(const side of sides){
  const b=rig.bones,hand=b[side+'Hand'];
  const axis=hand.position.clone().normalize();
  function twist(q){
   const d=axis.x*q.x+axis.y*q.y+axis.z*q.z;
   return 2*Math.atan2(q.w<0?-d:d,Math.abs(q.w))
  }
  const a=-.82*twist(b[side+'LowerArm'].quaternion);
  const z=.79*twist(hand.quaternion);
  for(let i=0;i<=3;i++){
   b[side+'LowerArm'+i].quaternion.setFromAxisAngle(axis,a+(z-a)*i/3)
  }
  b[side+'LowerArmW'].quaternion.copy(b[side+'LowerArm3'].quaternion).slerp(hand.quaternion,.5);
 }
}

// Solve the wrist with the elbow pole outside the ribs. Distribute
// pronation along the arm, keeping the heel of the hand over the thigh.
function reachLap(rig,side,goal,aim){
 const b=rig.bones,sgn=side==='left'?1:-1;
 const arm=b[side+'UpperArm'],elbow=b[side+'LowerArm'],hand=b[side+'Hand'];
 const parent=arm.parent.getWorldQuaternion(new Quaternion()).invert();
 const axis=goal.clone().sub(arm.getWorldPosition(new Vector3()));
 const span=axis.length(),upper=elbow.position.length(),lower=hand.position.length();
 axis.normalize();
 const along=clamp((span*span+upper*upper-lower*lower)/(2*span),0,upper);
 const pole=new Vector3(.81*sgn,0,-1).projectOnPlane(axis).normalize();
 const bend=pole.multiplyScalar(Math.sqrt(upper*upper-along*along)).addScaledVector(axis,along);
 const swing=(from,to)=>new Quaternion().setFromUnitVectors(from.clone().normalize(),to.normalize());
 const upperQ=swing(elbow.position,bend.clone());
 const lowerQ=swing(hand.position,axis.multiplyScalar(span).sub(bend));
 // The native hand has its own pitch and thumb opposition at rest.
 // Infer its palm frame from the actual knuckles before aiming at the lap.
 let long=new Vector3(0,-1,0),dorsal=new Vector3(sgn*Math.sqrt(1-.31*.31),0,-.31);
 if(rig.native){
  long=b[side+'MiddleProximal'].position.clone().normalize();
  const across=b[side+'IndexProximal'].position.clone().sub(b[side+'LittleProximal'].position);
  dorsal.crossVectors(across,long).normalize().multiplyScalar(sgn)
 }
 const palm=swing(long,aim);
 dorsal.applyQuaternion(palm);
 const back=new Vector3(sgn*.32,1,0).projectOnPlane(aim);
 palm.premultiply(swing(dorsal,back));
 function twist(q,link,fraction){
  const r=q.clone().invert().multiply(palm);
  const a=link.clone().normalize(),s=a.x*r.x+a.y*r.y+a.z*r.z;
  q.multiply(new Quaternion().setFromAxisAngle(a,2*fraction*Math.atan2(r.w<0?-s:s,Math.abs(r.w))))
 }
 twist(upperQ,elbow.position,.31);twist(lowerQ,hand.position,.8);
 arm.quaternion.multiplyQuaternions(parent,upperQ);
 elbow.quaternion.copy(upperQ).invert().multiply(lowerQ);
 hand.quaternion.copy(lowerQ).invert().multiply(palm)
}

// Both feet and both knees have stationary targets in the seated
// pose. Measure the actual fitted lap once, including any photo warp.
// Rasterize just the upward envelope under the hands. No persistent
// copies of the individual's mesh or depth field are required.
function lapHeights(mesh){
 const g=mesh.geometry,{skinPoint:p,cut,position}=g.attributes;
 const step=300,W=220,H=168;
 const depth=new Float32Array(W*H).fill(-Infinity),point=new Vector3();
 const out=new Float32Array(p.count*3),ids=g.index.array;
 const cx=W/2,cz=H*.65;
 for(let i=0;i<p.count;i++){
  if(cut.getW(i)===1||p.getY(i)<.4||p.getY(i)>.823)continue;
  const v=mesh.applyBoneTransform(i,point.fromBufferAttribute(position,i));
  out[i*3]=v.x*step+cx;out[i*3+1]=v.y;out[i*3+2]=v.z*step+cz
 }
 for(let i=0;i<ids.length;i+=3){
  const a=3*ids[i],b=3*ids[i+1],c=3*ids[i+2];
  if(!out[a]||!out[b]||!out[c])continue;
  const x=out[a],z=out[a+2],y=out[a+1];
  const u=out[b]-x,v=out[b+2]-z,s=out[c]-x,t=out[c+2]-z;
  const d=u*t-v*s;
  if(Math.abs(d)<1e-7)continue;
  const hiX=Math.min(W-1,Math.floor(x+Math.max(0,u,s)));
  const hiZ=Math.min(H-1,Math.floor(z+Math.max(0,v,t)));
  const loX=Math.max(0,Math.ceil(x+Math.min(0,u,s)));
  const loZ=Math.max(0,Math.ceil(z+Math.min(0,v,t)));
  for(let j=loZ;j<=hiZ;j++)for(let k=loX;k<=hiX;k++){
   const h=((k-x)*t-(j-z)*s)/d,l=((j-z)*u-(k-x)*v)/d;
   if(h<0||l<0||h+l>1)continue;
   const id=j*W+k;
   depth[id]=Math.max(depth[id],y+h*(out[b+1]-y)+l*(out[c+1]-y))
  }
 }
 const gap=[Infinity,Infinity];
 for(let i=0;i<p.count;i++){
  if(cut.getW(i)!==1||p.getY(i)>.98)continue;
  const v=mesh.applyBoneTransform(i,point.fromBufferAttribute(position,i));
  const x=v.x*step+cx,z=v.z*step+cz,j=Math.floor(z),k=Math.floor(x);
  if(k<0||j<0||k>=W-1||j>=H-1)continue;
  const id=j*W+k,f=x-k,h=z-j;
  const y=(1-h)*(depth[id]*(1-f)+depth[id+1]*f)+h*(depth[id+W]*(1-f)+depth[id+W+1]*f);
  const side=+(p.getX(i)<0);
  if(Number.isFinite(y))gap[side]=Math.min(gap[side],v.y-y)
 }
 return gap.map(d=>Number.isFinite(d)?clamp(.0027-d,-.028,.044):0)
}
export function seated(rig,mesh,flounce){
 function pose(correction){
  for(const [i,side] of sides.entries()){
   const sign=i?-1:1;
   const knee=rig.bones[side+'LowerLeg'].getWorldPosition(new Vector3());
   const aim=new Vector3(-.33*sign,flounce?-.225:rig.native?-.093:-.186,1).normalize();
   const goal=knee.add(new Vector3(.031*sign,flounce?.146:.131+(correction?.[i]||0),-.134));
   reachLap(rig,side,goal,aim)
  }
 }
 if(!rig.lap&&!flounce){
  pose();forearms(rig);rig.stage.updateMatrixWorld(true);
  rig.lap=lapHeights(mesh)
 }
 pose(rig.lap)
}

// Inspired by three.ws agent-3d's look-at and idle controllers. The stage
// here only orbits about Y, so the target in model space is the inverse
// orbit. Unwind through the profile and leave rear views alone.
export function orbitGaze(yaw){
 const turn=Math.atan2(-Math.sin(yaw),Math.cos(yaw));
 return clamp(turn,-.30,.30)*(1-smoothstep(Math.abs(turn),.47,1.39))
}

// An intentional look briefly wins over random glances. Speech may postpone
// an upcoming blink once, but never reopens a lid partway through closure.
export function focus(a,speech=false){
 a.focusUntil=a.time+(speech?.72:.46);
 if(speech&&a.blinkAt>a.time&&a.blinkAt<a.time+.62)a.blinkAt=a.time+.62
}

// Schedule attention changes in seconds. Short fixations are independent of
// longer glances away. The eyes lead the head on both departure and return.
// Background: Andrist et al., Conversational Gaze Aversion for Virtual Agents
// https://pages.cs.wisc.edu/~bilge/pubs/2013/IVA13-Andrist.pdf
export function attention(a){
 const {time,random}=a;
 // Draw each random value in event order, including when two deadlines
 // share a render frame. This keeps the same seed reproducible across rates.
 while(true){
  const next=Math.min(a.glanceAt,a.fixAt,a.blinkAt+a.blinkDuration);
  if(next>time)break;
  if(next===a.glanceAt){
   if(!a.glance&&a.focusUntil>next){a.glanceAt=a.focusUntil;continue}
   // Bring an imminent blink forward to mask part of the gaze shift.
   if(a.blinkAt>next&&a.blinkAt-next<.82)a.blinkAt=next;
   if(a.glance){
    a.glance=0;a.returned=next;
    a.glanceAt+=2.8+random()*4.2
   }else{
    a.glance=(random()<.5?-1:1)*(.083+.062*random());
    a.glanceAt+=.34+random()*.43
   }
  }else if(next===a.fixAt){
   const x=(random()-.5)*.034,y=(random()-.57)*.021;
   if(a.speeds){a.microX=x;a.microY=y}
   else{a.fixX=x;a.fixY=y}
   a.fixAt+=.32+random()*.98
  }else{
   const repeat=!a.repeat&&random()<.095;
   a.blinkAt=next+(repeat ? .105+.065*random() : 2.05+3.9*random());
   a.repeat=repeat;a.blinkDuration=.153+random()*.078
  }
 }
 // Quick lid closure, short full contact, slower reopening.
 return pulse(time-a.blinkAt,.054,.023,a.blinkDuration-.077)
}

// Uniform circular cubic. The period and all phase offsets come from
// the captured strides. Scale the excursions for a stationary preview.
export function gait(time){
 const u=(time/duration%1+1)%1*48,i=Math.floor(u),t=u-i;
 const pose={};
 for(const key in walk){
  const v=walk[key],a=v[(i+47)%48],b=v[i],c=v[(i+1)%48],d=v[(i+2)%48];
  pose[key]=.0001*(b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a))))
 }
 return pose
}

// Rotation about the ankle would drive the toe into the ground at
// heel-off. Cache the support function of the actual soles. Use the
// same table when entering and leaving a stride.
export function supportFoot(rig,p){
 const soles=[],rolls=[];
 for(const side of sides){
  const o=rig.positions[side+'Foot'],h=new Float64Array(81).fill(-Infinity);
  const pts=[];
  for(let i=0;i<p.count;i++)if(p.getY(i)<.081&&p.getX(i)*o.x>0)
   pts.push(p.getY(i)-o.y,p.getZ(i)-o.z);
  for(let i=0;i<h.length;i++){
   const angle=(i-40)*.01,s=Math.sin(angle),c=Math.cos(angle);
   for(let j=0;j<pts.length;j+=2)h[i]=Math.max(h[i],pts[j+1]*s-pts[j]*c-o.y)
  }
  soles.push(h);rolls.push(rollPath(h,o.y))
 }
 rig.roll=(side,angle)=>rolls[+(side==='right')](angle);
 rig.sole=(side,angle)=>{
  const h=soles[+(side==='right')],u=clamp(40+angle*100,0,79.999),i=Math.floor(u);
  return h[i]+(h[i+1]-h[i])*(u-i)
 }
}

// Integrate the sole support height with respect to the pitch angle.
// At the lowest point dz/d(angle) = -height for a rotation about X.
// Moving the ankle by the opposite amount lets the foot roll on the
// same moving ground plane without sliding under load.
function rollPath(h,offset){
 const shift=new Float64Array(h.length);
 for(let i=1;i<h.length;i++)shift[i]=shift[i-1]+.005*(2*offset+h[i]+h[i-1]);
 return angle=>{
  const u=clamp(40+angle*100,0,79.999),i=Math.floor(u);
  return shift[i]+(shift[i+1]-shift[i])*(u-i)-shift[40]
 }
}
function steps(rig,pose,amount,time){
 // Keep the same landing lanes across different fitting stances.
 const spacing=rig.positions.leftFoot.x-rig.positions.rightFoot.x;
 const narrow=clamp((spacing-.137576)*.5,0,.084);
 return sides.map((side,id)=>{
  const suffix=id?'R':'L';
  const roll=pose['heelRoll'+suffix];
  // The two soles have finite thickness and a rounded toe. Scale
  // dorsiflexion and push-off separately to match their support arcs.
  const pitch=amount*(roll<0?.164:.356)*roll*smoothstep(Math.abs(roll),.024,.089);
  const gap=Math.min(pose['heel'+suffix],pose['toe'+suffix]);
  const phase=((time/duration+.15+.5*id)%1+1)%1-.15;
  // Compact in-place replay. Phase-lock the measured stride and the
  // rolling contact path only during load, not during free swing.
  const scale=.0058;
  const recorded=.0425+scale*pose['stride'+suffix];
  const speed=124*scale;
  const track=speed*duration*(.337-phase)+rig.roll(side,pitch);
  const lock=smoothstep(phase,-.068,.027)*(1-smoothstep(phase,.583,.81));
  const z=recorded+(track-recorded)*lock;
  const knee=Math.hypot(.012,.96*pose['knee'+suffix]);
  const weight=smoothstep(phase,-.147,.093)*(1-smoothstep(phase,.353,.593));
  return {knee,weight,pitch,amount,x:(id?1:-1)*narrow*amount,z:z*amount,
   lift:rig.sole(side,pitch)+.0057*amount*gap*smoothstep(gap,.78,1.84)}
 })
}

function softMaximum(a,b,k){
 return Math.max(a,b)+Math.log1p(Math.exp(-k*Math.abs(a-b)))/k
}
// Solve a two-link chain geometrically in the pelvis parent's frame. The
// ankle remains at its rest point as the pelvis shifts. A forward knee pole
// selects the bend plane even on a nearly straight leg. Related derivation:
// https://theorangeduck.com/page/simple-two-joint
function plant(bones,shift,phase=null,step=1,feet=null){
 const pelvis=bones.hips;
 // Lower the pelvis just enough to keep both targets in reach. A soft
 // maximum prevents a knee snap when support switches to the other leg.
 if(feet){
  let target=0,limit=-1;
  for(let i=0;i<2;i++){
   const side=sides[i],hip=bones[side+'UpperLeg'],knee=bones[side+'LowerLeg'],foot=bones[side+'Foot'];
   const top=hip.position.clone().applyQuaternion(pelvis.quaternion).add(shift);
   const axis=hip.position.clone().add(knee.position).add(foot.position).sub(top);
   axis.x+=feet[i].x;axis.z+=feet[i].z;axis.y+=feet[i].lift;
   const a=knee.position.length(),b=foot.position.length(),sq=axis.x*axis.x+axis.z*axis.z;
   const length=a+b-.00021;
   const excess=-axis.y-Math.sqrt(Math.max(0,length*length-sq));
   limit=softMaximum(limit,excess,680);
   // Infer hip height from the captured flexion and our own leg
   // lengths. Transfer the load continuously to the next support.
   const {weight,knee:flex}=feet[i];
   target+=weight*(-axis.y-Math.sqrt(Math.max(0,a*a+b*b+2*a*b*Math.cos(flex)-sq)))
  }
  // Transitions have already blended the hip trajectory. Correct
  // reach here without applying the motion a second time.
  const drop=softMaximum(phase===null?.83*target:0,limit,825);
  shift.y-=drop;pelvis.position.y-=drop
 }
 for(const side of sides){
  const thigh=bones[side+'UpperLeg'],shin=bones[side+'LowerLeg'],boot=bones[side+'Foot'];
  const top=thigh.position.clone().applyQuaternion(pelvis.quaternion).add(shift);
  const axis=thigh.position.clone().add(shin.position).add(boot.position).sub(top);
  // The procedural step uses a flat support phase. The measured motion
  // pivots over the support point of the fitted sole.
  let pitch=0;
  if(feet){
   const target=feet[+(side==='right')];
   axis.x+=target.x;pitch=target.pitch;axis.y+=target.lift;axis.z+=target.z
  }else if(phase!==null){
   const target=proceduralStep(phase+(side==='left'?0:Math.PI),step);
   axis.z+=target.z;axis.y+=target.lift;pitch=target.pitch
  }
  const span=axis.length(),upper=shin.position.length(),lower=boot.position.length();
  axis.normalize();
  const along=(span*span+upper*upper-lower*lower)/(2*span);
  const height=Math.sqrt(Math.max(0,upper*upper-along*along));
  const spread=.065+.039*(feet?feet[0].amount:0);
  const pole=new Vector3(side==='left'?spread:-spread,0,1).projectOnPlane(axis).normalize();
  const knee=pole.multiplyScalar(height).addScaledVector(axis,along);
  const hipTurn=new Quaternion().setFromUnitVectors(shin.position.clone().normalize(),knee.clone().normalize());
  const kneeTurn=new Quaternion().setFromUnitVectors(boot.position.clone().normalize(),axis.multiplyScalar(span).sub(knee).normalize());
  thigh.quaternion.copy(pelvis.quaternion).invert().multiply(hipTurn);
  shin.quaternion.copy(hipTurn).invert().multiply(kneeTurn);
  boot.quaternion.copy(kneeTurn).invert();
  if(pitch)boot.rotateX(pitch)
 }
}

// Apply after the static fit pose is restored and measured. All offsets are
// relative to that pose, including the current tailored limb lengths.
export function moveBody(m,a,stance,held,flounce=false){
 const b=m.bones,t=held?0:a.time,stand=stance==='stand';
 const phase=1.39*t+.23*Math.sin(.49*t)+.14*Math.sin(.89*t);
 const breath=Math.sin(phase+.17*Math.cos(phase))*(.88+.12*Math.sin(.71*t));
 const walking=stance==='walk',stride=held?.46:5.18*t;
 const captured=walking&&m.captured&&m.sole?gait(held?.08:t):null;
 const shift=captured?0:walking?.65*Math.sin(stride):stand?Math.tanh(1.18*Math.sin(.61*t+.84)+.49*Math.sin(.95*t+.23)):0;
 const sway=.009*Math.sin(.81*t+.4)+.005*Math.sin(1.3*t-.33);
 if(stand){
  const offset=new Vector3((m.studio?.016:.025)*shift,-.0036-.001*shift*shift,.003*Math.sin(.88*t));
  b.hips.position.add(offset);
  b.hips.rotateZ(.038*shift).rotateY(-.044*shift);
  plant(b,offset)
 }else if(captured){
  const step=new Vector3(.0063*captured.sway,-.026+.0056*captured.lift,0);
  b.hips.position.add(step);
  const roll=captured.roll*.62,yaw=captured.yaw*.68;
  b.hips.rotateZ(roll).rotateY(yaw);
  plant(b,step,null,1,steps(m,captured,1,held?.08:t));
  const turn=captured.turn-yaw,tilt=captured.rock-roll;
  b.spine.rotateZ(.46*tilt).rotateY(.34*turn).rotateX(.035+.6*captured.lean);
  b.chest.rotateZ(.54*tilt).rotateY(.66*turn).rotateX(.4*captured.lean);
  b.neck.rotateZ(-.63*captured.rock).rotateY(-.57*captured.turn)
 }else if(walking){
  const step=new Vector3(.025*shift,-.016-.006*Math.cos(2*stride),0);
  b.hips.position.add(step);
  b.hips.rotateZ(.048*shift).rotateY(-.072*Math.cos(stride));
  plant(b,step,stride);
  b.chest.rotateY(.126*Math.cos(stride-.23))
 }
 // Oppose the pelvis through the trunk. The lower ribs lead the clavicles.
 b.spine.rotateZ(-.006*shift+sway).rotateY(.063*shift).rotateX(.013*breath);
 b.chest.rotateZ(-.022*shift).rotateX(-.021*breath);
 b.upperChest.rotateZ(-.021*shift).rotateY(.017*shift+.009*Math.sin(.83*t)).rotateX(-.005*breath);
 b.chest.position.y+=.0019*breath;
 b.neck.rotateX(.01*breath).rotateZ(.013*shift-.42*sway);
 const inhale=Math.sin(phase-.29);
 for(const side of sides){
  const dir=side==='left'?1:-1;
  const follow=Math.sin(.78*t+dir*.9);
  const lift=.019*inhale-.017+dir*(.006*follow+.004*shift);
  b[side+'Shoulder'].rotateZ(dir*lift).rotateY(dir*(.016*breath-.013));
  if(captured){
   const k=dir===1?'L':'R';
   const arm=b[side+'UpperArm'],elbow=b[side+'LowerArm'];
   // The measured flexion and counter-swing lag one another. Preserve
   // that timing while leaving room for the widest supported flounce.
   const out=.01*captured['armOut'+k],reach=.01*captured['reach'+k];
   arm.rotateZ(dir*((flounce?.032:.003)-lift+.73*out/.23)-captured.rock-.84*sway);
   elbow.rotateZ(dir*.73*(reach-1.9*out)/.225);
   arm.rotateX(.21+.70*captured['swing'+k]);
   elbow.rotateX(-.082+.63*captured['flex'+k]);
   b[side+'Hand'].rotateX(.092*captured['flex'+k]).rotateY(.073*dir)
  }else if(walking){
   const swing=dir*Math.cos(stride-.18);
   // Keep the thumb path outside the moving hem. Compensate for the
   // clavicle and lateral trunk lean before adding the forward swing.
   if(flounce)b[side+'UpperArm'].rotateZ(dir*(.016-lift)+.042*shift-.9*sway);
   b[side+'UpperArm'].rotateOnAxis(m.cache.get(b[side+'UpperArm']).axes[0],.235*swing);
   const elbow=b[side+'LowerArm'];
   elbow.rotateOnAxis(m.cache.get(elbow).axes[0],-.15+.115*swing)
  }
  if(stand){
   const arm=b[side+'UpperArm'],elbow=b[side+'LowerArm'];
   // Counter the shoulder lift so the hands stay clear of the hips.
   const clear=m.draft?.meshes.length||m.shell?.key==='sweater';
   arm.rotateZ(dir*((clear?.047:.008)-lift)+.015*shift-.75*sway);
   // Let one hand float just forward of the skirt. Counter the wrist
   // when the forearm flexes so the fingertips fall towards the thigh.
   const bend=.061+.039*dir+.032*Math.sin(.91*t+dir*.36);
   elbow.rotateOnAxis(m.cache.get(elbow).axes[0],-bend);
   arm.rotateX((m.studio?-.08-dir*.01:.084+dir*.056)+.039*follow+.014*breath);
   elbow.rotateX((m.studio?.082:-.092)-.044*dir-.03*Math.sin(.78*t+dir*.9-.5));
   elbow.rotateZ(-dir*(m.studio?.008:.079));
   b[side+'Hand'].rotateY(.063*dir+.036*follow).rotateX(-.018*inhale)
  }
  if(stance==='sit'&&!m.studio){
   const wrist=b[side+'Hand'],elbow=b[side+'LowerArm'];
   // A hem supported on the lap sits above the natural leg surface.
   const draped=!!m.shell?.restore;
   elbow.rotateOnAxis(m.cache.get(elbow).axes[0],draped ? -.024 : .083);
   wrist.rotateOnAxis(m.cache.get(wrist).axes[0],draped ? -.36 : -.22);
   // Pronation spreads across the forearm and wrist. Both palms face the lap.
   b[side+'LowerArm'].rotateX(.5);
   wrist.rotateX(.62)
  }
  const curl=(stance==='sit'&&m.studio?.09:1)*(.036*Math.sin(.92*t+dir*1.8)+.018*Math.sin(1.87*t));
  if(m.native){
   // The native rest pose already includes a gentle curl. Flex around
   // a palmar axis with a short lag from index to little finger.
   const sit=stance==='sit',reach=stance==='reach';
   const swing=walking?dir*Math.sin(stride-.45):0;
   b[side+'Hand'].rotateX(.041*swing).rotateZ(-dir*(.021*breath+.023*swing));
   digits.forEach((digit,i)=>{
    const name=side+digit;
    const phase=walking?dir*.045*Math.sin(stride-.13*i):.016*Math.sin(1.62*t-.23*i);
    const flex=(sit?-.10:reach?-.081:walking?.060:.032)+phase+curl*.66;
    const axis=new Vector3(0,dir*.26,-dir*.966);
    b[name+'Proximal'].rotateX((i-1.5)*(reach?.038:.013)).rotateOnAxis(axis,flex);
    b[name+'Intermediate'].rotateOnAxis(axis,1.12*flex+.009*i);
    b[name+'Distal'].rotateOnAxis(axis,.58*flex)
   });
   b[side+'ThumbProximal'].rotateX(.026*swing+(reach?-.09:.019)).rotateY(-dir*curl);
   b[side+'ThumbIntermediate'].rotateX(curl+.016*swing);
   b[side+'ThumbDistal'].rotateX(.55*curl);
   continue
  }
  digits.forEach((digit,i)=>{
   const finger=side+digit;
   const root=b[finger+'Proximal'];
   root.rotateOnAxis(m.cache.get(root).axes[0],m.studio?.034-.046*i:.053-.082*i);
   root.rotateZ(-dir*(curl+.042*(i-1)));
   b[finger+'Intermediate'].rotateZ(-dir*(.7*curl+.029*i));
   b[finger+'Distal'].rotateZ(-dir*(.055+.016*i+.32*curl))
  });
  const thumb=b[side+'ThumbProximal'];
  thumb.rotateOnAxis(m.cache.get(thumb).axes[0],.18);
  thumb.rotateZ(-dir*(.07+.5*curl))
 }
}

// The head turn unfolds over the shoulders. Counter-rotate the eyes in the
// avatar frame so posture changes do not push the gaze off its target.
export function moveFace(m,a,look,held,value){
 const b=m.bones,t=held?0:a.time,auto=look.expression==='auto';
 const soft=auto?(a.face.happy||0)+.35*(a.face.relaxed||0):0;
 const age=held?Infinity:t-a.returned;
 const lift=pulse(age,.19,.09,.39),smile=pulse(age-.11,.36,.29,.81);
 const tilt=look.pose==='inquisitive'?.095:look.pose==='gentle'?-.066:0;
 const turn=(auto?.047+a.roll*.37:0)+a.headX+.029*Math.sin(t*.73)+.012*Math.sin(t*1.14);
 const roll=tilt||a.roll+.017*Math.sin(.89*t)-soft*.058*smile;
 const nod=(look.pose==='gentle'?.05:a.pitch)+a.headY+.013*Math.sin(t*1.31)+.042*soft+.042*soft*lift;
 b.neck.rotateY(turn*.34).rotateZ(roll*.33).rotateX(nod*.4);
 b.head.rotateY(turn*.66).rotateZ(roll*.67).rotateX(nod*.6);
 const orient=b.head.quaternion.clone();
 for(let p=b.head.parent;p&&p!==m.stage;p=p.parent)orient.premultiply(p.quaternion);
 orient.invert();
 const x=held?0:a.eyeX+a.fixX,y=.039+(held?0:a.eyeY+a.fixY);
 for(const side of sides){
  const dir=side==='left'?1:-1;
  const eye=b[side+'Eye'];
  eye.quaternion.copy(orient);
  eye.rotateY(x-dir*.014).rotateX(y)
 }
 if(!auto)return;
 // Ease the resting lids into a full blink, with less coverage on an upward
 // glance. Preserve deliberately widened eyes and all manual expressions.
 const open=1-smoothstep(a.face.surprised||0,.08,.21);
 const rest=clamp(.085+(y-.039)*.68,.025,.16);
 value.blink+=(1-value.blink)*open*rest;
 const warmth=clamp(soft,0,.72),lip=warmth*(1-a.mouth);
 // The preset smile already includes both cheek creases and a squint.
 // Leave room for the independent smile controls and the following blink.
 if(value.happy)value.happy*=.76;
 const lids=1-value.blink,settle=.5+.5*Math.sin(.99*t+.7);
 value.mouthSmileLeft=lip*(.32+.07*settle+.24*smile);
 value.mouthSmileRight=lip*(.09+.08*settle+.15*smile);
 value.cheekSquintLeft=warmth*(.13+.17*smile);
 value.cheekSquintRight=warmth*(.10+.12*smile);
 value.browOuterUpLeft=warmth*(.19+.11*settle+.48*lift);
 value.browOuterUpRight=warmth*.12*lift;
 value.eyeSquintLeft=lids*(.032+warmth*(.12+.12*smile));
 value.eyeSquintRight=lids*(.024+warmth*(.10+.11*smile));
 value.mouthPressLeft=value.mouthPressRight=.07*lip*(1-smile)
}

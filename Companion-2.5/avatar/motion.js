// The bundled model has axis-aligned joint bases and metre units. Keep its
// procedural posing separate from the generic VRM importer.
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

// Solve a two-link chain geometrically in the pelvis parent's frame. The
// ankle remains at its rest point as the pelvis shifts. A forward knee pole
// selects the bend plane even on a nearly straight leg. Related derivation:
// https://theorangeduck.com/page/simple-two-joint
function plant(bones,shift,phase=null){
 const pelvis=bones.hips;
 for(const side of sides){
  const thigh=bones[side+'UpperLeg'],shin=bones[side+'LowerLeg'],boot=bones[side+'Foot'];
  const top=thigh.position.clone().applyQuaternion(pelvis.quaternion).add(shift);
  const axis=thigh.position.clone().add(shin.position).add(boot.position).sub(top);
  // Walk is a stationary fitting preview. The loaded boot stays level
  // while the opposite knee swings forward and then extends for contact.
  let pitch=0;
  if(phase!==null){
   const cycle=phase+(side==='left'?0:Math.PI);
   const lift=Math.max(0,-Math.sin(cycle))**2;
   axis.z+=.099*Math.cos(cycle);
   axis.y+=.057*lift;
   pitch=lift*(.15-.29*Math.cos(cycle))
  }
  const span=axis.length(),upper=shin.position.length(),lower=boot.position.length();
  axis.normalize();
  const along=(span*span+upper*upper-lower*lower)/(2*span);
  const height=Math.sqrt(Math.max(0,upper*upper-along*along));
  const pole=new Vector3(side==='left'?.065:-.065,0,1).projectOnPlane(axis).normalize();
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
export function moveBody(m,a,stance,held){
 const b=m.bones,t=held?0:a.time,stand=stance==='stand';
 const phase=1.39*t+.23*Math.sin(.49*t)+.14*Math.sin(.89*t);
 const breath=Math.sin(phase+.17*Math.cos(phase))*(.88+.12*Math.sin(.71*t));
 const walking=stance==='walk',stride=held?.46:5.18*t;
 const shift=walking?.65*Math.sin(stride):stand?Math.tanh(1.18*Math.sin(.61*t+.84)+.49*Math.sin(.95*t+.23)):0;
 const sway=.009*Math.sin(.81*t+.4)+.005*Math.sin(1.3*t-.33);
 if(stand){
  const offset=new Vector3(.025*shift,-.0036-.001*shift*shift,.003*Math.sin(.88*t));
  b.hips.position.add(offset);
  b.hips.rotateZ(.038*shift).rotateY(-.044*shift);
  plant(b,offset)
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
  if(walking){
   const swing=dir*Math.cos(stride-.18);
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
   arm.rotateX(.084+dir*.056+.039*follow+.014*breath);
   elbow.rotateX(-.092-.044*dir-.03*Math.sin(.78*t+dir*.9-.5));
   elbow.rotateZ(-dir*.079);
   b[side+'Hand'].rotateY(.063*dir+.036*follow).rotateX(-.018*inhale)
  }
  if(stance==='sit'){
   const wrist=b[side+'Hand'],elbow=b[side+'LowerArm'];
   // A hem supported on the lap sits above the natural leg surface.
   const draped=!!m.shell?.restore;
   elbow.rotateOnAxis(m.cache.get(elbow).axes[0],draped ? -.024 : .083);
   wrist.rotateOnAxis(m.cache.get(wrist).axes[0],draped ? -.36 : -.22);
   // Pronation spreads across the forearm and wrist. Both palms face the lap.
   b[side+'LowerArm'].rotateX(.5);
   wrist.rotateX(.62)
  }
  const curl=.036*Math.sin(.92*t+dir*1.8)+.018*Math.sin(1.87*t);
  digits.forEach((digit,i)=>{
   const finger=side+digit;
   const root=b[finger+'Proximal'];
   root.rotateOnAxis(m.cache.get(root).axes[0],.053-.082*i);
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

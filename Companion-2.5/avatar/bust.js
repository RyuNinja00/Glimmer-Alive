// Secondary motion in the local frame of the upper chest. Lengths are
// metres, time is seconds and size is relative to the authored projection.
import {Vector3,Quaternion} from './three.js';
import {clamp} from './rebuild.js';

export const sizeRange=[50,145];
export const baseline={size:100,motion:true};
export function shape(input){
 if(!Number.isInteger(input?.size)||input.size<sizeRange[0]||input.size>sizeRange[1]||typeof input.motion!=='boolean')
  throw Error('Choose a bust size within the studio range.');
 return {size:input.size,motion:input.motion}
}

function particle(sign){
 return {sign,previous:new Vector3(),anchor:new Vector3(),speed:new Vector3(),offset:new Vector3(),velocity:new Vector3(),delta:new Vector3()}
}
const axes=['x','y','z'];
export function dynamics(bone){
 const sides=[particle(-1),particle(1)],inverse=new Quaternion();
 const point=new Vector3(),sample=new Vector3(),velocity=new Vector3(),force=new Vector3(),gravity=new Vector3();
 let current=baseline,last,interval=0,priorInterval=0,pose,support=1.18;
 function sync(){
  const amount=current.size/100-1;
  for(const b of sides){
   // Widen and lower the envelope slightly as projection increases.
   b.delta.set(b.sign*.006*amount,-.010*amount,.076*amount).add(b.offset)
  }
 }
 function reset(){
  last=undefined;interval=priorInterval=0;
  for(const b of sides){b.offset.setScalar(0);b.velocity.setScalar(0);b.speed.setScalar(0)}
  sync()
 }
 function step(time,stance,held){
  const dt=time-last;
  if(held||!current.motion||!Number.isFinite(time)){reset();return}
  if(dt===0&&pose===stance)return;
  if(!(dt>0&&dt<=.14)||pose!==stance)reset();
  pose=stance;
  bone.getWorldQuaternion(inverse).invert();
  // The authored shape includes gravity in the upright pose.
  gravity.set(0,-9.81,0).applyQuaternion(inverse);gravity.y+=9.81;
  const scale=current.size/100;
  const omega=2*Math.PI*2.19*support/Math.sqrt(scale);
  const damping=.46+.28*(support-1);
  for(const b of sides){
   point.set(b.sign*.064,-.059,.120+.035*(scale-1)).applyMatrix4(bone.matrixWorld);
   if(last!==undefined){
    velocity.subVectors(point,b.anchor).multiplyScalar(1/dt);
    force.setScalar(0);
    if(interval){
     // Central acceleration measured at two different rib anchors also
     // captures rotational inertia, including the opposing phases in a walk.
     force.subVectors(b.speed,velocity).multiplyScalar(2/(dt+interval));
     // Bring the delayed acceleration sample to the midpoint of the
     // current integration step. Limit extrapolation after dropped frames.
     sample.copy(force);
     if(priorInterval){
      const lead=Math.min(.65,dt/(interval+priorInterval));
      force.multiplyScalar(1+lead).addScaledVector(b.previous,-lead)
     }
     b.previous.copy(sample);
     force.applyQuaternion(inverse);
    }
    b.speed.copy(velocity);
    force.add(gravity).clampLength(0,4);
    const n=Math.ceil(dt*180),h=dt/n;
    for(const axis of axes){
     const w=omega*(axis==='x'?1.18:axis==='y'?1:1.26);
     const limit=(axis==='x'?.006:axis==='y'?.013:.009)*Math.sqrt(scale);
     let x=b.offset[axis],v=b.velocity[axis];
     // Semi-implicit integration, bounded timestep and progressive restraint.
     for(let k=0;k<n;k++){
      v+=h*(force[axis]-2*damping*w*v-w*w*x*(1+.85*(x/limit)**2));
      x+=v*h;
      if(Math.abs(x)>limit){x=clamp(x,-limit,limit);v=0}
     }
     b.offset[axis]=x;b.velocity[axis]=v
    }
   }
   b.anchor.copy(point)
  }
  priorInterval=interval;interval=last===undefined?0:dt;last=time;sync()
 }
 return {step,sides,get settings(){return {...current}},
  set(settings){current=shape(settings);reset()},
  garment(plan){
   support=!plan?1.18:plan.bodice==='corset'?1.43:
    ['straps','one_shoulder'].includes(plan.neckline)?1:plan.textile==='rib'?1.24:1.1
  }}
}

// Precompute the displacement and its first derivatives once for every
// affected vertex. Ribbons use the same function as their underlying cups.
// A shared material chart means lace, lining and activewear advect with skin.
export function bindBust(g,weight){
 const {position:p,normal:n}=g.attributes;
 const indices=[],coeff=[];
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  if(y<=1.14||y>=1.39||Math.abs(x+.010)>.145||z<-.035)continue;
  const h=.0005,w=weight(x,y,z);
  if(w<=0)continue;
  const wx=(weight(x+h,y,z)-weight(x-h,y,z))/(2*h);
  const wy=(weight(x,y+h,z)-weight(x,y-h,z))/(2*h);
  const u=clamp((x+.010+.045)/.09),s=u*u*(3-2*u),ds=6*u*(1-u)/.09;
  indices.push(3*i);
  coeff.push(w*(1-s),w*s,wx*(1-s)-w*ds,wx*s+w*ds,wy*(1-s),wy*s)
 }
 const ids=new Uint32Array(indices),map=new Float32Array(coeff);
 const positions=new Float32Array(ids.length*3),normals=positions.slice();
 const previous=new Float64Array(6);
 function capture(){
  const v=p.array,m=n.array;
  for(let i=0;i<ids.length;i++)for(let j=0;j<3;j++){
   positions[i*3+j]=v[ids[i]+j];normals[i*3+j]=m[ids[i]+j]
  }
  previous.fill(0)
 }
 capture();
 function apply(sides){
  const a=sides[0].delta,b=sides[1].delta;
  if(previous[0]===a.x&&previous[1]===a.y&&previous[2]===a.z&&
     previous[3]===b.x&&previous[4]===b.y&&previous[5]===b.z)return;
  a.toArray(previous);b.toArray(previous,3);
  const v=p.array,m=n.array;
  const flat=a.lengthSq()+b.lengthSq()===0;
  for(let i=0;i<ids.length;i++){
   const k=ids[i],r=3*i,c=6*i,A=map[c],B=map[c+1];
   v[k]=positions[r]+a.x*A+b.x*B;
   v[k+1]=positions[r+1]+a.y*A+b.y*B;
   v[k+2]=positions[r+2]+a.z*A+b.z*B;
   const x=normals[r],y=normals[r+1],z=normals[r+2];
   if(flat){m[k]=x;m[k+1]=y;m[k+2]=z;continue}
   // Cofactor of the local deformation gradient. Preserve the separate
   // reach corrective and avoid recalculating the entire body's normals.
   const ax=map[c+2],bx=map[c+3],ay=map[c+4],by=map[c+5];
   const xx=1+a.x*ax+b.x*bx,yx=a.y*ax+b.y*bx,zx=a.z*ax+b.z*bx;
   const xy=a.x*ay+b.x*by,yy=1+a.y*ay+b.y*by,zy=a.z*ay+b.z*by;
   const X=yy*x-yx*y+(yx*zy-zx*yy)*z,Y=xx*y-xy*x+(xy*zx-xx*zy)*z,Z=(xx*yy-xy*yx)*z;
   const inv=1/Math.sqrt(X*X+Y*Y+Z*Z);
   m[k]=X*inv;m[k+1]=Y*inv;m[k+2]=Z*inv
  }
  p.needsUpdate=n.needsUpdate=true
 }
 return {apply,capture}
}

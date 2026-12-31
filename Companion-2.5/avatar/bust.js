// Secondary motion in the local frame of the upper chest. Lengths are
// metres, time is seconds and size is relative to the authored projection.
import {Vector3,Quaternion} from './three.js';
import {clamp} from './rebuild.js';

export const sizeRange=[50,145];
export const baseline={size:100,motion:true,width:0,drop:0,fullness:0,spacing:0};
export function shape(input){
 if(!Number.isInteger(input?.size)||input.size<sizeRange[0]||input.size>sizeRange[1]||typeof input.motion!=='boolean')
  throw Error('Choose a bust size within the studio range.');
 const result={size:input.size,motion:input.motion};
 for(const key of ['width','drop','fullness','spacing']){
  const v=input[key]===undefined?0:input[key];
  if(!Number.isInteger(v)||Math.abs(v)>100)throw Error('Choose a shape adjustment between −100 and 100.');
  result[key]=v
 }
 return result
}

function particle(sign){
 return {sign,previous:new Vector3(),anchor:new Vector3(),speed:new Vector3(),offset:new Vector3(),velocity:new Vector3(),delta:new Vector3()}
}
const axes=['x','y','z'];
export function dynamics(bone){
 const sides=[particle(-1),particle(1)],inverse=new Quaternion();
 const point=new Vector3(),sample=new Vector3(),velocity=new Vector3(),force=new Vector3(),gravity=new Vector3();
 let current=baseline,last,interval=0,priorInterval=0,pose,support=1.18,tension=0;
 function sync(){
  const amount=current.size/100-1;
  for(const b of sides){
   // Values are controls for a continuous rest field in metres, not cup sizes.
   b.girth=.105*amount+.00034*current.width;
   b.height=.174*amount;
   b.full=.015*amount+.00014*current.fullness;
   b.delta.set(b.sign*(.009*amount+.000047*current.spacing),
    -.027*amount-.000088*current.drop,.059*amount).add(b.offset)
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
  const omega=2*Math.PI*2.19*(support+tension)/Math.sqrt(scale);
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
 sync();
 return {step,sides,get settings(){return {...current}},
  set(settings){current=shape(settings);reset()},
  load(strain){tension=.16*clamp(strain*9)},
  garment(plan){
   tension=0;
   support=!plan?1.18:plan.bodice==='corset'?1.43:
    ['straps','one_shoulder'].includes(plan.neckline)?1:plan.textile==='rib'?1.24:1.1
  }}
}

// Precompute the displacement and its first derivatives once for every
// affected vertex. Ribbons use the same function as their underlying cups.
// A shared material chart means lace, lining and activewear advect with skin.
export function bindBust(g,depth,weight){
 const {position:p,normal:n}=g.attributes;
 const indices=[],coeff=[];
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  if(y<=1.14||y>=1.39||Math.abs(x+.010)>.145||z<-.035)continue;
  const h=.0005,w=weight(x,y,z),q=depth(x,y,z);
  if(w<=0&&q<=0)continue;
  const qx=(depth(x+h,y,z)-depth(x-h,y,z))/(2*h);
  const qy=(depth(x,y+h,z)-depth(x,y-h,z))/(2*h);
  const wx=(weight(x+h,y,z)-weight(x-h,y,z))/(2*h);
  const wy=(weight(x,y+h,z)-weight(x,y-h,z))/(2*h);
  const u=clamp((x+.010+.045)/.09),s=u*u*(3-2*u),ds=6*u*(1-u)/.09;
  indices.push(3*i);
  coeff.push(w*(1-s),w*s,wx*(1-s)-w*ds,wx*s+w*ds,wy*(1-s),wy*s,
    q*(1-s),q*s,qx*(1-s)-q*ds,qx*s+q*ds,qy*(1-s),qy*s)
 }
 const ids=new Uint32Array(indices),map=new Float32Array(coeff);
 const positions=new Float32Array(ids.length*3),normals=positions.slice();
 const previous=new Float64Array(9);
 function capture(){
  const v=p.array,m=n.array;
  for(let i=0;i<ids.length;i++)for(let j=0;j<3;j++){
   positions[i*3+j]=v[ids[i]+j];normals[i*3+j]=m[ids[i]+j]
  }
  previous.fill(0)
 }
 capture();
 function apply(sides){
  const {girth,height,full}=sides[0];
  const a=sides[0].delta,b=sides[1].delta;
  if(previous[0]===a.x&&previous[1]===a.y&&previous[2]===a.z&&
     previous[3]===b.x&&previous[4]===b.y&&previous[5]===b.z&&
     previous[6]===girth&&previous[7]===height&&previous[8]===full)return;
  previous[6]=girth;previous[7]=height;previous[8]=full;
  a.toArray(previous);b.toArray(previous,3);
  const v=p.array,m=n.array;
  const flat=a.lengthSq()+b.lengthSq()===0&&!girth&&!height&&!full;
  for(let i=0;i<ids.length;i++){
   const k=ids[i],r=3*i,c=12*i,A=map[c],B=map[c+1],C=map[c+6],D=map[c+7];
   const w=A+B,dy=positions[r+1]-1.237,t=Math.tanh(-dy/.054);
   const dx=(positions[r]+.010)*girth,h=dy*height,f=t*full;
   v[k]=positions[r]+a.x*A+b.x*B+w*dx;
   v[k+1]=positions[r+1]+a.y*A+b.y*B+w*h;
   v[k+2]=positions[r+2]+a.z*C+b.z*D+(C+D)*f;
   const x=normals[r],y=normals[r+1],z=normals[r+2];
   if(flat){m[k]=x;m[k+1]=y;m[k+2]=z;continue}
   // Cofactor of the local deformation gradient. Preserve the separate
   // reach corrective and avoid recalculating the entire body's normals.
   const ax=map[c+2],bx=map[c+3],ay=map[c+4],by=map[c+5];
   const wx=ax+bx,wy=ay+by;
   const xx=1+a.x*ax+b.x*bx+dx*wx+w*girth,yx=a.y*ax+b.y*bx+h*wx,zx=(a.z+f)*map[c+8]+(b.z+f)*map[c+9];
   const xy=a.x*ay+b.x*by+dx*wy,yy=1+a.y*ay+b.y*by+h*wy+w*height;
   const zy=(a.z+f)*map[c+10]+(b.z+f)*map[c+11]-(C+D)*full*(1-t*t)/.054;
   const X=yy*x-yx*y+(yx*zy-zx*yy)*z,Y=xx*y-xy*x+(xy*zx-xx*zy)*z,Z=(xx*yy-xy*yx)*z;
   const inv=1/Math.sqrt(X*X+Y*Y+Z*Z);
   m[k]=X*inv;m[k+1]=Y*inv;m[k+2]=Z*inv
  }
  p.needsUpdate=n.needsUpdate=true
 }
 return {apply,capture}
}

// A clothed silhouette is a weak measurement. Use ratios rather than
// physical units, never infer spacing, and leave depth unchanged unless
// a separate profile resolves an anterior arc above the rib cage.
export function silhouette({a,b}){
 if(!a)return;
 const span=(view,fn,t)=>{
  const y=view.s.y+(view.hip.y-view.s.y)*t;
  const values=[];
  for(let i=-2;i<=2;i++){
   const row=fn(y+view.L*.003*i);
   if(row&&row[1]>row[0])values.push((row[1]-row[0])/view.L)
  }
  if(values.length>=3)return values.sort((a,b)=>a-b)[values.length>>1]
 };
 const band=span(a,a.core,.46),broad=span(a,a.core,.295);
 if(!(band>.12&&band<.29&&broad>.13&&broad<.30))return;
 const control=v=>Math.round(clamp(v,-100,100))||0;
 const width=control((broad/band-1.12)*510);
 const result={width};
 if(!b)return result;
 const curve=Array.from({length:19},(_,i)=>span(b,b.depth,.08+i*.02));
 const rib=span(b,b.depth,.47);
 if(!(rib>.09&&rib<.24)||curve.some(v=>!(v>.08&&v<.34)))return result;
 const peak=Math.max(...curve),k=curve.indexOf(peak);
 if(k<3||k>15||peak-rib<.008||peak-rib>.106)return result;
 // Broad peaks are more robustly located by a centroid than the maximum.
 let moment=0,sum=0;
 for(let i=0;i<curve.length;i++){
  const weight=Math.max(0,curve[i]-(peak+rib)*.5);
  moment+=weight*i;sum+=weight
 }
 const center=moment/sum;
 result.size=Math.round(clamp(100+1350*(peak-rib-.042),50,145));
 result.drop=control((center-7.8)*27);
 result.fullness=control(2100*(curve[k+3]-curve[k-3]+.004));
 return result
}

import {solid,surfaceModes,projectLoad} from './tissue.js';
// Secondary motion in the local frame of the upper chest. Lengths are
// metres, time is seconds and size is relative to the authored projection.
import {Vector3,Quaternion} from './three.js';
import {clamp} from './rebuild.js';

export const sizeRange=[50,145];
export const baseline={size:100,motion:true,width:0,drop:0,fullness:0,spacing:0};
// Relative studio fit. Keep the five saved integer controls and the
// user's motion preference independent of the pattern and personal fit.
export const relaxed={...baseline,size:128,width:35,drop:48,fullness:26,spacing:6};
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

export function dynamics(bone,field){
 const sides=[particle(-1),particle(1)],inverse=new Quaternion();
 const point=new Vector3(),sample=new Vector3(),velocity=new Vector3(),force=new Vector3(),gravity=new Vector3();
 function build(settings){
  for(const b of sides){
   const model=solid(settings,{side:b.sign});
   b.tissue=model.state();b.rx=model.rx;b.ry=model.ry
  }
 }
 build(baseline);
 let current=baseline,last,interval=0,priorInterval=0,pose,support=1.18,tension=0;
 function sync(){
  const amount=current.size/100-1;
  for(const b of sides){
   // Values are controls for a continuous rest field in metres, not cup sizes.
   b.girth=.105*amount+.00034*current.width;
   // Larger sizes add length through the lower arc as well as depth.
   b.height=(amount>0?.35:.174)*amount;
   b.full=.015*amount+.00014*current.fullness;
   b.delta.set(b.sign*(.009*amount+.000047*current.spacing),
    -.027*amount-.000088*current.drop,.059*amount).add(b.offset)
  }
 }
 function reset(){
  last=undefined;interval=priorInterval=0;
  for(const b of sides){b.tissue.reset();b.offset.setScalar(0);b.velocity.setScalar(0);b.speed.setScalar(0)}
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
    // A sharp pose change should not suppress gravitational settling.
    force.clampLength(0,4).add(gravity).clampLength(0,9.81);
    b.tissue.integrate(dt,force,support+tension);
    b.offset.fromArray(b.tissue.q)
   }
   b.anchor.copy(point)
  }
  priorInterval=interval;interval=last===undefined?0:dt;last=time;sync()
 }
 sync();
 return {step,sides,get settings(){return {...current}},
  set(settings){
   const value=shape(settings);
   build(value);current=value;
   reset()
  },
  load(strain){tension=.10*clamp(strain*9)},
  // Transfer the negative of the cloth contact impulse to the local
  // Galerkin basis. Lump 0.2 kg/m² over a 20 x 17 mm pattern cell.
  contact(x,y,z,fx,fy,fz){
   if(!current.motion||last===undefined||y<1.15||y>1.355||z<.07||Math.abs(x+.01)>.136)return;
   const t=clamp((x+.055)/.09),s=t*t*(3-2*t);
   const w=field?field.spread(x,y,z):1,q=field?field.bustWeight(x,y,z):1;
   if(!w&&!q)return;
   sample.set(fx,fy,fz).applyQuaternion(inverse).clampLength(0,85).multiplyScalar(-.000068);
   for(const b of sides){
    const a=b.sign<0?1-s:s;
    if(!a)continue;
    const u=(x+.01-.070*b.sign)/b.rx,v=(y-1.237)/b.ry;
    projectLoad(b.tissue.external,u,v,sample.x*w*a,sample.y*w*a,sample.z*q*a)
   }
  },
  garment(plan){
   for(const b of sides)b.tissue.external.fill(0);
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
 const source=g.attributes.skinPoint||p;
 const indices=[],coeff=[];
 for(let i=0;i<p.count;i++){
  const x=source.getX(i),y=source.getY(i),z=source.getZ(i);
  if(y<=1.073||y>=1.431||Math.abs(x+.010)>.145||z<-.035)continue;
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
 const previous=new Float64Array(39),tilt=new Float64Array(30);
 const left=new Float64Array(9),right=left.slice();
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
  let changed=false;
  for(let j=0;j<30;j++){
   tilt[j]=sides[j<15?0:1].tissue.q[3+j%15];
   if(tilt[j]!==previous[j+9])changed=true
  }
  if(!changed&&previous[0]===a.x&&previous[1]===a.y&&previous[2]===a.z&&
     previous[3]===b.x&&previous[4]===b.y&&previous[5]===b.z&&
     previous[6]===girth&&previous[7]===height&&previous[8]===full)return;
  previous.set(tilt,9);
  previous[6]=girth;previous[7]=height;previous[8]=full;
  a.toArray(previous);b.toArray(previous,3);
  const v=p.array,m=n.array;
  const flat=!tilt.some(Boolean)&&a.lengthSq()+b.lengthSq()===0&&!girth&&!height&&!full;
  for(let i=0;i<ids.length;i++){
   const k=ids[i],r=3*i,c=12*i,A=map[c],B=map[c+1],C=map[c+6],D=map[c+7];
   const ref=source===p?positions:source.array,index=source===p?r:k;
   const w=A+B,dy=ref[index+1]-1.237,t=Math.tanh(-dy/.054);
   const dx=(ref[index]+.010)*girth,h=dy*height,f=t*full;
   const rx=sides[0].rx,ry=sides[0].ry;
   const u=(ref[index]+.080)/rx,vv=dy/ry,l=(ref[index]-.060)/rx;
   if(A||C)surfaceModes(sides[0].tissue.q,u,vv,left,false);
   else left.fill(0);
   if(B||D)surfaceModes(sides[1].tissue.q,l,vv,right,false);
   else right.fill(0);
   const lx=a.x+dx+left[0],rx1=b.x+dx+right[0];
   const ly=a.y+h+left[1],ry1=b.y+h+right[1];
   const lz=a.z+f+left[2],rz1=b.z+f+right[2];
   v[k]=positions[r]+lx*A+rx1*B;
   v[k+1]=positions[r+1]+ly*A+ry1*B;
   v[k+2]=positions[r+2]+lz*C+rz1*D;
   const x=normals[r],y=normals[r+1],z=normals[r+2];
   if(flat){m[k]=x;m[k+1]=y;m[k+2]=z;continue}
   // Cofactor of the local deformation gradient. Preserve the separate
   // reach corrective and avoid recalculating the entire body's normals.
   const ax=map[c+2],bx=map[c+3],ay=map[c+4],by=map[c+5];
   const xx=1+lx*ax+rx1*bx+w*girth+(left[3]*A+right[3]*B)/rx;
   const xy=lx*ay+rx1*by+(left[6]*A+right[6]*B)/ry;
   const yx=ly*ax+ry1*bx+(left[4]*A+right[4]*B)/rx;
   const yy=1+ly*ay+ry1*by+w*height+(left[7]*A+right[7]*B)/ry;
   const zx=lz*map[c+8]+rz1*map[c+9]+(left[5]*C+right[5]*D)/rx;
   const zy=lz*map[c+10]+rz1*map[c+11]+(left[8]*C+right[8]*D)/ry-(C+D)*full*(1-t*t)/.054;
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

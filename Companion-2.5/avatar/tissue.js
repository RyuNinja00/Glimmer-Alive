// Galerkin reduction of a chest-local, finite strain tetrahedral solid.
// SI units. The reference configuration is already loaded by gravity.
// The front displacement basis is translation and two spatial slopes,
// extended continuously to zero at the rib wall. Both sides use the same
// rest dimensions and matrices, but integrate their own motion.
import {Vector3} from './three.js';
const N=9,vec=()=>new Float64Array(N),matrix=()=>new Float64Array(N*N);
function inverse(a){
 const m=a.slice(),out=matrix();
 for(let i=0;i<N;i++)out[i*N+i]=1;
 for(let i=0;i<N;i++){
  const p=m[i*N+i];if(!(p>1e-12))throw Error('Singular tissue operator');
  for(let j=0;j<N;j++){m[i*N+j]/=p;out[i*N+j]/=p}
  for(let k=0;k<N;k++)if(k!==i){
   const c=m[k*N+i];
   for(let j=0;j<N;j++){m[k*N+j]-=c*m[i*N+j];out[k*N+j]-=c*out[i*N+j]}
  }
 }
 return out
}
export function solid(shape){
 const size=shape.size/100;
 const rx=.063*(1+.18*(size-1)+.061*shape.width/100);
 const ry=.078*(1+.13*(size-1)),thickness=.079*size**.72;
 const points=[],modes=[],mass=matrix(),K=matrix(),load=new Float64Array(3),elements=[],volumes=[];
 const density=965,mu=425,nu=.415,lambda=2*mu*nu/(1-2*nu);
 let volume=0;
 for(let k=0;k<=3;k++)for(let j=0;j<=4;j++)for(let i=0;i<=4;i++){
  const u=.5*i-1,v=.5*j-1,d=k/3;
  const sag=(.027*(size-1)+.000088*shape.drop)*d;
  points.push(new Vector3(u*rx*(1-.23*d),v*ry*(1-.21*d)-sag,
   thickness*d*(1-.235*(u*u+v*v)-.085*v*shape.fullness/100)));
  modes.push([d,d*u,d*v])
 }
 function tet(a,b,c,d){
  const e=points[b].clone().sub(points[a]),f=points[c].clone().sub(points[a]),g=points[d].clone().sub(points[a]);
  const det=e.dot(new Vector3().crossVectors(f,g)),vol=Math.abs(det)/6;
  if(!(vol>1e-12))throw Error('Collapsed volume element');
  volume+=vol;volumes.push(vol);
  // Inverse rest matrix gives the three physical basis gradients.
  const columns=[[f,g],[g,e],[e,f]].map(([x,y])=>new Vector3().crossVectors(x,y).multiplyScalar(1/det));
  const gradients=[];
  for(let r=0;r<3;r++){
   const dr=new Vector3();
   for(const [i,k] of [b,c,d].entries())dr.addScaledVector(columns[i],modes[k][r]-modes[a][r]);
   gradients.push(dr.toArray());
   for(const k of [a,b,c,d]){
    const dm=density*vol*modes[k][r]/4;
    load[r]+=dm;
    for(let t=0;t<3;t++)for(let axis=0;axis<3;axis++)mass[(3*r+axis)*N+3*t+axis]+=dm*modes[k][t]
   }
  }
  elements.push(gradients.flat());
  // Integrate lambda div(u) div(v) + 2 mu epsilon(u):epsilon(v).
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){
   const l=gradients[i/3|0],r=gradients[j/3|0],x=i%3,y=j%3;
   const dot=l[0]*r[0]+l[1]*r[1]+l[2]*r[2];
   K[i*N+j]+=vol*(lambda*l[x]*r[y]+mu*(l[y]*r[x]+(x===y?dot:0)))
  }
 }
 for(let z=0;z<3;z++)for(let y=0;y<4;y++)for(let x=0;x<4;x++){
  const a=x+y*5+z*25;
  for(const [u,v] of [[1,6],[6,5],[5,30],[30,25],[25,26],[26,1]])tet(a,a+u,a+v,a+31)
 }
 const grad=new Float64Array(elements.flat());
 const lhs=matrix(),rhs=matrix(),F=vec(),P=vec();
 // Compressible neo-Hookean energy with an additional positive quadratic
 // penalty on distortional strain. Its rest tangent is the assembled K.
 const hardening=2.5;
 function evaluate(q,force,bounds){
  if(force)force.fill(0);
  let energy=0,low=Infinity,high=-Infinity;
  for(let j=0;j<grad.length;j+=9){
   for(let axis=0;axis<3;axis++){
    const k=3*axis,a=q[axis],b=q[axis+3],c=q[axis+6];
    F[k]=+(axis===0)+a*grad[j]+b*grad[j+3]+c*grad[j+6];
    F[k+1]=+(axis===1)+a*grad[j+1]+b*grad[j+4]+c*grad[j+7];
    F[k+2]=+(axis===2)+a*grad[j+2]+b*grad[j+5]+c*grad[j+8]
   }
   P[0]=F[4]*F[8]-F[5]*F[7];P[1]=F[5]*F[6]-F[3]*F[8];P[2]=F[3]*F[7]-F[4]*F[6];
   const J=F[0]*P[0]+F[1]*P[1]+F[2]*P[2];
   low=Math.min(low,J);high=Math.max(high,J);
   if(!force)continue;
   if(!(J>1e-8))return Infinity;
   P[3]=F[2]*F[7]-F[1]*F[8];P[4]=F[0]*F[8]-F[2]*F[6];P[5]=F[1]*F[6]-F[0]*F[7];
   P[6]=F[1]*F[5]-F[2]*F[4];P[7]=F[2]*F[3]-F[0]*F[5];P[8]=F[0]*F[4]-F[1]*F[3];
   const log=Math.log(J),v=volumes[j/9];
   let strain=-3-2*log;
   for(let k=0;k<9;k++)strain+=F[k]*F[k];
   const shear=mu*(1+hardening*strain),pressure=(lambda*log-shear)/J;
   energy+=.5*v*(mu*strain*(1+.5*hardening*strain)+lambda*log*log);
   // First Piola stress contracted with each physical basis gradient.
   for(let axis=0;axis<3;axis++){
    const i=axis*3;
    const x=v*(shear*F[i]+pressure*P[i]),y=v*(shear*F[i+1]+pressure*P[i+1]),z=v*(shear*F[i+2]+pressure*P[i+2]);
    for(let r=0;r<9;r+=3)force[axis+r]+=x*grad[j+r]+y*grad[j+r+1]+z*grad[j+r+2]
   }
  }
  if(bounds){bounds.low=low;bounds.high=high}
  return energy
 }
 let dt,strength,solve;
 function factor(h,support){
  if(dt===h&&support===strength)return;
  dt=h;strength=support;
  // Implicit midpoint with mass and stiffness proportional damping.
  for(let i=0;i<N*N;i++){
   const k=K[i]*support**2,c=mass[i]*12*support+.013*k/support;
   lhs[i]=mass[i]+h*.5*c+h*h*.25*k;
   rhs[i]=2*mass[i]
  }
  solve=inverse(lhs)
 }
 function state(){
  const q=vec(),speed=vec(),external=vec(),f=vec(),sum=vec(),mid=vec(),stress=vec(),trial=vec();
  const bounds={low:1,high:1};
  let guards=0,iterations=0;
  function reset(){
   q.fill(0);speed.fill(0);external.fill(0);bounds.low=bounds.high=1
  }
  function integrate(time,acceleration,support){
   const steps=Math.ceil(time*240-1e-6),h=time/steps;
   if(!(steps>0&&steps<=36&&support>0&&Number.isFinite(support))){reset();return}
   factor(h,support);
   iterations=0;
   for(let t=0;t<steps;t++){
    // Solve for v0 + v1 at implicit midpoint. Use the rest tangent as
    // preconditioner and recompute nonlinear stress at every iteration.
    for(let i=0;i<N;i++)sum[i]=2*speed[i];
    for(let iter=0;iter<6;iter++){
     for(let i=0;i<N;i++)mid[i]=q[i]+.25*h*sum[i];
     if(!Number.isFinite(evaluate(mid,stress))){reset();guards++;return}
     let change=0;
     for(let i=0;i<N;i++){
      let v=h*(load[i/3|0]*acceleration.getComponent(i%3)+external[i]-support*support*stress[i]);
      for(let j=0;j<N;j++){
       const k=i*N+j;
       v+=rhs[k]*speed[j]-(lhs[k]-.25*h*h*support*support*K[k])*sum[j]
      }
      f[i]=v
     }
     for(let i=0;i<N;i++){
      let d=0;for(let j=0;j<N;j++)d+=solve[i*N+j]*f[j];
      sum[i]+=d;change=Math.max(change,Math.abs(d))
     }
     iterations++;
     if(change<1e-7)break
    }
    for(let i=0;i<N;i++){
     const limit=(i>2?.005:[.006,.013,.009][i])*Math.sqrt(size);
     const x=q[i]+.5*h*sum[i];
     if(!Number.isFinite(x)){reset();guards++;return}
     trial[i]=Math.max(-limit,Math.min(limit,x));
     speed[i]=trial[i]===x?sum[i]-speed[i]:0
    }
    // Backtrack from this step's last valid state, never from the origin.
    evaluate(trial,null,bounds);
    for(let i=0;!(bounds.low>.84&&bounds.high<1.16);i++){
     guards++;
     if(i===20){trial.set(q);speed.fill(0)}
     else for(let j=0;j<N;j++){trial[j]=(trial[j]+q[j])*.5;speed[j]*=.45}
     evaluate(trial,null,bounds);
     if(i===20)break
    }
    q.set(trial)
   }
   external.fill(0)
  }
  return {q,external,integrate,reset,get stats(){return {...bounds,guards,iterations,volume,elements:elements.length}}}
 }
 return {state,rx,ry,volume,mass,K,evaluate}
}

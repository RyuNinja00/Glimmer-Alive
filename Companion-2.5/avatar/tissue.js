// Galerkin reduction of a chest-local finite strain tetrahedral solid.
// SI units. The upright reference configuration is gravity-loaded.
// Both bases vanish on the rib wall. Retain the nine-coordinate model
// as a reference for the higher-order reduction.
import {Vector3} from './three.js';
import {curve} from './rebuild.js';

// y, transverse radius, rear and front limits. The upper limit flares
// gradually from the neck into the clavicles and shoulder girdle.
export const torsoProfile=curve([
 [740,8,4,18],[765,108,-49,65],[802,173,-109,106],[845,187,-132,108],
 [887,184,-137,104],[935,175,-131,117],[990,160,-106,126],[1045,139,-72,121],
 [1100,118,-65,113],[1142,116,-69,115],[1180,122,-74,117],[1228,136,-84,124],
 [1260,137,-96,121],[1300,133,-104,102],[1336,143,-104,76],
 [1360,152,-98,56],[1380,160,-91,43],[1394,155,-87,34],
 [1403,141,-84,30],[1411,112,-81,26],[1426,78,-76,23],[1435,63,-73,21],[1442,53,-71,19],[1447,47,-69,18]
]);

// The attachment lies inside the outer silhouette. Fit a shallow arc
// across each rib section, softening the lateral falloff under the arm.
// Coordinates are local to the current attachment centre in metres.
export function ribWall(x,y,side,spacing){
 const [radius,rear,front]=torsoProfile(1237+y*1000);
 const u=(1000*x+side*(70+.047*spacing))/(1.28*radius);
 return .001*(front-.47*(front-rear)*(1-Math.sqrt(Math.max(.13,1-u*u))))
}

function inverse(a){
 const N=Math.sqrt(a.length),m=a.slice(),out=new Float64Array(a.length);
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
// Continue the boundary slopes outside the reference patch without
// letting the quadratic basis grow unbounded towards the opposite arm.
function coordinate(t){
 const e=Math.abs(t)-1;
 return e<=0?t:Math.sign(t)*(1+e/(1+2*e))
}
function derivative(t){
 return 1/(1+2*Math.max(0,Math.abs(t)-1))**2
}

// Surface displacement and derivatives with respect to normalized x,y.
// The translation, included here by default for work tests, is already
// included in the user-controlled rest shift when rendering.
export function surfaceModes(q,x,y,out,translation=true){
 const u=coordinate(x),v=coordinate(y),dx=derivative(x),dy=derivative(y);
 for(let i=0;i<3;i++){
  const a=q[3+i],b=q[6+i],c=q[9+i],d=q[12+i],e=q[15+i];
  out[i]=(translation?q[i]:0)+u*(a+c*v+d*u)+v*(b+e*v);
  out[i+3]=(a+c*v+2*d*u)*dx;
  out[i+6]=(b+c*u+2*e*v)*dy
 }
}

// Exact transpose of the surface displacement. Project the force on
// the same six spatial modes used for the rendering displacement.
export function projectLoad(out,x,y,fx,fy,fz){
 const u=coordinate(x),v=coordinate(y);
 for(let k=0;k<3;k++){
  const f=k===0?fx:k===1?fy:fz;
  out[k]+=f;out[k+3]+=f*u;out[k+6]+=f*v;
  out[k+9]+=f*u*v;out[k+12]+=f*u*u;out[k+15]+=f*v*v
 }
}

export function solid(shape,{side=0,hz=240,rich=side!==0}={}){
 if(![-1,0,1].includes(side)||!Number.isFinite(hz)||hz<30||hz>1920)throw Error('Invalid tissue discretization');
 const M=rich?6:3,N=3*M,vec=()=>new Float64Array(N),matrix=()=>new Float64Array(N*N);
 const size=shape.size/100;
 const rx=.063*(1+.18*(size-1)+.061*shape.width/100);
 const ry=.078*(1+.13*(size-1)),thickness=.079*size**.72*(1+.012*side);
 const points=[],modes=[],mass=matrix(),K=matrix(),load=new Float64Array(M),elements=[],volumes=[];
 const density=965,mu=(rich?520:425)*(1-.015*side),nu=.415,lambda=2*mu*nu/(1-2*nu);
 let volume=0;
 for(let k=0;k<=3;k++)for(let j=0;j<=4;j++)for(let i=0;i<=4;i++){
  const u=.5*i-1,v=.5*j-1,d=k/3;
  const sag=(.027*(size-1)+.000088*shape.drop)*d;
  const x=u*rx*(1-.23*d),y=v*ry*(1-.21*d)-sag;
  const wall=side?ribWall(x*side,y,side,shape.spacing):0;
  points.push(new Vector3(x,y,wall+thickness*d*(1-.235*(u*u+v*v)-.085*v*shape.fullness/100)));
  // Besides translation and two slopes, allow twist and two independent
  // curvatures. Evaluate the basis at nodes and interpolate per tet.
  const s=u*(side||1);
  modes.push(rich?[d,d*s,d*v,d*s*v,d*s*s,d*v*v]:[d,d*s,d*v])
 }
 function tet(a,b,c,d){
  const e=points[b].clone().sub(points[a]),f=points[c].clone().sub(points[a]),g=points[d].clone().sub(points[a]);
  const det=e.dot(new Vector3().crossVectors(f,g)),vol=det/6;
  if(!(vol>1e-12))throw Error('Inverted or collapsed tissue element '+a+' '+det);
  volume+=vol;volumes.push(vol);
  // Inverse rest matrix gives the three physical basis gradients.
  const columns=[[f,g],[g,e],[e,f]].map(([x,y])=>new Vector3().crossVectors(x,y).multiplyScalar(1/det));
  const gradients=[];
  for(let r=0;r<M;r++){
   const dr=new Vector3();
   for(const [i,k] of [b,c,d].entries())dr.addScaledVector(columns[i],modes[k][r]-modes[a][r]);
   // Mirror the discretization itself, including the tetrahedral
   // diagonals. Reflect the basis gradients back to the chart frame.
   dr.x*=side||1;gradients.push(dr.toArray());
   for(const k of [a,b,c,d]){
    const dm=density*vol*modes[k][r]/4;
    load[r]+=dm;
    for(let t=0;t<M;t++)for(let axis=0;axis<3;axis++)mass[(3*r+axis)*N+3*t+axis]+=dm*modes[k][t]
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
 const lhs=matrix(),rhs=matrix(),F=new Float64Array(9),P=new Float64Array(9);
 // Compressible neo-Hookean energy with an additional positive quadratic
 // penalty on distortional strain. Its rest tangent is the assembled K.
 // Distributed connective support restrains lateral and downward travel
 // more strongly than forward travel. Its quadratic potential and tangent
 // share the same SI coefficients. The reference model keeps its original K.
 const tether=rich?[118,22]:[0,0];
 K[0]+=tether[0];K[N+1]+=tether[1];
 const hardening=rich?6:2.5;
 function evaluate(q,force,bounds){
  if(force)force.fill(0);
  let energy=0,low=Infinity,high=-Infinity;
  for(let j=0;j<grad.length;j+=N){
   for(let axis=0;axis<3;axis++){
    const k=3*axis,a=q[axis],b=q[axis+3],c=q[axis+6];
    F[k]=+(axis===0)+a*grad[j]+b*grad[j+3]+c*grad[j+6];
    F[k+1]=+(axis===1)+a*grad[j+1]+b*grad[j+4]+c*grad[j+7];
    F[k+2]=+(axis===2)+a*grad[j+2]+b*grad[j+5]+c*grad[j+8]
   }
   if(rich)for(let axis=0;axis<3;axis++){
    const k=3*axis,a=q[axis+9],b=q[axis+12],c=q[axis+15];
    F[k]+=a*grad[j+9]+b*grad[j+12]+c*grad[j+15];
    F[k+1]+=a*grad[j+10]+b*grad[j+13]+c*grad[j+16];
    F[k+2]+=a*grad[j+11]+b*grad[j+14]+c*grad[j+17]
   }
   P[0]=F[4]*F[8]-F[5]*F[7];P[1]=F[5]*F[6]-F[3]*F[8];P[2]=F[3]*F[7]-F[4]*F[6];
   const J=F[0]*P[0]+F[1]*P[1]+F[2]*P[2];
   low=Math.min(low,J);high=Math.max(high,J);
   if(!force)continue;
   if(!(J>1e-8))return Infinity;
   P[3]=F[2]*F[7]-F[1]*F[8];P[4]=F[0]*F[8]-F[2]*F[6];P[5]=F[1]*F[6]-F[0]*F[7];
   P[6]=F[1]*F[5]-F[2]*F[4];P[7]=F[2]*F[3]-F[0]*F[5];P[8]=F[0]*F[4]-F[1]*F[3];
   const log=Math.log(J),v=volumes[j/N];
   let strain=-3-2*log;
   for(let k=0;k<9;k++)strain+=F[k]*F[k];
   const shear=mu*(1+hardening*strain),pressure=(lambda*log-shear)/J;
   energy+=.5*v*(mu*strain*(1+.5*hardening*strain)+lambda*log*log);
   // First Piola stress contracted with each physical basis gradient.
   for(let axis=0;axis<3;axis++){
    const i=axis*3;
    const x=v*(shear*F[i]+pressure*P[i]),y=v*(shear*F[i+1]+pressure*P[i+1]),z=v*(shear*F[i+2]+pressure*P[i+2]);
    for(let r=0;r<N;r+=3)force[axis+r]+=x*grad[j+r]+y*grad[j+r+1]+z*grad[j+r+2]
   }
  }
  if(force)for(let i=0;i<2;i++){
   force[i]+=tether[i]*q[i];energy+=.5*tether[i]*q[i]*q[i]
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
  let guards=0,iterations=0,substeps=0,limited=0,correction=0,unconverged=0;
  function reset(){
   q.fill(0);speed.fill(0);external.fill(0);bounds.low=bounds.high=1;iterations=substeps=correction=0
  }
  function integrate(time,acceleration,support){
   const steps=Math.ceil(time*hz-1e-6),h=time/steps;
   if(!(steps>0&&time<=.15&&support>0&&Number.isFinite(support))){reset();return}
   factor(h,support);
   iterations=0;substeps=steps;correction=0;
   for(let t=0;t<steps;t++){
    // Solve for v0 + v1 at implicit midpoint. Use the rest tangent as
    // preconditioner and recompute nonlinear stress at every iteration.
    for(let i=0;i<N;i++)sum[i]=2*speed[i];
    let change=0;
    for(let iter=0;iter<10;iter++){
     for(let i=0;i<N;i++)mid[i]=q[i]+.25*h*sum[i];
     if(!Number.isFinite(evaluate(mid,stress))){reset();guards++;return}
     change=0;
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
    correction=Math.max(correction,change);
    if(change>=1e-7)unconverged++;
    for(let i=0;i<N;i++){
     const limit=(i>2?.005:[.006,.013,.009][i])*Math.sqrt(size);
     const x=q[i]+.5*h*sum[i];
     if(!Number.isFinite(x)){reset();guards++;return}
     trial[i]=Math.max(-limit,Math.min(limit,x));
     if(trial[i]!==x)limited++;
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
  return {q,external,integrate,reset,get stats(){return {...bounds,guards,iterations,substeps,limited,correction,unconverged,volume,dof:N,elements:elements.length}}}
 }
 return {state,rx,ry,volume,mass,K,evaluate,dof:N,mu,lambda}
}

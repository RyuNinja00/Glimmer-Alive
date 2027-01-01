// Shape of the fitted sports top between contact patches. A stretch
// knit cannot resolve the whole concave surface underneath it. Minimize
// weft/warp tension and a weak fitting spring on a front material chart,
// subject to a unilateral depth constraint. Retain the XPBD yarn slip,
// fine lift and fabric pressure on top of this support surface.
//
// The chart stays in template space across a personal refit. Sample the
// current tissue by barycentric interpolation, so the support responds
// to body controls, gravity, arm elevation and secondary motion.
import {smooth} from './rebuild.js';

const W=29,H=41,S=W*H,lo=1048,pitch=8;
const col=x=>(x*1000+10)/pitch+(W-1)/2,row=y=>(y*1000-lo)/pitch;
const {min,max,floor,ceil}=Math;
export function knitBridge(body){
 const {position:p,normal:n,skinPoint:chart,cut}=body.attributes;
 const position=p.clone(),normal=n.clone();
 const ids=body.index.array,tile=new Int32Array(3*S).fill(-1);
 const weight=new Float32Array(3*S),height=new Float64Array(S),depth=height.slice();
 const u=new Float32Array(p.count),v=u.slice(),mask=u.slice();
 const samples=[],cells=[],faces=[];
 // The arc ends well before the axillary fold. Ease the solution to
 // zero with a zero slope at all four edges of the patch.
 for(let i=0;i<p.count;i++){
  if(chart.getY(i)<1.027||chart.getY(i)>1.389||cut.getW(i)!==0||chart.getZ(i)<.018)continue;
  const a=u[i]=col(chart.getX(i)),b=v[i]=row(chart.getY(i));
  const t=smooth(1.01,4.1,min(a,W-1-a))*smooth(1.01,4.1,min(b,H-1-b));
  if(!t)continue;
  mask[i]=t;samples.push(3*i);
  cells.push(floor(a)+W*floor(b),a%1,b%1,t)
 }
 for(let k=0;k<ids.length;k+=3){
  const a=ids[k],b=ids[k+1],c=ids[k+2];
  if(!(mask[a]||mask[b]||mask[c]))continue;
  faces.push(3*a,3*b,3*c);
  if(!v[a]&&!u[a]||!v[b]&&!u[b]||!v[c]&&!u[c])continue;
  const x=u[a],y=v[a],s=u[b]-x,t=v[b]-y,f=u[c]-x,g=v[c]-y,d=s*g-t*f;
  if(d<1e-9)continue;
  const x0=max(0,ceil(min(x,u[b],u[c]))),x1=min(W-1,floor(max(x,u[b],u[c])));
  const y0=max(0,ceil(min(y,v[b],v[c]))),y1=min(H-1,floor(max(y,v[b],v[c])));
  for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
   const h=((i-x)*g-(j-y)*f)/d,l=(s*(j-y)-t*(i-x))/d;
   if(min(h,l,1-h-l)<-1e-6)continue;
   const q=j*W+i,r=q*3,z=chart.getZ(a)*(1-h-l)+chart.getZ(b)*h+chart.getZ(c)*l;
   if(z<height[q])continue;
   height[q]=z;
   tile[r]=3*a+2;tile[r+1]=3*b+2;tile[r+2]=3*c+2;
   weight[r]=1-h-l;weight[r+1]=h;weight[r+2]=l
  }
 }
 const vertices=new Uint32Array(samples),stencil=new Float32Array(cells),tri=new Uint32Array(faces);
 const z=position.array,no=normal.array;
 let revision=-1;
 function update(){
  if(revision===p.version)return;
  revision=p.version;
  z.set(p.array);no.set(n.array);
  for(let i=0;i<S;i++){
   const a=i*3;
   height[i]=depth[i]=tile[a]<0?0:z[tile[a]]*weight[a]+z[tile[a+1]]*weight[a+1]+z[tile[a+2]]*weight[a+2]
  }
  // Alternating projected SOR keeps the solve independent of frame
  // history. The coefficients are relative tensions, in chart units.
  const fit=.0025;
  // Near the hem of this patch the fabric spans the underbust
  // vertically. Across the fullest part, horizontal tension dominates.
  for(let pass=0;pass<50;pass++){
   const stride=pass%2?1:-1;
   for(let j=1;j<H-1;j++){
    const y=stride>0?j:H-1-j;
    const warp=.045+11*smooth(23,15,y),sum=2+2*warp+fit;
    let i=stride>0?j*W+1:(H-j)*W-2;
    for(let c=1;c<W-1;c++,i+=stride){
     if(!depth[i])continue;
     const q=(height[i-1]+height[i+1]+warp*(height[i-W]+height[i+W])+fit*depth[i])/sum;
     height[i]=max(depth[i],height[i]+1.57*(q-height[i]))
    }
   }
  }

  // Cubic B-splines prevent highlights from following an 8 mm grid.
  // At contact, ease to the interpolated body surface from above.
  for(let k=0;k<vertices.length;k++){
   const i=vertices[k],s=k*4,j=stencil[s],x=stencil[s+1],y=stencil[s+2];
   const s0=(1-y)**3/6,s1=2/3-y*y*(1-y*.5),s2=2/3-(1-y)**2*(.5+.5*y),s3=y*y*y/6;
   const t0=(1-x)**3/6,t1=2/3-x*x*(1-x*.5),t2=2/3-(1-x)**2*(.5+.5*x),t3=x*x*x/6;
   let front=0;
   for(let k=0;k<4;k++){
    const a=j+(k-1)*W;
    front+=(k===0?s0:k===1?s1:k===2?s2:s3)*(t0*height[a-1]+t1*height[a]+t2*height[a+1]+t3*height[a+2])
   }
   const gap=max(0,front-z[i+2]),t=min(1,gap/.003);
   z[i+2]+=gap*t*(2-t)*stencil[s+3];no[i]=no[i+1]=no[i+2]=0
  }
  // Area-weighted normals on the actual supported facets. Recompute
  // the affected vertices only and preserve every boundary normal.
  for(let k=0;k<tri.length;k+=3){
   const a=tri[k],b=tri[k+1],c=tri[k+2];
   const x=z[b]-z[a],y=z[b+1]-z[a+1],t=z[b+2]-z[a+2];
   const u=z[c]-z[a],v=z[c+1]-z[a+1],w=z[c+2]-z[a+2];
   const dx=y*w-t*v,dy=t*u-x*w,dz=x*v-y*u;
   for(let r=k;r<k+3;r++){
    const i=tri[r];
    if(mask[i/3]){no[i]+=dx;no[i+1]+=dy;no[i+2]+=dz}
   }
  }
  for(let k=0;k<vertices.length;k++){
   const i=vertices[k],inv=1/(Math.sqrt(no[i]*no[i]+no[i+1]*no[i+1]+no[i+2]*no[i+2])||1);
   no[i]*=inv;no[i+1]*=inv;no[i+2]*=inv
  }
  position.needsUpdate=normal.needsUpdate=true
 }
 return {position,normal,update}
}

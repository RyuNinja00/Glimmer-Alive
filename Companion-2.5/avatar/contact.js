// Swept, disjoint indexed triangle meshes. A primitive belongs to exactly
// one incident face. This lets the same bounding tree cover VF in both
// directions and EE without allocating a per-query set of visited pairs.
import {impact,distance} from './sweep.js';
import {Matrix4} from './three.js';
const {min,max,sqrt,abs}=Math;

function refit(refs,begin,end,box,i,x){
 let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
 for(let j=begin;j<end;j++){
  const a=refs[j];
  const xj=x[a],yj=x[a+1],zj=x[a+2];
  if(x0>xj)x0=xj;
  if(x1<xj)x1=xj;
  if(y0>yj)y0=yj;
  if(y1<yj)y1=yj;
  if(z0>zj)z0=zj;
  if(z1<zj)z1=zj
 }
 box[i]=x0;box[i+1]=y0;box[i+2]=z0;box[i+3]=x1;box[i+4]=y1;box[i+5]=z1
}

export function surface(x,index,mass,name='surface',faceIDs,leaf=4,provider){
 const count=x.length/3,n=index.length/3;
 const prev=x.slice(),owners=new Uint8Array(n),seen=new Uint8Array(count),edges=new Set();
 const ids=new Uint32Array(n),centres=new Float32Array(n*3);
 for(let f=0;f<n;f++){
  ids[f]=f;
  for(let j=0;j<3;j++){
   const a=index[3*f+j],b=index[3*f+(j+1)%3],key=min(a,b)*count+max(a,b);
   if(!seen[a]){owners[f]|=1<<j;seen[a]=1}
   if(!edges.has(key)){owners[f]|=8<<j;edges.add(key)}
  }
 }
 let ready=false,total=0;
 const cap=2**Math.ceil(Math.log2(max(n,leaf)/leaf))*2;
 const low=new Uint32Array(cap),high=low.slice(),left=low.slice(),right=low.slice();
 const boxes=new Float64Array(cap*6),tri=new Float64Array(6*n);
 function split(l,r){
  const k=total++;
  low[k]=l;high[k]=r;
  if(r-l<=leaf)return k;
  let axis=0,best=-1;
  for(let d=0;d<3;d++){
   let a=Infinity,b=-Infinity;
   for(let j=l;j<r;j++){
    const c=centres[ids[j]*3+d];
    a=min(a,c);b=max(b,c)
   }
   if(b-a>best){axis=d;best=b-a}
  }
  // Partition by the median without sorting every internal subarray.
  const m=(l+r)>>1;
  let i=l,j=r-1;
  while(i<j){
   const pivot=centres[3*ids[(i+j)>>1]+axis];
   let a=i,b=j;
   while(a<=b){
    while(centres[3*ids[a]+axis]<pivot)a++;
    while(centres[3*ids[b]+axis]>pivot)b--;
    if(a<=b){const t=ids[a];ids[a++]=ids[b];ids[b--]=t}
   }
   if(m<=b)j=b;else if(m>=a)i=a;else break
  }
  left[k]=split(l,m);right[k]=split(m,r);return k
 }

 // For a dense kinematic mesh, refit only block bounds up front. Each
 // block caches just the distinct vertices of its incident triangles.
 // Narrow phase fills triangle boxes on first access during this frame.
 const prior=leaf>4&&new Float64Array(cap*6);
 const block=leaf>4,first=new Uint32Array(cap+1),stamps=new Uint32Array(cap);
 const tmpBox=new Float64Array(6);
 let refs,stamp=0;
 function build(){
  for(let i=0;i<n;i++){
   const a=index[i*3]*3,b=index[i*3+1]*3,c=index[i*3+2]*3;
   for(let j=0;j<3;j++)centres[i*3+j]=x[a+j]+x[b+j]+x[c+j]
  }
  split(0,n);ready=true;
  if(!block)return;
  const list=[],tag=new Uint32Array(count);
  for(let k=0;k<total;k++){
   first[k]=list.length;
   if(left[k])continue;
   for(let j=low[k];j<high[k];j++)for(let d=0;d<3;d++){
    const v=index[ids[j]*3+d];
    if(tag[v]!==k+1){tag[v]=k+1;list.push(3*v)}
   }
  }
  first[total]=list.length;
  refs=Uint32Array.from(list);provider?.setup(total,first,refs)
 }
 function box(i){
   const a=index[i*3]*3,b=index[i*3+1]*3,c=index[i*3+2]*3;
   for(let j=0;j<3;j++){
    const u=x[a+j],v=x[b+j],w=x[c+j];
    tri[i*6+j]=min(u,v,w,prev[a+j],prev[b+j],prev[c+j]);
    tri[i*6+j+3]=max(u,v,w,prev[a+j],prev[b+j],prev[c+j])
   }
 }
 function touch(k){
  if(!block||stamps[k]===stamp)return;
  stamps[k]=stamp;
  if(provider){
   // Replace the conservative skin bound with exact swept extents.
   // All subsequent visits to this leaf can reject on the tighter box.
   provider.fill(refs,first[k],first[k+1],prev);
   const a=k*6;
   refit(refs,first[k],first[k+1],boxes,a,x);
   refit(refs,first[k],first[k+1],tmpBox,0,prev);
   for(let j=0;j<3;j++){
    boxes[a+j]=min(boxes[a+j],tmpBox[j]);
    boxes[a+j+3]=max(boxes[a+j+3],tmpBox[j+3])
   }
  }
  for(let j=low[k];j<high[k];j++)box(ids[j])
 }
 function fit(consecutive=false){
  const advanced=consecutive&&ready;
  if(!ready)build();
  stamp++;
  if(!block)for(let i=0;i<n;i++)box(i);
  for(let k=total-1;k>=0;k--){
   const i=k*6;
   if(left[k]){
    const a=left[k]*6,b=right[k]*6;
    for(let d=0;d<3;d++){
     boxes[i+d]=min(boxes[a+d],boxes[b+d]);
     boxes[i+d+3]=max(boxes[a+d+3],boxes[b+d+3])
    }
   }else if(block){
    if(provider){
     provider.bounds(k,boxes,i);
     if(!advanced){
      for(let d=i;d<i+6;d++)prior[d]=boxes[d];
      continue
     }
    }else{
     if(!advanced)refit(refs,first[k],first[k+1],prior,i,prev);
     refit(refs,first[k],first[k+1],boxes,i,x)
    }
    for(let d=i;d<i+3;d++){
     const lo=prior[d],hi=prior[d+3];
     prior[d]=boxes[d];prior[d+3]=boxes[d+3];
     boxes[d]=min(lo,prior[d]);boxes[d+3]=max(hi,prior[d+3])
    }
   }else for(let d=0;d<3;d++){
    let lo=Infinity,hi=-Infinity;
    for(let j=low[k];j<high[k];j++){
     const a=6*ids[j]+d;lo=min(lo,tri[a]);hi=max(hi,tri[a+3])
    }
    boxes[i+d]=lo;boxes[i+d+3]=hi
   }
  }
 }
 return {x,prev,index,owners,mass,name,ids,low,high,left,right,boxes,tri,fit,faceIDs,touch}
}

function near(a,i,b,j,r){
 return a[i]<=b[j+3]+r&&b[j]<=a[i+3]+r&&a[i+1]<=b[j+4]+r&&b[j+1]<=a[i+4]+r&&
  a[i+2]<=b[j+5]+r&&b[j+2]<=a[i+5]+r
}
// A fixed axis gives a separating certificate for the whole interval
// when all projected vertices stay ordered at both endpoints. Use the
// end normal even at the start. Two changing normals would be unsafe.
function projected(x,i,a,b,c){return x[i]*a+x[i+1]*b+x[i+2]*c}
function apart(A,B,f,g,range){
 const x=A.x,y=B.x,u=A.prev,v=B.prev;
 const a=A.index[f*3]*3,b=A.index[f*3+1]*3,c=A.index[f*3+2]*3;
 const p=B.index[g*3]*3,q=B.index[g*3+1]*3,r=B.index[g*3+2]*3;
 const l=y[q]-y[p],m=y[q+1]-y[p+1],n=y[q+2]-y[p+2];
 const i=y[r]-y[p],j=y[r+1]-y[p+1],k=y[r+2]-y[p+2];
 const d=m*k-n*j,e=n*i-l*k,h=l*j-m*i,dist=(range+1e-10)*sqrt(d*d+e*e+h*h);
 if(dist<1e-18)return false;
 const z=projected(y,p,d,e,h),s=projected(x,a,d,e,h)-z,t=projected(x,b,d,e,h)-z,w=projected(x,c,d,e,h)-z;
 if(min(s,t,w)>dist)return min(projected(u,a,d,e,h),projected(u,b,d,e,h),projected(u,c,d,e,h))>
  max(projected(v,p,d,e,h),projected(v,q,d,e,h),projected(v,r,d,e,h))+dist;
 if(max(s,t,w)<-dist)return max(projected(u,a,d,e,h),projected(u,b,d,e,h),projected(u,c,d,e,h))<
  min(projected(v,p,d,e,h),projected(v,q,d,e,h),projected(v,r,d,e,h))-dist;
 return false
}

function separation(hit){
 let gap=0;
 const {surfaces,ids,weights,normal:n}=hit;
 for(let i=0;i<4;i++){
  const x=surfaces[i].x,j=3*ids[i];
  gap+=weights[i]*(x[j]*n.x+x[j+1]*n.y+x[j+2]*n.z)
 }
 return gap
}

// A rendered pleat vertex uses the bilinear displacement of up to four
// control particles. Use the transpose of exactly this map when assembling
// the contact gradient, including repeated particles at a triangle edge.
export function bindControls(s,sim,w,sx,sy,limit=Infinity){
 const row=sx*(w-1)+1,rows=[],links=Array.from(sim.mass,()=>[]);
 for(let j=0;j<s.refs.length;j++){
  const k=s.refs[j],u=k%row/sx,v=Math.floor(k/row)/sy;
  const a=Math.floor(v)*w+Math.floor(u),p=u%1,q=v%1,r=[];
  function add(i,f){
   if(!f||!sim.mass[i])return;
   r.push([i,f]);links[i].push([j,f])
  }
  add(a,(1-p)*(1-q));add(a+1,p*(1-q));add(a+w,(1-p)*q);add(a+w+1,p*q);
  rows.push(r)
 }
 const controls=sim.x.slice(),initial=controls.slice();
 s.mass=sim.mass;
 s.rows=rows;
 s.begin=origin=>{
  for(let i=0;i<controls.length;i+=3){
   controls[i]=sim.x[i]-origin.x;controls[i+1]=sim.x[i+1]-origin.y;controls[i+2]=sim.x[i+2]-origin.z
  }
  initial.set(controls)
 };
 s.offset=(i,x,y,z)=>{
  // A hard attachment can make a requested correction infeasible. A
  // tiny barycentric coefficient beside it must not launch a whole
  // pleat across the body. Leave the excess in the residual report.
  const a=controls[3*i]-initial[3*i],b=controls[3*i+1]-initial[3*i+1],c=controls[3*i+2]-initial[3*i+2];
  const length=Math.hypot(a+x,b+y,c+z);
  if(length>limit){
   const f=limit/length;
   x=(a+x)*f-a;y=(b+y)*f-b;z=(c+z)*f-c
  }
  controls[3*i]+=x;controls[3*i+1]+=y;controls[3*i+2]+=z;
  for(const [j,f] of links[i]){
   s.x[3*j]+=f*x;s.x[3*j+1]+=f*y;s.x[3*j+2]+=f*z
  }
 };
 s.commit=(origin,dt)=>sim.correct(controls,origin,dt)
}
function gradients({surfaces,weights,ids}){
 const list=[];
 function add(s,id,w){
  const v=list.find(x=>x.s===s&&x.id===id);
  if(v)v.w+=w;
  else list.push({s,id,w})
 }
 for(let j=0;j<4;j++){
  const s=surfaces[j];
  if(!s.mass)continue;
  if(s.rows){
   for(const [id,f] of s.rows[ids[j]])add(s,id,weights[j]*f)
  }else add(s,ids[j],weights[j])
 }
 return list
}
function project(hit,radius,friction){
 const gap=separation(hit);
 if(gap>=radius-1e-10)return false;
 const {ids,surfaces,weights,normal:n}=hit;
 let den=0,dx=0,dy=0,dz=0;
 for(let i=0;i<4;i++){
  const s=surfaces[i],id=ids[i],k=3*id,w=weights[i];
  dx+=w*(s.x[k]-s.prev[k]);dy+=w*(s.x[k+1]-s.prev[k+1]);dz+=w*(s.x[k+2]-s.prev[k+2])
 }
 const grad=hit.grad??=gradients(hit);
 for(const {s,id,w} of grad)den+=w*w*s.mass[id];
 if(den<1e-12)return false;
 const normal=dx*n.x+dy*n.y+dz*n.z;
 dx-=normal*n.x;dy-=normal*n.y;dz-=normal*n.z;
 const delta=radius-gap;
 const drag=min(1,friction*delta/max(1e-12,sqrt(dx*dx+dy*dy+dz*dz)));
 for(const {s,id,w} of grad){
  const scale=w*s.mass[id]/den;
  if(!scale)continue;
  const x=scale*(delta*n.x-drag*dx),y=scale*(delta*n.y-drag*dy),z=scale*(delta*n.z-drag*dz);
  if(s.offset)s.offset(id,x,y,z);
  else{s.x[3*id]+=x;s.x[3*id+1]+=y;s.x[3*id+2]+=z}
  s.changed=true
 }
 return true
}


// In diagnostic mode, bracket the minimum over the entire segment.
// A negative impact query gives a lower bound. A positive query gives
// an upper bound only after checking its actual witness. If a grazing
// contact exhausts conservative advancement, keep the wider bracket.
// This is independent of the radius used by the contact solver.
function closestDuring(from,to,edge,high,probe){
 const witness=t=>{
  for(let i=0;i<12;i++)probe[i]=from[i]+t*(to[i]-from[i]);
  return distance(probe,edge)
 };
 let lo=0,hi=min(high,distance(from,edge),distance(to,edge));
 if(hi===high){
  const near=impact(from,to,0,1,2,3,edge,hi);
  if(!near)return high;
  hi=min(hi,witness(near.t))
 }
 for(let j=0;j<12&&hi-lo>1e-5;j++){
  const mid=.5*(lo+hi);
  const hit=impact(from,to,0,1,2,3,edge,mid);
  if(hit){
   const d=witness(hit.t);
   if(d>mid+1.1e-8){probe[12]=1;break}
   hi=min(hi,d)
  }else lo=mid
 }
 probe[13]=min(probe[13],lo);
 return hi
}

// Clearance is the closest sampled endpoint distance less the thickness.
// Penetration is the attempted endpoint deficit on the first impact plane.
// Duration is the union of first-to-last contact spans (a grazing pair
// can separate then re-enter, so this is an upper estimate per interval).
export function sweepPair(A,B,{radius=.0008,range=radius,dt=0,friction=.23,passes=2,brute=false,measure=false,intervals}={}){
 if(range<radius||!(radius>=0))throw Error('Invalid contact range');
 const hits=[],start=new Float64Array(12),end=start.slice();
 const witness=measure?new Float64Array(14):null;
 let swept=range;
 if(measure)witness[13]=range;
 let checks=0,minimum=Infinity,penetration=0,resolved=0,limited=0,worst=null;
 function probe(s,t,a,b,c,d,edge,f,g){
  // A folded panel may hit itself. Only reject incident primitives.
  // Rejecting entire adjacent faces can lose an owned vertex of a fold.
  if(s===t&&(a===c||a===d||(edge?b===c||b===d:a===b)))return;
  // Reject using relative coordinates at both endpoints. For a moving
  // simplex the projection extrema are bounded by the endpoint extrema.
  for(let i=0;i<3;i++){
   const p=3*a+i,q=3*b+i,r=3*c+i,l=3*d+i;
   if(edge){
    const u=s.prev[p],v=s.prev[q],w=t.prev[r],z=t.prev[l];
    if(min(u,v)-max(w,z)>range&&min(s.x[p],s.x[q])-max(t.x[r],t.x[l])>range||
       min(w,z)-max(u,v)>range&&min(t.x[r],t.x[l])-max(s.x[p],s.x[q])>range)return
   }else if(s.prev[p]-max(t.prev[q],t.prev[r],t.prev[l])>range&&s.x[p]-max(t.x[q],t.x[r],t.x[l])>range||
    min(t.prev[q],t.prev[r],t.prev[l])-s.prev[p]>range&&min(t.x[q],t.x[r],t.x[l])-s.x[p]>range)return
  }
  checks++;
  for(let j=0;j<4;j++){
   const obj=j<1+edge?s:t,k=3*(j===0?a:j===1?b:j===2?c:d);
   for(let i=0;i<3;i++){start[j*3+i]=obj.prev[k+i];end[j*3+i]=obj.x[k+i]}
  }
  minimum=min(minimum,distance(end,edge));
  if(measure&&swept>0)swept=closestDuring(start,end,edge,swept,witness);
  const hit=impact(start,end,0,1,2,3,edge,radius);
  if(!hit)return;
  const reverse=impact(end,start,0,1,2,3,edge,radius);
  hit.exit=reverse?max(hit.t,1-reverse.t):1;
  hit.surfaces=edge?[s,s,t,t]:[s,t,t,t];
  hit.ids=[a,b,c,d];hits.push(hit);
  if(hit.limited)limited++;
  const deficit=radius-separation(hit);
  if(deficit>penetration||!worst){
   penetration=max(penetration,deficit);
   worst={a:s.name,b:t.name,faces:[s.faceIDs?.[f]??f,t.faceIDs?.[g]??g],edge,toi:hit.t}
  }
 }
 function faces(f,g){
  if(!brute&&apart(A,B,f,g,range))return;
  const a=f*3,b=g*3,x=A.index,y=B.index,u=A.owners[f],v=B.owners[g];
  for(let j=0;j<3;j++){
   if(u&1<<j)probe(A,B,x[a+j],y[b],y[b+1],y[b+2],false,f,g);
   if(v&1<<j)probe(B,A,y[b+j],x[a],x[a+1],x[a+2],false,g,f);
   if(u&8<<j)for(let k=0;k<3;k++)if(v&8<<k)
    probe(A,B,x[a+j],x[a+(j+1)%3],y[b+k],y[b+(k+1)%3],true,f,g)
  }
 }
 function visit(i,j){
  if(A===B&&A.low[i]>=B.high[j]-1)return;
  if(!near(A.boxes,i*6,B.boxes,j*6,range))return;
  if(A.left[i]&&(!B.left[j]||A.high[i]-A.low[i]>=B.high[j]-B.low[j])){
   visit(A.left[i],j);visit(A.right[i],j)
  }else if(B.left[j]){
   visit(i,B.left[j]);visit(i,B.right[j])
  }else{
   A.touch(i);B.touch(j);
   if(!near(A.boxes,i*6,B.boxes,j*6,range))return;
   for(let v=B.low[j];v<B.high[j];v++){
    const g=B.ids[v];
    if(!near(A.boxes,i*6,B.tri,g*6,range))continue;
    for(let u=A.low[i];u<A.high[i];u++){
     if(A===B&&u>=v)continue;
     const f=A.ids[u];
     if(near(A.tri,f*6,B.tri,g*6,range)){
      if(A===B&&f>g)faces(g,f);else faces(f,g)
     }
    }
   }
  }
 }
 if(brute){
  A.materialize?.();if(A!==B)B.materialize?.();
  for(let i=0;i<A.ids.length;i++)for(let j=A===B?i+1:0;j<B.ids.length;j++)faces(i,j)
 }else visit(0,0);
 hits.sort((a,b)=>a.t-b.t);
 let duration=0,last=0,residual=0;
 for(const h of hits){
  if(intervals)intervals.push([h.t,h.exit]);
  duration+=max(0,h.exit-max(h.t,last));
  last=max(last,h.exit)
 }
 for(let i=0;i<passes;i++)for(const h of hits)if(project(h,radius,i===0?friction:0))resolved++;
 for(const h of hits)residual=max(residual,radius-separation(h));
 if(A.changed&&hits.length)A.fit();
 if(B.changed&&hits.length)B.fit();
 return {pair:[A.name,B.name],checks,hits:hits.length,limited,resolved,
  minMM:1000*(min(minimum,range)-radius),bounded:minimum>=range,
  sweptMM:measure?1000*(swept-radius):null,
  sweptLowMM:measure?1000*(witness[13]-radius):null,
  sweptBounded:measure&&swept>=range,uncertain:measure&&!!witness[12],
  penetrationMM:penetration*1000,residualMM:residual*1000,durationMS:1000*dt*duration,worst}
}


// Broad phase for the full kinematic mesh. A sphere encloses each
// block of bind vertices. Rotate its centre by each contributing bone
// and bound the blend using the weight interval in that block. A tile
// delta covers ALL changes to the source positions (tissue, fit and
// shoulder correctives). If a swept block overlaps, skin both endpoints
// of its actual triangles on demand, including a previously idle block.
function skinBlocks(x,vertices,position,joints,weight,matrices){
 const rest=position.slice(),stamp=new Uint32Array(vertices.length);
 const delta2=new Float64Array(Math.ceil(position.length/192));
 const frame=()=>({p:position.slice(),m:new Float64Array(matrices.length*16),x:0,y:0,z:0});
 let curr=frame(),last=frame(),version=0,reset,scale;
 let centre,offset,terms,tiles,tileStart;
 for(let i=0;i<vertices.length;i++){
  const k=3*vertices[i];
  x[3*i]=rest[k];x[3*i+1]=rest[k+1];x[3*i+2]=rest[k+2]
 }
 function setup(total,first,refs){
  centre=new Float64Array(4*total);
  offset=new Uint32Array(total+1);tileStart=offset.slice();
  const ids=[],groups=[];
  const lo=new Float64Array(matrices.length),hi=lo.slice(),visits=lo.slice();
  const unique=new Set();
  for(let i=0;i<total;i++){
   offset[i]=ids.length;tileStart[i]=groups.length;
   const l=first[i],r=first[i+1];
   if(l===r)continue;
   const k=4*i;
   lo.fill(1);hi.fill(0);visits.fill(0);unique.clear();
   let a=0,b=0,c=0;
   for(let j=l;j<r;j++){
    const v=vertices[refs[j]/3];
    a+=rest[3*v];b+=rest[3*v+1];c+=rest[3*v+2];
    unique.add(v>>6);
    for(let t=4*v;t<4*v+4;t++){
     const w=weight[t],id=joints[t];
     if(!w)continue;
     lo[id]=min(lo[id],w);hi[id]=max(hi[id],w);visits[id]++
    }
   }
   for(const tile of unique)groups.push(tile);
   a/=r-l;b/=r-l;c/=r-l;
   let radius=0;
   for(let j=l;j<r;j++){
    const v=3*vertices[refs[j]/3],u=rest[v]-a,vv=rest[v+1]-b,w=rest[v+2]-c;
    radius=max(radius,u*u+vv*vv+w*w)
   }
   centre[k]=a;centre[k+1]=b;centre[k+2]=c;centre[k+3]=sqrt(radius);
   let base=0;
   for(let j=1;j<hi.length;j++)if(visits[j]>visits[base])base=j;
   ids.push(base*16,0,0);
   for(let j=0;j<hi.length;j++)if(j!==base&&hi[j]){
    const low=visits[j]===r-l?lo[j]:0;
    ids.push(j*16,.5*(low+hi[j]),.5*(hi[j]-low))
   }
  }
  offset[total]=ids.length;tileStart[total]=groups.length;
  tiles=Uint32Array.from(groups);terms=Float64Array.from(ids)
 }
 function capture(origin,cut){
  reset=cut||!version;version++;
  const swap=last;last=curr;curr=swap;
  curr.x=origin.x;curr.y=origin.y;curr.z=origin.z;
  const m=curr.m;
  scale=1;
  for(let i=0;i<matrices.length;i++){
   const k=16*i;
   m.set(matrices[i].elements,k);
   for(let j=k;j<k+3;j++)scale=max(scale,m[j]*m[j]+m[j+4]*m[j+4]+m[j+8]*m[j+8])
  }
  scale=sqrt(scale);
  curr.p.set(position);
  for(let i=0,k=0;i<position.length;i+=192,k++){
   let high=0;
   const end=min(position.length,i+192);
   for(let j=i;j<end;j+=3){
    const a=position[j]-rest[j],b=position[j+1]-rest[j+1],c=position[j+2]-rest[j+2];
    high=max(high,a*a+b*b+c*c)
   }
   delta2[k]=high
  }
 }
 function bounds(i,target,k){
  const h=4*i,a=centre[h],b=centre[h+1],c=centre[h+2];
  const m=curr.m,t=offset[i],s=terms[t];
  const x0=m[s]*a+m[s+4]*b+m[s+8]*c+m[s+12];
  const y0=m[s+1]*a+m[s+5]*b+m[s+9]*c+m[s+13];
  const z0=m[s+2]*a+m[s+6]*b+m[s+10]*c+m[s+14];
  let change=0;
  for(let j=tileStart[i];j<tileStart[i+1];j++)change=max(change,delta2[tiles[j]]);
  // Foundation skin weights sum to one to Float32 precision.
  const pad=(centre[h+3]+sqrt(change))*scale+2e-6;
  let x=x0-curr.x,y=y0-curr.y,z=z0-curr.z,rx=pad,ry=pad,rz=pad;
  for(let j=t+3;j<offset[i+1];j+=3){
   const u=terms[j],w=terms[j+1],r=terms[j+2];
   const dx=m[u]*a+m[u+4]*b+m[u+8]*c+m[u+12]-x0;
   const dy=m[u+1]*a+m[u+5]*b+m[u+9]*c+m[u+13]-y0;
   const dz=m[u+2]*a+m[u+6]*b+m[u+10]*c+m[u+14]-z0;
   x+=dx*w;y+=dy*w;z+=dz*w;
   rx+=abs(dx)*r;ry+=abs(dy)*r;rz+=abs(dz)*r
  }
  target[k]=x-rx;target[k+1]=y-ry;target[k+2]=z-rz;
  target[k+3]=x+rx;target[k+4]=y+ry;target[k+5]=z+rz
 }
 function skin(frame,at,j,out){
  const p=frame.p,m=frame.m,u=p[3*at],v=p[3*at+1],w=p[3*at+2];
  let a=0,b=0,c=0;
  for(let h=4*at;h<4*at+4;h++){
   const f=weight[h];
   if(!f)continue;
   const k=16*joints[h];
   a+=f*(m[k]*u+m[k+4]*v+m[k+8]*w+m[k+12]);
   b+=f*(m[k+1]*u+m[k+5]*v+m[k+9]*w+m[k+13]);
   c+=f*(m[k+2]*u+m[k+6]*v+m[k+10]*w+m[k+14])
  }
  out[j]=a-frame.x;out[j+1]=b-frame.y;out[j+2]=c-frame.z
 }
 function fill(refs,l,r,prev){
  for(let i=l;i<r;i++){
   const k=refs[i],v=k/3;
   if(stamp[v]===version)continue;
   const was=stamp[v];
   const at=vertices[v];stamp[v]=version;
   if(!reset){
    if(was===version-1){prev[k]=x[k];prev[k+1]=x[k+1];prev[k+2]=x[k+2]}
    else skin(last,at,k,prev)
   }
   skin(curr,at,k,x);
   if(reset){prev[k]=x[k];prev[k+1]=x[k+1];prev[k+2]=x[k+2]}
  }
 }
 return {setup,capture,bounds,fill}
}

// Exact weighted skinning of referenced vertices, including the moving
// shoulder corrective and current tissue displacement. All meshes use
// the studio's common, identity bind. An optional face filter limits work
// to the regions a supported cut can reach. Preserve source triangle IDs.
export function skinned(mesh,filter,name=mesh.name,lazy=false){
 const {position:p,skinIndex:si,skinWeight:sw}=mesh.geometry.attributes;
 const {bones,boneInverses}=mesh.skeleton,ids=mesh.geometry.index.array;
 const map=new Int32Array(p.count).fill(-1),vertices=[],faces=[],numbers=[];
 for(let i=0;i<ids.length;i+=3){
  if(filter&&!filter(ids[i])&&!filter(ids[i+1])&&!filter(ids[i+2]))continue;
  numbers.push(i/3);
  for(let j=0;j<3;j++){
   const v=ids[i+j];
   if(map[v]<0){map[v]=vertices.length;vertices.push(v)}
   faces.push(map[v])
  }
 }
 const refs=Uint32Array.from(vertices),matrices=bones.map(()=>new Matrix4());
 // Expand the inseam blend only once. The renderer composes the
 // matrices, here we distribute the same coefficients to the weights.
 const bridge=mesh.geometry.attributes.bridge;
 const weights=bridge?sw.array.slice():sw.array;
 if(bridge)for(let i=0;i<bridge.count;i++){
  const f=bridge.getX(i);
  if(!f)continue;
  const q=weights[4*i+1]*f;
  weights[4*i+1]-=q;weights[4*i+2]+=q
 }
 const x=new Float64Array(refs.length*3);
 const provider=lazy&&refs.length>=12000?skinBlocks(x,refs,p.array,si.array,weights,matrices):null;
 const s=surface(x,Uint32Array.from(faces),null,name,Uint32Array.from(numbers),refs.length>=12000?64:4,provider);
 s.refs=refs;
 if(provider)s.materialize=()=>{
  for(let i=0;i<s.low.length;i++)if(!s.left[i]&&s.high[i]>s.low[i])s.touch(i)
 };
 s.capture=(origin,reset=false)=>{
  for(let j=0;j<bones.length;j++)matrices[j].multiplyMatrices(bones[j].matrixWorld,boneInverses[j]);
  if(provider){provider.capture(origin,reset);s.fit(!reset);return}
  const pos=p.array,index=si.array;
  if(!reset)s.prev.set(x);
  for(let j=0;j<refs.length;j++){
   const i=refs[j],u=pos[3*i],v=pos[3*i+1],w=pos[3*i+2];
   let a=0,b=0,c=0;
   for(let h=4*i;h<4*i+4;h++){
    const t=weights[h];
    if(!t)continue;
    const m=matrices[index[h]].elements;
    a+=t*(m[0]*u+m[4]*v+m[8]*w+m[12]);
    b+=t*(m[1]*u+m[5]*v+m[9]*w+m[13]);
    c+=t*(m[2]*u+m[6]*v+m[10]*w+m[14])
   }
   x[3*j]=a-origin.x;x[3*j+1]=b-origin.y;x[3*j+2]=c-origin.z
  }
  if(reset)s.prev.set(x);
  s.fit(!reset)
 };
 return s
}

export function gridIndex(w,h){
 const indices=[];
 for(let j=1;j<h;j++)for(let i=1;i<w;i++){
  const k=w*j+i;
  indices.push(k-w-1,k-1,k,k,k-w,k-w-1)
 }
 return new Uint32Array(indices)
}

// Keep the last corrected endpoints. Subtract the same pelvis translation
// on every mesh, separately at each time, to narrow sweeps during a squat.
const bodyCache=new WeakMap();
export function contacts(body,rig){
 const panels=[],trims=[];
 let last,key,obstacle;
 const origin=rig.bones.hips.position.clone();
 function attach(sim,w,h,name,paint,kind,mesh,sx,sy,index){
  const s=mesh?skinned(mesh,null,name):surface(sim.x.slice(),index??gridIndex(w,h),sim.mass,name);
  if(mesh)bindControls(s,sim,w,sx,sy,kind==='hem'?.018:.012);
  panels.push({s,sim,kind,paint})
 }
 function trim(mesh){trims.push(skinned(mesh))}
 function reset(){last=undefined}
 function solve(time,pose,held,detail){
  const dt=time-last;
  const cutFrame=key!==pose||!(dt>=0&&dt<=.14);
  if(held){last=undefined;body.userData.contact=[];return}
  if(!cutFrame&&dt===0){body.userData.contact=[];return}
  last=time;key=pose;
  rig.bones.hips.getWorldPosition(origin);
  const rows=[],intervals=[];
  for(const {s,sim} of panels){
   s.changed=false;
   if(s.begin){s.begin(origin);s.capture(origin,cutFrame);continue}
   s.prev.set(s.x);
   for(let i=0;i<s.x.length;i+=3){
    s.x[i]=sim.x[i]-origin.x;s.x[i+1]=sim.x[i+1]-origin.y;s.x[i+2]=sim.x[i+2]-origin.z
   }
   if(cutFrame)s.prev.set(s.x);
   s.fit()
  }
  for(const s of trims)s.capture(origin,cutFrame);
  // Reuse the same previous frame when switching the clearance range.
  function check(a,b){
   if(cutFrame)return;
   const row=sweepPair(a,b,{dt,radius:.00065,range:detail?.0025:.0008,friction:.21,measure:!!detail,intervals});
   rows.push(row)
  }
  for(let i=0;i<panels.length;i++){
   const {s,kind}=panels[i];
   if(kind==='piece')check(s,s);
   for(let j=i+1;j<panels.length;j++)check(s,panels[j].s);
   if(kind==='neck')for(const t of trims)check(s,t)
  }
  if(panels.length){
   if(!obstacle){
    obstacle=bodyCache.get(body)??skinned(body,null,'Foundation',true);
    bodyCache.set(body,obstacle)
   }
   obstacle.capture(origin,cutFrame);
   for(const {s} of panels)check(s,obstacle)
  }
  for(const {s,sim,paint} of panels)if(s.changed){
   if(s.commit)s.commit(origin,dt);else sim.correct(s.x,origin,dt);
   paint()
  }
  // Union across every pair, counting concurrent contacts once.
  let end=0;
  rows.durationMS=0;
  intervals.sort((a,b)=>a[0]-b[0]);
  for(const [inTime,out] of intervals){
   rows.durationMS+=max(0,out-max(end,inTime))*1000*dt;
   end=max(end,out)
  }
  body.userData.contact=rows
 }
 return {attach,trim,solve,reset}
}

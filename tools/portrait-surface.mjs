// Offline postprocess for the pinned VRM Avatar Maker export. No runtime mesh
// subdivision. Only the clothed geometry already present in the export is used.
const clamp=x=>Math.max(0,Math.min(1,x));
const soft=x=>clamp(x)**2*(3-2*clamp(x));
const gauss=(x,r)=>Math.exp(-((x/r)**2));
const key=(a,b)=>Math.min(a,b)*65536+Math.max(a,b);

function sculpt(p){
 for(let i=0;i<p.length;i+=3){
  const x=p[i]*1000,y=p[i+1]*1000,z=p[i+2]*1000;
  if(y<1360||z<35)continue;
  const ax=Math.abs(x),front=soft((z-85)/37),jaw=gauss(y-1410,27);
  // Keep the eye sockets in register with the separate eyeballs and lashes.
  const cheek=front*gauss(ax-38,17)*gauss(y-1460,13);
  const wing=gauss(y-1452,9)*gauss(x,17)*soft((z-131)/11);
  const tip=gauss(y-1456,7)*gauss(x,10)*soft((z-147)/7);
  const lip=front*gauss(y-1427,10)*gauss(x,24)*soft((z-126)/11);
  const bow=gauss(ax-5.5,3.2)*gauss(y-1435,4.1);
  const corner=gauss(ax-22,7.5)*gauss(y-1427,7);
  const lower=gauss(y-1421,4.5);
  p[i]*=1-.089*jaw*soft((z-34)/44)-.094*wing+.046*lip;
  // Bring the outer cheek gently into the jawline in three-quarter views.
  p[i]*=1-.021*gauss(ax-58,16)*gauss(y-1454,28)*soft((z-56)/31);
  p[i+1]+=(.00145*tip+.0007*lip*bow+.00145*corner*front-.0018*lip*lower
          +.00165*gauss(y-1383,15)*gauss(x,28));
  p[i+2]+=.0018*cheek-.00165*tip+.0013*lip*(.58+lower)-.00115*jaw*front*gauss(x,25)
 }
}

// Relax irregular cheek, chin and forehead edges before subdivision. Neighbors
// are shared across coincident UV seams. Pin the lip line and both lid rims.
function relax(p,tris){
 const ids=weldIds(p),ring=ids.map(()=>new Set());
 for(let t=0;t<tris.length;t+=3){
  for(let k=0;k<3;k++){
   const a=ids[tris[t+k]],b=ids[tris[t+(k+1)%3]];
   ring[a].add(b);ring[b].add(a)
  }
 }
 for(let pass=0;pass<3;pass++){
  const prev=p.slice();
  for(let i=0;i<ids.length;i++){
   const x=Math.abs(prev[3*i])*1000,y=prev[3*i+1]*1000,z=prev[3*i+2]*1000;
   const gate=soft((y-1365)/28)*soft((z-52)/47);
   const eyelids=soft((Math.abs(y-1487)-8)/10)+soft((Math.abs(x-29)-18)/8);
   const center=Math.max(soft((x-18)/17),soft((Math.abs(y-1441)-27)/16));
   const factor=.39*gate*Math.min(1,eyelids)*center;
   const around=ring[ids[i]];
   if(!factor||around.size<3)continue;
   for(let k=0;k<3;k++){
    let total=0;
    for(const j of around)total+=prev[3*j+k];
    const d=total/around.size-prev[3*i+k];
    p[3*i+k]+=factor*Math.max(-.0017,Math.min(.0017,d))
   }
  }
 }
}

function normals(p,tris,weld){
 const n=new Float32Array(p.length);
 for(let t=0;t<tris.length;t+=3){
  const a=tris[t]*3,b=tris[t+1]*3,c=tris[t+2]*3;
  const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2];
  const ex=p[c]-p[a],ey=p[c+1]-p[a+1],ez=p[c+2]-p[a+2];
  const x=dy*ez-dz*ey,y=dz*ex-dx*ez,z=dx*ey-dy*ex;
  for(let j=0;j<3;j++){
   const u=weld[tris[t+j]]*3;
   n[u]+=x;n[u+1]+=y;n[u+2]+=z
  }
 }
 const out=new Float32Array(p.length);
 for(let i=0;i<weld.length;i++){
  const j=weld[i]*3,f=Math.hypot(n[j],n[j+1],n[j+2])||1;
  out[3*i]=n[j]/f;out[3*i+1]=n[j+1]/f;out[3*i+2]=n[j+2]/f
 }
 return out
}

function weldIds(p){
 const ids=[],table=new Map();
 for(let i=0;i<p.length;i+=3){
  const id=[0,1,2].map(k=>Math.round(p[i+k]*1e6)).join('/');
  if(!table.has(id))table.set(id,i/3);
  ids.push(table.get(id))
 }
 return ids
}

function refine(attr,base,coverage){
 const P=attr.POSITION,N=attr.NORMAL,W=attr.WEIGHTS_0,J=attr.JOINTS_0,U=attr.TEXCOORD_0;
 const edges=new Map(),pairs=[],offset=[0];
 function split(a,b){
  const tag=key(a,b);
  if(edges.has(tag))return edges.get(tag);
  const y=(P[3*a+1]+P[3*b+1])*.5,x=(P[3*a]+P[3*b])*.5;
  if(y<1.163||Math.abs(x)>.35)return -1;
  const id=P.length/3;
  edges.set(tag,id);pairs.push([a,b]);
  // The cubic point-normal edge midpoint from Vlachos et al., Curved PN
  // Triangles. Limit the offset along eyelids and at sharp creases.
  let da=0,db=0,agree=0;
  for(let k=0;k<3;k++){
   const d=P[3*b+k]-P[3*a+k];
   da+=d*N[3*a+k];db+=d*N[3*b+k];agree+=N[3*a+k]*N[3*b+k]
  }
  const influence=.125*soft((agree-.35)/.52)*(1-.83*gauss(y-1.486,.010)*gauss(Math.abs(x)-.029,.016));
  for(let k=0;k<3;k++){
   const shift=influence*(db*N[3*b+k]-da*N[3*a+k]);
   P.push((P[3*a+k]+P[3*b+k])*.5+Math.max(-.0012,Math.min(.0012,shift)))
  }
  for(let k=0;k<2;k++)U.push((U[2*a+k]+U[2*b+k])*.5);
  const mix=new Map();
  for(const v of [a,b])for(let c=4*v;c<4*v+4;c++)mix.set(J[c],(mix.get(J[c])||0)+W[c]);
  const sorted=[...mix].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=sorted.reduce((v,row)=>v+row[1],0);
  for(let k=0;k<4;k++){J.push(sorted[k]?.[0]||0);W.push((sorted[k]?.[1]||0)/sum)}
  return id
 }
 function tessellate(tris,primary=false){
  const result=[];
  for(let i=0;i<tris.length;i+=3){
   const a=tris[i],b=tris[i+1],c=tris[i+2],d=split(a,b),e=split(b,c),f=split(c,a);
   // Transition triangles split only selected edges, without T junctions.
   if(d>=0&&e>=0&&f>=0)result.push(a,d,f,d,b,e,f,e,c,d,e,f);
   else if(d>=0&&e>=0)result.push(a,d,c,d,e,c,d,b,e);
   else if(d>=0&&f>=0)result.push(c,f,b,f,d,b,f,a,d);
   else if(e>=0&&f>=0)result.push(b,e,a,e,f,a,e,c,f);
   else if(d>=0)result.push(a,d,c,d,b,c);
   else if(e>=0)result.push(b,e,a,e,c,a);
   else if(f>=0)result.push(c,f,b,f,a,b);
   else result.push(a,b,c);
   if(primary)offset.push(result.length/3)
  }
  return result
 }
 const index=tessellate(base,true),all=index.slice(),seen=new Set();
 for(const rule of Object.values(coverage)){
  rule.hide=rule.hide.flatMap(i=>Array.from({length:offset[i+1]-offset[i]},(_,k)=>offset[i]+k));
  rule.show=tessellate(rule.show);
  for(let i=0;i<rule.show.length;i+=3){
   const triple=rule.show.slice(i,i+3),tag=triple.join('/');
   if(!seen.has(tag)){all.push(...triple);seen.add(tag)}
  }
 }
 if(P.length/3>=65536)throw Error('Unexpected Selene topology');
 return {pairs,index,all}
}

// Bake local, cosine-weighted sky visibility from a sphere of depth views.
// Only the portrait region is sampled. Clothes and hair move at runtime.
function visibility(p,n,tri){
 const size=512,scale=1350,points=p.length/3,depth=new Float32Array(size*size);
 const u=new Float32Array(points),v=u.slice(),z=u.slice(),den=u.slice(),sum=u.slice();
 const region=[],faces=[];
 for(let i=0;i<points;i++)if(p[i*3+1]>1.27&&Math.abs(p[i*3])<.169)region.push(i);
 for(let i=0;i<tri.length;i+=3)if(p[3*tri[i]+1]>1.292&&Math.abs(p[3*tri[i]])<.159)faces.push(tri[i],tri[i+1],tri[i+2]);
 const count=144;
 for(let t=0;t<count;t++){
  const h=(2*t+1)/count-1,r=Math.sqrt(1-h*h),a=t*2.399963229728653;
  const c=Math.cos(a),s=Math.sin(a),dx=c*r,dy=h,dz=s*r;
  depth.fill(-1);
  for(const i of region){
   const x=p[3*i],y=p[3*i+1]-1.448,d=p[3*i+2]-.05;
   u[i]=size/2+scale*(s*x-c*d);v[i]=size/2+scale*(r*y-h*(c*x+s*d));
   z[i]=dx*x+dy*y+dz*d
  }
  for(let k=0;k<faces.length;k+=3){
   const i=faces[k],j=faces[k+1],l=faces[k+2],x=u[i],y=v[i];
   const x1=u[j]-x,y1=v[j]-y,x2=u[l]-x,y2=v[l]-y,area=x1*y2-y1*x2;
   if(Math.abs(area)<.001)continue;
   const xlo=Math.max(0,Math.ceil(Math.min(x,u[j],u[l]))),xhi=Math.min(size-1,Math.max(x,u[j],u[l]));
   const ylo=Math.max(0,Math.ceil(Math.min(y,v[j],v[l]))),yhi=Math.min(size-1,Math.max(y,v[j],v[l]));
   for(let b=ylo;b<=yhi;b++)for(let a=xlo;a<=xhi;a++){
    const q=((a-x)*y2-(b-y)*x2)/area,w=((b-y)*x1-(a-x)*y1)/area;
    if(q<0||w<0||q+w>1)continue;
    const id=b*size+a;
    depth[id]=Math.max(depth[id],z[i]+q*(z[j]-z[i])+w*(z[l]-z[i]))
   }
  }
  for(const i of region){
   const cosine=n[3*i]*dx+n[3*i+1]*dy+n[3*i+2]*dz;
   if(cosine<=0)continue;
   const gap=depth[Math.round(v[i])*size+Math.round(u[i])]-z[i];
   const cover=gap>.00068/Math.max(.15,cosine)?1-soft((gap-.018)/.07):0;
   sum[i]+=cosine*cover;den[i]+=cosine
  }
 }
 return sum.map((s,i)=>1-clamp(s/(den[i]||1))*soft((p[3*i+1]-1.31)/.065))
}

async function mask(name){
 const image=await createImageBitmap(await (await fetch('/assets/masks/mask_'+name+'.png')).blob());
 const {width,height}=image,canvas=new OffscreenCanvas(width,height),ctx=canvas.getContext('2d');
 ctx.drawImage(image,0,0);image.close();
 const data=ctx.getImageData(0,0,width,height).data;
 return (s,t)=>data[4*(Math.min(width-1,Math.floor(s*width))+width*Math.min(height-1,Math.floor(t*height)))]||0
}

export async function bakeSurface({json:j,views}){
 const {coverage}=j.asset.extras.atelier,body=j.meshes.find(m=>m.name==='body').primitives[0];
 if('_COMPLEXION' in body.attributes)throw Error('Surface already baked');
 const types={5126:Float32Array,5123:Uint16Array,5125:Uint32Array};
 const bytes=arr=>new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength);
 function get(i){
  const a=j.accessors[i];
  if(a.sparse||a.byteOffset||a.normalized)throw Error('Unexpected maker format');
  return Array.from(new types[a.componentType](views[a.bufferView].buffer))
 }
 function put(i,values){
  const a=j.accessors[i],arr=types[a.componentType].from(values);
  views[a.bufferView]=bytes(arr);a.count=arr.length/({VEC3:3,VEC2:2,VEC4:4,SCALAR:1})[a.type];
  if(a.min||a.max){
   for(let k=0;k<3;k++){
    const slice=arr.filter((_,i)=>i%3===k);
    a.min[k]=Math.min(...slice);a.max[k]=Math.max(...slice)
   }
  }
 }
 const attr=Object.fromEntries(Object.entries(body.attributes).map(([key,i])=>[key,get(i)]));
 const p=attr.POSITION,original=p.length/3;
 sculpt(p);
 relax(p,get(body.indices));
 const {pairs,index,all}=refine(attr,get(body.indices),coverage);
 // Recompute using exactly the float32 geometry the GPU will see.
 for(let k=0;k<p.length;k++)p[k]=Math.fround(p[k]);
 const weld=weldIds(p),n=attr.NORMAL=normals(p,all,weld);
 const count=p.length/3;
 for(const [key,i] of Object.entries(body.attributes))put(i,attr[key]);
 put(body.indices,index);
 function add(arr,target){
  j.bufferViews.push(target?{target}:{});
  return views.push(bytes(arr))-1
 }
 function sparse(values,a){
  const ids=[],v=[],lo=[0,0,0],hi=[0,0,0];
  for(let i=0;i<count;i++){
   const k=3*i;
   if(Math.abs(values[k])+Math.abs(values[k+1])+Math.abs(values[k+2])<.000003){
    if(a)values.fill(0,k,k+3);
    continue
   }
   ids.push(i);
   for(let j=0;j<3;j++){
    const x=values[k+j];lo[j]=Math.min(lo[j],x);hi[j]=Math.max(hi[j],x);v.push(x)
   }
  }
  if(!ids.length)throw Error('Missing facial target');
  const ix=Uint32Array.from(ids),val=Float32Array.from(v);
  if(a){
   a.count=count;a.sparse.count=ids.length;a.min=lo;a.max=hi;
   views[a.sparse.indices.bufferView]=bytes(ix);views[a.sparse.values.bufferView]=bytes(val)
  }else{
   return j.accessors.push({type:'VEC3',componentType:5126,count,sparse:{count:ids.length,
    indices:{bufferView:add(ix),componentType:5125},values:{bufferView:add(val)}}})-1
  }
 }
 for(const target of body.targets){
  const acc=j.accessors[target.POSITION],a=acc.sparse;
  const ids=new Uint32Array(views[a.indices.bufferView].buffer),vals=new Float32Array(views[a.values.bufferView].buffer);
  const d=new Float32Array(p.length);
  ids.forEach((id,i)=>d.set(vals.subarray(i*3,i*3+3),id*3));
  pairs.forEach(([a,b],i)=>{for(let k=0;k<3;k++)d[3*(original+i)+k]=(d[3*a+k]+d[3*b+k])*.5});
  sparse(d,acc);
  const changed=normals(p.map((x,i)=>Math.fround(x+d[i])),all,weld);
  target.NORMAL=sparse(changed.map((x,k)=>x-n[k]))
 }
 const [lips,nails]=await Promise.all([mask('lips'),mask('nails')]);
 const ao=visibility(p,n,all),data=new Uint8Array(count*4);
 for(let i=0;i<count;i++){
  const s=attr.TEXCOORD_0[2*i],t=attr.TEXCOORD_0[2*i+1];
  data.set([Math.round(255*ao[i]),lips(s,t),nails(s,t),255],4*i)
 }
 body.attributes._COMPLEXION=j.accessors.push({bufferView:add(data,34962),componentType:5121,normalized:true,type:'VEC4',count})-1;
 j.asset.extras.atelier.surfaceVersion=2;
 j.extensions.VRMC_vrm.meta.version='2';
}

// Compact only integer indices. Every value must survive the round trip.
// No resampling of textures, weights, UVs or facial shape deltas.
export function packIndices({json:j,views}){
 const packed=new Set();
 function compact(a,from,to){
  if(!a||packed.has(a))return;
  const src=views[a.bufferView],v=j.bufferViews[a.bufferView];
  if(v.byteStride||a.byteOffset||a.componentType!==from)throw Error('Unexpected index format');
  const Wide=from===5125?Uint32Array:Uint16Array,Narrow=to===5123?Uint16Array:Uint8Array;
  const values=new Wide(src.buffer,src.byteOffset,src.byteLength/Wide.BYTES_PER_ELEMENT);
  const small=Narrow.from(values);
  if(!values.every((x,i)=>x===small[i]))throw Error('Selene index exceeds packed range');
  views[a.bufferView]=new Uint8Array(small.buffer);
  a.componentType=to;
  packed.add(a)
 }
 for(const mesh of j.meshes)for(const p of mesh.primitives){
  compact(j.accessors[p.indices],5125,5123);
  compact(j.accessors[p.attributes.JOINTS_0],5123,5121)
 }
 for(const a of j.accessors)if(a.sparse)compact(a.sparse.indices,5125,5123)
}

// Optional static reference. Read only indexed/non-indexed triangle
// positions. No scene scripts, materials, filenames or resource requests.
// glTF 2.0, sections 3.6 (accessors), 3.7 (geometry) and 4 (GLB).
import {Matrix4,Quaternion,Vector3} from './three.js';
import {bands} from './proportions.js';
const {abs,min,max,hypot,sqrt,round}=Math;
export const maxReference=96*1024*1024;
const invalid=()=>{throw Error('Choose an uncompressed, self-contained GLB of one standing figure.')};
const check=v=>{if(!v)invalid()};
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const vector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
function geometry(buffer){
 check(buffer instanceof ArrayBuffer&&buffer.byteLength>=36&&buffer.byteLength<=maxReference);
 const file=new DataView(buffer),uint=i=>file.getUint32(i,true);
 check(uint(0)===0x46546c67&&uint(4)===2&&uint(8)===buffer.byteLength&&uint(16)===0x4e4f534a);
 const json=uint(12),offset=28+json;
 check(json<=2**22&&json%4===0&&offset<=file.byteLength&&uint(offset-4)===0x004e4942);
 const bytes=uint(offset-8);
 check(bytes%4===0&&bytes+offset===file.byteLength);
 let root;
 try{root=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,json)))}catch{invalid()}
 const bin=root?.buffers?.[0];
 check(root?.asset?.version==='2.0'&&root.buffers?.length===1&&bin&&bin.uri===undefined&&
   integer(bin.byteLength)&&bin.byteLength<=bytes&&bin.byteLength>=bytes-3&&!root.extensionsRequired?.length);
 function attr(id,coord){
  const a=root.accessors?.[id],v=root.bufferViews?.[a?.bufferView];
  check(integer(id)&&integer(a?.bufferView)&&v?.buffer===0&&!a.sparse&&!a.normalized&&!v.extensions&&
   integer(a.count)&&a.count>0&&a.type===(coord?'VEC3':'SCALAR'));
  const c=a.componentType;
  check(coord?c===5126:c===5121||c===5123||c===5125);
  const size=c===5121?1:c===5123?2:4,len=coord?12:size;
  const step=v.byteStride??len,start=v.byteOffset??0,local=a.byteOffset??0;
  check(integer(step)&&step>=len&&step<=252&&(coord?step%4===0:step===len));
  check(integer(start)&&integer(local)&&integer(v.byteLength)&&start+v.byteLength<=bin.byteLength&&
   (start+local)%size===0&&local+(a.count-1)*step+len<=v.byteLength);
  const at=offset+start+local;
  if(coord)return {n:a.count,stride:step/4,data:new Float32Array(buffer,at,((a.count-1)*step+12)/4)};
  const Type=size===1?Uint8Array:size===2?Uint16Array:Uint32Array;
  return new Type(buffer,at,a.count)
 }
 const parts=[],seen=new Set(),position=new Vector3();
 let vertices=0,triangles=0,y0=Infinity,y1=-Infinity;
 function visit(i,parent,depth){
  const n=root.nodes?.[i];
  check(integer(i)&&n&&depth<64&&seen.size<1024&&!seen.has(i)&&n.skin===undefined&&!n.extensions);
  seen.add(i);
  const mat=new Matrix4();
  if(n.matrix){check(vector(n.matrix,16));mat.fromArray(n.matrix)}
  else {
   const t=n.translation??[0,0,0],q=n.rotation??[0,0,0,1],s=n.scale??[1,1,1];
   check(vector(t,3)&&vector(q,4)&&vector(s,3));
   mat.compose(new Vector3(...t),new Quaternion(...q).normalize(),new Vector3(...s))
  }
  mat.premultiply(parent);
  if(n.mesh!==undefined){
   const mesh=root.meshes?.[n.mesh];
   check(integer(n.mesh)&&Array.isArray(mesh?.primitives));
   for(const p of mesh.primitives){
    check(p&&(p.mode??4)===4&&!p.targets?.length&&!p.extensions&&parts.length<256);
    const {data,n:count,stride}=attr(p.attributes?.POSITION,true);
    const indices=p.indices===undefined?null:attr(p.indices,false);
    const total=indices?.length??count;
    vertices+=count;triangles+=total/3;
    check(total%3===0&&vertices<=2400000&&triangles<=3600000);
    const points=new Float32Array(count*3);
    for(let j=0;j<count;j++){
     position.fromArray(data,j*stride).applyMatrix4(mat).toArray(points,3*j);
     const y=points[3*j+1];
     check(Number.isFinite(points[3*j]+points[3*j+2]+y));
     y0=min(y0,y);y1=max(y1,y)
    }
    parts.push({points,indices,total})
   }
  }
  check(!n.children||Array.isArray(n.children));
  for(const child of n.children||[])visit(child,mat,depth+1)
 }
 const top=root.scenes?.[root.scene??0]?.nodes;
 check(Array.isArray(top));for(const i of top)visit(i,new Matrix4(),0);
 check(y1-y0>1e-6&&triangles>200);
 return {parts,y0,unit:1720/(y1-y0),triangles}
}

// Assign each triangle to just the planes it crosses. A half-open
// interval avoids double hits on a horizontal edge. Weld UV seams by
// position (0.01 mm in normalized space), not by the GLB vertex ID.
const step=10;
function slices({parts,y0,unit}){
 const bins=Array.from({length:172},()=>[]);
 let totalHits=0;
 for(const {points:v,indices:I,total} of parts){
  for(let i=0;i<v.length;i+=3){
   v[i]*=unit;v[i+1]=(v[i+1]-y0)*unit;v[i+2]*=unit
  }
  for(let i=0;i<total;i+=3){
   let a=I?3*I[i]:3*i,b=I?3*I[i+1]:a+3,c=I?3*I[i+2]:a+6;
   check(a<v.length&&b<v.length&&c<v.length);
   if(v[a+1]>v[b+1]){const tmp=a;a=b;b=tmp}
   if(v[b+1]>v[c+1]){const tmp=c;c=b;b=tmp}
   if(v[a+1]>v[b+1]){const tmp=a;a=b;b=tmp}
   const lo=v[a+1],hi=v[c+1];
   const end=min(172,Math.ceil(hi/step));
   for(let k=max(8,Math.ceil(lo/step));k<end;k++){
    const y=k*step,t=(y-lo)/(hi-lo),u=y<v[b+1]?a:b,w=u===a?b:c;
    const s=(y-v[u+1])/(v[w+1]-v[u+1]);
    const bin=bins[k];
    check(++totalHits<=1800000&&bin.length<140000);
    bin.push(v[a]+(v[c]-v[a])*t,v[a+2]+(v[c+2]-v[a+2])*t,
     v[u]+(v[w]-v[u])*s,v[u+2]+(v[w+2]-v[u+2])*s)
   }
  }
 }
 return bins.map((segments,i)=>groups(segments,i*step))
}
function groups(seg,y){
 const count=seg.length/4,labels=new Uint32Array(count),edges=new Map();
 function find(i){while(labels[i]!==i){labels[i]=labels[labels[i]];i=labels[i]}return i}
 const X=seg[0],Z=seg[1];
 for(let i=0;i<count;i++){
  labels[i]=i;
  for(let j=i*4;j<i*4+4;j+=2){
   const x=round((seg[j]-X)*100),z=round((seg[j+1]-Z)*100);
   check(abs(x)<400000&&abs(z)<400000);
   const key=x*1048576+z;
   const prev=edges.get(key);
   if(prev!==undefined)labels[find(prev)]=find(i);else edges.set(key,i)
  }
 }
 const families=new Map();
 for(let i=0;i<count;i++){
  const k=find(i);
  if(!families.has(k))families.set(k,[]);
  families.get(k).push(seg[4*i],seg[4*i+1],seg[4*i+2],seg[4*i+3])
 }
 const out=[];
 for(const points of families.values()){
  let lo=Infinity,hi=-Infinity,near=Infinity,far=-Infinity;
  for(let i=0;i<points.length;i+=2){
   lo=min(lo,points[i]);hi=max(hi,points[i]);near=min(near,points[i+1]);far=max(far,points[i+1])
  }
  const size=sqrt((hi-lo)*(far-near));
  if(size>28)out.push({points,y,x:(lo+hi)/2,z:(near+far)/2,size})
 }
 return out.sort((a,b)=>b.size-a.size)
}

const clip=(x,a,b)=>min(b,max(a,x));
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);
const between=(a,b,u)=>a+u*(b-a);
function median(values){
 const a=values.filter(Number.isFinite).sort((a,b)=>a-b),i=a.length>>1;
 return a.length?(a[i]+a[(a.length-1)>>1])/2:undefined
}
function tracks(sections){
 const good=gs=>gs?.filter(g=>g.size>=45&&g.size<=242).slice(0,2);
 const middle=sections.findIndex((gs,i)=>{
  if(i<39||i>54)return false;
  const [a,b]=good(gs);
  return b&&distance(a,b)>74&&distance(a,b)<418&&b.size>.62*a.size
 });
 if(middle<0)throw Error('The GLB needs two distinct legs below the knees.');
 const lanes=good(sections[middle]).map(g=>{const arr=[];arr[middle]=g;return arr});
 for(const dir of [-1,1]){
  let prev=middle;
  for(let j=middle+dir;j>=8&&j<=84;j+=dir){
   if(abs(j-prev)>3)break;
   const [a,b]=good(sections[j]);
   if(!b||b.size<.57*a.size||distance(a,b)<48)continue;
   const [l,r]=lanes.map(path=>path[prev]);
   const [x,z]=distance(l,a)+distance(r,b)<=distance(l,b)+distance(r,a)?[a,b]:[b,a];
   const gap=abs(j-prev);
   if(max(distance(l,x),distance(r,z))>25*gap||max(abs(l.size-x.size),abs(r.size-z.size))>28*gap)continue;
   lanes[0][j]=x;lanes[1][j]=z;prev=j
  }
 }
 const upper=lanes[0].filter(g=>g.y>=480&&g.y<=780);
 if(upper.length<7)throw Error('Expose more of the legs below the hem of the GLB.');
 const j=upper.at(-1).y/step;
 const a=lanes[0][j],b=lanes[1][j],m=distance(a,b);
 return {lanes,cross:[(a.x-b.x)/m,(a.z-b.z)/m]}
}
// A horizontal cut overstates the girth of a bent leg. Orthogonally
// project each loop into the plane normal to its centreline tangent,
// rotating that plane back to horizontal by the shortest rotation.
function section(g,[ax,az],s=0,t=0){
 const h=hypot(1,s,t),dx=s/h,dz=t/h;
 const X=ax-dx*(ax*dx+az*dz)/(1+1/h),Z=az-dz*(ax*dx+az*dz)/(1+1/h);
 const U=-az-dx*(ax*dz-az*dx)/(1+1/h),V=ax-dz*(ax*dz-az*dx)/(1+1/h);
 let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity;
 const p=g.points;
 for(let i=0;i<p.length;i+=2){
  const x=p[i]-g.x,z=p[i+1]-g.z;
  const u=x*X+z*Z,v=x*U+z*V;
  a=min(a,u);b=max(b,u);c=min(c,v);d=max(d,v)
 }
 return [b-a,d-c]
}
function track(path,cross){
 const level=i=>path[i]||path[i-1]||path[i+1];
 let prev,len=0;
 return path.map((g,i)=>{
  const a=level(i-3)||g,b=level(i+3)||g;
  const r=1/max(1,b.y-a.y),s=r*(b.x-a.x),t=r*(b.z-a.z);
  if(prev)len+=hypot(distance(g,prev),g.y-prev.y);
  prev=g;
  const [w,d]=section(g,cross,s,t);
  return {w,d,y:g.y,s,t,len,h:sqrt(w*d)}
 })
}
// Estimate landmarks on each chain before averaging. Boots, leg
// crossing and the height of a lifted heel should not stretch the shin.
function anatomical(path){
 function best(low,high,score){
  const rows=path.filter(r=>r.y>=low&&r.y<=high&&Number.isFinite(score(r)));
  return rows.sort((a,b)=>score(a)-score(b))[0]
 }
 const turn=r=>{
  const a=path[r.y/step-4],b=path[r.y/step+4];
  return a&&b?hypot(a.s-b.s,a.t-b.t):0
 };
 const ankle=best(90,260,r=>r.h);
 // In extension the joint is just above the narrow infrapatellar
 // section. A flexed knee has a much clearer change of direction.
 const taper=best(430,560,r=>r.h);
 if(!ankle||!taper)return;
 const pivot=best(440,586,r=>.0025*abs(r.y-taper.y-24)-turn(r));
 const knee=turn(pivot)>.29?pivot:best(440,590,r=>abs(r.y-taper.y-24));
 const calf=best(max(ankle.y+82,310),knee.y-58,r=>-r.h);
 if(!calf||knee.len-ankle.len<216||knee.len-ankle.len>473||calf.h<=ankle.h*1.15||
     calf.h<knee.h*.97||calf.h>181||ankle.h>116)return;
 const shin=knee.len-ankle.len,peak=(calf.len-ankle.len)/shin;
 // Short gaps may be UV splits. Never extrapolate through a skirt.
 const usable=path.filter(p=>p.y>=ankle.y&&p.y<=knee.y+285);
 const thigh=usable.at(-1);
 if(thigh.y-knee.y<62||peak<.32||peak>.88)return;
 const rows=usable.map((p,i)=>[p.len-knee.len,...['w','d'].map(k=>
  .25*((usable[i-1]||p)[k]+2*p[k]+(usable[i+1]||p)[k]))]);
 return {ankle:ankle.y,knee:knee.y,shin,peak,rows}
}
export function measureReference(buffer){
 const mesh=geometry(buffer);
 const levels=slices(mesh);
 const {lanes,cross}=tracks(levels);
 const legs=lanes.map(path=>anatomical(track(path,cross)));
 if(!legs[0]||!legs[1])throw Error('Use a standing GLB with visible thighs, knees and ankles.');
 const mean=k=>(legs[0][k]+legs[1][k])*.5;
 const shin=mean('shin'),knee=mean('knee'),peak=mean('peak');
 if(abs(legs[0].shin-legs[1].shin)>.26*shin)throw Error('Leg lengths in the GLB disagree. Try a straighter stance.');
 // Keep only a robust waist interval and the upper arm diameters.
 // The arms may touch the torso. The widest point below the waist can
 // be a hem, so it is deliberately excluded as a hip measurement.
 const core=[],arm=[],span=[];
 for(let i=101;i<=140;i++){
  const gs=levels[i],g=gs[0];if(!g)continue;
  const [w,d]=section(g,cross);
  if(i>=126&&i<=138){
   const widths=gs.filter(k=>k.size>=58);
   const x=k=>k.x*cross[0]+k.z*cross[1],r=k=>section(k,cross)[0]*.5;
   const across=max(...widths.map(k=>x(k)+r(k)))-min(...widths.map(k=>x(k)-r(k)));
   if(across>300&&across<497)span.push(across);
   continue
  }
  if(i>118||w<160||d<115||w>349||d>285)continue;
  core.push({w,d,y:i*step,h:sqrt(w*d)});
  for(const a of gs.slice(1,4)){
   if(a.size>=55&&a.size<112&&distance(a,g)>.5*w)arm.push(a.size)
  }
 }
 const first=core.sort((a,b)=>a.h-b.h).slice(0,6);
 const waist=first.length>=3?['w','d','y'].map(k=>median(first.map(row=>row[k]))):null;
 const hair=levels.slice(151,163).map(gs=>gs[0]&&section(gs[0],cross)[0]);
 const crown=hair.filter(w=>w>=130&&w<354);
 return {legs,shin,peak,knee,waist,crown:crown.length>=7?median(crown):null,arm:arm.length>=4?median(arm):null,
  shoulders:span.length>=6?median(span):null,triangles:mesh.triangles}
}

// The scan is an observation. Return a new frame and new dimensions
// on every fit. The photo-only proposal and any running rig stay valid.
export function refinePosed(scan,source=null,adjust={}){
 if(!scan?.angled)throw Error('Start with a separate avatar from standing photos.');
 const value=(key,limit)=>clip(Number.isFinite(adjust[key])?adjust[key]:0,-limit,limit);
 const m={...scan.angled},p=scan.a.p.map(v=>({...v})),inner=scan.tailored.inner.slice();
 const {ankle,shoulder}=m,L=shoulder-ankle;
 m.waist??=between(shoulder,m.hip,.49);
 m.stance??=215;
 let count=0;
 if(source){
  // Compare shoulder-to-ankle lengths. A boot shaft is not a sole.
  const {shin,peak,waist,shoulders,arm,legs}=source;
  const scale=clip(L/(1362-source.knee+shin),.90,1.13);
  const radial=between(1,scale,.56);
  const lower=ankle+shin*scale;
  const hipBase=m.hip;
  m.knee=between(m.knee,clip(lower,m.knee-46,m.knee+46),.54);
  m.peak=between(240/362,clip(peak,.46,.76),.88);
  const mixBand=(i,j,target,weight)=>{
   const k=2*i+j,photo=inner[k]*L;
   inner[k]=between(photo,clip(target,.78*photo,1.23*photo),weight)/L
  };
  if(waist){
   const level=shoulder-(1362-waist[2])*scale;
   m.waist=between(m.waist,clip(level,m.waist-55,m.waist+55),.66);
   // Neither view sees through a flared skirt. Preserve the relative
   // pelvic span estimated in the photos as the other anchors move.
   const f=(hipBase-scan.angled.knee)/(scan.angled.waist-scan.angled.knee||620);
   m.hip=between(m.hip,between(m.knee,m.waist,clip(f,.52,.71)),.7);
   for(let i=4;i<=9;i++)for(let j=0;j<2;j++){
    const falloff=[.12,.47,.7,.62,.36,.14][i-4];
    const ratio=radial*waist[j]*.975/bands[6][1+j];
    mixBand(i,j,bands[i][1+j]*ratio,falloff)
   }
  }
  if(shoulders){
   const jointWidth=shoulders*radial-1.17*(arm||84)*radial;
   m.shoulders=between(m.shoulders,clip(jointWidth,254,353),.48);
   const u=m.shoulders/scan.angled.shoulders;
   for(let i=0;i<=3;i++)inner[2*i]*=between(1,u,1-i*.22);
   m.neckWidth*=between(1,u,.28);m.neckDepth*=between(1,u,.23)
  }
  if(arm)m.armScale=between(m.shoulders/300,clip(arm*radial/84,.84,1.18),.58);
  function read(leg,y){
   const {rows,shin}=leg;
   const at=y>=498?(y-498)*(m.hip-m.knee)/398/scale:
    y>=376?-(498-y)/122*(1-leg.peak)*shin:-shin+(y-136)/240*leg.peak*shin;
   const j=rows.findIndex(p=>p[0]>=at);
   if(j<1||rows[j][0]-rows[j-1][0]>38)return;
   const a=rows[j-1],b=rows[j],s=(at-a[0])/(b[0]-a[0]);
   return [1,2].map(k=>between(a[k],b[k],s)*radial)
  }
  const ratio=[[],[]];
  m.paired=Array(14).fill(false);
  for(let i=13;i<bands.length;i++){
   const pair=legs.map(leg=>read(leg,bands[i][0]));
   if(!pair[0]||!pair[1])continue;
   const [a,b]=pair;
   if(max(...a.map((q,k)=>abs(q-b[k])/(b[k]+q)))>.145)continue;
   count++;m.paired[i-13]=true;
   for(let j=0;j<2;j++){
    const v=(a[j]+b[j])*.5;
    if(i<=18)ratio[j].push(v/bands[i][j+1]);
    const gain=i===26?.27:i===25?.6:i===19?.65:.86;
    mixBand(i,j,v,gain)
   }
  }
  if(count<6)throw Error('Too few paired leg sections. Use the photo fit or a standing GLB with both knees visible.');
  // Infer a smooth continuation into the high thigh from the measured
  // taper. It receives less weight than a measured cross section.
  for(let j=0;j<2;j++){
   const scale=median(ratio[j]);
   if(scale)for(let i=11;i<=14;i++)mixBand(i,j,bands[i][1+j]*scale,[.09,.17,.38,.29][i-11])
  }
  if(source.crown)m.lockVolume=clip((source.crown-191)/76,0,1);
  m.referenceSections=count
 }
 // Corrections are always relative to the current proposal. Keep the
 // ankle, collar and floor fixed as waist, hip or knee height changes.
 const leg=value('leg',42),knee=value('knee',34);
 m.hip=clip(m.hip+leg,ankle+635,shoulder-350);
 m.knee=clip(m.knee+.47*leg+knee,max(ankle+262,m.hip-486),min(ankle+438,m.hip-285));
 m.waist=clip(m.waist+leg+value('rise',42),m.hip+149,shoulder-142);
 const width=value('pelvis',14)/100,thigh=value('thigh',14)/100,calf=value('calf',14)/100;
 m.pelvis*=1+.68*width;
 m.stance=clip(m.stance+104*width+52*calf,192,255);
 for(let i=8;i<bands.length;i++){
  const u=i<13?width*(i-7)/5:i<16?between(width,thigh,(i-12)/3):
   i<20?thigh*clip((20-i)/3,0,1):calf*clip((i-19)/2,0,1)*clip((26-i)/3,0,1);
  inner[2*i]*=1+u;inner[2*i+1]*=1+.89*u
 }
 const diameter=i=>L*inner[2*i]/bands[i][1];
 m.thigh=median([15,16,17].map(diameter));m.calf=median([21,22,23].map(diameter));
 for(const sign of [-1,1]){
  const j=sign===1?11:12;
  for(let i=0;i<3;i++)p[j+i*2].x=sign*m.shoulders/2;
  p[j+12].x=p[j+14].x=sign*m.pelvis/2;
  p[j+12].y=1720-m.hip;p[j+14].y=1720-m.knee;p[j+16].x=sign*m.stance/2
 }
 const a={...scan.a,p,hip:{...scan.a.hip,y:1720-m.hip},knee:{...scan.a.knee,y:1720-m.knee}};
 return {...scan,a,angled:m,tailored:{...scan.tailored,inner}}
}

// Dense photo surface. Sections live in the front camera's coordinate frame.
// The work stays in memory until an explicit save of the colored GLB.
import * as T from './three.js';
import {graft,shadeGraft} from './anatomy.js';
import {notice} from './head-data.js';
import {average,center,width,mix,smooth,match,pair,clamp,faceGrid,profileRows} from './rebuild.js';

function pixels(image){
 const c=document.createElement('canvas'),w=c.width=image.width,h=c.height=image.height;
 const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
 const data=ctx.getImageData(0,0,w,h).data;
 c.width=c.height=1;
 const bg=[0,1,2].map(i=>(data[i]+data[(w-1)*4+i])*.5);
 const sample=(x,y)=>{
  x=clamp(x,0,w-1.001);y=clamp(y,0,h-1.001);
  const k=4*(Math.floor(y)*w+Math.floor(x)),t=x%1,b=y%1;
  const channel=i=>mix(mix(data[i],data[i+4],t),mix(data[i+w*4],data[i+w*4+4],t),b);
  return [channel(k),channel(k+1),channel(k+2)]
 };
 return (x,y,cx=x,cy=y)=>{
  let color=sample(x,y);
  // Pull edge samples a short way inside the foreground on plain backdrops.
  for(let i=0;i<14;i++){
   const diff=Math.abs(bg[0]-color[0])+Math.abs(bg[1]-color[1])+Math.abs(bg[2]-color[2]);
   if(diff>94||diff>=40&&Math.max(...color)-Math.min(...color)>37)break;
   if(cx===x&&cy===y)break;
   x+=Math.sign(cx-x)*1.13;y+=Math.sign(cy-y);
   color=sample(x,y)
  }
  return color
 }
}
const blend=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
function detail(scan,photos){
 const {a,front,points}=scan;
 if(!points||!photos.portrait||!front)return;
 const e=pair(points),f=pair(front),p=a.p;
 const len=Math.min(a.w,a.h,Math.max(Math.hypot(p[11].x-p[12].x,p[11].y-p[12].y)*1.19,a.h*.26));
 const x0=clamp(p[0].x-len/2,0,a.w-len)+f.x*len/512;
 const y0=clamp(p[0].y-len/2,0,a.h-len)+f.y*len/512;
 const scale=e.d/(f.d*len/512);
 if(!(scale>.35&&scale<60&&Math.abs(e.angle)<.22))return;
 const mesh=faceGrid(points);
 const prof=profileRows(scan.profile);
 const spin=e.angle-f.angle,co=Math.cos(spin),si=Math.sin(spin);


 return {x0,y0,scale,e,prof,at(x,y){
  const u=e.x+scale*(co*(x-x0)-si*(y-y0)),v=e.y+scale*(si*(x-x0)+co*(y-y0));
  const ax=(u-e.x)/e.d,ay=(v-e.y)/e.d;
  const z=mesh(u,v);
  const k=(1-smooth(.73,1.085,Math.abs(ax)))*smooth(-1.12,-.71,ay)*(1-smooth(1.50,1.89,ay));
  let depth=0;
  if(Number.isFinite(z)){
   // Preserve the midline relief relative to the z-depth of the eye plane.
   depth=(z+points[468].z)*.58/scale;
   depth+=e.d/scale*.27*ax*ax;
   depth=clamp(depth,-.38*e.d/scale,.45*e.d/scale)
  }
  return {c:photos.portrait(u,v),weight:k,d:depth*k,ax,ay}
 }}
}
function viewSpan(view,kind,y,sign){
 const fn=kind==='core'?view.core:n=>view.limb(n,sign,kind==='leg');
 return average(fn,y,view.L*.0048)
}
function slices(scan,kind,sign){
 const {a,b,c}=scan,L=a.L,arm=kind==='arm',leg=kind==='leg';
 const shoulder=a.s.y,hip=a.hip.y;
 const start=arm?shoulder-.04*L:leg?hip+.035*L:a.top;
 const stop=arm?Math.min(hip+.175*L,Math.max(a.p[15].y,a.p[16].y)+.151*L):leg?a.end:hip+.133*L;
 const list=[];
 let last=null;
 for(let y=start;y<stop;y+=y<shoulder-.065*L?L/1180:L/423){
  const q=match(a,b,y),p=c?match(a,c,y):0;
  const front=viewSpan(a,kind,y,sign),back=c&&viewSpan(c,kind,p,-sign);
  let side=average(b.depth,q,b.L*.006);
  if(!front||width(front)<1||!side&&!last)continue;
  if(!side)side=last.side;
  // A forward forearm can merge into the side outline near the waistband.
  if(!arm&&q>b.hip.y-.34*(b.hip.y-b.s.y)&&q<b.hip.y+.06*b.L){
   const lo=b.hip.y-.34*(b.hip.y-b.s.y),hi=b.hip.y+.06*b.L;
   const l=b.depth(lo),u=b.depth(hi);
   if(l&&u){
    const edge=b.dir>0?0:1;
    const limit=mix(l[edge],u[edge],(q-lo)/(hi-lo));
    side=side.slice();
    if(b.dir*(limit-side[edge])>.005*b.L)side[edge]=limit-b.dir*.005*b.L
   }
  }
  // Dark shoes can disappear from a side mask even when the heel and
  // toe are confidently detected. Recover the missing length only below
  // the ankle, retaining the heel and bounding the extra projection.
  if(leg&&q>b.ankle.y&&b.p[32]){
   const joint=b.p[31].v>b.p[32].v?31:32;
   const toe=b.p[joint],heel=b.p[joint-2],ankle=b.p[joint-4];
   const length=(heel.x-toe.x)*b.dir;
   const rise=b.end-ankle.y;
   if(Math.min(toe.v,heel.v,ankle.v)>.74&&length>.10*b.L&&length<.23*b.L&&rise>.024*b.L){
    const f=clamp((q-ankle.y)/rise);
    const extend=(.66*smooth(.03,.93,f)+.34*smooth(.58,.84,f))*clamp(length*1.13-width(side),0,.135*b.L);
    side=side.slice();
    side[b.dir>0?0:1]-=b.dir*extend
   }
  }
  const t=(y-shoulder)/L;
  let cx=center(front),rx=width(front)*.5;
  const hasBack=back&&width(back)>.63*width(front)&&width(back)<width(front)*1.5;
  if(hasBack)rx=mix(rx,width(back)*.5*L/c.L,.28);
  let rz=width(side)*.5*L/b.L;
  let cz=(b.hip.x-center(side))*b.dir*L/b.L;
  if(arm){
   const joint=b.p[11].v>b.p[12].v?11:12;
   const elbow=b.p[joint+2],wrist=b.p[joint+4];
   const root=b.p[joint];
   const hint=q<=elbow.y?mix(root.x,elbow.x,clamp((q-root.y)/(elbow.y-root.y))):
     mix(elbow.x,wrist.x,clamp((q-elbow.y)/(wrist.y-elbow.y)));
   cz=(b.hip.x-hint)*b.dir*L/b.L;
   const f=smooth(-.038,.025,t);
   rx=clamp(rx,.008*L,mix(.051,.035,clamp(t/.4))*L);
   cx=front[sign<0?0:1]-sign*rx;
   rx*=.15+.85*Math.sqrt(f);
   rz=rx*(1.07-.39*smooth(.34,.435,t));
   if(t<-.018&&Math.abs(cx-a.cx(y))<.126*L)continue;
   if(t>.34&&Math.abs(cx-a.cx(y))<.14*L)break
  }else if(leg){
   const f=smooth(.035,.116,(y-hip)/L);
   rx*=mix(.95,1.045,f);rz*=mix(.88,1.02,f);
   if((y-hip)/L<.135)cx-=sign*.002*L;
   if((y-hip)/L<.18)rz=Math.min(rz,rx*1.26)
  }else if(y>hip){
   // Taper the lower pelvis into the two leg envelopes.
   const f=smooth(.088,.134,(y-hip)/L);
   rz*=1-.91*f;rx*=1-.86*f
  }
  if(y<shoulder-.11*L){
   // Bound the raw shell too, including two-view scans with no portrait.
   // A bun or a wall merged into the rear mask must not extend the skull.
   const maxDepth=Math.min(.093*L,1.65*rx);
   const radius=clamp(rz,.30*rx,maxDepth);
   const anchor=(b.hip.x-b.p[0].x)*b.dir*L/b.L;
   const front=clamp(cz+rz,anchor-.15*L,anchor+.019*L);
   // Limit the union of all slices as well as the size of each slice.
   // A shifted crown and a forward nose can otherwise pass separately.
   const rear=Math.max(front-2*radius,anchor-.165*L);
   cz=(front+rear)*.5;rz=(front-rear)*.5
  }
  if(kind==='core'&&y<a.top+.032*L){
   const cap=Math.sqrt(clamp(.09+(y-a.top)/(.012*L)));
   rx*=cap;rz*=cap
  }
  const row={cx,cz,rx,rz,y,front,side,q,p,back:hasBack?back:null};
  if(last&&y-last.y>L*.058)break;
  list.push(row);last=row
 }
 if(list.length<25)return [];
 for(let i=0;i<list.length;i++){
  const v=list[i],k=v.y<shoulder-.1*L?12:6;
  for(const key of ['cx','cz','rx','rz']){
   let num=0,den=0;
   for(let j=-k;j<=k;j++){
    const u=list[clamp(i+j,0,list.length-1)];
    num+=(u[key])*(k+1-Math.abs(j));den+=k+1-Math.abs(j)
   }
   v[key+'0']=num/den
  }
 }
 return list
}
// Only the collar loop and spinal pivots are required to attach a
// portrait to a stand-alone fitted body. Do not interpret crossed arms,
// long hair or clothing in an angled view as neutral torso rings.
function portraitSurface(scan,image){
 const {eye,collar,neckWidth,neckDepth,shoulder,hip}=scan.angled;
 const n=320,ys=[eye,collar];
 for(let i=1;i<=22;i++)ys.push(collar-2*i);
 const chest=mix(hip,shoulder,.61);
 ys.push(shoulder+59,shoulder,mix(chest,shoulder,.67),chest,mix(hip,chest,.41),hip);
 ys.sort((a,b)=>b-a);
 const count=ys.length*n+2,xyz=new Float32Array(3*count);
 for(const [i,y] of ys.entries())for(let j=0;j<n;j++){
  const a=2*Math.PI*j/n,t=a-.47*Math.sin(a);
  const centre=mix(-18,-26,smooth(hip,shoulder,y))+21*Math.sin(Math.PI*clamp((y-hip)/(shoulder-hip)));
  xyz[3*(i*n+j)]=.001*(-10+neckWidth*Math.sin(t));
  xyz[3*(i*n+j)+1]=.001*y;
  xyz[3*(i*n+j)+2]=.001*(centre+neckDepth*Math.cos(t))
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.BufferAttribute(xyz,3));
 geometry.setAttribute('color',new T.BufferAttribute(new Uint16Array(count*4),4,true));
 geometry.setIndex([]);
 const result={geometry,groups:[{kind:'core',first:0,rows:ys.length,count}],eyes:[-.01,.001*eye],portrait:true};
 try{
  result.face=graft(result,scan,{portrait:image},{portrait:pixels(image)},true);
  geometry.computeVertexNormals();geometry.computeBoundingBox();
  return result
 }catch(e){geometry.dispose();throw e}
}
export function surface(scan,images,{animated=false}={}){
 if(scan.angled){
  if(!animated)throw Error('Use the activewear preview for angled photographs.');
  return portraitSurface(scan,images.portrait)
 }
 const {a,b,c}=scan;
 if(!a||!b)throw Error('A full-length front and side are required.');
 const photos=Object.fromEntries(Object.entries(images).map(([k,v])=>[k,pixels(v)]));
 const head=detail(scan,photos),pos=[],colors=[],faces=[],groups=[];
 const H=a.end-a.top,K=1.72/H,X=a.hip.x,plane=head&&b.depth(match(a,b,head.y0));
 const pt=(x,y,z,color)=>{
  pos.push((x-X)*K,(a.end-y)*K,z*K);
  for(let i=0;i<3;i++)colors.push(Math.round(clamp(color[i],0,255)))
 };
 for(const [kind,sign] of [['core',0],['arm',-1],['arm',1],['leg',-1],['leg',1]]){
  const sections=slices(scan,kind,sign);
  // Retain a few rows for smoothing the neck. With sufficient evidence the
  // fitted topology supplies the whole head, so never sample its old rings.
  const rows=!sign&&head&&scan.offsets?.relief?
    sections.filter(row=>(row.y-head.y0)*K>.112):sections;
  if(!rows.length)throw Error('Keep both arms apart from the torso and show both feet.');
  const n=sign?76:320,base=pos.length/3;
  for(const [i,r] of rows.entries()){
   const y=r.y,face=kind==='core'&&y<a.s.y-.062*a.L;
   for(let j=0;j<n;j++){
    const theta=2*Math.PI*j/n;
    const angle=theta-(sign?0:.47)*Math.sin(theta),s=Math.sin(angle),t=Math.cos(angle);
    const x=r.cx0+s*r.rx0;
    let z=r.cz0+t*r.rz0;
    const safe=kind==='arm'?.81:kind==='leg'?.91:face?.965:.935;
    const fx=center(r.front)+s*safe*Math.max(0,width(r.front)*.5-(sign?2.15:1.6));
    let color=photos.front(fx,y,center(r.front),y>a.hip.y?a.s.y:y<a.top+a.L*.04?a.s.y:y);
    if(t<0&&r.back){
     const bx=center(r.back)-s*safe*Math.max(0,width(r.back)*.5-(sign?2.15:1.6));
     color=photos.back(bx,r.p,center(r.back),r.p>c.hip.y?c.s.y:r.p<c.top+c.L*.04?c.s.y:r.p)
    }
    if(kind!=='arm'){
     const sx=center(r.side)-b.dir*t*Math.max(0,width(r.side)*.5-1.6);
     const wt=(1-smooth(.06,.63,Math.abs(t)))*(kind==='core'&&!face?.055:1);
     // Suppress side-view sleeves projected onto the central torso.
     if(wt>0)color=blend(color,photos.side(sx,r.q,center(r.side),r.q>b.hip.y?b.s.y:r.q<b.top+b.L*.04?b.s.y:r.q),wt)
    }
    if(head&&c&&photos.back&&t<-.48&&y<a.s.y-.045*a.L){
     // Sample the back directly behind the ears. Project just inside the
     // hair boundary at the crown and line up the high rear collar.
     const dy=(y-head.y0)*head.scale/head.e.d;
     const py=r.p+c.L*(.012*smooth(-1.09,-2.13,dy)+.007*smooth(1.3,2.1,dy)*(1-smooth(2.48,3.02,dy)));
     const span=c.core(py);
     if(span){
      const bx=center(span)-s*.44*width(span);
      const wt=smooth(.48,.79,-t)*(1-smooth(2.65,3.06,dy));
      color=blend(color,photos.back(bx,py,center(span),c.s.y),wt)
     }
    }
    if(face&&head&&t>-.49){
     const v=head.at(x,y),k=smooth(.055,.45,t);
     z+=v.d*k;
     // The bridge of the nose already contributes to the side silhouette.
     // Blend to an independent eye-plane depth instead of counting it twice.
     const eyePlane=plane;
     if(eyePlane){
      const baseZ=(b.hip.x-eyePlane[b.dir===1?0:1])*b.dir*a.L/b.L;
      z+=clamp(baseZ-(r.cz0+r.rz0),-.015*a.L,.015*a.L)*v.weight*k*.77
     }
     const f=v.weight*k;
     color=blend(color,v.c,f);
     // Use the high resolution lateral portrait for the ear and temple.
     // Fade out before the lips and avoid another copy of the eye.
     if(head.prof&&photos.profile&&t<.76){
      const h=head.prof;
      const nose=a.p[0].y;
      const py=h.y+(y-nose)*(h.y-h.top)/Math.max(1,nose-a.top);
      const edge=average(y=>h.get(y)[0],py,5);
      if(edge&&width(edge)>.28*scan.profile.w&&py<h.end*.86){
       const px=center(edge)-Math.min(.62,t)*width(edge)*.425;
       const weight=smooth(.27,.45,width(edge)/scan.profile.w)*smooth(-.49,-.20,t)*(1-smooth(.16,.69,t))*smooth(.12,.26,py/h.end)*(1-smooth(.69,.84,py/h.end));
       color=blend(color,photos.profile(px,py,center(edge),h.y),weight);
      }
     }
     if(t>0&&head.prof&&Math.abs(v.ax)<.40&&v.ay>-.64&&v.ay<1.70){
      const h=head.prof,dy=(v.ay*head.e.d+head.e.y-scan.points[1].y);
      const scale=(h.y-scan.profile.h*.30)/Math.max(head.e.d,.1);
      const edge=h.edge(h.y+dy*scale);
      if(edge!=null&&scale>.32){
       const dz=(h.x-edge)/scale/head.scale;
       const target=r.cz0+r.rz0+clamp(.26*head.e.d/head.scale+dz,-.012*a.L,.024*a.L);
       z+=clamp(target-z,-.009*a.L,.009*a.L)*.38*(1-smooth(.06,.4,Math.abs(v.ax)))*smooth(-.64,0,v.ay)*(1-smooth(1.32,1.7,v.ay))
      }
     }
    }
    // Suppress high-contrast edge spill from fingers, socks and armpits.
    if(!face&&Math.abs(s)>.54){
     const ref=photos.front(mix(center(r.front),fx,.57),y);
     const peak=Math.max(...color),low=Math.min(...color);
     if(peak>111&&peak-low<54&&color[2]>ref[2]+18){
      color=blend(color,ref,smooth(18,62,color[2]-ref[2]))
     }
    }
    pt(x,y,z,color);
    if(i){
     const u=base+i*n+j,v=base+i*n+(j+1)%n;
     faces.push(u-n,u,v-n,v-n,u,v)
    }
   }
  }
  for(const top of [true,false]){
   const cut=top?base:base+(rows.length-1)*n;
   const r=top?rows[0]:rows.at(-1),c0=pos.length/3;
   pt(r.cx0,r.y,r.cz0,photos.front(center(r.front),r.y));
   for(let j=0;j<n;j++){
    const v=cut+j,w=cut+(j+1)%n;
    if(top)faces.push(c0,v,w);else faces.push(c0,w,v)
   }
  }
  groups.push({kind,rows:rows.length,first:base,count:pos.length/3-base})
 }
 // Limit stair steps from quantized mask rows, keeping the frontal features.
 for(const g of groups){
  const n=(g.count-2)/g.rows;
  const from=g.first;
  for(let round=0;round<4;round++){
   const prior=pos.slice(3*from,3*(from+g.count));
   for(let i=1;i<g.rows-1;i++)for(let j=0;j<n;j++){
    const idx=i*n+j;
    if(g.kind==='core'&&pos[3*(from+idx)+1]>1.46&&Math.min(j,n-j)<n*.155)continue;
    const k=idx*3,m=3*(from+idx),l=3*(i*n+(n+j-1)%n),r=3*(i*n+(j+1)%n);
    for(const a of [0,2]){
     pos[m+a]=prior[k+a]*.3+.2*(prior[k+a-3*n]+prior[k+a+3*n])+.15*(prior[l+a]+prior[r+a])
    }
   }
  }
 }
 const p=new Float32Array(pos);
 if(!p.every(Number.isFinite)||p.length<10000)throw Error('Incomplete views. Retake in even light.');
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.BufferAttribute(p,3));
 const linear=new Float32Array(256);
 for(let i=0;i<256;i++)linear[i]=T.ColorManagement.toWorkingColorSpace(new T.Color(i/255,i/255,i/255),T.SRGBColorSpace).r;
 const color=new Uint16Array(pos.length*4/3);
 for(let i=0;i<pos.length/3;i++){
  for(let j=0;j<3;j++)color[4*i+j]=Math.round(65535*linear[colors[3*i+j]]);
  color[4*i+3]=65535
 }
 geometry.setAttribute('color',new T.BufferAttribute(color,4,true));
 geometry.setIndex(faces);
 const result={geometry,groups,eyes:head?[(head.x0-X)*K,(a.end-head.y0)*K]:[0,(a.end-a.p[0].y)*K],
   portrait:!!head,profile:!!head?.prof,back:!!c}
 if(head&&scan.offsets?.relief){
  try{
   result.face=graft(result,scan,images,photos,animated);
   if(!animated&&result.face.knot)bakeKnot(geometry,result.face,photos,linear)
  }
  catch(e){geometry.dispose();throw e}
 }
 geometry.computeVertexNormals();if(!animated)shadeGraft(geometry,result.face);
 geometry.computeBoundingBox();
 return result
}

function bakeKnot(g,face,photos,linear){
 const {position,color}=g.attributes;
 // The live rig carries a separate knot on the head joint. Include its
 // solid core in the static mesh with the profile's hair color.
 const {center,radius}=face.knot;
 const knot=new T.SphereGeometry(1,48,32);
 const p=knot.attributes.position,base=position.count;
 const xyz=new Float32Array((base+p.count)*3),rgba=new Uint16Array((base+p.count)*4);
 xyz.set(position.array);rgba.set(color.array);
 const pigment=photos.portrait(face.e.x,face.e.y-face.e.d*1.61);
 const v=new T.Vector3();
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i);
  const shine=.86+.35*v.y+.13*Math.sin(29*v.x+17*v.z);
  v.multiply(radius).add(center).toArray(xyz,3*(base+i));
  for(let k=0;k<3;k++)rgba[(base+i)*4+k]=Math.round(65535*linear[clamp(Math.round(pigment[k]*shine+4),0,255)]);
  rgba[(base+i)*4+3]=65535
 }
 const tri=new Uint32Array(g.index.count+knot.index.count);
 tri.set(g.index.array);
 for(let i=0;i<knot.index.count;i++)tri[g.index.count+i]=base+knot.index.array[i];
 g.setIndex(new T.BufferAttribute(tri,1));
 g.setAttribute('position',new T.BufferAttribute(xyz,3));
 g.setAttribute('color',new T.BufferAttribute(rgba,4,true));
 knot.dispose()
}

// Single binary glTF file. Linear normalized RGBA avoids separate photo files.
// All buffers start on 4-byte boundaries. No external references or metadata.
export function glb(g){
 const a=g.attributes,p=a.position,box=g.boundingBox;
 const chunks=[],views=[],accessors=[];
 let size=0;
 function add(attr,target,componentType,type,extras={}){
  const d=attr.array;
  const k=views.length;
  chunks.push(new Uint8Array(d.buffer,d.byteOffset,d.byteLength));
  views.push({buffer:0,byteOffset:size,byteLength:d.byteLength,target});
  size+=d.byteLength;
  accessors.push({bufferView:k,componentType,count:attr.count,type,...extras});
  return k
 }
 const attributes={
  POSITION:add(p,34962,5126,'VEC3',{min:box.min.toArray(),max:box.max.toArray()}),
  NORMAL:add(a.normal,34962,5126,'VEC3'),
  COLOR_0:add(a.color,34962,5123,'VEC4',{normalized:true})
 };
 const indices=add(g.index,34963,g.index.array instanceof Uint32Array?5125:5123,'SCALAR');
 const json={asset:{version:'2.0',generator:'Glimmer Alive'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
  meshes:[{primitives:[{attributes,indices,material:0}]}],
  extensionsUsed:['KHR_materials_unlit'],
  materials:[{doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:1},extensions:{KHR_materials_unlit:{}}}],
  buffers:[{byteLength:size}],bufferViews:views,accessors};
 if(g.userData.gnm)json.asset.copyright=notice;
 const data=new TextEncoder().encode(JSON.stringify(json)),padded=Math.ceil(data.length/4)*4;
 const bytes=new Uint8Array(28+padded+size),view=new DataView(bytes.buffer);
 const put=(i,n)=>view.setUint32(i,n,true);
 put(0,0x46546c67);put(4,2);put(8,bytes.length);put(12,padded);put(16,0x4e4f534a);
 bytes.fill(32,20,20+padded);bytes.set(data,20);
 put(20+padded,size);put(24+padded,0x004e4942);
 let offset=28+padded;for(const c of chunks){bytes.set(c,offset);offset+=c.length}
 return bytes
}

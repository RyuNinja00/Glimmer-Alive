import * as T from './three.js';
import {clamp,mix,smooth,pair} from './rebuild.js';
import {fitHead,template} from './head-fit.js';
import {hairline} from './fibers.js';

const tau=2*Math.PI;
const wrap=a=>(a+tau)%tau;
const V=(p,i)=>new T.Vector3().fromArray(p,i*3);

// Topology cut is fixed in template space. Preserve the one boundary loop
// and connect it to the first retained torso ring with shared vertex indices.
function collar(base,tri){
 const kept=[],border=new Map();
 for(let k=0;k<tri.length;k+=3){
  const a=tri[k],b=tri[k+1],c=tri[k+2];
  if(base[a*3+1]+base[b*3+1]+base[c*3+1]<-405)continue;
  kept.push(a,b,c);
  for(const [i,j] of [[a,b],[b,c],[c,a]]){
   if(!border.delete(j*20000+i))border.set(i*20000+j,[i,j])
  }
 }
 const links=new Map(border.values()),loop=[];
 let next=links.keys().next().value;
 while(links.has(next)){loop.push(next);const i=next;next=links.get(i);links.delete(i)}
 if(links.size||loop.length!==border.size||loop[0]!==next)throw Error('Incomplete neck boundary.');
 // Order both loops clockwise as seen from below, starting at the throat.
 const angle=i=>wrap(Math.atan2(base[3*i],base[3*i+2]+101));
 const min=loop.reduce((a,b)=>angle(a)<angle(b)?a:b);
 const start=loop.indexOf(min),n=loop.length;
 const sign=angle(loop[(start+5)%n])<Math.PI?1:-1;
 return {kept,loop:loop.map((_,i)=>loop[(start+sign*i+n)%n])}
}
function stitch(index,loop,start,n){
 const top=i=>loop[i%loop.length],lower=i=>start+i%n;
 let i=0,j=0;
 while(i<loop.length||j<n){
  const u=(i+1)/loop.length,t=(j+1)/n;
  const a=tau*t-.47*Math.sin(t*tau);
  if(j===n||i<loop.length&&u*tau<a){index.push(top(i),lower(j),top(i+1));i++}
  else{index.push(top(i),lower(j),lower(j+1));j++}
 }
}

// Find the outer helix against the hair, independently of the face mask.
// Require multiple rows with a warm-to-dark edge and a narrow consensus.
// No plausible contrast means no correction, including bald/occluded ears.
function earEdge(side,photo,expected){
 if(!side||!photo)return 0;
 const delta=[],s=side.scale;
 for(let j=-17;j<=17;j+=2){
  const y=expected[1]+s*j;
  let best=36,off;
  for(let i=-7;i<=32;i++){
   const x=expected[0]+s*i;
   const a=photo(x-2*s,y),b=photo(x+2*s,y);
   const contrast=a[0]-b[0]+.4*(a[1]-b[1])-1.7*Math.abs(i)*.51;
   if(a[0]>a[2]+26&&b[0]<145&&contrast>best){off=i;best=contrast}
  }
  if(off!=null)delta.push(off)
 }
 if(delta.length<6)return 0;
 delta.sort((a,b)=>a-b);
 const m=delta[delta.length>>1];
 return delta.filter(x=>Math.abs(x-m)<=4).length>=6?clamp(m,-12,21):0
}
function sampleFrame(fit,photos){
 const {posed:[{project,anchors,e}],side,lateral}=fit;
 const profile=pt=>{
  const [u,v]=lateral(pt);
  return [side.p.x+(u+33)*side.scale,side.p.y+(v-35)*side.scale]
 };
 const shift=side?earEdge(side,photos.profile,profile([76,-24,-108])):0;
 fit.report.earOffsetMm=shift;
 function uv(pt){
  let [x,y]=project(pt),dx=0,dy=0,sum=.16;
  for(let i=27;i<60;i++){
   const [u,v,a,b]=anchors[i],d=(x-u)**2+(y-v)**2;
   if(d>675)continue;
   const w=1/(1+d*.018)**2;
   sum+=w;dx+=w*a;dy+=w*b
  }
  x+=dx/sum;y+=dy/sum;
  return [e.x+x*e.d/62,e.y+y*e.d/62]
 }
 return {uv,profile,shift}
}
export function graft(result,scan,images,photos,animated){
 const model=template(),{base,tris,count,regions,expr}=model;
 const fit=fitHead(scan),{rest,side}=fit;
 const {uv,profile,shift}=sampleFrame(fit,photos);
 const {geometry:g,groups,eyes:[cx,cy]}=result;
 const {position:p,color:old}=g.attributes,{a}=scan;
 const core=groups[0],n=(core.count-2)/core.rows;
 const f=pair(scan.front),e=pair(scan.points);
 const crop=Math.min(a.w,a.h,Math.max(Math.hypot(a.p[11].x-a.p[12].x,a.p[11].y-a.p[12].y)*1.19,a.h*.26));
 const unit=clamp(f.d*crop/512*1.72/(a.end-a.top),.051,.068);
 // Never let a bun, a crop border or a single close-up determine skull size.
 const mm=clamp((unit*.64+.060*.36)/62,.000849,.000971);
 const {kept,loop}=collar(base,tris.skinHead);
 let start=0;
 while(start<(core.rows-1)*n&&p.getY(start)>cy-151*mm)start+=n;
 if(!start||start+22*n>core.count||p.getY(start)<cy-.18)throw Error('Show the neck and shoulders in the front view.');
 const y0=p.getY(start),z0=(p.getZ(start)+p.getZ(start+n/2))*.5;
 const centerX=(p.getX(start)+p.getX(start+n/2))*.5;
 const radX=clamp((p.getX(start+102)-p.getX(start+n-102))*.5,.034,.052);
 const radZ=clamp((p.getZ(start)-p.getZ(start+n/2))*.5,.035,.054);
 const zEye=z0+mm*98;
 // The front half of the silhouette carries the depth signal. This
 // estimate ignores scalp, nape and hair above or behind the face.
 const chord=side?[-9,0,8,18,49,55,67,80,91,99].map(y=>side.edge(y)+33).filter(Number.isFinite):[];
 const depth=chord.length>=7?clamp(chord.reduce((s,v)=>s+v,0)/chord.length/17,.89,1.095):1;
 const maxDepth=clamp(.203+(.083*(depth-1))+.32*(unit-.057),.183,.216);
 const width=images.portrait.width,height=images.portrait.height;
 const rgb=(x,y)=>photos.portrait(e.x+x*e.d,e.y+y*e.d);
 const neutral=[rgb(.46,.62),rgb(-.46,.62),rgb(0,-.67),rgb(0,2.17)];
 const skin=[0,1,2].map(i=>neutral.reduce((s,c)=>s+c[i],0)/neutral.length);
 const throat=rgb(0,2.19);
 const neckTone=throat[0]>throat[2]+15?throat.map((c,i)=>mix(c,skin[i],.28)):skin;
 const iris=rgb(.46,.02);
 const eye=rgb(0,-1.62),hair=eye.map(c=>clamp(c+3,8,181));
 const hasHair=Math.abs(eye[0]-skin[0])+Math.abs(eye[1]-skin[1])>52;
 const gain=side&&photos.profile?photos.profile(side.p.x+68*side.scale,side.p.y+14*side.scale).map((v,i)=>clamp(skin[i]/Math.max(v,30),.8,1.23)):[1,1,1];
 const offset=count-start,N=p.count+offset;
 const xyz=new Float32Array(N*3),rgba=new Uint16Array(N*4);
 xyz.set(p.array.subarray(start*3),count*3);rgba.set(old.array.subarray(start*4),count*4);
 const capture=new Float32Array(N*3),lat=new Float32Array(N*3);
 const detail=new Float32Array(N*2);
 const position=new T.BufferAttribute(xyz,3),colors=new T.BufferAttribute(rgba,4,true);
 const paint=(i,col)=>{
  const c=new T.Color().setRGB(...col.map(a=>clamp(a/255)),T.SRGBColorSpace);
  colors.setXYZW(i,c.r,c.g,c.b,1)
 };
 const sidePhoto=!!(side&&images.profile);
 const local=new Float32Array(rest.length);
 let low=Infinity,high=-Infinity;
 for(let i=0;i<count;i++){
  const k=i*3;
  let [x,y,z]=rest.subarray(k,k+3);

  // Localize the measured shift to the visible ear, leaving the far side alone.
  const earZone=smooth(54,74,Math.abs(x))*smooth(-137,-111,z)*smooth(-57,-78,z)*smooth(-79,-58,y)*smooth(20,0,y);
  x-=Math.sign(x)*earZone*3.4;
  y+=earZone*4;
  z-=shift*.31*earZone*(x>0?1:0);
  local.set([x,y,z],k);
  if(regions[i]&128&&y>-96){low=Math.min(low,z);high=Math.max(high,z)}
 }
 fit.report.targetDepthMm=maxDepth*1000;
 const zScale=clamp(maxDepth/(high-low),mm*.88,mm*1.08);
 const rim=new Map(loop.map((i,k)=>[i,k]));
 const set=new Set([...kept,...tris.teeth,...tris.tongue,...tris.corneaL,...tris.corneaR]);
 const morph=expr.map(()=>new Float32Array(N*3));
 for(let i=0;i<count;i++){
  const k=i*3,flags=regions[i],raw=local.subarray(k,k+3);
  const [x,y,z]=raw,ear=!!(flags&2),mouth=!!(flags&4),inside=!!(flags&8);
  const neck=smooth(-99,-141,y)*smooth(-12,-55,z);
  let px=cx+x*mm,py=cy+y*mm,pz=zEye+z*zScale;
  if(neck||rim.has(i)){
   const border=rim.has(i),t=border?1:neck;
   const angle=border?tau*rim.get(i)/loop.length:Math.atan2(x,z+101);
   px=mix(px,centerX+radX*Math.sin(angle),t);pz=mix(pz,z0+radZ*Math.cos(angle),t);
   if(border)py=y0+.005;
   else if(!set.has(i))py=y0;
   else py=Math.max(y0+.006,py)
  }
  position.setXYZ(i,px,py,pz);
  for(let h=0;h<morph.length;h++){
   const d=expr[h];
   morph[h].set([d[k]*mm,d[k+1]*mm,d[k+2]*zScale],k)
  }
  const shade=.926+.053*smooth(-134,-91,y)+.021*smooth(-150,-85,z);
  let color=skin.map((v,k)=>mix(v,neckTone[k],smooth(-79,-133,y))*mix(1,shade,smooth(-85,-119,y)));
  const nostril=!(flags&128)&&y>-54&&y<-25&&z>3&&Math.abs(x)<16;
  if(nostril)detail[2*i+1]=-1;
  if(mouth||inside||flags&48||!(flags&128)&&!ear&&!(flags&1)){
   // Adjacent UVs are interpolated even where a layer fades out. A zero
   // UV here sweeps the whole photo across the edge of the nose or lips.
   const [sx,sy]=uv(raw);
   capture.set([clamp(sx/width),clamp(1-sy/height),0],k);
   color=flags&16?[170,156,141]:flags&32?[81,34,27]:mouth?[35,11,11]:inside?[111,56,43]:
    y>-58?[55,26,19]:[75,26,23];
   paint(i,color);continue
  }
  // Keep the front projection away from lateral surfaces and the neck.
  const [u,v]=uv(raw);
  const mask=(1-smooth(52,74,Math.abs(x)))*smooth(-48,-9,z)*smooth(-130,-106,y)*smooth(89,68,y);
  const q=clamp(u/width),r=clamp(v/height);
  let fw=mask*smooth(-121,-97,y)*smooth(.004,.042,Math.min(q,r,1-q,1-r));
  if(ear)fw=0;
  const isLid=smooth(1.37,.48,Math.hypot((Math.abs(x)-31)/16,(y+1)/9));
  detail.set([isLid,flags&1?1:0],2*i);
  if(sidePhoto){
   let [sx,sy]=profile([Math.abs(x),y,z]);
   if(ear){
    sx+=side.scale*shift*(x>0?.61:1);
    sy-=side.scale*6
   }
   const {width:w,height:h}=images.profile;
   let sw=smooth(27,59,Math.abs(x))*smooth(-139,-111,y)*smooth(91,65,y)*smooth(-131,-86,z);
   if(ear)sw=.4;
   else sw*=1-smooth(-50,-78,z)*smooth(-73,-40,y)*smooth(12,-3,y);
   sw*=smooth(-140,-121,y);
   if(y<-87&&z<-19){
    // The profile has unoccluded neck pixels just in front of the nape.
    const w=smooth(-87,-111,y)*smooth(-19,-55,z);
    sx=mix(sx,side.p.x+side.scale*clamp(114-z*.32,116,162),w);
    sy=mix(sy,side.p.y+side.scale*clamp(-y-20,92,134),w);
    sw=mix(sw,.34,w)*smooth(-139,-101,y)
   }
   const edge=side.p.main(sy);
   if(!edge||sx<edge[0]+1||sx>edge[1]-1||sy<2||sy>=h-2)sw=0;
   lat.set([clamp(sx/w),clamp(1-sy/h),sw],k)
  }
  capture.set([q,1-r,fw],k);
  if(ear){
   const occlusion=clamp(.92+(Math.abs(x)-72)*.018,.7,1.04);
   color=skin.map((v,i)=>v*(i?.84:.97)*occlusion)
  }
  if(!animated&&hasHair&&!ear&&hairline(x,y,z)>0){paint(i,hair);continue}
  if(!animated){
   for(const [layer,slot] of [[lat,'profile'],[capture,'portrait']]){
    const weight=layer[k+2];
    if(!weight)continue;
    const img=images[slot],pixel=photos[slot](layer[k]*img.width,(1-layer[k+1])*img.height);
    if(pixel[2]>pixel[0]-18&&pixel[0]>135&&skin[0]-skin[2]>36)continue;
    color=color.map((c,h)=>mix(c,pixel[h]*(slot==='profile'?gain[h]:1),weight))
   }
  }
  paint(i,color)
 }
 // Compact the body and preserve its group ordering for the limb binder.
 const index=kept.concat(Array.from(tris.teeth),Array.from(tris.tongue));
 stitch(index,loop,count,n);
 const oldIndex=g.index.array;
 for(let k=0;k<oldIndex.length;k+=3){
  const a=oldIndex[k],b=oldIndex[k+1],c=oldIndex[k+2];
  if(a>=start&&b>=start&&c>=start)index.push(a+offset,b+offset,c+offset)
 }
 core.first=count;core.count-=start;core.rows-=start/n;
 for(const group of groups.slice(1))group.first+=offset;
 // The first torso strip is slightly narrower than the collar if it was
 // initially inflated by the silhouette of a jaw or a loose lock of hair.
 for(let j=0;j<n;j++){
  const a=tau*j/n,t=a-.47*Math.sin(a);
  position.setXYZ(count+j,centerX+radX*Math.sin(t),y0,z0+radZ*Math.cos(t));
  const nape=neckTone.map((v,i)=>v*(i?.92:.945));
  const source=new T.Color().fromBufferAttribute(colors,count+n*21+j);
  const tint=new T.Color().setRGB(...nape.map(v=>v/255),T.SRGBColorSpace);
  const cuff=5+3.35*Math.cos(t)+.38*Math.cos(2*t);
  paint(count+j,nape);
  for(let l=1;l<=17;l++){
   const d=count+j+n*l;
   const u=smooth(0,17,l);
   position.setXYZ(d,mix(centerX+(radX+mm*l*l*.014)*Math.sin(t),position.getX(d),u),
    position.getY(d),mix(z0+(radZ+mm*l*l*.013)*Math.cos(t),position.getZ(d),u));
   const original=new T.Color().fromBufferAttribute(colors,d);
   const fabric=source.clone().lerp(original,smooth(10,17,l));
   const c=tint.clone().lerp(fabric,smooth(cuff-.94,cuff+.94,l));
   colors.setXYZW(d,c.r,c.g,c.b,1)
  }
 }
 // Carry the narrowing below the jaw onto the torso. The paired
 // muscle ridges run forward from the mastoids towards the sternum.
 function shapeNeck(i,weight){
  const x=position.getX(i)-centerX,z=position.getZ(i)-z0;
  const h=(position.getY(i)-y0)/mm;
  const envelope=weight*smooth(58,18,h)*smooth(-31,3,h);
  if(!envelope)return;
  const t=Math.abs(Math.atan2(x,z));
  const path=.57+.020*h;
  const band=Math.exp(-(((t-path)/.24)**2));
  const r=1+envelope*(-.089+.034*band);
  position.setX(i,centerX+x*r);
  position.setZ(i,z0+z*(1+.64*(r-1))-mm*envelope*2.2);
  const ao=1+envelope*(.06*band-.075*Math.exp(-(((t-path-.4)/.31)**2)));
  colors.setXYZ(i,colors.getX(i)*ao,colors.getY(i)*ao,colors.getZ(i)*ao)
 }
 for(let i=0;i<count;i++)shapeNeck(i,smooth(-83,-111,local[i*3+1])*smooth(-22,-58,local[i*3+2]));
 for(let i=count;i<count+n*17;i++)shapeNeck(i,1);
 // The obsolete cap center has no triangles. Keep the body group stride.
 position.setXYZ(count+core.count-2,centerX,y0,z0);
 const eyes=['L','R'].map((s,j)=>{
  const ids=[...new Set(tris['cornea'+s])],box=new T.Box3();
  for(const i of ids)box.expandByPoint(V(xyz,i));
  const center=box.getCenter(new T.Vector3()),radius=(box.max.x-box.min.x)/2;
  center.z=box.min.z+radius;
  if(!animated){
   index.push(...tris['cornea'+s]);
   for(const i of ids){
    const d=V(xyz,i).sub(center);
    paint(i,d.z>0&&Math.hypot(d.x,d.y)<.006?[70,45,32]:[209,194,174])
   }
  }
  return {center,radius,lids:model.lids[j]}
 });
 g.setAttribute('position',position);g.setAttribute('color',colors);
 g.setIndex(index);g.userData.gnm=true;
 if(animated){
  g.setAttribute('capture',new T.BufferAttribute(capture,3));
  g.setAttribute('lateral',new T.BufferAttribute(lat,3));
  g.setAttribute('detail',new T.BufferAttribute(detail,2));
  g.morphAttributes.position=morph.map(v=>new T.BufferAttribute(v,3));
  g.morphTargetsRelative=true
 }
 result.profile=!!side;
 const gathered=!!side?.p.gathered;
 const knot=gathered?{center:new T.Vector3(cx,cy+mm*82,zEye-151*zScale),
   radius:new T.Vector3(43,37,39).multiplyScalar(mm)}:null;
 const face={cx,cy,unit,mm,zEye,zScale,eyes,e,w:width,h:height,hasHair,hair,knot,gathered,
  gain,local,iris,fit:fit.report,front:x=>eyes[x>0?0:1].center.clone()};
 if(!xyz.every(Number.isFinite))throw Error('Incomplete head. Try a clear frontal portrait.');
 return face
}

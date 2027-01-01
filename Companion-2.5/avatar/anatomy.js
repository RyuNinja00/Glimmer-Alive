import {fullHead} from './full-fit.js';
import * as T from './three.js';
import {clamp,mix,smooth,pair} from './rebuild.js';
import {fitHead,template} from './head-fit.js';
import {sampleHair} from './tresses.js';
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
// Visibility in a side camera. A back-facing auricle cannot use the
// projected concha. Also attenuate folds behind the outer helix.
function earVisibility(points,{count,tris,regions}){
 const g=new T.BufferGeometry(),a=new T.BufferAttribute(points,3);
 g.setAttribute('position',a);g.setIndex(new T.BufferAttribute(tris.skinHead,1));g.computeVertexNormals();
 const values=new Float32Array(count),ids=[];
 for(let i=0;i<count;i++)if(regions[i]&2)ids.push(i);
 for(const i of ids){
  const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
  let depth=0;
  for(const j of ids){
   const dx=(a.getX(j)-x)*Math.sign(x);
   if(dx<=depth)continue;
   const d=(a.getY(j)-y)**2+(a.getZ(j)-z)**2;
   if(d<6.25)depth=Math.max(depth,dx-.65*d)
  }
  values[i]=smooth(-.05,.39,g.attributes.normal.getX(i)*Math.sign(x))*smooth(8,2,depth)
 }
 g.dispose();return values
}

// Estimate short-range indirect shadow on the fitted face at bind time.
// Approximate the area incident to each sample by an oriented disk (Bunnell,
// GPU Gems 2 ch. 14). Test only the nearby hemisphere. Fall off over 18 mm
// so that unrelated facial features and the far wall cannot darken skin.
export function creases(points,tri){
 const n=points.length/3,area=new Float32Array(n);
 const normal=new Float32Array(points.length),shadow=new Float32Array(n);
 for(let i=0;i<tri.length;i+=3){
  const a=3*tri[i],b=3*tri[i+1],c=3*tri[i+2];
  const x=points[b]-points[a],y=points[b+1]-points[a+1],z=points[b+2]-points[a+2];
  const u=points[c]-points[a],v=points[c+1]-points[a+1],w=points[c+2]-points[a+2];
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
  const share=Math.sqrt(nx*nx+ny*ny+nz*nz)/(6*Math.PI);
  for(const j of [a,b,c]){
   normal[j]+=nx;normal[j+1]+=ny;normal[j+2]+=nz;
   area[j/3]+=share
  }
 }
 const cells=new Map(),radius=18;
 const key=i=>Math.floor(points[i]/radius)+64*Math.floor(points[i+1]/radius)+4096*Math.floor(points[i+2]/radius);
 for(let i=0;i<n;i++){
  if(!area[i])continue;
  const k=3*i,x=normal[k],y=normal[k+1],z=normal[k+2];
  const r=Math.sqrt(x*x+y*y+z*z);
  if(r<1e-6)continue;
  normal[k]/=r;normal[k+1]/=r;normal[k+2]/=r;
  const cell=key(k);
  if(!cells.has(cell))cells.set(cell,[]);
  cells.get(cell).push(k)
 }
 const offsets=[];
 for(let z=-1;z<=1;z++)for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)offsets.push(x+y*64+z*4096);
 for(const [cell,list] of cells){
  for(const d of offsets){
   const near=cells.get(cell+d);
   if(!near)continue;
   for(const i of list){
    const x=points[i],y=points[i+1],z=points[i+2];
    let occlusion=0;
    for(const j of near){
     const a=points[j]-x,b=points[j+1]-y,c=points[j+2]-z;
     const r2=a*a+b*b+c*c;
     if(r2>=radius*radius||r2<1e-5)continue;
     const h=normal[i]*a+normal[i+1]*b+normal[i+2]*c;
     if(h<=0)continue;
     const e=-normal[j]*a-normal[j+1]*b-normal[j+2]*c;
     if(e<=0)continue;
     const w=1-r2/(radius*radius),s=area[j/3];
     occlusion+=w*w*h*e/r2*s/(r2+s)
    }
    shadow[i/3]+=occlusion
   }
  }
 }
 for(let i=0;i<n;i++)shadow[i]=Math.min(1,shadow[i]);
 return shadow
}

export function graft(result,scan,images,photos,animated){
 const model=template(),{base,tris,count,regions,expr}=model;
 const fit=fullHead(scan)||fitHead(scan),{rest,side}=fit;
 const {uv,profile,shift}=fit.frame||sampleFrame(fit,photos);
 const {geometry:g,groups,eyes:[cx,cy]}=result;
 const {position:p,color:old}=g.attributes,{a}=scan;
 const core=groups[0],n=(core.count-2)/core.rows;
 const f=pair(scan.front),e=pair(scan.points);
 const crop=Math.min(a.w,a.h,Math.max(Math.hypot(a.p[11].x-a.p[12].x,a.p[11].y-a.p[12].y)*1.19,a.h*.26));
 const unit=scan.angled?scan.angled.eyeSpan*.001:clamp(f.d*crop/512*1.72/(a.end-a.top),.051,.068);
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
 const neutral=[rgb(.46,.62),rgb(-.46,.62),rgb(0,-.67),scan.angled?rgb(0,1.43):rgb(0,2.17)];
 const skin=[0,1,2].map(i=>neutral.reduce((s,c)=>s+c[i],0)/neutral.length);
 const throat=scan.angled?skin:rgb(0,2.19);
 const neckTone=throat[0]>throat[2]+15?throat.map((c,i)=>mix(c,skin[i],.28)):skin;
 // Find a clear patch immediately below the chin. Blend only
 // color-consistent samples, so a shirt or crop cannot paint the neck.
 const chinY=scan.points[152]?.y;
 const neckPatch=!scan.angled&&Number.isFinite(chinY)&&chinY+e.d*.44<height;
 const iris=rgb(.46,.02);
 const swatch=scan.angled&&sampleHair(rgb,skin);
 const eye=rgb(0,-1.62),hair=swatch?.dye||eye.map(c=>clamp(c+3,8,181));
 const hasHair=!!swatch||Math.abs(eye[0]-skin[0])+Math.abs(eye[1]-skin[1])>52;
 const gain=side&&photos.profile?photos.profile(side.p.x+68*side.scale,side.p.y+14*side.scale).map((v,i)=>clamp(skin[i]/Math.max(v,30),.8,1.23)):[1,1,1];
 const offset=count-start,N=p.count+offset;
 const xyz=new Float32Array(N*3),rgba=new Uint16Array(N*4);
 xyz.set(p.array.subarray(start*3),count*3);rgba.set(old.array.subarray(start*4),count*4);
 const capture=new Float32Array(N*3),lat=new Float32Array(N*3);
 const detail=new Float32Array(N*3);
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
  // Soften lateral flare where the ear is foreshortened in both images.
  const helix=smooth(68,92,Math.abs(x))*smooth(-128,-106,z)*smooth(-58,-79,z)*smooth(16,-6,y)*smooth(-76,-56,y);
  x-=Math.sign(x)*(fit.full?5.7*helix:3.4*earZone);
  if(!fit.full)y+=earZone*4;
  z-=shift*.31*earZone*(x>0?1:0);
  if(fit.full){
   // Reduce the bind pose flare at the lower nasal openings without
   // remapping the rim onto the inner lining of the nose.
   const pore=Math.exp(-(((Math.abs(x)-7.1)/6.6)**4)-(((y+42)/5.4)**4))*smooth(12,19,z);
   y-=(y+42)*.16*pore;
   x-=(x-7.1*Math.sign(x))*.095*pore;
   // Relax lip corners and the over-closed bind expression without
   // retaining the photographed expression or moving teeth.
   const mouth=smooth(40,22,Math.abs(x))*smooth(27,11,Math.abs(y+66))*smooth(-15,1,z);
   y+=mouth*(2.33*smooth(6,24,Math.abs(x))+.121*(y+66))
  }
  if(fit.full&&!(regions[i]&48)){
   const t=(Math.abs(x)-30)/14;
   const lid=Math.exp(-((t*.97)**4)-(((y+4)/7)**2))*smooth(-14,-2,z);
   y-=(.097*(y+4)-.87*t)*lid
  }
  local.set([x,y,z],k);
  if(regions[i]&128&&y>-96){low=Math.min(low,z);high=Math.max(high,z)}
 }
 fit.report.targetDepthMm=maxDepth*1000;
 const zScale=fit.full?clamp(mm,.174/(high-low),.220/(high-low)):clamp(maxDepth/(high-low),mm*.88,mm*1.08);
 if(fit.full)fit.report.targetDepthMm=1000*(high-low)*zScale;
 const shadow=animated?creases(local,tris.skinHead):null;
 const visibility=sidePhoto&&fit.full?earVisibility(local,model):null;
 const rim=new Map(loop.map((i,k)=>[i,k]));
 const set=new Set([...kept,...tris.teeth,...tris.tongue,...tris.corneaL,...tris.corneaR]);
 const morph=expr.map(()=>new Float32Array(N*3));
 for(let i=0;i<count;i++){
  const k=i*3,flags=regions[i],raw=local.subarray(k,k+3);
  const [x,y,z]=raw,ear=!!(flags&2),mouth=!!(flags&4),inside=!!(flags&8);
  const neck=smooth(scan.angled?-61:-99,-141,y)*smooth(-12,-55,z);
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
   // The compact OpenXR smile pulls the lip corners posteriorly.
   // Keep the inner cheek and dental arch inside the new lip envelope.
   const inset=fit.full&&h===0?smooth(-24,2,z)*(flags&4?6.8:flags&48?3.4:0):0;
   morph[h].set([d[k]*mm,d[k+1]*mm,(d[k+2]-inset)*zScale],k)
  }
  const shade=.94+.06*smooth(-143,-91,y);
  let color=skin.map((v,k)=>mix(v,neckTone[k],smooth(-79,-133,y))*mix(1,shade,smooth(-85,-119,y)));
  const nostril=!(flags&128)&&y>-54&&y<-25&&z>3&&Math.abs(x)<16;
  // Extend the cavity mask past the inner triangle group. The region
  // boundary does not coincide with the rim seen by either camera.
  const nasal=smooth(17,10,Math.abs(x))*smooth(-53,-46,y)*smooth(-29,-38,y)*smooth(8,18,z);
  if(shadow)detail[k+2]=shadow[i];
  detail[k+1]=-nasal;
  if(mouth||inside||flags&48||!(flags&128)&&!ear&&!(flags&1)){
   // Adjacent UVs are interpolated even where a layer fades out. A zero
   // UV here sweeps the whole photo across the edge of the nose or lips.
   const [sx,sy]=uv(raw,i);
   capture.set([clamp(sx/width),clamp(1-sy/height),0],k);
   color=flags&16?[170,156,141]:flags&32?[81,34,27]:mouth?[35,11,11]:inside?[111,56,43]:
    nostril?skin.map((v,h)=>v*(h?.65:.79)):y>-58?[91,52,42]:[75,26,23];
   paint(i,color);continue
  }
  // Keep the front projection away from lateral surfaces and the neck.
  const [u,v]=uv(raw,i);
  const mask=(1-smooth(52,74,Math.abs(x)))*smooth(-48,-9,z)*smooth(-148,-111,y)*smooth(109,87,y);
  const q=clamp(u/width),r=clamp(v/height);
  let fw=mask*smooth(-142,-113,y)*smooth(.004,.042,Math.min(q,r,1-q,1-r));
  if(scan.angled){
   // Prevent a foreshortened cheek from inheriting the hair behind
   // it, or an open collar from shading the jaw.
   const yaw=fit.report.cameras[0].yaw??Math.atan2(scan.points[263].z-scan.points[33].z,scan.points[263].x-scan.points[33].x);
   fw*=smooth(-106,-87,y)*smooth(71,50,x*Math.sign(yaw)+Math.abs(yaw)*15)
  }
  if(ear)fw=0;
  // Avoid printing a second lash line onto the moving lower lid.
  const ex=Math.abs(x)-29;
  const orbit=Math.hypot(ex/17,(y+4)/8.6);
  const isLid=smooth(1.42,.47,orbit);
  detail[k]=isLid;if(flags&1)detail[k+1]=1;
  if(sidePhoto){
   let [sx,sy]=profile([Math.abs(x),y,z],i);
   if(ear&&!fit.full){
    sx+=side.scale*shift*(x>0?.61:1);
    sy-=side.scale*6
   }
   const {width:w,height:h}=images.profile;
   let sw=smooth(27,59,Math.abs(x))*smooth(-139,-111,y)*smooth(91,65,y)*smooth(-131,-86,z);
   if(ear)sw=visibility ? .84*visibility[i] : .4;
   else sw*=1-smooth(-50,-78,z)*smooth(-73,-40,y)*smooth(12,-3,y);
   sw*=smooth(-140,-121,y);
   if(y<-87&&z<-19){
    // The profile has unoccluded neck pixels just in front of the nape.
    const w=smooth(-87,-111,y)*smooth(-19,-55,z);
    sx=mix(sx,side.p.x+side.scale*clamp(114-z*.32,116,162),w);
    sy=mix(sy,side.p.y+side.scale*clamp(-y-20,92,134),w);
    sw=mix(sw,.39,w)*smooth(-140,-101,y)*smooth(-149,-93,z)
   }
   const edge=side.p.main(sy);
   if(!edge||sx<edge[0]+1||sx>edge[1]-1||sy<2||sy>=h-2)sw=0;
   lat.set([clamp(sx/w),clamp(1-sy/h),sw],k)
  }
  capture.set([q,1-r,fw],k);
  if(ear){
   // The auricle needs a warm half-tone when seen against the scalp.
   const shadow=fit.full?smooth(84,66,Math.abs(x))*.39:0;
   detail[k]=shadow;
   const concha=Math.exp(-(((z+91)/10)**2)-(((y+28)/14)**2));
   const occlusion=clamp(.85+(Math.abs(x)-72)*.02-.18*concha,.56,1.02);
   color=skin.map((v,i)=>v*(i?.87:.97)*occlusion)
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
  const nape=neckTone.map(v=>v*.94);
  const source=new T.Color().fromBufferAttribute(colors,count+n*21+j);
  const tint=new T.Color().setRGB(...nape.map(v=>v/255),T.SRGBColorSpace);
  const cuff=5+3.35*Math.cos(t)+.29*Math.cos(2*t);
  paint(count+j,nape);
  for(let l=1;l<=17;l++){
   const d=count+j+n*l;
   const u=smooth(0,17,l);
   position.setXYZ(d,mix(centerX+(radX+mm*l*l*.014)*Math.sin(t),position.getX(d),u),
    position.getY(d),mix(z0+(radZ+mm*l*l*.013)*Math.cos(t),position.getZ(d),u));
   // Keep a continuous cloth edge even on the slanted back of the collar.
   const ring=l+(cuff-5)*Math.min(l/5,(17-l)/12);
   position.setY(d,mix(y0+(position.getY(count+j+n*17)-y0)*ring/17,position.getY(d),u));
   const original=new T.Color().fromBufferAttribute(colors,d);
   const fabric=source.clone().lerp(original,smooth(10,17,l));
   const edge=l===5?.61:l===6?1.13:l===7?.82:1;
   const c=tint.clone().lerp(fabric.multiplyScalar(edge),smooth(4,5,l));
   if(l===4)c.multiplyScalar(.80);
   colors.setXYZW(d,c.r,c.g,c.b,1)
  }
 }
 // Carry the narrowing below the jaw onto the torso. The paired
 // muscle ridges run forward from the mastoids towards the sternum.
 function shapeNeck(i,weight){
  const x=position.getX(i)-centerX,z=position.getZ(i)-z0;
  const h=(position.getY(i)-y0)/mm;
  const envelope=weight*smooth(69,30,h)*smooth(-38,-1,h);
  if(!envelope&&!(h>45&&h<116&&z<-mm*24&&i<count))return;
  const angle=Math.atan2(x,z),t=Math.abs(angle);
  const path=.58+.018*h;
  const band=Math.exp(-(((t-path)/.245)**2));
  const hollow=Math.exp(-(((t-path-.37)/.32)**2));
  const trachea=Math.exp(-((t/.28)**2)-((h-11)**2)/170);
  const contour=1+.052*band-.016*hollow+.018*trachea;
  const r=1+envelope*(contour-1-.098);
  const collarBlend=weight*smooth(36,14,h)*smooth(-34,-17,h);
  const sin=Math.sin(angle),cos=Math.cos(angle);
  const cloth=i>=count&&i<count+n*17?Math.floor((i-count)/n):-1;
  const roll=(cloth===5?1.4:cloth===6?2.1:cloth>=7?1:0)*mm;
  const cross=(.90*radX+mm*.002*(h-10)**2)*contour;
  const drift=mm*(-4.3+.236*h+.0013*h*h);
  const deep=(.88*radZ+mm*.0021*h*h)*contour;
  position.setX(i,centerX+mix(x*r,sin*cross,collarBlend)+sin*roll);
  position.setZ(i,z0+mix(z*(1+.80*(r-1))-mm*envelope*(4-.09*h),cos*deep+drift,collarBlend)+cos*roll);
  // Interpolate the posterior contour over the full height of the
  // graft. A short radial cross-fade creates a second ridge at the nape.
  const rear=smooth(1.59,2.64,t)*smooth(-21,-5,h)*smooth(71,51,h);
  if(rear){
   const ideal=z0+cos*(.884*radZ+roll)+mm*(-4.1+.194*h-.00308*h*h);
   position.setZ(i,mix(position.getZ(i),ideal,rear))
  }
  // Match pigmentation on both sides of the ring. Shade the tendons
  // and cast a soft shadow below the jaw and behind the ear.
  const chin=smooth(5,45,h)*smooth(2.2,.11,t);
  const ear=smooth(21,55,h)*Math.exp(-(((t-1.61)/.45)**2));
  if(i<count&&collarBlend>.001){
   const c=new T.Color().fromBufferAttribute(colors,i);
   c.lerp(new T.Color().setRGB(...neckTone.map(v=>v*.94/255),T.SRGBColorSpace),collarBlend);
   colors.setXYZ(i,c.r,c.g,c.b)
  }
  // Continue the throat texture and its tangent across the graft.
  if(neckPatch&&h<40&&(cloth<0||cloth<=5)){
   const u=e.x+sin*.61*e.d,v=chinY+clamp(.301-.0064*h,.078,.416)*e.d;
   const sample=photos.portrait(u,v);
   const diff=Math.hypot(...sample.map((c,j)=>c-neckTone[j]));
   const w=weight*smooth(40,21,h);
   const f=cloth===5?0:smooth(73,38,diff)*w*(.39+.27*cos);
   const k=i*3;
   capture[k]=mix(capture[k],u/width,w);capture[k+1]=mix(capture[k+1],1-v/height,w);
   capture[k+2]=mix(capture[k+2],f,w);lat[k+2]*=1-w
  }
  const back=smooth(1.69,2.72,t)*smooth(3,79,h);
  const ao=1+envelope*(.157*band-.185*hollow+.047*trachea)-weight*(.50*chin+.29*ear);
  const posterior=smooth(1.67,2.65,t)*smooth(-10,9,h);
  if(i<count&&posterior>0){
   const c=new T.Color().fromBufferAttribute(colors,i);
   c.lerp(new T.Color().setRGB(...neckTone.map(v=>v*.94/255),T.SRGBColorSpace),posterior);
   colors.setXYZ(i,c.r,c.g,c.b)
  }
  const napeLight=ao-.365*back;
  colors.setXYZ(i,colors.getX(i)*napeLight,colors.getY(i)*napeLight,colors.getZ(i)*napeLight)
 }
 for(let i=0;i<count;i++)shapeNeck(i,rim.has(i)?1:smooth(-80,-109,local[i*3+1])*smooth(-14,-46,local[i*3+2]));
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
  g.setAttribute('detail',new T.BufferAttribute(detail,3));
  g.morphAttributes.position=morph.map(v=>new T.BufferAttribute(v,3));
  g.morphTargetsRelative=true
 }
 result.profile=!!side;
 const gathered=!!side?.p.gathered;
 const knot=gathered?{center:new T.Vector3(cx,cy+mm*106,zEye-165*zScale),
   radius:new T.Vector3(46,44,45).multiplyScalar(mm)}:null;
 const face={cx,cy,unit,mm,collarY:y0,zEye,zScale,eyes,e,w:width,h:height,hasHair,hair,knot,gathered,loose:!!swatch?.sides,lockVolume:scan.angled?.lockVolume,
  gain,local,iris,fit:fit.report,front:x=>eyes[x>0?0:1].center.clone()};
 if(!xyz.every(Number.isFinite))throw Error('Incomplete head. Try a clear frontal portrait.');
 return face
}

// Normal averaging on a metric neighborhood avoids a highlight running
// along the long triangles between the 137 and 320 vertex loops. Preserve
// the jaw and the fold at the top of the shirt.
export function shadeGraft(g,face){
 if(!face?.collarY)return;
 const {mm,collarY}=face,{position:p,normal:n}=g.attributes;
 const ids=[],N=template().count;
 for(let i=0;i<N;i++){
  const h=(p.getY(i)-collarY)/mm;
  if(h>1&&h<38)ids.push(i)
 }
 const raw=n.array.slice(0,N*3);
 for(const i of ids){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),h=(y-collarY)/mm;
  let sx=0,sy=0,sz=0;
  const norm=V(raw,i);
  if(norm.lengthSq()<.8||h>29)continue;
  for(const j of ids){
   const d=((x-p.getX(j))**2+(y-p.getY(j))**2+(z-p.getZ(j))**2)/(mm*mm);
   if(d>=225)continue;
   const q=V(raw,j),w=(1-d/225)**2*smooth(.55,.94,q.dot(norm));
   sx+=w*q.x;sy+=w*q.y;sz+=w*q.z
  }
  norm.lerp(new T.Vector3(sx,sy,sz).normalize(),.89*smooth(30,19,h)).normalize();
  n.setXYZ(i,norm.x,norm.y,norm.z)
 }
}

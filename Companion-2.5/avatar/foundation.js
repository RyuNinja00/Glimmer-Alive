// Studio rest surface. Cross sections use millimetres in the capture frame.
// A surface net across the union shares vertices at the wrist, shoulder,
// groin and knuckles. No outfit participates in the field or joint weights.
import {bindBust} from './bust.js';
import * as T from './three.js';
import {clamp,mix,smooth} from './rebuild.js';
const {abs,min,max,sqrt,atan2,sin,cos}=Math;
const sq=x=>x*x,bell=x=>Math.exp(-x*x);
function join(a,b,r){
 const h=max(0,r-abs(a-b));
 return min(a,b)-h*h/(4*r)
}
function sections(rows){
 // Shape-preserving cubic through nonuniform cross sections.
 const slopes=rows.map((v,i)=>v.map((x,k)=>{
  const a=rows[i-1],b=rows[i+1];
  if(!a||!b)return 0;
  const l=(x-a[k])/(v[0]-a[0]),r=(b[k]-x)/(b[0]-v[0]);
  return l*r<=0?0:2*l*r/(l+r)
 }));
 return y=>{
  let i=1;while(i<rows.length-1&&rows[i][0]<y)i++;
  const a=rows[i-1],b=rows[i],h=b[0]-a[0],t=clamp((y-a[0])/h);
  return a.slice(1).map((v,j)=>mix(v,b[j+1],t*t*(3-2*t))+h*t*(1-t)*((1-t)*slopes[i-1][j+1]-t*slopes[i][j+1]))
 }
}
// y, transverse radius, rear and front limits. The upper limit flares
// gradually from the neck into the clavicles and shoulder girdle.
const trunk=sections([
 [740,8,4,18],[765,105,-48,65],[802,170,-109,106],[845,181,-132,104],
 [887,181,-137,102],[935,170,-131,117],[990,156,-106,126],[1045,139,-72,121],
 [1100,119,-55,113],[1142,117,-60,115],[1180,124,-69,117],[1228,136,-84,124],
 [1260,137,-96,121],[1300,133,-104,102],[1336,143,-104,76],
 [1360,150,-98,56],[1383,143,-91,40],[1396,115,-87,32],
 [1410,75,-80,25],[1427,51,-73,20],[1448,47,-69,18]
]);
// Forward offset in mm. The lower arc turns faster than the transition
// into the upper chest. The contour sampler and the body share this curve.
const projection=sections([
 [1140,0],[1166,3],[1184,28],[1199,57],[1218,71],[1237,76],
 [1257,73],[1284,60],[1317,35],[1350,11],[1390,0]
]);
function torso(y){
 const [rx,rear,front]=trunk(y),cz=(front+rear)*.5,rz=front-cz;
 const [lift]=projection(y),cleft=.28*lift;
 const hip=10*bell((y-900)/76);
 function relief(x,cosine){
  if(cosine<0)return hip*(.9*bell(x/20)-.33*bell((x-82)/60))*cosine*cosine;
  const u=(x-78)/66;
  return (lift*bell(u)*(1+.38*sq(u))-cleft*bell(x/25))*smooth(0,.53,cosine)
 }
 return {rx,rz,cz,relief}
}
// Use the current rest contour, independently of clothing and arm pose.
// The rear and sides carry no displacement.
export function bustWeight(x,y,z){
 const {rx,cz,relief}=torso(1000*y),dx=abs(1000*x+10);
 if(dx>=rx||z*1000<=cz)return 0;
 return max(0,relief(dx,sqrt(1-sq(dx/rx)))/76)
}
// Use a wider transition for lateral and vertical motion. The original
// steep forward relief at the outer edge can invert the surface here.
export function spread(x,y,z){
 const {rx,cz}=torso(1000*y),dx=abs(1000*x+10);
 if(dx>=rx||z*1000<=cz)return 0;
 return (.32+.68*smooth(0,70,dx))*smooth(rx,70,dx)*smooth(1.14,1.237,y)*smooth(1.39,1.237,y)
}
export function contour(y,angle){
 const mm=y*1000,{rx,rz,cz,relief}=torso(mm),x=rx*sin(angle),t=cos(angle);
 return new T.Vector3((x-10)*.001,y,(cz+rz*t+relief(abs(x),t))*.001)
}
function limbs(rig,side){
 const point=key=>rig.positions[side+key].toArray().map(v=>v*1000);
 const s=side==='left'?1:-1;
 const [ax,ay,az]=point('UpperArm'),[ex,ey,ez]=point('LowerArm'),[hx,hy,hz]=point('Hand');
 const arm=sections([
  [hy-82,hx, hz,3,3],[hy-72,hx,hz,28,12],[hy-55,hx,hz,36,15],
  [hy-32,hx,hz,33,17],[hy-7,hx,hz,24,16],[hy+9,hx-2*s,hz-3,23,17],
  [hy+42,hx-10*s,hz-21,27,23],[ey-70,ex+s*22,ez+42,39,38],
  [ey-27,ex+s*6,ez+15,37,38],[ey,ex,ez,36,36],
  [ey+37,ex-s*7,ez-10,39,40],[ay-109,ax+25*s,az+26,45,46],
  [ay-51,ax+10*s,az+9,49,55],[ay-7,ax,az,54,63],
  [ay+25,ax-6*s,az-3,50,53],[ay+41,ax-12*s,az-4,38,38],
  [ay+51,ax-18*s,az-5,20,21],[ay+55,ax-22*s,az-5,3,4]
 ]);
 const [lx,,lz]=point('UpperLeg'),[kx,ky,kz]=point('LowerLeg'),[fx,fy,fz]=point('Foot');
 const leg=sections([
  [-1,fx,12,19,69],[6,fx,22,35,104],[19,fx,28,43,117],[32,fx,25,44,113],
  [50,fx,3,43,91],[78,fx,-22,37,62],[fy,fx,fz,31,42],
  [fy+71,fx-s*5,fz+2,38,50],[ky-135,kx+s*13,kz-13,59,68],
  [ky-42,kx+s*7,kz-7,57,61],[ky,kx,kz,56,63],
  [ky+50,kx,kz+5,62,70],[ky+128,lx-4*s,lz,74,86],
  [710,lx-2*s,lz+4,86,98],[775,lx,lz+4,92,104],
  [835,lx,lz-10,91,108],[886,lx,lz-22,78,85],[926,lx,lz-24,10,18]
 ]);
 const start=s>0?1008:0,hands=rig.hands.attributes.position;
 const fingers=Array.from({length:5},(_,d)=>{
  const points=[];
  for(let i=0;i<11;i++){
   const n=start+128+d*176+i*16;
   const a=new T.Vector3().fromBufferAttribute(hands,n),b=new T.Vector3().fromBufferAttribute(hands,n+8);
   const r=a.distanceTo(b)*500;
   points.unshift([a.y*1000,hx+((a.x+b.x)*500-hx)*1.07,hz+((a.z+b.z)*500-hz)*1.07,max(1,r*.83)])
  }
  return {lo:points[0][0],hi:points.at(-1)[0],get:sections(points)}
 });
 return {s,ax,ay,ey,hy,ky,fy,arm,leg,fingers}
}

function slice(l,y){
 const {s,arm,leg,hy,ay,fingers}=l;
 const [a,b,rx,rz]=arm(y),[u,v,w,h]=leg(y);
 const rotation=smooth(85,0,y-hy)*.825,c=cos(rotation),d=sin(rotation);
 const tips=fingers.flatMap((f,i)=>y>=f.lo-2&&y<=f.hi+3?[[...f.get(y),i]]:[]);
 function hand(x,z,which=false){
  const i=(x-a)*s,k=z-b;
  let dist=max((sqrt(sq((c*i+d*k)/rx)+sq((c*k-d*i)/rz))-1)*min(rx,rz),hy-81-y,y-ay-54);
  let nearest=-1,best=dist;
  for(const [tx,tz,r,n] of tips){
   const q=sqrt(sq(tx-x)+sq(tz-z))-r;
   if(q<best){nearest=n;best=q}
   dist=join(dist,q,n===4?5:2)
  }
  return which?nearest:dist
 }
 return {a,b,u,v,w,h,hand,leg(x,z){
  return max((sqrt(sq((x-u)/w)+sq((z-v)/h))-1)*w,-y,y-924)
 }}
}

function samples(rig){
 const left=limbs(rig,'left'),right=limbs(rig,'right');
 function layer(y){
  const l=slice(left,y),r=slice(right,y),body=torso(y);
  return {l,r,body,field(x,z,core=false){
   const limb=x>-10?l:r,dx=abs(x+10);
   let f=100;
   if(y>736&&dx<223){
    const {rx,rz,cz,relief}=body;
    const t=sqrt(max(0,1-sq(dx/rx)));
    // A large offset can exceed the local half-depth at the outer
    // edge. Use the front branch only, keeping the interior connected.
    const q=z>=cz?max(0,z-cz-relief(dx,t))/rz:(z-cz-relief(dx,-t))/rz;
    f=max(740-y,(sqrt(sq(dx/rx)+q*q)-1)*min(rx,rz))
   }
   if(y<938&&dx<231)f=join(f,limb.leg(x,z),29);
   if(!core&&y>741&&y<1410&&abs(x-limb.a)<102&&abs(z-limb.b)<103)
    f=join(f,limb.hand(x,z),2+43*smooth(1247,1340,y));
   return f
  }}
 }
 return {left,right,layer}
}

// A rolling pair of slabs bounds memory use independently of height.
// Each sign-changing grid edge contributes one quad. Traverse in x,z,y.
function net(layer){
 const N=201,D=123,L=N*D,step=3.6,X=-369.41,Z=-181.13;
 const pos=[],tri=[],top=[];
 let prev=new Float32Array(L),curr=prev.slice(),lower=new Int32Array(L),upper=lower.slice();
 const values=new Float32Array(8);
 const edges=[0,1,2,3,4,5,6,7,0,2,1,3,4,6,5,7,0,4,1,5,2,6,3,7];
 prev.fill(99);
 for(let k=0;k<=400;k++){
  const y=-1.82+step*k,{field}=layer(y);
  for(let j=0,m=0;j<D;j++)for(let i=0;i<N;i++,m++)curr[m]=field(X+i*step,Z+j*step);
  // Resolve diagonal contacts in the finger webs before emitting edges.
  // Only touch the new slab, never change a previously meshed face.
  if(y>750&&y<866){
   for(let it=0;it<12;it++){
    let changed=false;
    for(let j=1;j<D;j++)for(let i=1;i<N;i++){
     const m=j*N+i;
     if(Math.abs(curr[m])>6)continue;
     for(const [b,c,d,prevRow] of [[1,N,N+1,false],[1,0,1,true],[N,0,N,true]]){
      const row=prevRow?prev:curr;
      if((curr[m]<0)===(row[m-d]<0)&&(curr[m]<0)!==(curr[m-b]<0)&&(curr[m]<0)!==(row[m-c]<0)){
       // Prefer a narrow channel of air between neighbouring digits.
       curr[curr[m]<0?m:m-b]=.3;changed=true
      }
     }
    }
    if(!changed)break
   }
  }
  for(let j=1;j<D;j++)for(let i=1;i<N;i++){
   const m=j*N+i;
   const inside=curr[m]<0;
   if(inside===(curr[m-1]<0)&&inside===(curr[m-N]<0)&&inside===(curr[m-N-1]<0)&&
    inside===(prev[m]<0)&&inside===(prev[m-1]<0)&&inside===(prev[m-N]<0)&&inside===(prev[m-N-1]<0))continue;
   values[0]=prev[m-N-1];values[1]=prev[m-N];values[2]=prev[m-1];values[3]=prev[m];
   values[4]=curr[m-N-1];values[5]=curr[m-N];values[6]=curr[m-1];values[7]=curr[m];
   let a=0,b=0,c=0,count=0;
   for(let e=0;e<24;e+=2){
    const u=edges[e],v=edges[e+1];
    if((values[u]<0)===(values[v]<0))continue;
    const f=values[u]/(values[u]-values[v]);
    a+=mix(u&1,v&1,f);b+=mix((u>>1)&1,(v>>1)&1,f);c+=mix(u>>2,v>>2,f);count++
   }
   const id=upper[m]=pos.length/3;
   pos.push(X+step*(i-1+a/count),y-step*(1-c/count),Z+step*(j-1+b/count));
   if(k===400&&!(values.slice(4).every(v=>v>=0)||values.slice(4).every(v=>v<0)))top.push(id);
   function quad(f,g,h){
    if(values[0]<0)tri.push(id,f,g,id,g,h);
    else tri.push(id,h,g,id,g,f)
   }
   if((values[0]<0)!==(values[1]<0))quad(lower[m],lower[m-N],upper[m-N]);
   if((values[0]<0)!==(values[2]<0))quad(upper[m-1],lower[m-1],lower[m]);
   if((values[0]<0)!==(values[4]<0))quad(upper[m-N],upper[m-N-1],upper[m-1])
  }
  [prev,curr]=[curr,prev];[lower,upper]=[upper,lower]
 }
 return {pos,tri,top}
}

export function foundation(rig,base,first){
 const source=samples(rig),{pos,tri,top}=net(source.layer);
 const joints=[],weights=[],cut=[],caps=[],chart=[];
 const ids=Object.fromEntries(rig.skeleton.bones.map((b,i)=>[b.name,i]));
 const {position:p,skinWeight:sw,skinIndex:si}=base.attributes;
 function bind(a,b,f){
  joints.push(ids[a],ids[b],0,0);weights.push(1-f,f,0,0)
 }
 const trunkBones=['hips','spine','chest','upperChest','neck','head'];
 const axis=[910,1017,1179,1296,1431,1520];
 let last,slab;
 for(let i=0;i<pos.length;i+=3){
  const x=pos[i],y=pos[i+1],z=pos[i+2],dx=abs(x+10),s=x>-10?'left':'right';
  if(last!==Math.round(y)){last=Math.round(y);slab=source.layer(last)}
  const m=s==='left'?slab.l:slab.r,l=source[s];
  const {cz,rx,rz}=slab.body;
  // Keep the garment pattern tied to the rib cage as the front changes.
  const front=z>cz&&dx<rx&&y>1140&&y<1390;
  const surface=front?slab.body.relief(dx,sqrt(1-sq(dx/rx))):0;
  const angle=atan2(dx/rx,(z-cz-surface)/rz)*150;
  let zone=0;
  const arm=y>741&&y<1410&&dx>72;
  const distance=m.hand(x,z);
  const outer=smooth(136,148,dx);
  if(arm&&(y>1230||distance<5&&dx>139)){
   zone=dx>142||distance<4&&y<1260?1:0;
   if(y>l.ey+75){
    // Blend by the armpit crease below the deltoid and gradually
    // spread the transition across the clavicle towards its crest.
    const cap=smooth(102,176,dx+(l.ay-y)*.05);
    const t=mix(outer,cap,smooth(1240,1340,y));
    caps.push([i,t,l.ax,l.ay]);
    bind('upperChest',s+'UpperArm',t)
   }else if(y>l.hy+65)bind(s+'UpperArm',s+'LowerArm',smooth(73,-75,y-l.ey));
   else{
    const digit=m.hand(x,z,true);
    if(digit<0)bind(s+'LowerArm',s+'Hand',smooth(56,-28,y-l.hy));
    else{
     const f=s+['Index','Middle','Ring','Little','Thumb'][digit];
     const z0=rig.positions[f+'Proximal'].y*1000,z1=rig.positions[f+'Intermediate'].y*1000,z2=rig.positions[f+'Distal'].y*1000;
     if(y>z1+7)bind(s+'Hand',f+'Proximal',smooth(z0+6,z0-10,y));
     else if(y>z2+6)bind(f+'Proximal',f+'Intermediate',smooth(z1+7,z1-7,y));
     else bind(f+'Intermediate',f+'Distal',smooth(z2+6,z2-6,y))
    }
   }
  }else if(y<862){
   if(y<800){
    // Keep brief coordinates through the bifurcation. Garters use a
    // second angular chart centred on each thigh.
    zone=2
   }
   if(y>l.ky+158)bind('hips',s+'UpperLeg',smooth(849,702,y)*smooth(0,27,dx));
   else if(y>l.fy+126)bind(s+'UpperLeg',s+'LowerLeg',smooth(108,-105,y-l.ky));
   else bind(s+'LowerLeg',s+'Foot',smooth(89,-36,y-l.fy))
  }else{
   let k=0;while(k<4&&y>axis[k+1])k++;
   bind(trunkBones[k],trunkBones[k+1],smooth(axis[k],axis[k+1],y))
  }
  const theta=zone===1?atan2(x-m.a,z-m.b):zone===2?atan2(x-m.u,z-m.v):Math.sign(x+10)*angle/150;
  chart.push(zone===0?0:(zone===1?1:3)+(x>-10?1:0),.5+theta/(2*Math.PI));
  cut.push(angle,y-894,x+10,zone===2?2+atan2(abs(x-m.u)/m.w,(z-m.v)/m.h)/4:zone)
 }
 // Zip the neck boundary to the actual GNM collar, reusing the same weights.
 const angle=i=>atan2(pos[3*i]+11,pos[3*i+2]+26);
 top.sort((a,b)=>angle(a)-angle(b));
 const neck=[];
 for(let k=0;k<320;k++){
  const i=first+k;
  neck.push(pos.length/3);pos.push(p.getX(i)*1000,p.getY(i)*1000,p.getZ(i)*1000);
  for(let n=0;n<4;n++){joints.push(si.array[i*4+n]);weights.push(sw.array[i*4+n])}
  chart.push(-1,0);
  cut.push(0,554,0,0)
 }
 neck.sort((a,b)=>angle(a)-angle(b));
 let i=0,j=0;
 while(i<top.length||j<neck.length){
  const a=top[i%top.length],b=neck[j%neck.length];
  if(j===neck.length||i<top.length&&(i+1===top.length?Math.PI:angle(top[i+1]))<=(j+1===neck.length?Math.PI:angle(neck[j+1]))){
   tri.push(b,a,top[++i%top.length])
  }else tri.push(b,a,neck[++j%neck.length])
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos.map(x=>x*.001),3));
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
 g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
 g.userData.chart=new Float32Array(chart);
 g.setAttribute('cut',new T.Float32BufferAttribute(cut,4));
 g.setIndex(tri);g.computeVertexNormals();
 // Correct the loss of volume under linear skinning at high abduction.
 const original=g.attributes.position.array.slice();
 // Relax both deltoids in the raised frame, then transform the result
 // back through the inverse skin blend. Cache this corrective shape.
 function elevated(){
  const result=original.slice(),links=new Map(),points=[],world=original.slice();
  for(const [i,t,x,y] of caps){
   const q=pos[i],z=pos[i+1],dx=abs(q+10),sign=Math.sign(x);
   const a=1-t+t*cos(1.46),b=sign*t*sin(1.46),len=a*a+b*b;
   const scale=1/sqrt(len);
   const lift=smooth(78,134,dx)*(1-smooth(146,214,dx))*
    (21+7*smooth(1320,1260,z)+3*smooth(1344,1397,z))*smooth(1190,1255,z);
   world[i]=(x+(a*(q-x)-b*(z-y))*scale)*.001;
   world[i+1]=(y+(b*(q-x)+a*(z-y))*scale+lift)*.001;
   const amount=smooth(1188,1240,z)*smooth(76,119,dx);
   if(amount>0){
    const list=[];
    links.set(i,list);points.push({i,x:x*.001,y:y*.001,a,b,len,amount,list})
   }
  }
  for(let k=0;k<tri.length;k+=3)for(let j=0;j<3;j++)
   links.get(tri[k+j]*3)?.push(tri[k+(j+1)%3]*3);
  const tmp=world.slice();
  for(let step=0;step<133;step++){
   for(const {i,list,amount} of points){
    let x=0,y=0,z=0;
    for(const k of list){x+=world[k];y+=world[k+1];z+=world[k+2]}
    tmp[i]=mix(world[i],x/list.length,amount*.78);
    tmp[i+1]=mix(world[i+1],y/list.length,amount*.78);
    tmp[i+2]=mix(world[i+2],z/list.length,amount*.51)
   }
   for(const {i} of points){world[i]=tmp[i];world[i+1]=tmp[i+1];world[i+2]=tmp[i+2]}
  }
  for(const {i,x,y,a,b,len} of points){
   const u=world[i]-x,v=world[i+1]-y;
   result[i]=x+(a*u+b*v)/len;result[i+1]=y+(a*v-b*u)/len;result[i+2]=world[i+2]
  }
  // Evaluate normals in the relaxed frame, then undo skinning for
  // the shader. Rest-space normals alone create a dark fold at the pit.
  const normals=new Map(),v=g.attributes.position;
  v.array.set(world);g.computeVertexNormals();
  const n=g.attributes.normal.array;
  for(const {i,a,b,len} of points){
   const u=n[i],w=n[i+1];
   normals.set(i,[(a*u+b*w)/len,(a*w-b*u)/len,n[i+2]])
  }
  return {result,normals}
 }
 const bust=bindBust(g,bustWeight,spread);
 g.userData.deform=bust.apply;
 let raised=false,corrective;
 g.userData.reach=enabled=>{
  if(enabled===raised)return;
  raised=enabled;
  const v=g.attributes.position;
  if(enabled)corrective??=elevated();
  v.array.set(enabled?corrective.result:original);
  v.needsUpdate=true;g.computeVertexNormals();
  if(enabled){
   const n=g.attributes.normal;
   for(const [i,xyz] of corrective.normals)n.setXYZ(i/3,...xyz);
   n.needsUpdate=true
  }
  bust.capture()
 };
 const cache=new Map();
 g.userData.project=(p,angle,margin=4)=>{
  const y=Math.round(p.y*1000);
  if(!cache.has(y))cache.set(y,source.layer(y));
  const {field}=cache.get(y);
  for(let i=0;i<18;i++){
   const gap=field(p.x*1000,p.z*1000,true);
   if(gap>=margin-.1)return i;
   const push=Math.max(.8,margin-gap)*.001;
   p.x+=push*sin(angle);p.z+=push*cos(angle)
  }
  throw Error('Unable to clear the hip. Reduce flare or change length.')
 };
 return g
}

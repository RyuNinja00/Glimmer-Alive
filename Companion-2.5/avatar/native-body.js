// Google GNM Body v4. The optional response pack is generated locally by
// tools/gnm_body.py. Only the compact population fit is needed without it.
import * as T from './three.js';
import {curve,clamp,mix,smooth} from './rebuild.js';
import {bindBust} from './bust.js';
import {bustWeight,spread,unfold} from './foundation.js';

const count=20867,faces=124845,stride=3*(count+64);
const {abs,atan2,exp,PI}=Math;
export async function decodeBody(buffer){
 const bytes=new Uint8Array(buffer),header=new DataView(buffer);
 if(bytes.length!==15988570||String.fromCharCode(...bytes.subarray(0,8))!=='GNMBODY1'||
    header.getUint32(8,true)!==count||header.getUint32(12,true)!==faces)throw Error('Wrong GNM Body version');
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes.subarray(0,-32)));
 if(!hash.every((v,i)=>bytes[bytes.length-32+i]===v))throw Error('Damaged GNM Body pack');
 const modes=new Float32Array(buffer,16,stride*61),start=16+modes.byteLength;
 const weights=new Float32Array(buffer,start,count*4);
 const joints=new Uint8Array(buffer,start+count*16,count*4);
 const triangles=new Uint16Array(buffer,start+count*20,faces);
 if(!modes.every(Number.isFinite)||!weights.every(w=>w>=0&&w<=1)||
    !joints.every(v=>v<64)||!triangles.every(v=>v<count))throw Error('Invalid GNM Body data');
 return {modes,weights,joints,triangles}
}

export function evaluateBody(pack,dual){
 if(dual.length!==60||!dual.every(Number.isFinite))throw Error('Invalid GNM observation vector');
 const {modes}=pack,out=new Float64Array(modes.subarray(0,stride));
 for(let k=0;k<60;k++){
  const j=(k+1)*stride,d=dual[k];
  for(let i=0;i<stride;i++)out[i]+=d*modes[j+i]
 }
 return out
}

const digits=['Thumb','Index','Middle','Ring','Little'];
const links=['Proximal','Intermediate','Distal','Distal'];
const sides=['right','left'];
const names=['hips','spine','chest','upperChest','neck','head','head','head',
 ...sides.flatMap(s=>[s+'Shoulder',s+'UpperArm',s+'LowerArm',s+'Hand',
  ...digits.flatMap(f=>links.map(k=>s+f+k))]),
 ...sides.flatMap(s=>[s+'UpperLeg',s+'LowerLeg',s+'Foot',s+'Foot'])];
const armJoint=i=>i>=8&&i<56&&(i-8)%24!==0;

// Reuse bilateral GLB sections only where both legs are observable. The
// template still supplies the back of the knees, feet and covered anatomy.
function fitSections(pos,ids,arm,joint,ref){
 if(!ref?.legs)return;
 const fields=[];
 for(const sign of [-1,1]){
  const levels=[];
  for(let y=237;y<=675;y+=44){
   let left=Infinity,right=-Infinity,near=Infinity,far=-Infinity;
   for(let j=0;j<ids.length;j+=3){
    if(arm[ids[j]]>.2)continue;
    for(let k=0;k<3;k++){
     const i=3*ids[j+k],l=3*ids[j+(k+1)%3];
     const a=pos[i+1]*1e3,b=pos[l+1]*1e3;
     if(a>y||b<=y||(pos[i]+.01)*sign<0)continue;
     const t=(y-a)/(b-a),x=pos[i]+t*(pos[l]-pos[i]),z=pos[i+2]+t*(pos[l+2]-pos[i+2]);
     left=Math.min(left,x);right=Math.max(right,x);near=Math.min(near,z);far=Math.max(far,z);
    }
   }
   const w=1e3*(right-left),d=1e3*(far-near);
   const samples=[];
   for(const leg of ref.legs){
    const pairs=leg.rows.filter((row,i)=>!(i%2)&&Math.abs(joint.knee+row[0]*(joint.knee-joint.ankle)/leg.shin-y)<24);
    if(pairs.length)samples.push(pairs.reduce(([x,z],p)=>[x+p[1]/pairs.length,z+p[2]/pairs.length],[0,0]))
   }
   if(samples.length!==2||!(w>0&&d>0))continue;
   const scale=(j,base)=>1+.82*Math.max(-.08,Math.min(.08,(samples[0][j]+samples[1][j])/(2*base)-1));
   levels.push([y,(right+left)/2,(near+far)/2,scale(0,w),scale(1,d)])
  }
  fields.push(curve([[135,.11*sign,-.05,1,1],...levels,[769,.096*sign,0,1,1]]))
 }
 for(let i=0;i<count*3;i+=3){
  const y=pos[i+1]*1e3;
  if(y<135||y>769||arm[i/3]>.2)continue;
  const [cx,cz,sx,sz]=fields[+(pos[i]>-.01)](y);
  pos[i]+=(pos[i]-cx)*(sx-1);pos[i+2]+=(pos[i+2]-cz)*(sz-1)
 }
}

// Match the head frame and measured leg landmarks without rebuilding the
// body from rings. Apply the same continuous map to the joint centres.
function register(scan,p,arm){
 const m=scan.angled,{proposal,reference}=scan.gnm;
 const sole=Math.min(...Array.from({length:count},(_,i)=>p[3*i+1]));
 const peak=m.peak??.665;
 const remap=curve([[0,0],[59,59],[145,166],[315,m.ankle+(m.knee-m.ankle)*peak],
  [465,m.knee],[870,m.hip-22],[1100,1100+m.waist-proposal.waist],[1320,1320]]);
 const span=abs(p[3*(count+33)]-p[3*(count+9)]);
 const scale=clamp(m.shoulders/(span*1000),.85,.99);
 const floor=[Infinity,Infinity];
 for(let i=0;i<count+64;i++){
  const k=3*i,x=p[k],y=p[k+1]-sole,z=p[k+2];
  const a=i<count?arm[i]:+armJoint(i-count),core=1-smooth(.07,.45,a);
  const shoulder=smooth(1.06,1.29,y);
  p[k]=x*mix(1,scale,shoulder)-.010-Math.sign(x)*a*.019*smooth(1.25,.94,y);
  p[k+1]=mix(y,remap(y*1000)[0]*.001,core*smooth(1.32,1.16,y))-.013*shoulder;
  p[k+2]=z-.021-.033*a*smooth(1.155,.888,y)
   -core*.025*exp(-(((y-1.071)/.123)**2))
   +core*smooth(.035,.142,z)*.024*exp(-(((y-1.203)/.112)**2));
  if(i<count&&y<.16)floor[+(x>0)]=Math.min(y,floor[+(x>0)])
 }
 fitSections(p,scan.nativeBody.triangles,arm,m,reference);
 for(let i=0;i<count+64;i++){
  const k=3*i,x=p[k]+.010,y=p[k+1],a=i<count?arm[i]:+armJoint(i-count);
  if(a>.2||y>1.1)continue;
  p[k+1]-=floor[+(x>0)]*smooth(.16,.07,y);
  const high=smooth(.55,.81,y)*smooth(1.1,.88,y);
  const thigh=smooth(.49,.61,y)*smooth(.82,.7,y),calf=smooth(.12,.23,y)*smooth(.47,.35,y);
  const span=(m.pelvis/proposal.pelvis-1)*high;
  const radial=(m.thigh/proposal.thigh-1)*thigh+(m.calf/proposal.calf-1)*calf;
  p[k]+=x*span+(x-Math.sign(x)*.103)*radial;
  p[k+2]+=(p[k+2]+.03)*(.89*radial+.72*span)
 }
}

function bindRig(rig,p){
 const {positions,bones,cache,skeleton,stage}=rig;
 // Fourth finger centres and toe bases are terminal sites, not extra
 // phalanges. Keep their skin weights on the last articulated link.
 for(let i=8;i<64;i++){
  if(names[i]===names[i-1])continue;
  positions[names[i]].fromArray(p,3*(count+i))
 }
 for(const s of sides){
  for(const suffix of ['0','1','2','3','W'])
   positions[s+'LowerArm'+suffix].copy(positions[s+(suffix==='W'?'Hand':'LowerArm')])
 }
 for(const bone of skeleton.bones){
  bone.position.copy(positions[bone.name]);
  if(bone.parent.isBone)bone.position.sub(positions[bone.parent.name]);
  cache.get(bone).p.copy(bone.position)
 }
 stage.updateMatrixWorld(true);skeleton.calculateInverses();
 rig.form=null;rig.tailored=true;rig.native=true;
 return names.map(name=>skeleton.bones.indexOf(bones[name]))
}

// Follow the open edges in mesh order. A polar sort of the cut alone
// can jump across a fold in the native neck, leaving unsewn triangles.
function collar(g,base,first,triangles){
 const edge=new Map(),next=new Map();
 for(let i=0;i<faces;i+=3)for(let k=0;k<3;k++){
  const a=triangles[i+k],b=triangles[i+(k+1)%3];
  if(!edge.delete(b*count+a))edge.set(a*count+b,[b,a])
 }
 for(const [a,b] of edge.values())next.set(a,b);
 const rim=[];
 let index=next.keys().next().value;
 while(next.has(index)){
  rim.push(index);const j=next.get(index);next.delete(index);index=j
 }
 if(next.size||index!==rim[0]||rim.length!==117)throw Error('Incomplete neck boundary');
 const {position:p,skinWeight,skinIndex,cut}=g.attributes;
 function centre(points){
  const v=new T.Vector3(),q=v.clone();
  for(const i of points)v.add(q.fromBufferAttribute(p,i));
  return v.multiplyScalar(1/points.length)
 }
 const neck=[];
 for(let k=0;k<320;k++){
  neck.push(count+k);
  for(const attr of [p,skinWeight,skinIndex])attr.copyAt(count+k,base.attributes[attr===p?'position':attr===skinWeight?'skinWeight':'skinIndex'],first+k);
  cut.setXYZW(count+k,0,554,0,0)
 }
 const c=centre(neck),r=centre(rim);
 const angle=(i,v=c)=>atan2(p.getX(i)-v.x,p.getZ(i)-v.z);
 neck.sort((a,b)=>angle(a)-angle(b));
 const arcs=new Map(rim.map(i=>[i,angle(i,r)]));
 const front=rim.reduce((a,b)=>arcs.get(a)<arcs.get(b)?a:b);
 rim.push(...rim.splice(0,rim.indexOf(front)));
 // The fitted collar controls the last few centimetres. Retain the
 // trapezius and the lower neck instead of scaling the entire torso.
 for(let i=0;i<count;i++){
  const y=p.getY(i),x=p.getX(i),z=p.getZ(i);
  if(y<r.y-.085)continue;
  const f=smooth(r.y-.085,r.y-.002,y)*smooth(.136,.065,abs(x-r.x));
  if(!f)continue;
  const a=angle(i,r),u=(a+PI)*320/(2*PI);
  let b=Math.floor(u)%320;
  while(b>0&&angle(neck[b])>a)b--;
  while(b<319&&angle(neck[b])<a)b++;
  const j=neck[b];
  p.setXYZ(i,mix(x,mix(c.x,p.getX(j),1.035),f),y+(c.y-r.y-.010)*f,mix(z,mix(c.z,p.getZ(j),1.035),f));
  if(f>.72){skinIndex.copyAt(i,skinIndex,j);skinWeight.copyAt(i,skinWeight,j)}
 }
 const tri=Array.from(triangles);
 let a=0,b=0;
 while(a<rim.length||b<320){
  const i=rim[a%rim.length],j=neck[b%320];
  if(b===320||a<rim.length&&(a===rim.length-1?PI:arcs.get(rim[a+1]))<=(b===319?PI:angle(neck[b+1]))){
   tri.push(j,i,rim[++a%rim.length])
  }else tri.push(j,i,neck[++b%320])
 }
 g.setIndex(tri)
}

function nails(g,p,joints){
 const {position,normal,digit}=g.attributes;
 const dir=new T.Vector3(),back=dir.clone(),across=dir.clone(),toTip=dir.clone(),n=dir.clone();
 for(let i=0;i<count;i++){
  const id=joints[4*i],side=id>=32?1:-1,k=id-(side>0?36:12);
  if(k<0||k>=20)continue;
  const tip=3*(count+id+3-k%4);
  toTip.fromArray(p,tip);
  dir.fromArray(p,tip-3).sub(toTip).normalize();
  back.set(side,0,k<4?.8:-.25).projectOnPlane(dir).normalize();
  across.crossVectors(dir,back);
  toTip.sub(n.fromBufferAttribute(position,i));
  const along=-dir.dot(toTip);
  if(along<.042)digit.setXYZW(i,1,across.dot(toTip)/(k<4?.010:.007),
   back.dot(n.fromBufferAttribute(normal,i)),10*along)
 }
}

export function nativeSurface(rig,base,first,scan){
 const {weights,joints,triangles}=scan.nativeBody;
 const p=evaluateBody(scan.nativeBody,scan.gnm.dual);
 const arm=new Float32Array(count);
 for(let k=0;k<joints.length;k++)if(armJoint(joints[k]))arm[k>>2]+=weights[k];
 register(scan,p,arm);
 const map=bindRig(rig,p);
 const g=new T.BufferGeometry(),n=count+320;
 function attribute(key,size,Type=Float32Array){
  const a=new T.BufferAttribute(new Type(n*size),size);g.setAttribute(key,a);return a
 }
 const v=attribute('position',3),si=attribute('skinIndex',4,Uint16Array),sw=attribute('skinWeight',4);
 const cut=attribute('cut',4),chart=g.userData.chart=new Float32Array(2*n).fill(-1);
 attribute('bridge',1);attribute('digit',4);
 v.array.set(p.subarray(0,count*3));sw.array.set(weights);
 for(let i=0;i<joints.length;i++)si.array[i]=map[joints[i]];
 for(let i=0;i<count;i++){
  const x=v.getX(i)+.010,y=v.getY(i),z=v.getZ(i);
  const side=sides[+(x>0)],sleeve=arm[i]>.36,leg=!sleeve&&y<.80;
  let centreX=0,centreZ=-.014;
  if(sleeve||leg){
   const chain=sleeve?['UpperArm','LowerArm','Hand']:['UpperLeg','LowerLeg','Foot'];
   const [a,b,c]=chain.map(k=>rig.positions[side+k]);
   const u=y>b.y?a:b,l=y>b.y?b:c,t=clamp((y-l.y)/(u.y-l.y));
   centreX=.010+mix(l.x,u.x,t);centreZ=mix(l.z,u.z,t)
  }
  // Spread pronation along the forearm. The four helper frames share
  // the elbow pivot. Interpolate only the elbow's share of the skin.
  if(sleeve){
   const elbow=rig.positions[side+'LowerArm'],wrist=rig.positions[side+'Hand'];
   const twist=3*clamp((elbow.y-y)/(elbow.y-wrist.y)),low=Math.min(2,Math.floor(twist));
   const elbowID=x>0?34:10;
   for(let k=4*i;k<4*i+4;k++)if(joints[k]===elbowID&&weights[k]>.01){
    const id=j=>rig.skeleton.bones.indexOf(rig.bones[side+'LowerArm'+j]);
    const l=4*i+3,t=twist-low;
    if(k!==l&&sw.array[l]<.045){
     const total=sw.array[k]+sw.array[l];
     si.array[k]=id(low);si.array[l]=id(low+1);
     sw.array[k]=total*(1-t);sw.array[l]=total*t
    }else si.array[k]=id(Math.round(twist));
    break
   }
  }
  const angle=atan2(x-centreX,z-centreZ);
  chart[i*2]=(sleeve?1:leg?3:0)+(sleeve||leg?+(x>0):0);
  chart[i*2+1]=.5+angle/(2*PI);
  cut.setXYZW(i,128*atan2(x,z+.014),1000*y-894,1000*x,sleeve?1:leg?2+abs(angle)/4:0)
 }
 collar(g,base,first,triangles);
 g.computeVertexNormals();
 const normals=g.attributes.normal;
 normals.array.set(base.attributes.normal.array.subarray(3*first,3*first+960),count*3);
 g.setAttribute('skinPoint',v.clone());
 nails(g,p,joints);
 const bust=bindBust(g,bustWeight,spread);
 g.userData.deform=bust.apply;
 g.userData.reach=shoulders(g,rig,bust,arm);
 g.userData.native=true;
 return g
}

// Solve the deltoid and axilla in the raised pose, then invert each
// vertex's four-way blend. The shirt and skin share the same correction.
function shoulders(g,rig,bust,arm){
 const {position,normal,skinIndex,skinWeight}=g.attributes;
 const rest=position.array.slice(),normals=normal.array.slice();
 const world=rest.slice(),mask=new Float32Array(rest.length),indices=[],inverses=[];
 const {skeleton,stage,bones}=rig;
 for(const s of sides){
  const sign=s==='left'?1:-1;
  bones[s+'Shoulder'].rotateZ(sign*.20);
  bones[s+'UpperArm'].rotateZ(sign*1.26)
 }
 stage.updateMatrixWorld(true);
 const frames=skeleton.bones.map((bone,i)=>new T.Matrix4().multiplyMatrices(bone.matrixWorld,skeleton.boneInverses[i]));
 for(const s of sides){
  bones[s+'Shoulder'].quaternion.identity();bones[s+'UpperArm'].quaternion.identity()
 }
 stage.updateMatrixWorld(true);
 const pt=new T.Vector3();
 for(let i=0;i<count;i++){
  const x=position.getX(i),y=position.getY(i),d=abs(x+.010);
  if(y<1.055||d<.035)continue;
  const pivot=rig.positions[sides[+(x>-.010)]+'UpperArm'];
  const f=smooth(.065,.128,d)*smooth(.287,.195,d)*smooth(1.096,1.212,y);
  const matrix=new T.Matrix4(),m=matrix.elements;
  m.fill(0);
  for(let k=i*4;k<i*4+4;k++){
   const frame=frames[skinIndex.array[k]].elements,w=skinWeight.array[k];
   for(let l=0;l<16;l++)m[l]+=w*frame[l]
  }
  const t=arm[i],gain=f*(1/Math.sqrt(1-1.34*t*(1-t))-1);
  pt.fromBufferAttribute(position,i).sub(pivot).multiplyScalar(1+gain).add(pivot).applyMatrix4(matrix);
  pt.y+=.006*f;pt.toArray(world,3*i);
  if(f){
   // Relax the axilla. Extending the same diffusion down a cylindrical
   // upper arm would steadily shrink the fabric and arm circumference.
   const shaft=smooth(.72,.98,t)*smooth(1.342,1.265,y);
   indices.push(3*i);mask[3*i]=f*(1-.965*shaft);
   inverses.push(matrix.invert())
  }
 }
 unfold(world,rest,g.index.array,mask,indices,50);
 position.array.set(world);g.computeVertexNormals();
 const target=rest.slice(),raised=normals.slice();
 for(const [k,i] of indices.entries()){
  const matrix=inverses[k];
  pt.fromArray(world,i).applyMatrix4(matrix).toArray(target,i);
  pt.fromArray(normal.array,i).transformDirection(matrix).toArray(raised,i)
 }
 position.array.set(rest);normal.array.set(normals);
 let previous=0;
 return amount=>{
  if(amount===previous)return;
  previous=amount;
  position.array.set(rest);normal.array.set(normals);
  for(const i of indices)for(let j=i;j<i+3;j++){
   position.array[j]=mix(rest[j],target[j],amount);
   normal.array[j]=mix(normals[j],raised[j],amount)
  }
  position.needsUpdate=normal.needsUpdate=true;
  bust.capture()
 }
}

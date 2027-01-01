// Map the connected rest mesh and the limb pivots through the same
// field. Horizontal measurements are independent of image resolution.
// Millimetres below refer to a normalized 1.72 m rig, not the subject.
import {clamp,mix,smooth,average,center,width,curve} from './rebuild.js';
import {sectionY} from './envelope.js';

// Geometry of the undeformed template. Width, depth and centre are
// calibrated from the mesh in tests/personal.mjs. The first section
// includes the shoulder girdle, the last fourteen cover a single leg.
export const bands=[
 [1362,350,156,-20],[1323,282,213,2],[1284,280,262,29],[1246,271,275,46],
 [1207,262,253,47],[1168,240,190,22],[1129,233,182,23],[1090,241,179,24],
 [1051,273,191,25],[1012,303,216,17],[973,330,239,5],[935,351,247,-6],[896,368,239,-16],
 [774,198,208,8,100],[728,179,201,8,99],[681,164,190,7,97],[635,151,175,4,96],
 [588,139,154,1,94],[542,126,132,-5,92],[495,112,119,-10,96],[449,110,115,-19,105],
 [403,122,124,-22,110],[356,121,123,-26,112],[310,111,113,-27,113],[263,94,97,-27,116],
 [217,76,86,-31,118],[170,63,83,-33,122]
];
// Standard bind pose only. Portrait, head size, neck ring, expression
// targets and skin samples always come from this scan's own GNM fit.
export function templateJoints(dir){
 return dir>0?[
  [144.3,1338.7,-20.2],[200.3,1106.8,36.3],[271.3,903.9,133.4],
  [90,862.7,3.9],[85.8,496.2,-14],[114.8,131,-33.9]
 ]:[
  [-163.2,1338.7,-20.2],[-222.7,1106.8,36.3],[-293,903.9,133.4],
  [-100.1,862.7,3.9],[-107.5,496.2,-14],[-136.8,139.7,-33.9]
 ]
}
export function proportions(scan,base,first){
 const {a,b,tailored:e}=scan;
 if(!e?.eligible)throw Error('Show both legs separately in the front view and keep both feet visible.');
 const unit=1720/(a.end-a.top),L=unit*a.L,world=y=>(a.end-y)*unit;
 const shoulder=world(a.s.y),hip=world(a.hip.y),ankle=world(a.ankle.y),knee=world(a.knee.y);
 const span=(i,ref)=>clamp(Math.abs(a.p[i].x-a.p[i+1].x)*unit/ref,.81,1.22);
 const clavicle=span(11,300),pelvis=span(23,190),stance=span(27,249);
 const neck=base.attributes.position;
 const front=neck.getZ(first)*1000,back=neck.getZ(first+160)*1000;
 const collarY=neck.getY(first)*1000,nx=neck.getX(first)*1000,nz=(front+back)*.5;
 const rx=(neck.getX(first+102)-neck.getX(first-102+320))*500,rz=(front-back)*.5;
 if(!(knee>ankle+200&&hip>knee+200&&shoulder>hip+260&&collarY>shoulder+23&&
  collarY<shoulder+169&&ankle>35&&Math.abs(nx)<130&&Math.abs(nz)<154))
  throw Error('Use level front and side photos showing the neck, shoulders, knees and feet.');
 // Anchor feet, knees, pelvis and neck independently. Mirrored extra
 // knots keep the tangent nonzero at the sole and at the collar.
 const vertical=[[-ankle,-ankle*ankle/136],[0,0],[136,ankle]];
 const angles=scan.angled;
 // Calf bulge and waist are independent of the joint centres. A
 // monotone warp keeps thigh, shin, clothing and joints registered.
 if(angles?.peak)vertical.push([376,mix(ankle,knee,clamp(angles.peak,.45,.78))]);
 vertical.push([498,knee],[896,hip]);
 if(angles?.waist)vertical.push([1135,clamp(angles.waist,hip+130,shoulder-130)]);
 const lengths=curve([...vertical,[1362,shoulder],[1447,collarY],[1532,2*collarY-shoulder]]);
 const trunkX=clamp((a.s.x-a.hip.x)*unit,-31,31);
 const data=bands.map(([y,w,d,cz,cx=0],i)=>{
  const leg=i>12,j=2*i;
  const amount=leg?mix(pelvis,1,smooth(14,21,i)):mix(clavicle,pelvis,smooth(0,11,i));
  // Posed fits already regularize occluded diameters in both views.
  const weight=k=>scan.angled?1:.23+.77*smooth(.04,.71,e.confidence[k]);
  const size=(k,s)=>mix(amount,clamp(L*e.inner[k]/s,.73,1.34),weight(k));
  let sx=size(j,w),sz=size(j+1,d);
  if(i<3)sx=mix(clavicle,sx,[.06,.46,.74][i]);
  const r=scan.angled?null:average(b.depth,sectionY(b,i),b.L*.009);
  const z=r?(b.hip.x-center(r))*b.dir*L/b.L:cz;
  // Photo profiles can include the forearm. At low confidence prefer
  // the skeleton's anteroposterior track over the visible outer edge.
  const dz=angles?.contour?.[i][0]??clamp(z-cz,-32,32)*weight(j+1)*(leg?.64:.83);
  const step=leg?mix(pelvis,stance,smooth(14,25,i)):0;
  return [y,sx,sz,cz,dz,cx,step]
 });
 // Fair the scale field rather than the surface. This suppresses mask
 // stair steps without rounding the knee, elbow or facial features.
 function field(rows){
  return curve(rows.map((row,i)=>row.map((v,j)=>!i||i===rows.length-1||![1,2,4].includes(j)?
   v:.25*rows[i-1][j]+.50*v+.25*rows[i+1][j])).reverse())
 }
 const body=field(data.slice(0,13)),leg=field(data.slice(13));
 const arms=[];
 for(const sign of [-1,1]){
  const j=(a.p[11].x>a.p[12].x)===(sign>0)?11:12;
  const [upper,fore,wrist]=templateJoints(sign);
  const length=(i,base)=>{
   const u=a.p[i],v=a.p[i+2];
   if(Math.min(u.v,v.v)<.5)return 1;
   return clamp(Math.hypot(u.x-v.x,u.y-v.y)*unit/base,.86,1.14)
  };
  const upperScale=length(j,240),lowerScale=length(j+2,228);
  const ay=shoulder-23,ey=ay-232*upperScale,wy=ey-203*lowerScale;
  const widths=[];
  for(const t of [.21,.33,.45,.57,.69]){
   const h=mix(a.s.y,a.p[j+4].y,t);
   const r=average(y=>a.limb(y,sign,false),h,.012*a.L);
   if(r)widths.push(clamp(width(r)*unit/(t<.46?85:75),.79,1.29))
  }
  const size=widths.length>=3?widths.sort((x,y)=>x-y)[widths.length>>1]:clavicle;
  const thickness=clamp(angles?.armScale??(.63*size+.37*clavicle),.85,1.23);
  const clearance=Math.max(0,(data[12][1]-1)*158);
  const lateral=(v,k)=>Math.max(0,clearance*k-sign*(v[0]+10)*(clavicle-1))*.7;
  const track=curve([wrist,fore,upper].map((v,i)=>[v[1],v[0],v[2],lateral(v,[1,.56,0][i])]));
  const armY=curve([[550,wy-354],[904,wy],[1107,ey],[1339,ay],[1540,ay+201]]);
  arms.push({track,armY,thickness})
 }
 // Each native GNM ring supplies four diagonal supports in addition
 // to the two diameters. Fade at the axes, crotch, collar and feet.
 const rings=angles?.contour?.map((v,i)=>[bands[i][0],...bands[i].slice(1,4),bands[i][4]||0,...v.slice(1)]);
 const coreShape=rings&&curve(rings.slice(0,13).reverse()),legShape=rings&&curve(rings.slice(13).reverse());
 function warp(x,y,z,arm){
  const side=x>-10?1:-1,u=x+10,dx=Math.abs(u);
  const [sx,sz,cz,dz]=body(y);
  const offset=mix(-10,trunkX,smooth(896,1362,y));
  let X=offset+u*sx,Y=lengths(y)[0],Z=cz+dz+(z-cz)*sz;
  if(y<890){
   const [w,d,mid,shift,cx,s]=leg(y);
   const f=smooth(890,735,y);
   // Preserve the small gap between the thighs. Do not split the
   // central seam of the pelvis when changing stance width.
   const delta=w-s;
   const soft=Math.abs(delta)>.063?Math.max(0,delta):(delta+.063)**2/.252;
   const reach=angles?s+soft*smooth(420,678,y):Math.max(s,w*smooth(470,697,y));
   X=mix(X,-10+u*w+side*cx*(reach-w)*smooth(0,73,dx),f);
   Z=mix(Z,mid+shift+(z-mid)*mix(1,d,smooth(56,174,y)),f)
  }
  if(rings&&!arm&&y>138&&y<1320){
   const lower=y<826;
   const [w,d,mid,cx,a,b,c,e]=(lower?legShape:coreShape)(y);
   const s=(dx-cx)*2/w,t=(z-mid)*2/d,r2=s*s+t*t;
   const gate=lower?smooth(138,224,y)*smooth(826,742,y)*smooth(12,59,dx):
    smooth(826,925,y)*smooth(1320,1190,y)*smooth(192,144,dx);
   if(r2>.01&&gate>0){
    const shift=(t>0?(s>0?a:b):(s>0?e:c))*gate*.68;
    const q=shift*4*s*s*t*t/(r2*r2)*smooth(.03,.8,r2)/Math.sqrt(r2);
    X+=side*s*q;Z+=t*q
   }
  }
  if(y>1360){
   const t=smooth(1360,1439,y);
   X=mix(X,nx+u*rx/47,t);
   Z=mix(Z,nz+(z+26)*rz/43,t)
  }
  if((arm||y>1090)&&dx>86){
   const {track,armY,thickness}=arms[+(side>0)];
   const [x0,z0,space]=track(y);
   const s=mix(1,thickness,smooth(864,1035,y));
   const t=mix(+arm,smooth(97,194,dx),smooth(1090,1185,y))*smooth(1420,1355,y);
   X=mix(X,trunkX+(x0+10)*clavicle+side*space+(x-x0)*s,t);
   Y=mix(Y,armY(y)[0],t*smooth(1348,1215,y));
   Z=mix(Z,z0+(z-z0)*s+data[0][4]*smooth(1032,1344,y),t)
  }
  return [X,Y,Z]
 }
 function bind(rig){
  // Keep the observed head and neck pivots. Rebuild local rest
  // transforms only after all target positions are known.
  const {positions,bones,cache,stage,skeleton}=rig;
  for(const [name,v] of Object.entries(positions)){
   const arm=/Arm|Hand|Proximal|Intermediate|Distal/.test(name);
   if(!arm&&!/Foot|Leg/.test(name))continue;
   const [x,y,z]=v.toArray().map(n=>n*1000);
   v.set(...warp(x,y,z,arm)).multiplyScalar(.001)
  }
  for(const bone of skeleton.bones){
   bone.position.copy(positions[bone.name]);
   if(bone.parent.isBone)bone.position.sub(positions[bone.parent.name]);
   cache.get(bone).p.copy(bone.position)
  }
  stage.updateMatrixWorld(true);skeleton.calculateInverses()
 }
 return {warp,bind,nx,nz}
}

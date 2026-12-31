// Replace the photographed outfit only on the animated figure. The neck seam,
// weights, fingers and GNM morph targets remain owned by the source rig.
import * as T from './three.js';
import {smooth,mix,clamp} from './rebuild.js';
import {recipe} from './couture.js';
import {textile} from './embroidery.js';

const {sin,cos,PI,exp}=Math;
const bell=t=>exp(-t*t);
function grid(cols,rows,at){
 const g=new T.BufferGeometry(),pos=[],uv=[],tri=[],weights=[],indices=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const k=pos.length/3,r=at(i/cols,j/rows);
  pos.push(...r.pos);uv.push(i/cols,j/rows);
  weights.push(1-r.t,r.t,0,0);indices.push(r.a,r.b,0,0);
  if(i&&j)tri.push(k-cols-2,k-1,k,k,k-cols-1,k-cols-2)
 }
 for(const [key,arr,n] of [['position',pos,3],['uv',uv,2],['skinIndex',indices,4],['skinWeight',weights,4]]){
  g.setAttribute(key,new T.BufferAttribute(key==='skinIndex'?new Uint16Array(arr):new Float32Array(arr),n))
 }
 g.setIndex(tri);g.computeVertexNormals();
 return g
}

function flounce(color){
 const m=new T.MeshStandardMaterial({color,roughness:.51,side:T.DoubleSide,transparent:true,opacity:.87,depthWrite:false});
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec2 seam;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nseam=uv;');
  s.fragmentShader='varying vec2 seam;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   float hem=smoothstep(.971,.984,seam.y)+1.-smoothstep(.015,.037,min(seam.x,1.-seam.x));
   float piping=1.-smoothstep(.025,.059,seam.y);
   float t=seam.x*62.832;
   diffuseColor.rgb*=.73+.21*sin(t+.6*seam.y)+.1*cos(t*2.)+.34*piping+.27*hem;
   diffuseColor.a=clamp(.84+hem+piping+.13*sin(t+1.1),.71,1.);
  `)
 };
 return m
}

export function tailor(rig,body,groups){
 const base=body.geometry,index=base.index,{position:p,skinWeight,skinIndex,color}=base.attributes;
 const first=groups[0].first;
 const {hips,upperChest}=rig.positions,sy=(upperChest.y-hips.y)/.406;
 const head=[],figure=[];
 for(let j=0;j<index.count;j+=3){
  const a=index.array[j],b=index.array[j+1],c=index.array[j+2];
  (Math.min(a,b,c)<first?head:figure).push(a,b,c)
 }
 const headIndex=new T.BufferAttribute(new Uint32Array(head),1);
 let active,updates=[],armClearance=0;
 function clear(){
  if(!active)return;
  for(const mesh of active.children){mesh.geometry.dispose();mesh.material.dispose()}
  active.removeFromParent();active=null;updates=[];body.geometry.setIndex(index)
 }
 function wear(input){
  if(!input){clear();return}
  const design=recipe(input);
  const next=[],group=new T.Group();group.name='Lace ensemble';
  function bind(name,g,m){
   const mesh=new T.SkinnedMesh(g,m);
   mesh.name=name;mesh.bind(rig.skeleton,new T.Matrix4());mesh.frustumCulled=false;group.add(mesh);
   return mesh
  }
  try{
   const g=new T.BufferGeometry(),v=p.clone(),cut=new T.BufferAttribute(new Float32Array(p.count*4),4);
   g.setAttribute('position',v);g.setAttribute('cut',cut);
   g.setAttribute('skinIndex',skinIndex.clone());g.setAttribute('skinWeight',skinWeight.clone());
   g.setIndex(figure);
   for(const [part,{rows,first:begin,count}] of groups.entries()){
    const n=(count-2)/rows;
    for(let i=0;i<rows;i++){
     const start=begin+i*n,cx=(p.getX(start)+p.getX(start+n/2))/2;
     const cz=(p.getZ(start)+p.getZ(start+n/2))/2;
     for(let j=0;j<n;j++){
      const k=start+j,t=2*PI*j/n,a=Math.abs(Math.atan2(sin(t),cos(t)));
      const theta=part?a:a-.47*sin(a);
      const y=(p.getY(k)-hips.y)*1000/sy;
      let x=p.getX(k)-cx,z=p.getZ(k)-cz;
      if(!part){
       // Split the elliptical scan into two shaped, lined cups. Ease the
       // waist and give the bridge and lower binding a shallow recess.
       if(y>425&&y<546){
        x*=1.-.052*bell((y-482)/21)*smooth(1.,1.45,theta)*smooth(2.2,1.6,theta)
       }
       const q=theta*150,front=1-smooth(1.25,1.62,theta);
       x*=1+.086*bell((y-351)/61)+.038*bell((y-412)/45)-.032*bell((y-169)/83);
       z+=front*(.026*bell((q-95)/71)*bell((y-353)/61)
         -.024*bell(q/37)*bell((y-348)/46)-.008*bell((y-281)/28)
         -.013*bell((y-172)/80));
       z+=.014*bell((471-q)/19)*bell((y-2)/98);
       const belt=.0019*bell((y-design.waist)/5.5);
       x+=Math.sign(x)*sin(theta)*belt;z+=cos(theta)*belt;
       v.setXYZ(k,cx+x,p.getY(k),cz+z)
      }else if(part<=2){
       const hand=rig.positions[part===1?'rightHand':'leftHand'];
       const cuff=smooth(.062,.001,p.getY(k)-hand.y),top=smooth(438,502,y);
       v.setXYZ(k,cx+x*(1-.22*cuff),p.getY(k)-.014*top,cz+z*(1-.27*cuff))
      }else if(p.getY(k)<.085){
       // Round the squared scan shoe into the reinforced stocking toe.
       const toe=smooth(.023,.100,p.getZ(k));
       const sole=smooth(.025,0,p.getY(k));
       const lift=.018*toe*bell((p.getY(k)-.025)/.022);
       v.setXYZ(k,cx+x*(1+.13*toe-.13*sole),p.getY(k)+sole*toe*.006,p.getZ(k)+lift-.019*sole*toe)
      }
      cut.setXYZW(k,theta*(part?80:150),y,1000*(v.getX(k)-hips.x),part===0?0:part<=2?1:2)
     }
    }
    for(let j=0;j<2;j++)cut.copyAt(begin+count-2+j,cut,begin+j*(rows-1)*n)
   }
   g.computeVertexNormals();
   const tone=new T.Color().fromBufferAttribute(color,first).lerp(new T.Color(0xe8ae91),.43);
   bind('Fitted lace and hosiery',g,textile(design,tone));
   const joint=name=>rig.skeleton.bones.indexOf(rig.bones[name]);
   // Sample the actual, reshaped horizontal sections, including the
   // nonuniform azimuth of the high-resolution front of the torso.
   function sample(y,angle){
    const {rows,first,count}=groups[0],n=(count-2)/rows;
    let lo=0,hi=rows-1;
    while(hi-lo>1){
     const mid=(lo+hi)>>1;
     if(v.getY(first+n*mid)>y)lo=mid;else hi=mid
    }
    let a=angle;
    for(let j=0;j<11;j++)a=angle+.47*sin(a);
    const u=(a/(PI*2)+1)%1*n,l=Math.floor(u),r=(l+1)%n;
    const at=(row,k)=>new T.Vector3().fromBufferAttribute(v,first+n*row+k);
    const point=row=>at(row,l).lerp(at(row,r),u-l);
    const left=point(lo),right=point(hi);
    return left.lerp(right,clamp((left.y-y)/(left.y-right.y)))
   }
   for(const sign of [-1,1]){
    const side=sign<0?'right':'left',leg=rig.positions[side+'UpperLeg'];
    const panel=grid(108,32,(u,d)=>{
     const sweep=sin(PI*u),theta=.48+u*(PI-.96);
     const start=.081*sweep-.036-.014*u;
     const h=start-.001*design.drop*d*(.85+.14*sweep+.044*sin(20*PI*u+.4));
     const y=hips.y+h*sy;
     const phi=PI*u-.25*cos(PI*u);
     const axis=sample(Math.max(y,hips.y-.066),sign*theta);
     const fold=sin(17*PI*u+.95*d+.63*sin(7*PI*u));
     const flare=.001*design.flare*d**1.42*(.89+.31*fold+.08*cos(40*PI*u));
     const dx=Math.abs(axis.x-hips.x),dz=axis.z;
     // Maintain support over the outside of each thigh as the pelvis tapers.
     const w=smooth(.008,-.100,h);
     const rx=Math.max(dx,Math.abs(leg.x-hips.x)+.102*sin(phi));
     const rz=leg.z+.122*cos(phi);
     axis.x=hips.x+sign*(mix(dx,rx,w)+sin(theta)*(.004+flare));
     axis.z=mix(dz,cos(phi)>0?Math.max(dz,rz):Math.min(dz,rz),w)+cos(theta)*(.004+flare);
     return {pos:[axis.x,y,axis.z],a:joint('hips'),b:joint(side+'UpperLeg'),t:smooth(.045,.192,-h)}
    });
    // Skin the flounce in pelvis space. In the seated pose roll the
    // front over the lap and the back underneath, instead of collapsing
    // the fabric through the hip with a linear joint blend.
    const {position:out,skinWeight:wt,uv}=panel.attributes,rest=out.clone();
    const influence=wt.clone(),bone=rig.bones[side+'UpperLeg'];
    for(let i=0;i<out.count;i++)wt.setXYZW(i,1,0,0,0);
    const p0=new T.Vector3(),theta=new T.Quaternion();
    const anchors=new Map();
    next.push(()=>{
     const seated=bone.rotation.x<-.9;
     for(let i=0;i<out.count;i++){
      p0.fromBufferAttribute(rest,i);
      const u=uv.getX(i),d=uv.getY(i);
      if(seated){
       const front=cos(PI*u),sweep=sin(PI*u),up=smooth(.42,.93,front);
       const ruffle=.007*sin(20*PI*u+.7*d);
       if(!anchors.has(u))anchors.set(u,sample(hips.y+sy*(.057*sweep-.03+.086*up),sign*(.48+u*(PI-.96))));
       const base=anchors.get(u);
       const sideGap=Math.abs(base.x-hips.x)+.004;
       const hemY=hips.y+sy*(-.060+.124*front+ruffle);
       p0.y=mix(base.y,hemY,d)+.007*up*sin(PI*d)-.075*Math.max(0,-front)*sin(PI*d);
       p0.z=mix(base.z+.004*front,leg.z+(.168+.018*front+ruffle)*sy,d);
       p0.z-=.123*Math.max(0,-front)*sin(PI*d);
       const radius=.135+ruffle+.0004*design.flare;
       const edge=Math.abs(leg.x-hips.x)+radius*sweep;
       p0.x=hips.x+sign*(mix(sideGap,edge,d)+.038*sweep*sin(PI*d));
      }else{
       theta.identity().slerp(bone.quaternion,influence.getY(i));
       p0.sub(leg).applyQuaternion(theta).add(leg)
      }
      out.setXYZ(i,p0.x,p0.y,p0.z)
     }
     out.needsUpdate=true;panel.computeVertexNormals()
    });
    const skirt=bind(side+' pleated mesh',panel,flounce(design.color));
    skirt.renderOrder=2;
    for(const y0 of [design.waist,379]){
     const size=y0===379?.54:1;
     for(const tail of [false,true]){
      const bow=grid(37,8,(u,d)=>{
       const x=tail?(.005+.021*u+.004*sin(7*u)):.004+.032*sin(PI*u);
       const dy=tail?-.075*u+.005*d:.015*sin(2*PI*u)+.006*sin(PI*u);
       const y=hips.y+sy*(y0*.001+size*(dy+(tail?0:(d-.5)*.011)));
       const q=sample(y,sign*size*(x+(tail?(d-.5)*.008:0))/.122);
       q.z+=.004+size*(tail?.004+.004*sin(PI*u):.013*sin(PI*u)+.008*(1-u))+.001*sin(PI*d);
       const near=y0===379;
       return {pos:q.toArray(),a:joint(near?'chest':'spine'),b:joint(near?'upperChest':'chest'),
        t:near?smooth(.282,.401,(y-hips.y)/sy):smooth(.122,.284,(y-hips.y)/sy)}
      });
      bind(tail?'Satin tail':'Satin loop',bow,new T.MeshStandardMaterial({color:design.color,side:T.DoubleSide,roughness:.31}))
     }
    }
   }
  }catch(error){
   for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose()}
   throw error
  }
  // Clearance is angular. The wrist travels about half a metre from
  // its pivot, and the peaks extend beyond the mean flare radius.
  clear();armClearance=.121+.0031*Math.max(0,design.flare-46);
  updates=next;active=group;rig.stage.add(group);base.setIndex(headIndex);
  return design
 }
 return {wear,clear,get clearance(){return active?armClearance:0},pose(){for(const update of updates)update()}}
}

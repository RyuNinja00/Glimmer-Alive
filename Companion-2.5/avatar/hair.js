// Adapts hair-shading.js from @three-ws/agent-3d, Copyright 2026 three.ws.
// Apache-2.0, see ../ThreeWS-LICENSE.txt. Changes for Selene are described
// in ../NOTICE.md and below. Upstream revision eb26adc99c9f439c9606836071187db5147fec0f.
// Original Selene hair cards. Guide points and widths are in millimetres
// in her head's bind pose. Leave imported VRMs and their materials untouched.
import * as T from './three.js';
const V=T.Vector3;
const {sin,cos,PI,abs,pow}=Math,{clamp,lerp,smoothstep}=T.MathUtils;

// Four deterministic tufts ranging from full locks to stray hairs. Lay
// individual strands into one mipmapped opacity and luminance texture.
function atlas(){
 const w=160,h=640,p=new Uint8Array(w*4*h*4);
 let seed=4297;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
 for(let k=0;k<4;k++){
  for(let i=0;i<[310,194,76,20][k];i++){
   const u=random()*2-1,root=u*.36+.5,start=random()*.07,end=.71+.29*random()-.16*u*u;
   const phase=random()*PI*2,drift=(random()-.5)*.145;
   const shade=clamp(.74+random()*.42+.10*sin(35*u)+.06*cos(49*u),.50,1.26);
   const thick=.5+random()*.55;
   for(let y=Math.ceil(start*h);y<h*end;y++){
    const t=y/h,flow=sin(phase+t*11)*.015+sin(phase*1.3+t*20)*.007;
    const x=(root+(flow+drift*t)*(.18+sin(t*PI)))*w;
    const alpha=smoothstep(t,start,start+.07)*(1-smoothstep(t,end-.13,end));
    const shine=.88+.25*pow(Math.max(0,cos(t*20+u*.88+phase*.16)),7)+.08*sin(t*5+phase);
    for(let j=Math.floor(x)-1;j<=Math.floor(x)+1;j++){
     if(j<0||j>=w)continue;
     const a=alpha*clamp(thick+.35-abs(x-j),0,1);
     if(a<=0)continue;
     const b=((y*4+k)*w+j)*4;
     const c=Math.min(255,Math.round(190*shade*shine));
     p[b]=p[b+1]=p[b+2]=Math.round(lerp(p[b]||c,c,a));
     p[b+3]=Math.round(lerp(p[b+3],255,a))
    }
   }
  }
 }
 const map=new T.DataTexture(p,w*4,h);
 map.colorSpace=T.SRGBColorSpace;map.magFilter=T.LinearFilter;
 map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.anisotropy=4;
 map.needsUpdate=true;return map
}

// Modified three.ws Kajiya-Kay lighting. Selene has ribbon UVs and a
// procedural atlas, so the strand tangent and shift need no extra textures.
const strandLighting=`
 float hairKK(float th,float nh,float shift,float invLen,float exponent){
  float d=(th+shift*nh)*invLen;
  return smoothstep(-1.,0.,d)*pow(max(1.-d*d,1e-6),exponent);
 }
 vec3 hairDirect(vec3 L,vec3 color,vec3 N,vec3 T,vec3 V,vec4 lobe,vec3 tint,float mask){
  vec3 H=normalize(L+V);
  float lit=smoothstep(-.25,.4,dot(N,L));
  float th=dot(T,H),nh=dot(N,H);
  float primary=hairKK(th,nh,lobe.x,lobe.z,70.);
  float secondary=hairKK(th,nh,lobe.y,lobe.w,18.);
  return color*(lit*mask)*(.025*primary+.031*secondary*tint);
 }
`;
function locks(map){
 const points=[],indices=[],uv=[],colors=[],front=[];
 // Guide knots specify position and full ribbon width. Bent cross sections
 // carry a narrow highlight along the comb direction.
 function card(guide,tile,light,back=false,samples=4){
  const path=new T.CatmullRomCurve3(guide.map(([x,y,z])=>new V(x,y,z)),false,'catmullrom',.46);
  const rows=(guide.length-1)*samples,cols=tile>=2?2:5;
  for(let i=0;i<=rows;i++){
   const t=i/rows,f=t*(guide.length-1),k=Math.min(guide.length-2,Math.floor(f));
   const half=.5*lerp(guide[k][3],guide[k+1][3],f-k),p=path.getPoint(t),axis=path.getTangent(t);
   const top=smoothstep(p.y,-95,45);
   const normal=new V(p.x*(.008*top+.003*(1-top)),Math.max(0,p.y)*.007,(back?-1:1)*(1-top)+p.z*.01*top);
   const side=new V().crossVectors(normal,axis).normalize();normal.crossVectors(axis,side).normalize();
   for(let j=0;j<=cols;j++){
    const a=2*j/cols-1,n=points.length/3;
    const q=p.clone().addScaledVector(side,a*half).addScaledVector(normal,(1-a*a)*half*.23);
    // Round the crown around the skull and bury the roots in the cap.
    if(q.y>42){
     const r=Math.hypot(q.x/103,(q.y-33)/127,(q.z-3)/109);
     const gain=lerp(1,(.967+.049*smoothstep(t,0,.128))/r,smoothstep(q.y,42,102));
     q.set(q.x*gain,33+(q.y-33)*gain,3+(q.z-3)*gain)
    }
    // Lift wisps on the sweep slightly above the main part.
    if(q.y>100&&q.z>42&&Math.abs(q.x)<53&&tile>=1){
     const gap=(1-smoothstep(Math.abs(q.x),12,53))*smoothstep(q.y,100,131)*smoothstep(q.z,42,71);
     q.z+=gap*6.2;q.y+=gap*5.5
    }
    points.push(q.x*.001,q.y*.001,q.z*.001);
    front.push(guide[guide.length-1][2]>0);
    uv.push((tile+j/cols)/4,t);
    const brightness=light*(1-.26*a*a)*(.71+.29*smoothstep(t,0,.28));
    colors.push(brightness,brightness,brightness);
    if(i&&j)indices.push(n-cols-2,n,n-cols-1,n-cols-2,n-1,n)
   }
  }
 }
 // Blend the central part into the mass of hair over the scalp.
 for(const s of [-1,1]){
  card([[-s*5,121,43,18],[s*6,149,42,64],[s*21,159,15,68],[s*35,145,-28,81],
   [s*43,111,-72,79],[s*49,53,-90,68],[s*57,-31,-101,62]],1,.82,true);

  const mirrored=pts=>pts.map(([x,y,z,w])=>[s*x,y,z,w]);
  // Outer fall, crown and nape. Stagger the curves and ends across the back.
  for(let j=0;j<4;j++){
   const x=16+j*30,z=8*j;
   card(mirrored([[2,135,5,17],[x*.53,127,-65,54],[x*.83,60,-100+.004*x*x,58],
    [x,0,-108+.003*x*x,54],[x+8,-99,-118+.09*x,62],
    [x+17,-202,-144+.09*x,65],[x+10,-288,-139+.12*x,63],
    [x-4,-360,-142+.12*x,53],[x+9,-430,-134+.12*x,46],[x,-555+z*3,-122,10]]),j%2,.9+.18*j,true)
  }
  card(mirrored([[6,128,17,20],[61,115,28,61],[89,72,4,61],[100,12,-3,67],
   [107,-54,-7,74],[103,-85,-24,75],[108,-132,-66,72],[134,-208,-104,51],
   [118,-266,-107,48],[124,-340,-106,34],[100,-395,-110,7]]),0,.96,true);
  // Carry the side layers across the gap between the temple and nape.
  for(let j=0;j<3;j++){
   const z=j*20;
   card(mirrored([[36,116,-47,29],[78,76,-47-z*.56,56],[95,20,-36-z,62],
    [100,-38,-32-z,59],[97,-82,-42-z,53],[111,-137,-68-z,65],
    [128,-182,-94-z*.53,52],[128,-241,-106-z*.64,48],
    [112,-303,-107-z*.67,37],[108,-383+j*13,-89-z*.69,9]]),j===1?0:1,.81+j*.14,true,3)
  }
  // Side part and temple layers. One side is heavier and falls farther forward.
  const lock=(pts,tile,light)=>card(mirrored(pts.map(([x,y,z,w])=>{
   const sweep=smoothstep(-y,12,145),end=smoothstep(-y,120,255);
   return s<0?[x-6*sweep+11*sin(y*.039)*end,y,z-3*sweep,w*(1+.15*sweep)]:
    [x-10*sweep+9*end+8*sin(.033*y)*sweep,y*.95+7*end,z-end*8-7*sweep,w*(1-.36*sweep)]
  })),tile,light);
  const root=-s*14;
  card(mirrored([[2,139,23,20],[42,140,-8,48],[85,113,-23,73],[99,65,-28,74],
   [101,10,-37,76],[108,-53,-47,75],[113,-105,-72,68],[125,-171,-98,64],
   [137,-229,-117,57],[126,-279,-120,31],[105,-347,-93,13]]),1,.83,true);
  lock([[root,135,35,31],[25,149,15,65],[67,116,10,75],[98,69,0,72],
   [104,8,-2,71],[101,-42,-4,70],[98,-78,-6,62],[111,-109,-27,47],
   [120,-134,-69,26],[111,-180,-95,7]],0,.91);
  lock([[root,122,62,20],[36,136,56,53],[82,86,48,52],[98,26,32,58],
   [97,-39,26,60],[96,-78,27,46],[96,-123,29,48],[96,-166,62,47],
   [117,-213,96,53],[121,-265,128,27],[107,-303,132,7]],0,.72);
  lock([[root,114,35,20],[24,141,57,42],[67,109,52,53],[91,53,41,61],
   [97,10,28,61],[94,-55,17,55],[103,-91,-10,44],[99,-128,-56,15]],0,1.2);
  lock([[root,106,65,20],[24,136,76,35],[62,107,73,43],[81,57,65,46],
   [85,19,56,43],[94,-29,52,51],[99,-77,43,51],[93,-120,50,44],[103,-166,72,42],
   [121,-216,93,40],[120,-267,122,39],[112,-304,134,24],[128,-340,96,7]],0,.74);
  if(s<0)lock([[root,99,81,19],[21,119,93,36],[60,93,87,38],[81,48,70,50],
   [83,11,60,49],[87,-27,58,45],[93,-77,61,45],[86,-118,65,54],[97,-169,76,59],
   [111,-213,105,64],[108,-248,130,65],[88,-284,149,52],[80,-319,148,33],
   [103,-366,125,22],[111,-391,104,3]],0,1.02);
  lock([[root,99,81,16],[10,114,96,26],[47,95,95,34],[74,63,87,40],[83,21,72,35],
   [96,-26,67,40],[87,-68,72,38],[83,-110,72,45],[99,-167,86,46],[106,-214,116,40],
   [92,-255,145,31],[82,-281,157,25],[88,-329,143,6]],1,1.65);
  if(s>0)lock([[root,105,85,14],[13,105,100,31],[38,90,103,28],[62,70,94,24],[80,46,79,16],[87,14,66,14],[78,-34,79,8]],2,1.3);
  lock([[root,102,87,9],[13,107,97,21],[47,88,95,26],[67,60,89,24],[78,31,79,17],
   [76,-8,77,18],[69,-42,85,24],[73,-73,85,26],[88,-102,74,18],[90,-151,83,14],[78,-202,108,6]],1,1.34);
  lock([[root,102,86,7],[25,95,103,19],[58,70,101,16],[67,38,97,10],
   [65,3,96,9],[72,-34,86,7],[88,-67,72,6]],3,1.53);
  if(s<0)lock([[root,112,65,23],[34,139,65,29],[72,106,55,37],[96,52,44,41],
   [107,-11,42,42],[101,-69,41,43],[93,-124,55,39],[112,-176,83,42],
   [132,-210,96,34],[128,-244,113,31],[110,-293,139,18],[116,-340,127,6]],1,1.21);
  lock([[root,110,57,22],[25,149,62,21],[78,111,46,27],[102,49,41,14],[113,-3,38,17],
   [109,-53,40,17],[114,-93,41,13],[108,-146,72,7]],3,1.33);
  lock([[50,107,71,12],[80,78,69,23],[95,35,62,21],[109,-14,59,20],
   [104,-62,61,20],[101,-112,65,20],[111,-161,87,17],[130,-208,106,13],
   [125,-256,119,10],[125,-309,137,5]],2,1.08);
  // Loose fibres where the outer layers lift away from the temples.
  lock([[75,80,48,14],[94,47,60,16],[105,7,69,13],[102,-42,73,15],
   [93,-83,72,14],[91,-109,76,8],[104,-143,86,3]],3,1.55);
  lock([[81,24,59,19],[76,-25,83,13],[68,-74,92,15],[82,-115,86,19],
   [94,-151,89,15],[84,-200,106,14],[69,-229,128,10],[78,-274,146,5]],3,1.2);
 }
 // Cross the blunt central split with fine, uneven layers.
 for(let i=0;i<4;i++){
  const y=5*i;
  card([[-37,111+y,48-y,11],[-19,138+y,57-y*.72,38],[5,144+y,67-y,43],
   [33,132+y,78-y,31],[59,99+y,92-y,25],[80,58+y,82-y,18],[87,21+y,72-y,8]],
   i%2?2:1,.97+i*.13, false,3);
 }
 // Short overlapping sweeps from the part to the opposite temple.
 for(let i=0;i<2;i++){
  const rise=8*i;
  card([[16,117+rise,72,20],[2,135+rise,79,41],[-23,136+rise,80,42],
   [-56,118+rise,81,46],[-75,76,71,26],[-88,28,53,8]],i,1.03+.13*i,false,2);
 }
 card([[-22,101,78,10],[-6,114,97,17],[18,106,106,21],[45,86,105,26],
   [66,51,99,15],[76,11,91,16],[65,-39,97,9],[73,-64,89,3]],2,1.34);
 // A slightly off-centre sweep softens the meeting point of the roots.
 card([[-33,124,62,20],[-14,143,64,53],[14,140,73,51],[47,112,83,44],
  [70,76,80,49],[88,30,71,38],[92,-22,69,25],[87,-69,69,11]],0,1.0);
 card([[-18,95,79,9],[-1,101,97,26],[33,90,102,34],[61,68,94,25],
  [79,29,86,15],[82,1,74,7]],1,1.31);
 card([[-16,99,83,8],[7,94,102,16],[33,79,108,21],[60,54,102,17],
  [75,21,94,10],[68,-25,88,7]],3,1.38);
 const g=new T.BufferGeometry();
 for(const [k,array,n] of [['position',points,3],['uv',uv,2],['color',colors,3]])
  g.setAttribute(k,new T.Float32BufferAttribute(array,n));
 g.setIndex(indices);g.computeVertexNormals();
 const mat=new T.MeshStandardMaterial({map,vertexColors:true,color:0x794638,
  side:T.DoubleSide,transparent:true,depthWrite:false,alphaTest:.02,roughness:.62});
 mat.forceSinglePass=true;
 // Fade the underside of the roots, where overlapping back faces can
 // otherwise darken the crown. Keep the hanging locks two-sided.
 mat.onBeforeCompile=shader=>{
  shader.vertexShader='varying float rootFade;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   rootFade=1.0-smoothstep(.015,.105,position.y);`);
  shader.fragmentShader=strandLighting+'varying float rootFade;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   if (!gl_FrontFacing) diffuseColor.a *= rootFade;
   `).replace('#include <opaque_fragment>',`
   // Derive the along-strand direction after the spring deformation.
   #if NUM_DIR_LIGHTS > 0
    vec2 du=dFdx(vMapUv),dv=dFdy(vMapUv);
    vec3 axis=(dFdx(vViewPosition)*dv.x-dFdy(vViewPosition)*du.x)*sign(du.x*dv.y-du.y*dv.x);
    vec3 N=geometryNormal;
    axis-=N*dot(axis,N);
    vec3 T=axis*inversesqrt(max(dot(axis,axis),1e-24));
    float resolution=1.-smoothstep(.5,2.,640.*max(abs(du.x),abs(dv.x)));
    float value=clamp(sampledDiffuseColor.r,0.,1.);
    float jitter=(value-.49)*.26*resolution;
    vec2 shifts=vec2(-.09+jitter,.22+1.5*jitter);
    vec4 bends=vec4(shifts,inversesqrt(1.+shifts*shifts));
    float mask=mix(.51,.16+.84*value,resolution)*smoothstep(1e-22,1e-16,dot(axis,axis));
    vec3 tint=diffuseColor.rgb/max(.115,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)));
    vec3 sheen=vec3(0.);
    for(int k=0;k<NUM_DIR_LIGHTS;k++){
     sheen+=hairDirect(directionalLights[k].direction,directionalLights[k].color,
                      N,T,geometryViewDir,bends,tint,mask);
    }
    outgoingLight=totalDiffuse+.43*totalSpecular+sheen;
   #endif
   #include <opaque_fragment>`)
 };
 const o=new T.Mesh(g,mat);o.name='SeleneLocks';o.frustumCulled=false;o.renderOrder=3;
 return {piece:o,front}
}
// An optional tint replaces the brown baked into the three supplied atlases.
// Preserve their strand contrast and opacity. The normal and material paths
// stay in Three's standard shader.
function tintBase(material){
 const prior=material.onBeforeCompile;
 material.onBeforeCompile=function(shader,renderer){
  prior.call(this,shader,renderer);
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   if (distance(diffuse,vec3(1.0)) > 0.0001) {
    float value=diffuseColor.r/max(diffuse.r,0.0001);
    diffuseColor.rgb=diffuse*min(1.15,2.65*value);
   } else {
    diffuseColor.rgb*=vec3(.86,.77,.69);
   }`)
 }
 material.customProgramCacheKey=()=>'selene-fibre-tint-1';
 material.needsUpdate=true
}

// Damped, bounded angular response for the five hair chains in Selene's VRM.
// These are local rotations, so stage scale, camera orbit and pose teleports
// never inject velocity. This is deliberately a small hair solver for this rig.
function spring(bones,joints){
 const q=bones.map(b=>b.quaternion.clone()),angles=new V(),rate=new V(),turn=new V(),rot=new T.Euler();
 const long=bones.length>3,stiff=clamp(joints[0].stiffness??1,.2,2),drag=clamp(joints[0].dragForce??.5,0,1);
 const freq=(long?11:18)*Math.sqrt(stiff),damping=(.76+drag)*freq;
 const weights=long?[.55,.32,.13]:[.72,.28];
 return {
  reset(){bones.forEach((b,i)=>b.quaternion.copy(q[i]))},
  update(goal,dt,snap){
   if(snap){angles.copy(goal);rate.set(0,0,0)}
   const steps=Math.max(1,Math.ceil(dt*100)),h=dt/steps;
   for(let i=0;i<steps;i++){
    turn.subVectors(goal,angles);
    rate.addScaledVector(turn,h*freq*freq).multiplyScalar(Math.exp(-h*damping));
    angles.addScaledVector(rate,h)
   }
   turn.subVectors(angles,goal).clampLength(0,.1).multiplyScalar(long ? .79 : .34);
   turn.addScaledVector(goal,long?-.74:-.24);
   for(let i=0;i<weights.length;i++){
    const strength=weights[i];
    rot.set(turn.x*strength,turn.y*strength,turn.z*strength);
    bones[i].quaternion.setFromEuler(rot).premultiply(q[i])
   }
   return turn
  }
 }
}

// Deform alongside the matching hairstyle and allow space for shoulders,
// the dress, and the upper chest. Local coordinates are relative to the head.
function fit(m,source,fitted,front){
 const r=m.rig,head=r.joint[r.byBone.get(m.bones.head)],p=new V(),d=new V(),body=new V();
 const world=head.inverse.clone().invert();
 const neck=r.joint[r.byBone.get(m.bones.neck)],hip=r.joint[r.byBone.get(m.bones.hips)];
 const height=neck.p.y-hip.p.y,scale=1+(neck.delta.y-hip.delta.y)/height;
 for(let i=0;i<source.length;i+=3){
  p.fromArray(source,i).applyMatrix4(world);
  if(r.warp){
   r.warp(p,d,'hair');p.add(d).sub(head.delta);
   p.applyMatrix4(head.inverse);
   // Fit the roots to the forehead even with a slim hair volume.
   const edge=smoothstep(source[i+1],.022,.097)*smoothstep(source[i+2],.025,.070);
   p.z=lerp(p.z,Math.max(p.z,source[i+2]*.975),edge);
   if(front[i/3]&&p.y<-.065){
    // Account for edits to the torso as well as the hair length. Sample
    // the curved envelope of the dress in the original rig's coordinates.
    body.copy(p).applyMatrix4(world);
    body.y=hip.p.y+(body.y+head.delta.y-hip.p.y-hip.delta.y)/scale;
    const fall=(head.p.y-body.y)/r.unit;
    const contact=smoothstep(fall,.09,.161);
    const depth=.028+.113*clamp((fall-.119)*6.1,0,1);
    body.z=head.p.z+depth*r.unit;
    r.warp(body,d,'surface');
    p.z=Math.max(p.z,(depth+(d.z-head.delta.z)/r.unit)*contact)
   }
  }else p.applyMatrix4(head.inverse);
  p.toArray(fitted,i)
 }
}

// Outside projection adapted from pixiv/three-vrm's capsule collider (MIT,
// see Motion-LICENSES). Work in head space and reuse all vectors each frame.
export function projectLock(point,base,axis,radius,delta,front){
 const length=axis.lengthSq();
 delta.subVectors(point,base);
 if(length)delta.addScaledVector(axis,-clamp(delta.dot(axis)/length,0,1));
 const d2=delta.lengthSq();
 if(d2>=radius*radius)return;
 if(d2>1e-12)point.addScaledVector(delta,radius/Math.sqrt(d2)-1);
 else{
  // No radial direction on the axis itself. Pick the side of this lock.
  delta.set(0,0,front?1:-1);
  if(length)delta.projectOnPlane(axis);
  if(delta.lengthSq()<1e-8)delta.set(1,0,0);
  point.addScaledVector(delta.normalize(),radius)
 }
}

function shoulderContacts(bones){
 const inv=new T.Matrix4(),start=new V(),delta=new V();
 const arms=[bones.leftUpperArm,bones.rightUpperArm],axes=[new V(),new V()];
 function local(bone,out){
  bone.updateWorldMatrix(true,false);
  return out.setFromMatrixPosition(bone.matrixWorld).applyMatrix4(inv)
 }
 let radius;
 return {
  update(outer){
   bones.head.updateWorldMatrix(true,false);
   inv.copy(bones.head.matrixWorld).invert();
   local(bones.neck,start);
   start.y-=.067;start.z+=.018;
   for(let i=0;i<2;i++)local(arms[i],axes[i]).sub(start);
   radius=outer?.060:.052
  },
  solve(p,front){
   for(let i=0;i<2;i++)projectLock(p,start,axes[i],radius,delta,front)
  }
 }
}

export function prepareHair(m,json){
 if(!m.wardrobe||m.updateHair)return;
 const waves=m.parts.find(o=>o.name==='hair_waves');
 if(!waves?.skeleton||!m.bones.neck)return;
 const byName=new Map(waves.skeleton.bones.map(b=>[b.name,b])),chains=[];
 for(const s of json.extensions?.VRMC_springBone?.springs||[]){
  const bones=s.joints.map(j=>byName.get(json.nodes[j.node]?.name));
  if(bones.length>=3&&bones.every(b=>b&&/^hair_/.test(b.name)))chains.push(spring(bones,s.joints))
 }
 for(const part of m.parts)if(/^hair_/.test(part.name))tintBase(part.material);
 const shoulders=shoulderContacts(m.bones);
 const {piece,front}=locks(atlas()),g=piece.geometry,p=g.attributes.position;
 const source=p.array.slice(),fitted=source.slice(),influence=new Float32Array(p.count);
 for(let i=0;i<p.count;i++)influence[i]=smoothstep(-p.getY(i),.036,.215);
 const euler=new T.Euler(),pose=new V(),turn=new V(),rot=new T.Quaternion(),a=new V(),b=new V();
 piece.visible=waves.visible;
 p.setUsage(T.DynamicDrawUsage);m.bones.head.add(piece);
 let lastKey=null,active=false;
 m.updateHair=(dt,held)=>{
  piece.visible=waves.visible;
  if(!piece.visible){
   if(active)for(const c of chains)c.reset();
   active=false;return
  }
  const refit=lastKey!==m.rig.key;
  if(refit){fit(m,source,fitted,front);lastKey=m.rig.key}
  const tint=waves.material.color;
  if(tint.r===1&&tint.g===1&&tint.b===1)piece.material.color.setHex(0x794638);
  else piece.material.color.copy(tint).multiplyScalar(.49);
  euler.setFromQuaternion(m.bones.head.quaternion);
  pose.set(euler.x,euler.y,euler.z);
  const snap=held||!active||refit||!(dt>0)||dt>.15;
  const step=snap?0:dt;
  turn.set(0,0,0);
  for(const c of chains)turn.add(c.update(pose,step,snap));
  active=true;
  turn.multiplyScalar(1/Math.max(1,chains.length));
  rot.setFromEuler(euler.set(turn.x-.32*pose.x,turn.y-.27*pose.y,turn.z-.25*pose.z));
  shoulders.update(['sweater','jacket'].includes(m.shell?.key));
  for(let i=0;i<p.count;i++){
   if(!refit&&!influence[i])continue;
   a.fromArray(fitted,3*i);
   if(influence[i])a.lerp(b.copy(a).applyQuaternion(rot),influence[i]);
   if(influence[i])shoulders.solve(a,front[i]);
   p.setXYZ(i,a.x,a.y,a.z)
  }
  p.needsUpdate=true
 };
 m.releaseHair=()=>{
  for(const c of chains)c.reset();
  piece.removeFromParent();g.dispose();piece.material.map.dispose();piece.material.dispose();
  delete m.updateHair;delete m.releaseHair
 }
}
export function updateHair(m,dt,held){m?.updateHair?.(dt,held)}

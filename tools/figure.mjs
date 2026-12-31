// Selene's bind pose is in metres with identity joint bases. Reshape the
// complete fitted set before face refinement. Never derive body geometry from
// a garment or an imported character. Fits can be repeated from the source.
const ramp=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
const bell=(x,r)=>Math.exp(-((x/r)**2));
const dresses=/^cloth_(wrap_dress|day_dress|slip_dress|skirt_set|lingerie)_/;

function silhouette(x,y,z,skirt){
 const X=Math.abs(x),side=Math.sign(x);
 if(y>1.346){
  // Taper the edge of the jaw below the cheekbones. Exclude the lips,
  // ears, teeth, eyes and neck so the expression anchors stay in place.
  const jaw=ramp(1.357,1.397,y)*(1-ramp(1.414,1.461,y))*ramp(.008,.071,z);
  const chin=bell(y-1.390,.019)*(1-ramp(.014,.047,X))*ramp(.071,.098,z);
  return [x*(1-.084*jaw*ramp(.023,.045,X)),y+.003*chin,z]
 }
 // A continuous shoulder slope, maintaining the direction of each stretched
 // arm. Blend the shoulder treatment out before the elbow and the wrist.
 const shoulder=ramp(1.125,1.25,y)*(1-ramp(1.29,1.346,y));
 const arm=ramp(.126,.205,X)*ramp(1.09,1.20,y);
 const collar=shoulder*ramp(.037,.185,X);
 const inset=.021*(collar+(1-collar)*arm);
 const radius=1-.095*ramp(.121,.205,X)*(1-ramp(.40,.60,X))*ramp(1.115,1.195,y);
 const drop=.013*(collar+(1-collar)*arm);
 const upper=(1-arm)*(1-ramp(1.19,1.28,y));
 // Gradual rib, waist and pelvic transitions. Retain bust depth, cloth
 // clearance and the original middle of the lower back.
 const waist=bell(y-1.015,.096),rib=bell(y-1.139,.12),hip=bell(y-.816,.111);
 const shape=upper*(-.153*waist-.033*rib+.073*hip);
 const front=ramp(.05,.124,z),back=1-ramp(-.07,.04,z);
 const sagittal=upper*((z-.049)*(-.108*waist-.018*rib+.057*hip)
   +.009*front*bell(y-1.158,.068)-.010*back*bell(y-.813,.095));
 // Feet below the hips, knees following them. Keep the medial thigh gap
 // positive. Ease the skirt as a sheet instead of splitting it into two legs.
 const low=1-ramp(.085,.800,y),join=ramp(.43,.77,y);
 const close=(.076*low+.006*(1-ramp(.51,.83,y)))*ramp(0,.100,X);
 const pull=skirt?Math.min(X,.24)*.088*(1-ramp(.56,.79,y)):close;
 const step=skirt?0:side*.021*low*ramp(.012,.090,X);
 const leg=skirt?0:(1-join)*.041*ramp(.09,.28,y);
 const offset=side*(X-(.167-.071*ramp(.06,.8,y)));
 const px=x*(1+shape)-side*(inset+pull)-leg*offset*ramp(.02,.085,X);
 const py=1.264+(y-1.264)*radius-drop;
 const pz=.023+(z-.023)*radius+sagittal+step;
 return [px,py,pz]
}

export function fitFigure({json:j,views}){
 if(j.asset.extras.atelier.figure||j.skins.length!==1)throw Error('Expected the original Selene export');
 const skin=j.skins[0],parents=new Map(),positions=new Map();
 const read=(id,C=Float32Array)=>{
  const a=j.accessors[id],v=views[a.bufferView];
  if(a.sparse||a.byteOffset||j.bufferViews[a.bufferView].byteStride)throw Error('Expected packed rest data');
  return new C(v.buffer,v.byteOffset,v.byteLength/C.BYTES_PER_ELEMENT)
 };
 for(const [index,node] of j.nodes.entries())for(const child of node.children||[])parents.set(child,index);
 const inverse=read(skin.inverseBindMatrices);
 for(const [i,id] of skin.joints.entries()){
  const node=j.nodes[id],m=inverse.subarray(i*16,(i+1)*16);
  if(node.matrix||node.rotation||node.scale||m[0]!==1||m[5]!==1||m[10]!==1)throw Error('Unexpected joint basis');
  const base=[-m[12],-m[13],-m[14]];
  const point=/^hair_/.test(node.name)?base:silhouette(...base,false);
  positions.set(id,point);
  m.set(point.map(n=>-n),12)
 }
 for(const [id,p] of positions){
  const parent=positions.get(parents.get(id))||[0,0,0];
  j.nodes[id].translation=p.map((x,k)=>x-parent[k])
 }
 const changed=new Set();
 for(const mesh of j.meshes){
  if(!/^(body$|cloth_|toigo_ankle_boots)/.test(mesh.name))continue;
  const skirt=dresses.test(mesh.name);
  for(const part of mesh.primitives){
   const id=part.attributes.POSITION;
   if(changed.has(id))throw Error('Shared figure positions');
   changed.add(id);
   const a=j.accessors[id],p=read(id),n=read(part.attributes.NORMAL);
   a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];
   for(let i=0;i<p.length;i+=3){
    p.set(silhouette(p[i],p[i+1],p[i+2],skirt),i);
    if(mesh.name.startsWith('toigo_ankle_boots')){
     // The source shin can break through the side of the boot. Flare
     // only the cuff, around each staggered ankle, leaving the sole flat.
     const dir=Math.sign(p[i]),flaring=.19*ramp(.069,.129,p[i+1]);
     p[i]+=flaring*(p[i]-.089*dir);
     p[i+2]+=flaring*(p[i+2]-.024-.021*dir)
    }
    for(let k=0;k<3;k++){
     a.min[k]=Math.min(p[i+k],a.min[k]);a.max[k]=Math.max(p[i+k],a.max[k])
    }
   }
   if(mesh.name==='body')continue; // portrait-surface rebuilds welded normals
   const idx=read(part.indices,Uint32Array),acc=new Float32Array(n.length);
   for(let i=0;i<idx.length;i+=3){
    const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3;
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
    const X=p[c]-p[a],Y=p[c+1]-p[a+1],Z=p[c+2]-p[a+2];
    for(const u of [a,b,c]){acc[u]+=y*Z-z*Y;acc[u+1]+=z*X-x*Z;acc[u+2]+=x*Y-y*X}
   }
   for(let i=0;i<n.length;i+=3){
    const len=Math.hypot(acc[i],acc[i+1],acc[i+2]);
    if(len>1e-12)for(let k=0;k<3;k++)n[i+k]=acc[i+k]/len
   }
  }
 }
 j.asset.extras.atelier.figure=3
}

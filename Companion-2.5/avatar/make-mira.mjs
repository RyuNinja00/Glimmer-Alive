// Original miniature character. Y up, front +Z, dimensions in metres.
import * as T from './three.js'
import fs from 'node:fs'
const V=T.Vector3
const j={asset:{version:'2.0',generator:'Companion · Atelier'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],buffers:[],accessors:[],bufferViews:[],extensionsUsed:['VRMC_vrm']}
let binary=[],size=0
function add(a,type,n,mm=false){
 const raw=Buffer.from(a.buffer,a.byteOffset,a.byteLength),ix=j.bufferViews.push({buffer:0,byteOffset:size,byteLength:raw.length})-1
 const pad=(4-raw.length%4)%4;size+=raw.length+pad;binary.push(raw,Buffer.alloc(pad))
 const spec={bufferView:ix,componentType:a instanceof Float32Array?5126:5125,count:a.length/n,type}
 if(mm){spec.min=[];spec.max=[];for(let k=0;k<n;k++){let l=Infinity,h=-Infinity;for(let q=k;q<a.length;q+=n){l=Math.min(l,a[q]);h=Math.max(h,a[q])}spec.min.push(l);spec.max.push(h)}}
 return j.accessors.push(spec)-1
}
const rig={},bones={},loc={},preset={},custom={}
function node(name,parent,x,y,z,human=false){
 const a=loc[parent]||[0,0,0];loc[name]=[x,y,z]
 const id=rig[name]=j.nodes.push({name,translation:[x-a[0],y-a[1],z-a[2]]})-1
 if(parent)(j.nodes[rig[parent]].children??=[]).push(id);else j.scenes[0].nodes.push(id)
 if(human)bones[name]={node:id}
 return id
}
node('Root',null,0,0,0)
node('hips','Root',0,.886,0,true)
node('spine','hips',0,1.01,0,true)
node('chest','spine',0,1.20,0,true)
node('neck','chest',0,1.379,0,true)
node('head','neck',0,1.444,0,true)
const faceY=1.564
const colors={skin:'#efad89',warm:'#dc896b',blush:'#ed9979',hair:'#402431',sheen:'#603442',edge:'#291b29',gloss:'#86504a',iris:'#608475',dark:'#231827',white:'#fff6e8',lips:'#b54657',lipLight:'#e17677',mouth:'#63273c',gold:'#e8b363',pearl:'#ffe8d4',fabric:'#783e63',trim:'#542a50',pants:'#2e3149',shoes:'#583945',sole:'#281c2b',lining:'#ead7bd'}
const mats={}
for(const [name,c] of Object.entries(colors)){
 mats[name]=j.materials.push({name,doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[...new T.Color(c).toArray(),1],metallicFactor:name==='gold'?.5:0,roughnessFactor:name==='gold'?.28:.78}})-1
}
let no=0
function mesh(g,mat,bone='head',name='',morphs=null){
 const a=loc[bone];g.translate(-a[0],-a[1],-a[2])
 const p=g.attributes.position
 if(!g.attributes.normal)g.computeVertexNormals()
 let prim={material:mats[mat],attributes:{POSITION:add(p.array,'VEC3',3,true),NORMAL:add(g.attributes.normal.array,'VEC3',3)}}
 if(g.attributes.uv)prim.attributes.TEXCOORD_0=add(g.attributes.uv.array,'VEC2',2)
 if(g.index)prim.indices=add(Uint32Array.from(g.index.array),'SCALAR',1)
 const label=(name||mat)+'_'+(++no),id=node(label,bone,...a),m={name:label,primitives:[prim]}
 if(morphs){
  prim.targets=[];m.weights=[];m.extras={targetNames:Object.keys(morphs)}
  for(const [key,fn] of Object.entries(morphs)){
   const d=new Float32Array(p.count*3)
   for(let k=0;k<p.count;k++)d.set(fn(p.getX(k)+a[0],p.getY(k)+a[1],p.getZ(k)+a[2]),k*3)
   const target=prim.targets.push({POSITION:add(d,'VEC3',3,true)})-1
   m.weights.push(0);const group=['blink','happy','sad','aa','surprised','relaxed','angry'].includes(key)?preset:custom;
   (group[key]??={morphTargetBinds:[]}).morphTargetBinds.push({node:id,index:target,weight:1})
  }
 }
 j.nodes[id].mesh=j.meshes.push(m)-1
 return g
}
function oval(mat,x,y,z,w,h,d,b='head',name='',m=null,rot=0,segments=20){
 return mesh(new T.SphereGeometry(1,segments,Math.max(8,segments/2)).scale(w,h,d).rotateZ(rot).translate(x,y,z),mat,b,name,m)
}
function path(mat,points,r,b='head',name='',m=null){
 const curve=new T.CatmullRomCurve3(points.map(p=>new V(...p)))
 const count=Math.max(8,points.length*4),g=new T.TubeGeometry(curve,count,1,8,false),p=g.attributes.position
 for(let i=0;i<=count;i++){
  const t=i/count,o=curve.getPointAt(t),k=Array.isArray(r)?t*(r.length-1):0,
   rad=Array.isArray(r)?T.MathUtils.lerp(r[Math.floor(k)],r[Math.ceil(k)],k%1):r
  for(let q=0;q<9;q++){let u=i*9+q;const v=new V().fromBufferAttribute(p,u).sub(o).multiplyScalar(rad).add(o);p.setXYZ(u,v.x,v.y,v.z)}
 }
 g.computeVertexNormals();return mesh(g,mat,b,name,m)
}
function rings(rows,mat,bone,name='',m=null,N=48){
 const pos=[],uv=[],ids=[],steps=rows.length-1
 for(let k=0;k<=steps;k++){
  const [y,rx,rz,cz=0,cx=0,flute=0]=rows[k]
  for(let i=0;i<=N;i++){
   const u=i/N,a=2*Math.PI*(u-.5),f=1+flute*Math.cos(14*a)
   pos.push(cx+rx*Math.sin(a)*f,y,cz+rz*Math.cos(a)*f);uv.push(u,1-(y-rows[0][0])/(rows.at(-1)[0]-rows[0][0]))
   if(k*i){let l=k*(N+1)+i;ids.push(l-N-2,l-N-1,l,l-N-2,l,l-1)}
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ids);g.computeVertexNormals()
 return mesh(g,mat,bone,name,m)
}
// Upper body, waist and neck
rings([[1.29,.091,.063],[1.34,.084,.067],[1.386,.053,.05],[1.47,.051,.053],[1.5,.061,.067]],'skin','neck','neckline')
const torso=[[.845,.203,.143],[.861,.207,.145],[.916,.197,.144],[.95,.176,.124],[1,.149,.104],[1.066,.132,.095],[1.13,.144,.116,.009],[1.2,.176,.137,.025],[1.254,.184,.131,.023],[1.30,.188,.108,.013],[1.33,.199,.096],[1.35,.176,.086],[1.362,.123,.076],[1.369,.089,.066],[1.365,.073,.056]]
rings(torso,'fabric','chest','top')
rings([[1.356,.104,.074],[1.365,.094,.071],[1.374,.079,.061],[1.369,.073,.059]],'trim','chest','collar')
for(const s of [-1,1]){
 const side=s===1?'left':'right',upper=side+'UpperArm',fore=side+'LowerArm',hand=side+'Hand',leg=side+'UpperLeg',shin=side+'LowerLeg',foot=side+'Foot'
 node(side+'Shoulder','chest',s*.098,1.313,0,true)
 node(upper,side+'Shoulder',s*.19,1.313,0,true);node(fore,upper,s*.474,1.313,0,true);node(hand,fore,s*.705,1.313,0,true)
 node(leg,'hips',s*.089,.871,0,true);node(shin,leg,s*.088,.48,.009,true);node(foot,shin,s*.089,.108,0,true)
 oval('fabric',s*.207,1.313,0,.084,.073,.081,upper,'sleeve')
 path('fabric',[[s*.2,1.313,0],[s*.31,1.313,0],[s*.48,1.313,0]],[.074,.068,.058],upper,'sleeve')
 oval('fabric',s*.476,1.313,0,.059,.058,.057,fore,'sleeve')
 path('fabric',[[s*.467,1.313,0],[s*.56,1.313,0],[s*.70,1.313,0]],[.058,.061,.044],fore,'sleeve')
 path('trim',[[s*.67,1.313,0],[s*.707,1.313,0]],.048,fore,'cuff')
 oval('skin',s*.746,1.313,.004,.067,.028,.04,hand,'palm')
 for(let i=0;i<4;i++)oval('skin',s*(.798+[.001,.008,.004,-.007][i]),1.31,.032-i*.018,[.048,.049,.046,.042][i],.012,.0105,hand,'digit',null,0,12)
 oval('skin',s*.766,1.313,.047,.04,.018,.015,hand,'digit')
 oval('pants',s*.088,.48,.009,.064,.064,.065,leg,'trouser')
 oval('pants',s*.087,.861,0,.094,.086,.105,leg,'trouser')
 rings([[.465,.064,.065,.009,s*.088],[.55,.069,.074,0,s*.084],[.7,.086,.09,0,s*.086],[.817,.099,.108,0,s*.087],[.909,.087,.108,0,s*.084]],'pants',leg,'trouser')
 rings([[.10,.045,.05,0,s*.089],[.19,.049,.053,0,s*.09],[.34,.065,.073,-.009,s*.091],[.43,.062,.067,0,s*.09],[.492,.064,.066,.01,s*.088]],'pants',shin,'trouser')
 oval('shoes',s*.089,.074,.038,.061,.066,.127,foot,'boot')
 oval('sole',s*.089,.029,.038,.064,.019,.132,foot,'boot')
 rings([[.068,.061,.072,.0,s*.089],[.172,.056,.068,.0,s*.089],[.18,.053,.058,0,s*.089]],'shoes',foot,'boot')
}
// Face with tapered jaw and round brow
const jaw={jawWidth:(x,y)=>[x*.11*Math.max(0,Math.min(1,(1.57-y)/.08)),0,0]}
rings([[1.433,.012,.018,.061],[1.444,.041,.052,.044],[1.465,.067,.072,.03],[1.49,.085,.092,.017],[1.521,.101,.105,.009],[1.55,.108,.112,.001],[1.59,.107,.113],[1.635,.108,.108],[1.681,.085,.081],[1.705,.052,.055],[1.712,.002,.002]],'skin','head','face',jaw,64)
oval('skin',0,1.519,.11,.008,.014,.008,'head','nose')
oval('warm',0,1.509,.114,.004,.0018,.003)
for(const s of [-1,1]){
 const eye=(s>0?'left':'right')+'Eye'
 node(eye,'head',s*.046,1.553,.099,true)
 oval('skin',s*.102,1.519,-.004,.021,.033,.019)
 oval('warm',s*.109,1.519,.006,.011,.019,.013)
 const blink={blink:(x,y,z)=>[0,(1.549-y)*.98,-.025],surprised:(x,y)=>[0,.19*(y-1.55),0]}
 // Follow the curvature of the face
 function lens(m,w,h,d,z,dx=0,dy=0,base='head'){
  let g=new T.SphereGeometry(1,28,16).scale(w,h,d).rotateZ(.09*s).rotateY(.46*s).translate(s*.046+dx,1.553+dy,z-.49*s*dx)
  mesh(g,m,base,'eye',blink)
 }
 lens('white',.031,.0137,.006,.102)
 lens('iris',.015,.0138,.006,.108,0,.0006,eye)
 lens('dark',.0096,.011,.005,.111,0,.002,eye)
 lens('white',.004,.004,.0028,.117,-.005,.006,eye)
 lens('pearl',.0019,.0018,.002,.116,.004,-.008,eye)
 const lids=[[.016,1.55,.114],[.03,1.562,.112],[.046,1.566,.107],[.064,1.564,.097],[.075,1.56,.085],[.085,1.564,.075]].map(([x,y,z])=>[x*s,y,z])
 path('edge',lids,[.0009,.002,.0029,.0038,.003,.0003],'head','eyeliner',{blink:(x,y)=>[0,(1.548-y)*.94,0]})
 path('edge',[[s*.02,1.582,.113],[s*.045,1.59,.106],[s*.064,1.59,.094],[s*.08,1.583,.079]],[.001,.0045,.0038,.0006],'head','brow',{sad:(x)=>[0,.012*(.055-Math.abs(x))/.04,0],angry:x=>[0,.016*(Math.abs(x)-.055)/.04,0],surprised:()=>[0,.009,0]})
 for(let i=0;i<4;i++)oval('warm',s*(.043+.007*i),1.526+Math.cos(3*i)*.004,.105-.0045*i,.0016,.0015,.0018,'head','freckle',null,0,8)
}
const lips={happy:(x)=>[x*.2,.01*(Math.abs(x)/.029)**1.5,0],sad:x=>[0,-.009*(Math.abs(x)/.029)**1.5,0],aa:(x,y)=>[-.19*x,(y-1.484)*2.05,0],relaxed:x=>[0,.004*Math.abs(x)/.029,0]}
oval('mouth',0,1.484,.108,.025,.0032,.002,'head','smile',lips)
path('lips',[[-.029,1.491,.104],[-.009,1.488,.109],[0,1.487,.11],[.009,1.488,.109],[.029,1.491,.104]],[.0004,.0029,.002,.0029,.0004],'head','lip',lips)
path('lipLight',[[-.029,1.491,.104],[0,1.48,.11],[.029,1.491,.104]],[.0005,.004,.0005],'head','lip',lips)
// Crown, waved lengths and swept part
oval('hair',0,1.59,-.042,.127,.15,.144,'head','crown',null,0,48)
oval('hair',0,1.48,-.083,.126,.184,.092,'head','crown')
for(const s of [-1,1]){
 for(let i=0;i<7;i++){
  const a=i*.24+.08, x=Math.cos(a)*.128*s,z=-Math.sin(a)*.125-.012
  path(i%3===1?'sheen':'hair',[[s*.053,1.68,-.05],[x*.83,1.61,z],[x,1.503,z],[x*1.02,1.418,z-.02],[x*1.15,1.31,z-.034],[x*.95,1.208+.016*(i%3),z-.055]],[.03,.035,.033,.031,.024,.001],'head','length')
 }
 for(let i=0;i<4;i++){
  const q=i*.009
  const wave=[[-.033,1.697+q*.6,.067-q],[s*.047,1.677+q,.101-q],[s*(.098+q*.45),1.616,.077-q],[s*(.107+q*.8),1.536,.054-q],[s*(.102+q),1.46,.08-q],[s*(.136+q),1.398,.108-q],[s*(.123+q),1.325,.119-q],[s*(.158+q),1.23+q,.125-q]]
  if(s<0){wave[0][0]=-.012;wave[1][1]-=.02}
  path(i===1?'sheen':'hair',wave,[.018,.033,.022,.019,.021,.022,.017,.001],'head','wave')
  if(i===0)path('gloss',wave.map(([x,y,z])=>[x,y,z+.019]),[.0002,.0017,.0004,.0012,.0005,.002,.0003,.0001],'head','wave')
 }
}
path('hair',[[-.048,1.684,.096],[-.01,1.673,.119],[.042,1.635,.117],[.082,1.616,.094],[.116,1.58,.046]],[.014,.024,.018,.015,.001],'head','fringe')
path('sheen',[[-.041,1.683,.108],[-.005,1.682,.132],[.049,1.646,.119],[.084,1.616,.097]],[.001,.003,.003,.0002],'head','fringe')
for(const s of [-1,1])oval('gold',s*.114,1.493,.025,.009,.012,.011,'head','stud')
const c=[];for(let i=0;i<=16;i++){const a=i/16*4.7+.7;c.push([.077+.016*Math.cos(a),1.284+.017*Math.sin(a),.135])}
path('gold',c,[.0003,.004,.006,.004,.0003],'chest','moon')
j.extensions={VRMC_vrm:{specVersion:'1.0',meta:{name:'Mira · Companion original',authors:['Companion'],licenseUrl:'https://vrm.dev/licenses/1.0/',avatarPermission:'onlyAuthor',modification:'allowModification'},humanoid:{humanBones:bones},expressions:{preset,custom}}}
j.buffers.push({byteLength:size})
let json=Buffer.from(JSON.stringify(j));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)])
const chunk=(...args)=>{let b=Buffer.alloc(args.length*4);args.forEach((n,i)=>b.writeUInt32LE(n,i*4));return b}
fs.writeFileSync(new URL('./mira.vrm',import.meta.url),Buffer.concat([chunk(0x46546c67,2,28+json.length+size,json.length,0x4e4f534a),json,chunk(size,0x004e4942),...binary]))
console.log(no,size)


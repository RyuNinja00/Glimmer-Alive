// Build an original synthetic humanoid in memory. No model files, textures,
// shape names or geometry are copied from the application or a personal avatar.
import * as T from '../Companion-2.5/avatar/three.js';

// Keep the default rig blink-only. Imports can opt into independent smile and jaw targets.
export function fixture(legacy=false,wide=false,expressive=false){
 const j={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'Root',children:[]}],
  accessors:[],bufferViews:[],meshes:[],materials:[],extensions:{},skins:[]};
 const chunks=[],index={},humanBones={},positions=[],offsets=[],nodes=[],sc=wide?1.12:1;
 let size=0;
 function acc(values,type,ints=false,bounds=false){
  const numbers=ints?new Uint16Array(values):new Float32Array(values);
  const buf=new Uint8Array(numbers.buffer),padding=(4-buf.length%4)%4;
  const dim={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type];
  const attr={bufferView:j.bufferViews.length,componentType:ints?5123:5126,count:values.length/dim,type};
  if(bounds){
   const box=new T.Box3().setFromArray(values);
   attr.min=box.min.toArray();attr.max=box.max.toArray()
  }
  j.bufferViews.push({buffer:0,byteOffset:size,byteLength:buf.length});
  chunks.push(buf,new Uint8Array(padding));size+=buf.length+padding;
  j.accessors.push(attr);return j.accessors.length-1
 }
 function bone(name,parent,p){
  const translation=p.map((x,i)=>x-(parent?positions[index[parent]][i]:0));
  const node=j.nodes.length;
  j.nodes.push({name:'J_Bip_'+name,translation,children:[]});
  j.nodes[parent?humanBones[parent].node:0].children.push(node);
  index[name]=nodes.length;nodes.push(node);positions.push(p);humanBones[name]={node};
  offsets.push(...new T.Matrix4().makeTranslation(...p.map(v=>-v)).toArray())
 }
 bone('hips',null,[0,.88,0]);bone('spine','hips',[0,1.04,0]);
 bone('chest','spine',[0,1.20,0]);bone('neck','chest',[0,1.37,0]);bone('head','neck',[0,1.437,0]);
 for(const [s,d] of [['left',1],['right',-1]]){
  const start=sc*.191;
  bone(s+'Eye','head',[d*.043,1.547,.066]);
  bone(s+'Shoulder','chest',[d*.088,1.31,0]);
  bone(s+'UpperArm',s+'Shoulder',[d*start,1.31,0]);
  bone(s+'LowerArm',s+'UpperArm',[d*(start+.274),1.30,0]);
  bone(s+'Hand',s+'LowerArm',[d*(start+.515),1.29,0]);
  bone(s+'UpperLeg','hips',[d*.088,.872,0]);bone(s+'LowerLeg',s+'UpperLeg',[d*.092,.47,.012]);
  bone(s+'Foot',s+'LowerLeg',[d*.092,.094,0])
 }
 j.skins=[{joints:nodes,inverseBindMatrices:acc(offsets,'MAT4'),skeleton:nodes[0]}];
 const parts=[];
 function blob(name,center,radius,anchor,second=null,mask=false){
  const g=new T.SphereGeometry(1,40,30).scale(...radius).translate(...center);
  const p=g.attributes.position,weights=[],ids=[],deltas=[];
  for(let i=0;i<p.count;i++){
   const a=second?T.MathUtils.smoothstep(p.getY(i),center[1]-.08,center[1]+.10):0;
   ids.push(index[anchor],second?index[second]:0,0,0);weights.push(1-a,a,0,0);
   deltas.push(0,Math.abs(p.getY(i)-1.547)<.017?-.004:0,0)
  }
  const attrs={POSITION:acc(p.array,'VEC3',false,true),NORMAL:acc(g.attributes.normal.array,'VEC3'),TEXCOORD_0:acc(g.attributes.uv.array,'VEC2'),
   JOINTS_0:acc(ids,'VEC4',true),WEIGHTS_0:acc(weights,'VEC4')};
  const primitive={attributes:attrs,indices:acc(g.index.array,'SCALAR',true),material:j.materials.length};
  j.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[.7,.47,.36,1]}});
  if(mask){
   primitive.targets=[{POSITION:acc(deltas,'VEC3',false,true)}];
   if(expressive){
    const smile=[],jaw=[];
    for(let i=0;i<p.count;i++){
     const x=p.getX(i),y=p.getY(i),front=p.getZ(i)>.072;
     smile.push(0,front&&Math.abs(y-1.485)<.024&&Math.abs(x)<.049 ? .2*Math.abs(x) : 0,0);
     jaw.push(y<1.49 ? .12*x : 0,0,0)
    }
    for(const shape of [smile,jaw])primitive.targets.push({POSITION:acc(shape,'VEC3',false,true)})
   }
  }
  const mesh=j.meshes.length,node=j.nodes.length;
  parts.push({mesh,node});j.meshes.push({name,primitives:[primitive]});
  j.nodes.push({name,mesh,skin:0});j.nodes[0].children.push(node);g.dispose()
 }
 blob('Face_00_SKIN',[0,1.55,.012],[.116,.133,.111],'head',null,true);
 blob('Body_00_SKIN',[0,1.07,0],[.152*sc,.325,.11],'spine','chest');
 blob('N00_000_00_Tops_01_CLOTH',[0,1.17,0],[.184*sc,.179,.15],'spine','chest');
 blob('Body_02_SKIN',[0,.886,0],[.179*sc,.133,.122],'hips','spine');
 blob('N00_Hair_01',[0,1.528,-.084],[.137,.183,.083],'head');
 blob('FaceMouth',[0,1.485,.11],[.021,.007,.005],'head');
 for(const [s,d] of [['left',1],['right',-1]]){
  const start=.191*sc;
  blob(s+'Iris',[d*.043,1.547,.113],[.015,.016,.006],s+'Eye');
  blob(s+'Brow',[d*.043,1.583,.111],[.024,.004,.006],'head');
  blob(s+'UpperArm',[d*(start+.134),1.31,0],[.17,.057,.056],s+'UpperArm');
  blob(s+'Forearm',[d*(start+.389),1.30,0],[.148,.047,.047],s+'LowerArm');
  blob(s+'Palm',[d*(start+.568),1.29,0],[.073,.033,.036],s+'Hand');
  blob(s+'Thigh',[d*.088,.677,0],[.082,.239,.08],s+'UpperLeg');
  blob(s+'Calf',[d*.092,.28,.004],[.053,.224,.066],s+'LowerLeg');
  blob(s+'Shoe',[d*.092,.067,.037],[.069,.063,.12],s+'Foot')
 }
 if(legacy){
  j.extensionsUsed=['VRM'];j.nodes[0].rotation=[0,1,0,0];
  j.extensions.VRM={meta:{title:'Legacy fixture'},humanoid:{humanBones:Object.entries(humanBones).map(([bone,ref])=>({bone,...ref}))},
   blendShapeMaster:{blendShapeGroups:[{presetName:'blink',binds:[{mesh:parts[0].mesh,index:0,weight:100}]}]}}
 }else{
  j.extensionsUsed=['VRMC_vrm'];
  j.extensions.VRMC_vrm={specVersion:'1.0',meta:{name:'Joint fixture'},humanoid:{humanBones},
   expressions:{preset:{blink:{morphTargetBinds:[{node:parts[0].node,index:0,weight:1}]}}}}
 }
 if(expressive){
  if(legacy){
   const groups=j.extensions.VRM.blendShapeMaster.blendShapeGroups;
   groups.push({presetName:'joy',binds:[{mesh:parts[0].mesh,index:1,weight:100}]},
    {presetName:'unknown',name:'jawWidth',binds:[{mesh:parts[0].mesh,index:2,weight:100}]})
  }else{
   const expressions=j.extensions.VRMC_vrm.expressions;
   const binding=index=>({morphTargetBinds:[{node:parts[0].node,index,weight:1}]});
   expressions.preset.happy=binding(1);expressions.custom={jawWidth:binding(2)}
  }
 }
 j.buffers=[{byteLength:size}];
 const json=JSON.stringify(j),str=new TextEncoder().encode(json+' '.repeat((4-json.length%4)%4));
 const words=(...a)=>new Uint8Array(new Uint32Array(a).buffer);
 const file=new Uint8Array(28+str.length+size);
 let pos=0;
 for(const block of [words(0x46546c67,2,file.length,str.length,0x4e4f534a),str,words(size,0x004e4942),...chunks]){
  file.set(block,pos);pos+=block.length
 }
 return typeof Buffer==='undefined'?file:Buffer.from(file.buffer)
}

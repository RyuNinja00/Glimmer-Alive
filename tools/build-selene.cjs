// Offline developer tool. See Companion-2.5/AVATAR-SOURCES.md for the two pinned inputs.
const fs=require('node:fs'), path=require('node:path'), {execFileSync}=require('node:child_process');
function input(dir,rev){
 if(execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8'}).trim()!==rev)throw Error('Check the asset revision');
 return path.resolve(dir);
}
const web=path.join(input(process.argv[2],'1435345c66da752e0e7a3b6cbae2c09bb1766c98'),'web');
const cc=input(process.argv[3],'e41b9b4368fe923ea2d83e4e635b898ce233d815');
const glb=fs.readFileSync(path.join(cc,'output/base_body.glb')), end=20+glb.readUInt32LE(12);
const src=JSON.parse(glb.subarray(20,end)), map=src.images.find(x=>x.name==='skin_normal');
const view=src.bufferViews[map.bufferView], start=end+8+view.byteOffset;
const normal=glb.subarray(start,start+view.byteLength);
const out=path.join(__dirname,'../Companion-2.5/avatar/selene.vrm');
(async()=>{
 const browser=await require('../tests/browser/launch.cjs')();
 try{
  const p=await browser.newPage({viewport:{width:960,height:640}});
  const origin='http://127.0.0.1';
  p.on('pageerror',e=>console.error(e.message));
  p.on('console',msg=>{if(msg.type()==='error')console.error(msg.text())});p.on('requestfailed',r=>console.error('failed',r.url().slice(0,120)));
  await p.route('**/*',r=>{
   const url=new URL(r.request().url()), file=path.resolve(web,'.'+url.pathname);
   if(url.origin!==origin||!file.startsWith(web+path.sep))return r.abort();
   if(url.pathname==='/figure.mjs')return r.fulfill({path:path.join(__dirname,'figure.mjs'),contentType:'text/javascript'});
   if(url.pathname==='/surface.mjs')return r.fulfill({path:path.join(__dirname,'portrait-surface.mjs'),contentType:'text/javascript'});
   if(url.pathname==='/normal.jpg')return r.fulfill({body:normal,contentType:'image/jpeg'});
   if(url.pathname==='/editor/editor.js'){
    // Retain the already fitted meshes in memory before final encoding. Keep the
    // upstream editor headless, including during internal recipe transitions.
    const body=fs.readFileSync(file,'utf8')
     .replace('const indices = bodyGeom.index.array;', 'const indices = bodyGeom.index.array; window.restTriangles=base.body.indices;')
     .replace('return writeVRM({','return ({')
     .replace('renderer.setAnimationLoop(', 'void (')
     .replace('await applyRecipe(linked ?? recipe);','await base.loadMore(); await applyRecipe(linked ?? recipe);')
     .replace('const image = e.canvas ?', 'const image = ["outfit","top","bottom"].includes(slot) ? null : e.canvas ?')
     .replace('maxSize: cut ? 1024 : 2048','maxSize: slot==="hair" ? 1024 : 512');
    return r.fulfill({body,contentType:'text/javascript'});
   }
   if(!fs.existsSync(file))return r.abort();
   return r.fulfill({path:file});
  });
  await p.goto(origin+'/editor/index.html');
  await p.waitForFunction(()=>!!window.avatarEditor,null,{timeout:12000,polling:100});
  const buf=await p.evaluate(async()=>{
   const {applyRecipe,exportVRM}=window.avatarEditor;
   const {writeVRM}=await import('/lib/vrm-export.js'),{readGlb,writeGlb}=await import('/lib/vrm-fix.js');
   const recipe={
    name:'Selene',body:{gender:0,age:.5385,weight:.475,muscle:.47,race:{caucasian:.68,asian:.19,african:.13}},
    face:{chinWidth:-.18,cheekbones:.21,noseWidth:-.14,noseTip:.08,lips:.24,mouthWidth:.09,eyeSize:.13},
    skin:{tone:.15},hair:{style:'long01',color:'#38231e'},eyebrows:'eyebrow005',eyebrowHeight:.46,eyes:'brownlight',
    shoes:'toigo_ankle_boots_female',makeup:{lips:{amount:.54,color:'#9c3249'},
     eyeshadow:{amount:.35,color:'#512b40'},nails:{amount:.76,color:'#881c39'}}
   };
   const looks={
    wrap_dress:{outfit:'toigo_halter_dress_knee_length'},
    sweater:{top:'toigo_fisherman_sweater',bottom:'toigo_wool_pants'},
    jacket:{outfit:'female_elegantsuit01'},
    base_layer:{top:'toigo_camisole_top',bottom:'cortu_jeans_shorts'},
    day_dress:{outfit:'toigo_keyhole_neck_dress'},
    slip_dress:{outfit:'toigo_camisole_dress_with_full_skirt'},
    skirt_set:{top:'toigo_bodice-style_top',bottom:'toigo_tiered_mini_skirt'},
    lounge_set:{outfit:'female_sportsuit01'},
    underwear:{top:'toigo_keyhole_tank_top',bottom:'cortu_jeans_shorts'},
    lingerie:{top:'toigo_bodice-style_top',bottom:'toigo_skirt_with_lace_ruffle'}
   };
   let main;
   const masks={},options={},all=new Set();
   for(const [key,look] of Object.entries(looks)){
    await applyRecipe({...recipe,...look});
    const data=await exportVRM();
    if(!main)main=data;
    const worn=data.meshes.filter(m=>Object.values(look).includes(m.name));
    if(worn.length!==Object.keys(look).length)throw Error('Incomplete outfit '+key);
    for(const [i,m] of worn.entries()){
     m.name='cloth_'+key+'_'+i;
     m.tint=null;m.color=[.135,.015,.042,1];m.alpha='OPAQUE';m.morphs={};
     if(data!==main)main.meshes.push(m);
     options[m.name]={garment:key};
    }
    // Recover one ring of triangles along collars and boot cuffs. The exported
    // masks are tight enough for a static pose but leave seams when refitted.
    const body=data.meshes[0],points=body.positions,indices=Array.from(body.indices);
    const active=new Set(indices),allFaces=window.restTriangles;
    for(let i=0;i<allFaces.length;i+=3){
     const a=allFaces[i],b=allFaces[i+1],c=allFaces[i+2];
     const count=Number(active.has(a))+Number(active.has(b))+Number(active.has(c));
     if(count===0||count===3)continue;
     const y=points[3*body.source[a]+1];
     if(y>1.075||y<.17)indices.push(a,b,c);
    }
    if(key==='wrap_dress'){
     const boot=main.meshes.find(m=>m.name===recipe.shoes);
     for(let i=1;i<boot.positions.length;i+=3){
      const y=boot.positions[i];boot.positions[i]+=Math.max(0,y-.065)*.36;
     }
    }
    masks[key]=indices;
    for(const n of indices)all.add(n);
   }
   const hair=main.meshes.find(m=>m.name===recipe.hair.style);
   hair.name='hair_waves';options[hair.name]={hairstyle:'waves'};
   for(const [key,style] of Object.entries({bob:'toigo_curled_under_bob',bun:'ponytail01'})){
    await applyRecipe({...recipe,...looks.wrap_dress,hair:{...recipe.hair,style}});
    const data=await exportVRM(),m=data.meshes.find(m=>m.name===style);
    // Optional hair uses stable head weights, independent of the default's spring chain.
    const head=main.bones.findIndex(b=>b.name===main.humanoid.head);
    m.joints.fill(0);m.weights.fill(0);
    for(let k=0;k<m.joints.length;k+=4){m.joints[k]=head;m.weights[k]=1}
    m.name='hair_'+key;options[m.name]={hairstyle:key};main.meshes.push(m);
   }
   const body=main.meshes[0],used=[...all].sort((a,b)=>a-b),remap=new Map(used.map((v,i)=>[v,i]));
   // Recompute normals over the union of visible surfaces so newly uncovered
   // triangles shade like their neighbours on every wardrobe selection.
   const {smoothNormals}=await import('/lib/vrm-export.js');
   const union=new Set(Object.values(masks).flat());
   const visible=[];
   for(let i=0;i<window.restTriangles.length;i+=3){
    const tri=window.restTriangles.subarray(i,i+3);
    if(tri.every(n=>union.has(n)))visible.push(...tri);
   }
   body.normals=smoothNormals(body.positions,body.source,visible);
   body.source=Uint32Array.from(used,i=>body.source[i]);
   body.uv=Float32Array.from(used.flatMap(i=>[body.uv[i*2],body.uv[i*2+1]]));
   // The public scene contains only the initial clothed look. For each additional
   // outfit, store its coverage as a delta against that same index buffer.
   const triangles=list=>{
    const triples=new Map();
    for(let i=0;i<list.length;i+=3){
     const tri=[0,1,2].map(k=>remap.get(list[i+k]));
     triples.set(tri.join(','),tri);
    }
    return triples
   };
   const base=triangles(masks.wrap_dress),coverage={};
   body.indices=Uint32Array.from([...base.values()].flat());
   for(const [k,v] of Object.entries(masks)){
    const matched=triangles(v);
    coverage[k]={hide:[...base.keys()].flatMap((t,i)=>matched.has(t)?[]:[i]),
     show:[...matched].flatMap(([t,idx])=>base.has(t)?[]:idx)};
   }
   main.meshes.find(m=>m.name==='eyes').name='iris';
   main.generator='Glimmer Alive / VRM Avatar Maker';
   const doc=readGlb(writeVRM(main)),j=doc.json;
   const variants={};
   for(const [i,node] of j.nodes.entries()){
    const role=options[node.name];if(!role)continue;
    variants[i]=role;
    if(role.garment!=='wrap_dress'&&role.hairstyle!=='waves')j.scenes[0].nodes=j.scenes[0].nodes.filter(k=>k!==i);
   }
   j.asset.extras.atelier={variants,coverage};
   for(const mat of j.materials)mat.pbrMetallicRoughness.roughnessFactor=mat.name==='body'?.60:mat.name==='iris'?.19:
    mat.name.startsWith('hair_')?.67:mat.name.startsWith('cloth_')?.43:.65;
   j.materials.find(m=>m.name===recipe.shoes).pbrMetallicRoughness.baseColorFactor=[.049,.028,.038,1];
   const bytes=new Uint8Array(await (await fetch('/normal.jpg')).arrayBuffer());
   const bufferView=doc.views.push(bytes)-1;j.bufferViews.push({});
   const source=j.images.push({bufferView,mimeType:'image/jpeg',name:'skin_normal'})-1;
   j.materials.find(m=>m.name==='body').normalTexture={index:j.textures.push({source,sampler:0})-1,scale:.36};
   const {bakeSurface,packIndices}=await import('/surface.mjs');
   const {fitFigure}=await import('/figure.mjs');
   fitFigure(doc);
   await bakeSurface(doc);packIndices(doc);
   const result=writeGlb(doc);
   return new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(new Blob([result]))});
  });
  fs.writeFileSync(out,Buffer.from(buf,'base64'));console.log('Wrote',out,fs.statSync(out).size);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

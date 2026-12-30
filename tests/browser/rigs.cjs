// Developer-only test. Explicit local VRMs stay in memory, outside Companion profiles.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const files=process.argv.slice(2);
 assert(files.length,'Pass paths to licensed VRM test assets');
 const browser=await require('./launch.cjs')();
 console.log('Chromium',browser.version());
 try{
  const p=await browser.newPage();
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  let source;
  await p.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin==='http://127.0.0.1'){
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<div style="width:460px;height:640px"></div>'});
    if(url.pathname==='/test.vrm')return route.fulfill({body:source,contentType:'application/octet-stream'});
    if(/^\/avatar\/[\w.-]+\.js$/.test(url.pathname))
     return route.fulfill({path:path.join(__dirname,'../../Companion-2.5',url.pathname),contentType:'text/javascript'})
   }
   errors.push('unexpected resource');return route.abort()
  });
  for(const [index,file] of files.entries()){
   assert(/\.vrm$/i.test(file)&&fs.statSync(file).size<=64*1024*1024);
   source=fs.readFileSync(file);
   await p.goto('http://127.0.0.1/');
   const result=await p.evaluate(async()=>{
    const {parse,viewer}=await import('/avatar/view.js'),{fields,dress}=await import('/avatar/design.js');
    const {Vector3}=await import('/avatar/three.js');
    const data=await (await fetch('/test.vrm')).arrayBuffer();
    const model=await parse(data,false),options=fields(model,'panels');
    const neutral=Object.fromEntries(Object.entries(options).map(([k,v])=>[k,v[0]]));
    const parts=model.parts.slice(),base=parts.map(o=>o.geometry.attributes.position.array.slice());
    let error='',frames=0;
    const host=document.querySelector('div'),view=viewer(host,msg=>error=msg);
    const gl=host.firstChild.getContext('webgl2');
    const check=(ok,msg)=>{if(!ok)throw Error(msg)};
    const changes=()=>{
     let n=0;
     parts.forEach((o,j)=>{
      const array=o.geometry.attributes.position.array;
      for(let i=0;i<array.length;i++){
       check(Number.isFinite(array[i]),'Non-finite coordinate');
       if(array[i]!==base[j][i])n++
      }
     });
     return n
    };
    const pieces=JSON.stringify([
     ['body','fabric',3,[[0,5,4],[100,5,4],[100,67,13],[50,70,14],[0,67,13]]],
     ['arms','thread',0,[[0,0,4],[100,0,4],[100,45,6],[0,45,6]]]
    ]);
    // An exporter can share entire buffers across primitives. Only count
    // vertices actually referenced by the draw, after skinning in stage space.
    const used=parts.map(o=>o.geometry.index?[...new Set(o.geometry.index.array)]:
     Array.from({length:o.geometry.attributes.position.count},(_,i)=>i));
    function positions(look){
     dress(model,look,false);
     for(const [b,c] of model.cache){b.position.copy(c.p);b.quaternion.copy(c.q)}
     model.pose();model.stage.updateMatrixWorld(true);
     return parts.map((o,j)=>used[j].map(i=>
      o.getVertexPosition(i,new Vector3()).applyMatrix4(o.matrixWorld)))
    }
    const rest=positions(neutral),counts={};
    for(const key of ['nose','waist']){
     const edited=positions({...neutral,[key]:options[key][1]});
     const distances=edited.flatMap((values,j)=>values.map((v,i)=>v.distanceTo(rest[j][i])));
     check(distances.every(Number.isFinite),'Invalid deformation');
     counts[key]=distances.filter(d=>d>.0001).length;
     check(counts[key]>0,key+' did not move rendered vertices by 0.1 mm')
    }
    view.pause();view.zoom();view.put(model);
    const vector=new Vector3();
    const render=async (look,pose)=>{
     let drawn=false;
     // Three.js dispatches onAfterRender on the scene, not its Group.
     model.stage.parent.onAfterRender=()=>{drawn=true};
     view.look(look,'');view.fit(pose);
     const start=performance.now();
     while(!drawn&&!error&&performance.now()-start<10000)await new Promise(requestAnimationFrame);
     check(!error&&drawn&&!gl.isContextLost()&&gl.getError()===gl.NO_ERROR,error||'WebGL draw failed');
     for(const o of [...parts,...model.draft.meshes]){
      const n=o.geometry.attributes.position.count;
      for(let i=0;i<n;i+=Math.max(1,Math.floor(n/128))){
       o.getVertexPosition(i,vector).applyMatrix4(o.matrixWorld);
       check(Number.isFinite(vector.length())&&vector.length()<5,'Invalid skinned position in '+pose)
      }
     }
     frames++
    };
    try{
     for(const side of [1,-1]){
      const look={...neutral,panels:pieces};
      for(const key of ['stature','legs','arms','waist','shoulders','hips','headSize','jaw','nose','eyeSpacing'])
       look[key]=options[key].at(side);
      dress(model,look,false);
      check(model.draft.meshes.length===3&&changes()>0,'Missing garment or body');
      for(const pose of ['stand','sit','lean','walk','reach'])await render(look,pose)
     }
     dress(model,neutral,false);await render(neutral,'stand');
     check(!model.draft.meshes.length&&changes()===0,'Neutral did not restore original positions');
     const restored=positions(neutral);
     check(restored.every((values,j)=>values.every((v,i)=>v.equals(rest[j][i]))),'Skinned reset drift');
     return {version:model.version,meshes:parts.length,frames,movedVertices:counts}
    }finally{view.close()}
   });
   assert.deepEqual(errors,[]);assert.deepEqual(source,fs.readFileSync(file));
   console.log('PASS rig',index+1,result)
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,440));process.exit(1)})

const assert=require('assert'),fs=require('fs');
const u=process.argv[2];let largeTexture,smallTexture;
function fixture(legacy,untrusted){
 const buf=fs.readFileSync(process.env.APP_UNDER_TEST+'/avatar/mira.vrm'),n=buf.readUInt32LE(12),j=JSON.parse(buf.subarray(20,20+n)),bin=buf.subarray(n+28),v=j.extensions.VRMC_vrm;
 const png=legacy?smallTexture:largeTexture,img=Buffer.concat([png,Buffer.alloc((4-png.length%4)%4)]);
 j.images=[untrusted?{uri:'https://example.invalid/pic.png'}:{mimeType:'image/png',bufferView:j.bufferViews.length}];
 j.bufferViews.push({buffer:0,byteOffset:bin.length,byteLength:png.length});j.textures=[{source:0}];
 j.buffers[0].byteLength=bin.length+img.length;
 if(legacy)j.materials.find(m=>m.name==='hair').name='Hair_Skin_Atlas';
 const mat=j.materials.find(m=>m.name==='fabric');mat.name='Tops_Shirt_01';mat.pbrMetallicRoughness.baseColorTexture={index:0};
 if(legacy){
  j.extensionsUsed=['VRM'];j.extensions={VRM:{meta:{title:'Retro test'},humanoid:{humanBones:Object.entries(v.humanoid.humanBones).map(([bone,x])=>({bone,node:x.node}))},blendShapeMaster:{blendShapeGroups:Object.entries(v.expressions.preset).map(([k,x])=>({presetName:k==='happy'?'joy':k,binds:x.morphTargetBinds.map(b=>({mesh:j.nodes[b.node].mesh,index:b.index,weight:100}))}))}}};j.nodes[0].rotation=[0,1,0,0]
 }
 let str=JSON.stringify(j);str+=' '.repeat((4-str.length%4)%4);const a=Buffer.from(str);const len=bin.length+img.length;
 function uint(...xs){const b=Buffer.alloc(xs.length*4);xs.forEach((x,i)=>b.writeUInt32LE(x,i*4));return b}
 return {name:(legacy?'Legacy':'Modern')+'.vrm',mimeType:'application/octet-stream',buffer:Buffer.concat([uint(0x46546c67,2,28+a.length+len,a.length,0x4e4f534a),a,uint(len,0x004e4942),bin,img])}
}
(async()=>{
 const b=await require('./launch.cjs')();try{
 const p=await b.newPage({deviceScaleFactor:process.env.GLIMMER_TEST_DPR?Number(process.env.GLIMMER_TEST_DPR):1,viewport:{width:1380,height:960}}),issues=[];
 p.on('dialog',d=>d.accept());p.on('pageerror',e=>issues.push(e.message));p.on('request',r=>{if(!/^(http:\/\/127\.0\.0\.1:|blob:|data:)/.test(r.url()))issues.push(r.url().split(':')[0])});
 p.setDefaultTimeout(10000);
 await p.goto(u);await p.waitForFunction(()=>!!state&&!busy);await p.click('[data-tab=atelier]');await p.waitForSelector('#field-headShape');
 await p.screenshot({path:'scratch/finalUI.png'});
 smallTexture=Buffer.from(await p.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]),'base64');
 largeTexture=Buffer.from(await p.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=4096;const ctx=c.getContext('2d');ctx.fillStyle='#cedddd';ctx.fillRect(0,0,4096,4096);return c.toDataURL().split(',')[1]}),'base64');
 const voice=await p.evaluate(async()=>{
  const u=new EventTarget();window.atelier.speech(u);u.dispatchEvent(new Event('start'));await new Promise(r=>setTimeout(r,100));u.dispatchEvent(new Event('end'));
  const ctx=new AudioContext(),node=ctx.createBufferSource(),buffer=ctx.createBuffer(1,ctx.sampleRate/4,ctx.sampleRate);buffer.getChannelData(0).fill(.2);node.buffer=buffer;window.atelier.audio(node,ctx);node.start();await new Promise(r=>setTimeout(r,350));window.atelier.quiet();await ctx.close();return true
 });assert(voice);console.log('voice and audio hooks OK');
 async function name(n){if(!await p.locator('#vWardrobe').evaluate(e=>e.open))await p.click('#vWardrobe summary');await p.fill('#vAlias',n);await p.click('#vRegister')}
 await name('Forest jacket');
 await p.setInputFiles('#vFile',fixture(false,true));await p.waitForFunction(()=>document.getElementById('vInfo').className==='error');assert.equal(await p.inputValue('#vModels'),'mira');
 console.log('linked media rejected');
 for(const old of [true,false]){
  await p.setInputFiles('#vFile',fixture(old,false));await p.waitForFunction(ver=>document.getElementById('vInfo').textContent.startsWith('VRM '+ver)&&document.getElementById('vModels').value!=='mira',old?'0':'1');
  console.log('Textured',await p.textContent('#vInfo'));
  if(!old)assert((await p.textContent('#vInfo')).includes('preview reduced'));
  assert((await p.locator('#field-expression option').allTextContents()).includes('Happy'));
  await p.click('#vReport summary');
  await p.waitForFunction(()=>document.querySelector('#vReportText').textContent.includes('Tops_Shirt_01'));
  assert(!(await p.textContent('#vReportText')).includes('Retro test'));
  if(old){
   assert.match(await p.textContent('#vReportText'),/Hair_Skin_Atlas \(check atlas\)/);
   const hair=await p.locator('#vHairMaterial option').evaluateAll(opts=>opts.find(x=>x.textContent.includes('Hair_Skin_Atlas')).value);
   await p.selectOption('#vHairMaterial',hair);await p.waitForSelector('#field-hairTint')
  }else{
   await p.selectOption('#vEyeMaterial','off');await p.waitForFunction(()=>!document.getElementById('field-eyes'));
   const eyes=await p.locator('#vEyeMaterial option').evaluateAll(opts=>opts.find(x=>x.textContent.includes('iris')).value);
   await p.selectOption('#vEyeMaterial',eyes);await p.waitForSelector('#field-eyes')
  }
  await p.selectOption('#field-motif','stars');await p.waitForTimeout(120);
  await p.selectOption('#vMaterial','off');await p.waitForFunction(()=>!document.getElementById('field-fabric'));
  const id=await p.locator('#vMaterial option').evaluateAll(opts=>opts.find(x=>x.textContent.includes('Tops_Shirt_01')).value);
  await p.selectOption('#vMaterial',id);await p.waitForSelector('#field-fabric');
  await p.selectOption('#field-motif','fern');
  if(!old){await p.selectOption('#field-shape1','0.75');await name('Raincoat')}
  else await name('Evening wrap');
  await p.click('#vKeep');await p.waitForTimeout(250)
 }
 await p.selectOption('#vModels','mira');await p.waitForSelector('#field-garment');await p.click('#vSwitch');await p.waitForFunction(()=>!busy&&document.getElementById('vAlias').value==='Raincoat');
 assert.equal(await p.inputValue('#field-shape1'),'0.75');assert.match(await p.inputValue('#vEyeMaterial'),/^\d+$/);await p.click('#vBack');await p.waitForSelector('#field-garment');console.log('model picker & reversal OK');
 await p.selectOption('#vInitiative','visit');await p.check('#vEnable');await p.waitForTimeout(300);
 await p.reload();await p.waitForFunction(()=>!!state&&!busy);await p.waitForFunction(()=>document.getElementById('vHint').textContent.includes('New look'));console.log('visit triggered');
 await p.click('[data-tab=atelier]');await p.selectOption('#vInitiative','often');await p.click('[data-tab=chat]');
 let count=0;p.on('request',r=>{if(r.url().endsWith('/api')&&r.method()==='POST'&&r.postDataJSON()?.op==='style_plan')count++});
 await p.evaluate(()=>{for(let i=0;i<4;i++)window.atelier.after({mode:'scene',text:'pick an outfit'});for(let i=0;i<2;i++)window.atelier.after({mode:'chat',text:'hello'})});assert.equal(count,0);
 await p.evaluate(()=>window.atelier.after({mode:'chat',text:'hello'}));await p.waitForFunction(()=>!busy);assert.equal(count,1);
 await p.click('[data-tab=atelier]');await p.selectOption('#vInitiative','invite');await p.click('[data-tab=chat]');
 await p.evaluate(()=>window.atelier.after({mode:'chat',text:"please don't change your outfit"}));await p.waitForTimeout(200);assert.equal(count,1);
 await p.fill('#msg','Draft');await p.evaluate(()=>window.atelier.after({mode:'chat',text:"change your outfit"}));assert.equal(count,1);
 console.log('3 chat replies, negative and draft checks OK');
 await p.click('[data-tab=atelier]');await p.setViewportSize({width:390,height:835});await p.screenshot({path:'scratch/phoneUI.png'});
 await p.evaluate(()=>document.querySelector('#vDisplay canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
 await p.waitForFunction(()=>!document.getElementById('vEnable').checked);await p.click('[data-tab=chat]');assert(await p.isVisible('#msg'));assert(await p.isHidden('#vDock'));
 console.log('context loss chat recovery OK',issues);assert(issues.length===0)
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,470),e.stack.split('\n').filter(l=>l.includes('imports.cjs')).at(-1));process.exit(1)})

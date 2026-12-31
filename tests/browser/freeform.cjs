const assert=require('node:assert/strict');
(async()=>{
 const {fixture}=await import('../rig.mjs');
 const browser=await require('./launch.cjs')();
 try{
  const p=await browser.newPage({viewport:{width:1300,height:940},deviceScaleFactor:.66});
  p.setDefaultTimeout(35000);
  const errors=[],calls=[],live=process.argv.includes('live');
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.accept());
  p.on('request',r=>{
   if(!/^(http:\/\/127\.0\.0\.1:|blob:|data:)/.test(r.url()))errors.push('unexpected external request');
   if(r.url().endsWith('/api')&&r.postDataJSON().op==='style_plan')calls.push(r.postDataJSON())
  });
  const start=async()=>{
   await p.waitForFunction(()=>!!state&&!busy);
   await p.click('[data-tab=atelier]');await p.waitForSelector('#field-headShape');
   if(await p.textContent('#vPose')==='Pause')await p.click('#vPose')
  };
  await p.goto(process.argv[2]);await start();
  const wait=()=>p.waitForFunction(()=>!busy,null,{timeout:live?900000:35000});
  const set=(id,v)=>p.selectOption('#'+id,v);
  const data=async()=>JSON.parse(await p.inputValue('#vPatternData'));
  const submit=async brief=>{await p.fill('#vBrief',brief);await p.click('#vDraft');await wait()};
  const pin=async()=>{
   await set('field-eyes','amber');await set('rule-eyes','pin');await p.click('#vEvolve')
  };
  async function fresh(brief){
   const before=calls.length,started=Date.now();
   await pin();await submit(brief);
   assert.equal(calls.length,before+1);assert(calls.at(-1).originate);
   const pieces=await data();
   assert(pieces.length>=2,'Expected at least two fitted panels');
   assert(pieces.some(a=>a[0]==='body'),'Missing body piece');
   assert(pieces.some(a=>a[0].includes('arm')),'Missing sleeve');
   assert.equal(await p.inputValue('#field-eyes'),'amber');
   console.log('Draft',live?'live':'fixture',pieces.length,'panels',Date.now()-started,'ms')
  }
  await fresh('Invent a short two-tone outfit. Include a body panel and a left arm sleeve. Invent the outline of each piece.');
  assert.equal(calls.length,1);assert(calls[0].originate);
  if(!live)assert.equal((await data()).length,3);
  assert.equal(await p.inputValue('#field-garment'),'base_layer');
  assert.equal(await p.inputValue('#field-eyes'),'amber');
  await p.click('#vPattern summary');
  if(!live){
   await p.click('#vNewPanel');
   await set('vSurface','rightarm');await set('vDye','custom');
   const paper=p.locator('#vPaper');await paper.scrollIntoViewIfNeeded();
   const box=await paper.boundingBox();
   for(const [a,b] of [[.13,.19],[.81,.16],[.80,.78],[.13,.62]]){
    await p.mouse.click(box.x+box.width*a,box.y+box.height*b)
  }
  await p.click('#vWearPanel');assert.equal((await data()).length,4);
  await p.click('#vUndo');assert.equal((await data()).length,3);
  }
  const stable=await data();
  await p.click('#vData summary');
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#vExportPattern')]);
  const exported=require('node:fs').readFileSync(await download.path(),'utf8');
  assert.deepEqual(JSON.parse(exported),stable);
  if(!live){
   await submit('invalid test');assert.deepEqual(await data(),stable);
   assert.match(await p.textContent('#vInfo'),/No change/);
   await set('rule-panels','pin');await submit('Something else');
   assert.equal(calls.length,2);assert.deepEqual(await data(),stable);
  }
  await p.click('#vKeep');await p.waitForTimeout(250);
  const file=fixture(false,true);
  await p.setInputFiles('#vFile',{name:'file-name-test.vrm',mimeType:'application/octet-stream',buffer:file});
  await p.waitForFunction(()=>document.querySelector('#vModels').value!=='mira'&&document.querySelector('#vInfo').textContent.startsWith('VRM 1.0'));
  assert.equal((await data()).length,0);assert.equal(await p.inputValue('#rule-panels'),'free');
  await set('vMaterial','panels');
  await p.waitForFunction(()=>document.querySelector('#vInfo').textContent.startsWith('VRM 1.0')&&document.querySelector('#field-fabric').value==='plum');
  for(const card of ['#vPattern','#vData'])if(!await p.locator(card).evaluate(el=>el.open))await p.click(card+' summary');
  await p.fill('#vPatternData',exported);await p.click('#vApplyData');assert.deepEqual(await data(),stable);
  await p.click('#vUndo');assert.deepEqual(await data(),[]);
  await p.check('#vEnable');
  await fresh('Draft an asymmetric outfit with a flared body panel and at least one arm sleeve. Change your nose size to smaller and your waist to fitted as part of this new look.');
  if(live){
   assert.equal(await p.inputValue('#field-nose'),'smaller');assert.equal(await p.inputValue('#field-waist'),'fitted');
   const next=await data();
   await p.click('#vKeep');await p.waitForTimeout(450);await p.reload();await start();
   assert.deepEqual(await data(),next);assert.deepEqual(errors,[]);
   assert.equal(await p.inputValue('#field-eyes'),'amber');
   console.log('PASS live blank drafts on Selene and skinned import, transfer, pin, body, nose and reload');
   return
  }
  assert.equal(calls.length,3);assert.equal((await data()).length,3);
  assert.equal(await p.inputValue('#field-nose'),'smaller');assert.equal(await p.inputValue('#field-waist'),'fitted');
  assert.equal(await p.inputValue('#field-eyes'),'amber');
  const desc=await p.evaluate(()=>window.atelier.appearance());
  assert.equal(desc.construction,'3 original panels');assert(!desc.panels);
  await p.click('#vAlign summary');
  await p.locator('#vAlign-mouth').evaluate(el=>{el.value=4;el.dispatchEvent(new Event('change'))});
  if(!await p.locator('#vPattern').evaluate(el=>el.open))await p.click('#vPattern summary');
  await p.check('#vAutomaticPatterns');await set('vInitiative','invite');
  await p.click('#vKeep');await p.waitForTimeout(400);await p.reload();await start();
  assert.equal(await p.inputValue('#vAlign-mouth'),'4');assert.equal(await p.inputValue('#rule-eyes'),'pin');
  const first=await data();assert.equal(first[1][3][2][1],58);
  await p.click('[data-tab=chat]');
  await p.evaluate(()=>window.atelier.after({mode:'chat',text:'Design a longer outfit from scratch.'}));
  await p.waitForFunction(()=>!busy&&document.querySelector('#vHint').textContent.includes('New look'));
  assert.equal(calls.length,4);assert.equal((await data())[1][3][2][1],83);
  await p.click('[data-tab=atelier]');await p.click('#vPrevious');
  assert.deepEqual(await data(),first);
  await p.click('#vUndo');assert.equal((await data())[1][3][2][1],83);
  await set('vInitiative','evolve');await p.click('[data-tab=chat]');
  const turns=n=>p.evaluate(n=>{for(let i=0;i<n;i++)window.atelier.after({mode:'chat',text:'Hello.'})},n);
  await turns(2);await wait();assert.equal(calls.length,4);
  await turns(1);await wait();assert.equal(calls.length,5);
  assert(calls[4].evolve&&!calls[4].originate);
  const changed=await p.evaluate(()=>window.atelier.appearance());
  assert.equal(changed.construction,'2 original panels');
  assert.equal(changed.eyes,'amber');assert.equal(changed.nose,'larger');
  assert.equal(changed.waist,'relaxed');assert.equal(changed.fabric,'forest');
  await p.waitForTimeout(350);await p.reload();await start();
  assert.equal((await data())[1][0],'legs');assert.equal(await p.inputValue('#vMaterial'),'panels');
  assert.match(await p.textContent('#vCadence'),/in 7/);
  await p.setViewportSize({width:390,height:830});await p.click('#vPattern summary');
  assert(await p.locator('#vPaper').isVisible());
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  assert.deepEqual(errors,[]);
  console.log('PASS original panels, manual corners, rejection, imported skinned rig, pins, alignment, transfer, Chat invitation, automatic redesign, undo and mobile')
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,440),e.stack.split('\n').filter(l=>l.includes('freeform.cjs')).at(-1));process.exit(1)})

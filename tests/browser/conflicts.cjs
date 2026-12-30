// Synthetic conversations and wardrobe state only, including two real tabs.
const assert=require('node:assert/strict');
(async()=>{
 const browser=await require('./launch.cjs')();
 try{
  const context=await browser.newContext({viewport:{width:1280,height:860},deviceScaleFactor:.50});
  const errors=[],plans=[],failures=[];
  const check=(value,title)=>{console.log(value?'PASS':'FAIL',title);if(!value)failures.push(title)};
  const studio=async page=>{
   await page.waitForFunction(()=>!!state&&!busy);
   await page.click('[data-tab=atelier]');
   await page.waitForSelector('#field-headShape');
   if(await page.textContent('#vPose')==='Pause')await page.click('#vPose')
  };
  async function open(){
   const page=await context.newPage();
   page.setDefaultTimeout(45000);
   page.on('pageerror',e=>errors.push(e.message));
   page.on('request',r=>{
    if(!/^(http:\/\/127\.0\.0\.1:|blob:|data:)/.test(r.url()))errors.push('external request');
    if(r.url().endsWith('/api')&&r.postDataJSON()?.op==='style_plan')plans.push(r.postDataJSON())
   });
   await page.goto(process.argv[2]);await studio(page);return page
  }
  const p=await open();
  const save=async page=>{
   const response=page.waitForResponse(r=>r.url().endsWith('/wardrobe')&&r.request().postDataJSON()?.op==='save');
   await page.click('#vKeep');await (await response).finished()
  };
  await p.check('#vEnable');await p.click('#vPattern summary');await p.check('#vAutomaticPatterns');
  await p.selectOption('#vInitiative','invite');await save(p);
  await p.click('[data-tab=chat]');
  const after=async text=>{
   const n=plans.length;
   await p.evaluate(text=>window.atelier.after({mode:'chat',text}),text);
   await p.waitForFunction(()=>!busy);
   return plans.length-n
  };
  for(const question of ['Could you make a cake from scratch?', 'Design a new pattern for my circuit board.',
   'That designer can create an outfit from scratch.', 'What does design a dress from scratch mean?',
   'Do not design an outfit from scratch.', 'Please leave the outfit alone.','Imagine you design a dress from scratch.']){
   check(!(await after(question)),'ignore '+question)
  }
  await p.click('[data-tab=atelier]');await p.selectOption('#rule-panels','pin');
  await p.click('[data-tab=chat]');
  check(!(await after('Please design an outfit from scratch.')),'fixed pattern cannot fall back to an unrequested catalog swap');
  await p.click('[data-tab=atelier]');await p.selectOption('#rule-panels','free');
  await p.click('[data-tab=chat]');
  check((await after('Could you try on something new?'))===1,'direct try-on invitation retained');
  await p.fill('#msg','Please design a longer outfit from scratch.');await p.click('#send');
  await p.waitForFunction(()=>!busy&&!document.getElementById('msg').value);
  check(plans.at(-1)?.brief==='Please design a longer outfit from scratch.'&&plans.at(-1)?.originate,'real Chat invitation requests a fresh design');
  await p.click('[data-tab=atelier]');
  check(JSON.parse(await p.inputValue('#vPatternData')).length===1,'invited design fitted');
  await p.click('#vRemovePanels');await save(p);
  await p.fill('#vBrief','Make another outfit');
  // Hold a local style reply while checking which controls can still be used.
  let resume,started;
  const signal=new Promise(r=>started=r),hold=new Promise(r=>resume=r);
  await p.route('**/api',async route=>{
   if(route.request().postDataJSON()?.op==='style_plan'){started();await hold}
   await route.continue()
  });
  await p.click('#vDraft');await signal;
  await p.locator('#vPaper').click({position:{x:125,y:130},force:true});
  check(!/Unfitted/.test(await p.textContent('#vDraftStatus')),'slow generation cannot silently overwrite new canvas work');
  resume();await p.waitForFunction(()=>!busy);
  await p.unroute('**/api');
  check(await p.isDisabled('#vDropPoint')===false,'last fitted corner can be removed');
  await p.click('#vRemovePanels');await save(p);
  await p.click('[data-tab=chat]');await p.fill('#msg','How was your day?');await p.click('#send');
  await p.waitForFunction(()=>!busy&&!document.getElementById('msg').value);
  await p.click('[data-tab=atelier]');
  check(await p.isDisabled('#vExportPattern')&&await p.isDisabled('#vDeletePanel')&&await p.isDisabled('#vDropPoint'),'empty editor stays disabled after Chat');
  // A full wardrobe leaves a preview unsaved. Automatic decisions must wait for a real save.
  await p.route('**/wardrobe',route=>route.fulfill({json:{error:'Wardrobe full. Remove unused looks and save again.'}}),{times:1});
  await p.selectOption('#field-fabric','sky');await save(p);
  await p.waitForFunction(()=>document.getElementById('vInfo').textContent.includes('Wardrobe full'));
  await p.click('[data-tab=chat]');
  check(!(await after('Pick an outfit.')),'failed save protects unsaved preview from automatic styling');
  await p.click('[data-tab=atelier]');await save(p);
  await p.waitForFunction(()=>document.getElementById('vInfo').textContent.startsWith('Saved for this model.'));
  await p.click('[data-tab=chat]');
  check((await after('Pick an outfit.'))===1,'successful retry restores automatic styling');
  await p.click('[data-tab=atelier]');await save(p);
  const q=await open();
  await q.selectOption('#field-fabric','teal');await save(q);
  await p.bringToFront();await p.selectOption('#field-fabric','ivory');await save(p);
  await p.waitForFunction(()=>document.getElementById('vInfo').textContent.includes('another window'));
  await p.selectOption('#rule-fabric','pin');
  check(/another window/.test(await p.textContent('#vInfo')),'stale tab keeps warning on further changes');
  await p.reload();await studio(p);
  check(await p.inputValue('#field-fabric')==='teal','second tab save survives conflict and reload');
  await p.click('#vPattern summary');await p.click('#vData summary');
  const raw='[[\"body\",\"fabric\",0,[[0,0,1],[100,0,1],[100,55,3],[0,64,3]]]]';
  await p.fill('#vPatternData',raw);
  const {fixture}=await import('../rig.mjs');
  let declined=false;
  p.once('dialog',async d=>{declined=true;await d.dismiss()});
  await p.setInputFiles('#vFile',{name:'disposable.vrm',mimeType:'application/octet-stream',buffer:fixture()});
  await p.waitForFunction(()=>!document.getElementById('vFile').value);
  check(declined&&await p.inputValue('#vModels')==='mira'&&await p.inputValue('#vPatternData')===raw,'declining a model swap preserves an unfinished drawing');
  p.once('dialog',d=>d.accept());
  await p.click('#vNewPanel');
  check(await p.inputValue('#vPatternData')==='[]','confirmed discard also clears unfitted JSON');
  await p.fill('#vPatternData',raw);await p.click('#vApplyData');
  const pending=raw.replace('55','65');
  await p.fill('#vPatternData',pending);
  let protectedUndo=false;
  const cancelUndo=async dialog=>{protectedUndo=true;await dialog.dismiss()};
  p.on('dialog',cancelUndo);
  await p.click('#vUndo');p.off('dialog',cancelUndo);
  check(protectedUndo&&await p.inputValue('#vPatternData')===pending,'declining undo retains the draft');
  await p.click('#vRevertPanel');
  check(await p.inputValue('#vPatternData')===raw,'revert still has the last fitted pattern');
  await p.click('#vUndo');
  check(await p.inputValue('#vPatternData')==='[]','cancelled undo does not consume the previous look');
  assert.deepEqual(errors,[]);assert.deepEqual(failures,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,480),e.stack.split('\n').filter(line=>line.includes('conflicts.cjs')).at(-1));process.exit(1)})

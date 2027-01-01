// Render a test subject from the shipped rig. Never read personal photos.
const assert=require('node:assert/strict');
(async()=>{
 const browser=await require('./launch.cjs')();
 try{
  const p=await browser.newPage({viewport:{width:1230,height:820},deviceScaleFactor:.83});
  p.setDefaultTimeout(55000);
  const external=[],errors=[],writes=[];
  p.on('pageerror',e=>{console.log(e.message.slice(0,150));errors.push(e.message)});
  p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,130))});
  p.on('request',r=>{
   if(!/^(http:\/\/127\.0\.0\.1:|blob:|data:)/.test(r.url()))external.push(r.url().slice(0,140));
   if(r.method()==='POST')writes.push(r.postData()||'')
  });
  await p.goto(process.argv[2]);
  async function open(){
   await p.waitForFunction(()=>!!state&&!busy);
   await p.click('[data-tab=atelier]');
   await p.waitForSelector('#field-waist',{state:'attached'});
   await p.click('#vPhoto summary');
   await p.waitForSelector('#fitAnalyze')
  }
  await open();
  await p.click('#vPose');await p.click('#vZoom');
  const pick=(k,val)=>p.$eval('#field-'+k,(el,v)=>{el.value=v;el.dispatchEvent(new Event('change'))},val);
  await pick('garment','base_layer');await pick('hairstyle','bun');
  const snapshot=async()=>{
   // Let the newly selected camera reach the compositor before capturing it.
   await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())))));
   await p.waitForTimeout(540);
   const display=p.locator('#vDisplay');
   if(!await display.locator('canvas[data-surface=reconstructed]').count())return display.screenshot();
   // The software renderer can block the compositor during a material
   // change. Wait for the same viewport rectangle across a paint, then
   // capture that rectangle directly without a second actionability wait.
   await display.evaluate(el=>el.scrollIntoView({block:'nearest'}));
   const clip=await display.boundingBox();
   await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
   assert(clip&&clip.width>100&&clip.height>100);
   assert.deepEqual(await display.boundingBox(),clip);
   return p.screenshot({clip,timeout:120000})
  };
  const full=await snapshot();
  await p.click('#vDetail');const face=await snapshot();
  await pick('garment','wrap_dress');await pick('waist','relaxed');
  await p.selectOption('#rule-waist','pin');
  const upload=(slot,buffer)=>p.setInputFiles('#fit-'+slot,{name:'test-private-'+slot+'.png',mimeType:'image/png',buffer});
  await upload('front',full);await upload('portrait',face);
  await p.waitForFunction(()=>document.querySelectorAll('.sfAdded').length===2);
  const count=writes.length;
  await p.click('#fitAnalyze');
  await p.waitForFunction(()=>document.querySelector('#vPhotoPanel').getAttribute('aria-busy')==='false');
  console.log(await p.textContent('#fitStatus'),await p.locator('.sfTile small').allTextContents());
  assert.equal(writes.length,count);
  assert(await p.isVisible('#fitPreview'));
  assert(await p.isDisabled('#fitValue-waist'));
  await p.click('#fitPreview');
  assert.equal(await p.inputValue('#field-waist'),'relaxed');
  assert.equal(await p.textContent('#field-jaw option:first-child'),'Fitted');
  assert.equal(await p.inputValue('#field-garment'),'wrap_dress');
  await p.click('#vKeep');
  await p.waitForFunction(()=>document.querySelector('#vInfo').textContent.includes('Saved'));
  await p.reload();await open();
  assert.equal(await p.textContent('#field-jaw option:first-child'),'Fitted');
  assert.equal(await p.inputValue('#field-waist'),'relaxed');
  assert.equal(await p.locator('.sfAdded').count(),0);
  await p.check('#vEnable');
  assert(!Object.hasOwn(await p.evaluate(()=>window.atelier.appearance()),'photoFit'));
  // A ZIP-only install can supply the exact pack for this session.
  await p.route('**/avatar/Selene-Vision.pack',r=>r.fulfill({status:404,body:''}));
  await upload('portrait',face);
  await p.waitForSelector('.sfAdded');
  await p.click('#fitAnalyze');
  await p.waitForSelector('.sfPack input',{state:'visible'});
  await p.setInputFiles('.sfPack input',require('node:path').join(process.env.APP_UNDER_TEST,'avatar','Selene-Vision.pack'));
  await p.waitForFunction(()=>document.querySelector('#fitStatus').textContent.includes('Ready'));
  await p.click('#fitAnalyze');
  await p.waitForFunction(()=>document.querySelector('#vPhotoPanel').getAttribute('aria-busy')==='false');
  assert(await p.isVisible('#fitPreview'),await p.textContent('#fitStatus'));
  assert.equal(await p.locator('#fitValue-jaw').count(),1);
  assert.equal(await p.locator('#fitValue-waist').count(),0);
  // The bundled, generated example works with the pack missing.
  const shaderErrors=[];
  p.on('console',m=>{if(/Shader Error|program not valid/.test(m.text()))shaderErrors.push(m.text().slice(0,90))});
  const beforeExample=await p.evaluate(()=>window.atelier.appearance());
  await p.click('#fitExample');
  await p.waitForFunction(()=>document.querySelector('#fitStatus').textContent.includes('GNM v4')||
   document.querySelector('#fitStatus').classList.contains('sfError'));
  console.log(await p.textContent('#fitStatus'));
  await p.waitForSelector('#vDisplay canvas[data-surface=reconstructed]');
  assert.match(await p.textContent('#fitStatus'),/Animated reconstruction.*GNM v4.*median error [0-9.]+ px/);
  assert(await p.isHidden('#fitReplace'));
  assert.match(await p.textContent('#fitStatus'),/Full GNM v4 head/);
  await p.click('#fullGNM summary');
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#fitExportPair')]);
  const file=require('node:fs'),hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
  const pair=JSON.parse(file.readFileSync(await dl.path(),'utf8'));
  assert.equal(pair.format,'selene-source-1');assert.equal(pair.frames.length,2);
  const baked=file.readFileSync(require('node:path').join(process.env.APP_UNDER_TEST,'avatar','studio-head.js'),'utf8');
  const data=JSON.parse(baked.split('studioHead=')[1].trim().slice(0,-1));
  assert.deepEqual(pair.frames.map(x=>hash(Buffer.from(x.rgba,'base64'))),data.views.map(x=>x.sha256));
  const loadFull=model=>p.setInputFiles('#fitFullFile',{name:'session.gnmfit',mimeType:'application/octet-stream',buffer:Buffer.from(JSON.stringify(model))});
  const bad=structuredClone(data);bad.views[0].sha256='c'.repeat(64);
  await loadFull(bad);
  await p.waitForFunction(()=>document.querySelector('#fitStatus').textContent.includes('Could not verify'));
  assert(await p.isVisible('#vDisplay canvas[data-surface=reconstructed]'));
  await loadFull(data);
  await p.waitForFunction(()=>document.querySelector('#fitStatus').textContent.includes('Full GNM'));
  console.log('PASS private pair export, stale fit rejection and full fit import');
  await p.check('#fitKeepExample');
  await upload('portrait',Buffer.from('invalid photo'));
  await p.waitForFunction(()=>document.querySelector('#fitStatus').classList.contains('sfError'));
  assert.equal(await p.locator('.sfAdded').count(),4);
  assert(await p.isVisible('#vDisplay canvas[data-surface=reconstructed]'));
  // Re-detect from pixels. Change crop and resolution and keep the remaining
  // views by explicit choice. No cached landmarks from the example apply.
  const sheet=require('node:fs').readFileSync(require('node:path').join(
    process.env.APP_UNDER_TEST,'avatar','selene-studio.png')).toString('base64');
  const reduced=await p.evaluate(async s=>{
   const image=await createImageBitmap(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],{type:'image/png'}));
   const c=document.createElement('canvas');c.width=320;c.height=400;
   c.getContext('2d').drawImage(image,1124,10,400,500,0,0,c.width,c.height);
   image.close();return c.toDataURL('image/png').split(',')[1]
  },sheet);
  await upload('portrait',Buffer.from(reduced,'base64'));
  await p.waitForFunction(()=>document.querySelectorAll('.sfAdded').length===5);
  // Cancelling a refit is different from deliberately clearing photos.
  await p.evaluate(()=>{
   document.querySelector('#fitAnalyze').click();
   document.querySelector('#fitResetPhotos').click()
  });
  assert.match(await p.textContent('#fitStatus'),/cancelled.*animation kept/);
  assert.equal(await p.locator('.sfAdded').count(),5);
  assert(await p.isVisible('#vDisplay canvas[data-surface=reconstructed]'));
  await p.click('#fitAnalyze');
  await p.waitForFunction(()=>document.querySelector('#vPhotoPanel').getAttribute('aria-busy')==='false',null,{timeout:90000});
  console.log('Reanalysis',await p.textContent('#fitStatus'),await p.locator('.sfTile small').allTextContents());
  assert(await p.isVisible('#fitReplace'),await p.textContent('#fitStatus'));
  await p.click('#fitReplace');
  await p.waitForFunction(()=>document.querySelector('#fitStatus').textContent.includes('GNM v4')||
   document.querySelector('#fitStatus').classList.contains('sfError'));
  console.log('Replacement',await p.textContent('#fitStatus'));
  assert.match(await p.textContent('#fitStatus'),/GNM v4 head/);
  assert(await p.isHidden('#fitReplace'));
  assert.match(await p.textContent('#fitStatus'),/Quick GNM/);
  // Both scene choices must use this newly detected portrait. Review
  // estimates in memory. A pin and a manual override survive a refit.
  assert(await p.isVisible('#fitTailored'),await p.textContent('#fitContours'));
  const writesBefore=writes.length;
  const change=async(k,v)=>p.$eval('#'+k,(el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))},v);
  const beforeFit=await p.inputValue('#fitValue-hips');
  await change('fitStrength',61);await change('fitValue-arms',42);
  await p.selectOption('#fitUpper','loose');
  assert.notEqual(await p.inputValue('#fitValue-hips'),beforeFit);
  assert.equal(await p.inputValue('#fitValue-arms'),'42');
  assert.equal(await p.inputValue('#fitStrength'),'61');
  assert(await p.isDisabled('#fitValue-waist'));
  await p.selectOption('#fitLower','outline');
  assert.match(await p.getAttribute('#fitContours canvas','aria-label'),/54 widths/);
  await p.selectOption('#fitUpper','auto');await p.selectOption('#fitLower','auto');
  await p.click('#fitTailored');
  await p.waitForFunction(()=>/Activewear fitted|Could not animate/.test(document.querySelector('#fitStatus').textContent));
  assert.match(await p.textContent('#fitStatus'),/Quick GNM.*Activewear fitted/);
  assert(await p.isHidden('#laceFit'));assert(await p.isVisible('#vDisplay canvas[data-surface=reconstructed]'));
  assert.equal(writes.length,writesBefore);
  console.log('PASS clothing allowances, personal quick GNM, fitted cloth, privacy and manual override');
  await loadFull(data);
  await p.waitForFunction(()=>document.querySelector('#fitStatus').textContent.includes('Could not verify'));
  await p.click('#vPhoto [aria-label="Remove profile"]');
  assert(await p.isHidden('#fullGNM'));
  assert(await p.isHidden('#fitContours'));
  assert.equal(await p.getAttribute('#fitContours canvas','aria-label'),null);
  await p.waitForSelector('#vDisplay canvas[data-surface=wardrobe]');
  await p.click('#fitAnalyze');
  await p.waitForFunction(()=>document.querySelector('#vPhotoPanel').getAttribute('aria-busy')==='false',null,{timeout:90000});
  assert(await p.isVisible('#fitLive'),await p.textContent('#fitStatus'));
  await p.click('#fitLive');
  await p.waitForFunction(()=>document.querySelector('#fitStatus').textContent.includes('GNM v4')||
   document.querySelector('#fitStatus').classList.contains('sfError'));
  assert.match(await p.textContent('#fitStatus'),/GNM v4 head.*estimated head depth/);
  console.log('PASS re-detection with cropped and resized portrait, replacement, missing profile');
  await p.click('#fitExample');
  await p.waitForFunction(()=>document.querySelector('#fitStatus').textContent.includes('GNM v4'));
  // A real upload starts a fresh set by default. Keep other demo
  // views only when the user explicitly asks for a partial replacement.
  assert.equal(await p.locator('.sfAdded').count(),5);
  assert(!await p.isChecked('#fitKeepExample'));
  await upload('portrait',face);
  await p.waitForFunction(()=>document.querySelectorAll('.sfAdded').length===1);
  await p.waitForSelector('#vDisplay canvas[data-surface=wardrobe]');
  assert(await p.isHidden('#fitSurface')&&await p.isHidden('#fitLive'));
  await p.click('#fitExample');
  await p.waitForSelector('#vDisplay canvas[data-surface=reconstructed]');
  assert.equal(await p.inputValue('#field-waist'),'relaxed');
  await p.click('#laceFit summary');
  await p.click('#laceTeal');
  await p.waitForSelector('#laceFit[data-worn=true]');
  const outfit=await snapshot();
  const savePattern=async()=>{
   const [task]=await Promise.all([p.waitForEvent('download'),p.click('#laceSave')]);
   return file.readFileSync(await task.path());
  };
  const original=await savePattern();
  assert.equal(JSON.parse(original).type,'selene-lace-1');
  await p.click('#laceOff');assert(!(await snapshot()).equals(outfit));
  // A synthetic, saturated reference with separate straps and hip flounces.
  const reference=await p.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=300;canvas.height=460;
   const c=canvas.getContext('2d');c.fillStyle='#fafafa';c.fillRect(0,0,300,460);
   c.fillStyle='#742b91';
   for(const x of [82,210])c.fillRect(x,10,8,119);
   c.fillRect(63,97,174,65);c.fillRect(87,160,126,74);
   c.fillRect(46,233,208,112);c.fillRect(69,373,162,56);
   return canvas.toDataURL().split(',')[1]
  });
  await p.setInputFiles('#laceView0',{name:'test-private-drape.png',mimeType:'image/png',buffer:Buffer.from(reference,'base64')});
  await p.click('#laceMeasure');
  await p.waitForFunction(()=>document.querySelector('#laceMessage').textContent.includes('Fitted from'));
  assert.equal(await p.inputValue('#lace-color'),'#742b91');
  assert.equal(await p.inputValue('#laceView0'),'');
  const uploadPattern=buffer=>p.setInputFiles('#laceLoad',{name:'test-private.json',mimeType:'application/json',buffer});
  await uploadPattern(Buffer.from('{}'));
  await p.waitForFunction(()=>document.querySelector('#laceMessage').textContent.includes('Invalid'));
  assert.equal(await p.inputValue('#lace-color'),'#742b91');
  await uploadPattern(original);
  await p.waitForFunction(()=>document.querySelector('#laceMessage').textContent.includes('Saved pattern'));
  assert.deepEqual(await savePattern(),original);
  console.log('PASS studio lace, image fit, restore, invalid file, pattern round trip');
  await p.selectOption('#vFit','walk');
  await p.click('#vPose');await p.waitForTimeout(410);await p.click('#vPose');
  await p.click('[data-tab=chat]');
  await p.waitForFunction(()=>document.querySelectorAll('.sfAdded').length===0);
  assert.deepEqual(await p.evaluate(()=>window.atelier.appearance()),beforeExample);
  await p.click('[data-tab=atelier]');await p.click('#vPhoto summary');
  await p.waitForSelector('#vDisplay canvas[data-surface=reconstructed]');
  assert.equal(await p.getAttribute('#laceFit','data-worn'),'true');
  assert(writes.every(body=>!body.includes('selene-lace-1')&&!body.includes('#742b91')));
  await p.selectOption('#sew-neckline','cross_wrap');
  assert.equal(await p.inputValue('#sew-bodice'),'fitted');
  await p.click('#sewLike');
  await p.waitForSelector('#sewSaved option',{state:'attached'});
  await p.click('#sewAsk');
  await p.waitForFunction(()=>document.querySelector('#laceMessage').textContent.includes('Glimmer ·'));
  assert.equal(await p.inputValue('#sew-bodice'),'separates');
  assert.equal(await p.inputValue('#sew-lower'),'leggings');
  assert.equal(await p.inputValue('#sew-sleeves'),'bare');
  await p.click('#sewRecall');
  assert.equal(await p.inputValue('#sew-neckline'),'cross_wrap');
  await p.click('#sewErase');
  await p.waitForSelector('#sewSaved',{state:'hidden'});
  assert(writes.some(body=>body.includes('constructionRules')&&!body.includes('selene-lace-1')));
  console.log('PASS simulated Glimmer design, correction, rating, recall, erase');
  await p.click('#fitLive');
  await p.waitForSelector('#vDisplay canvas[data-surface=wardrobe]');
  assert(await p.isHidden('#laceFit'));
  assert.deepEqual(shaderErrors,[]);
  console.log('PASS studio example, walk, chat switch, release and return to wardrobe');
  // Two independently posed cameras for a separate, clothed model.
  // Rotate the portrait far enough to exercise the tilted-eye path.
  const captures=await p.evaluate(async s=>{
   const image=await createImageBitmap(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],{type:'image/png'}));
   function view(x,w,h,roll=0){
    const c=document.createElement('canvas'),g=c.getContext('2d');
    c.width=w;c.height=h;
    g.fillStyle='#ddd';g.fillRect(0,0,w,h);
    g.translate(w/2,h/2);g.rotate(roll);
    g.drawImage(image,x,0,w,h,-w/2,-h/2,w,h);
    return c.toDataURL('image/png').split(',')[1]
   }
   const clips={front:view(0,383,1024),side:view(384,335,1024),
    portrait:view(1112,424,518,.31),profile:view(1112,424,518,-.16)};
   image.close();return clips
  },sheet);
  const prior=await p.evaluate(()=>window.atelier.appearance()),postCount=writes.length;
  await p.click('#fitResetPhotos');await p.check('#fitAngles');
  for(const [k,v] of Object.entries(captures))await upload(k,Buffer.from(v,'base64'));
  await p.waitForFunction(()=>document.querySelectorAll('.sfAdded').length===4);
  await p.click('#fitAnalyze');
  await p.waitForFunction(()=>document.querySelector('#vPhotoPanel').getAttribute('aria-busy')==='false');
  assert(await p.isVisible('#fitPosed'),await p.textContent('#fitStatus'));
  assert(await p.isHidden('#fitSurface')&&await p.isHidden('#fitPreview'));
  await p.click('#fitLive');
  assert.match(await p.textContent('#fitStatus'),/Separate avatar.*3 cameras/);
  assert(await p.isVisible('#vDisplay canvas[data-surface=reconstructed]'));
  const {phantom}=await import('../mesh-fixture.mjs');
  const addStandingMesh=async buffer=>p.setInputFiles('#posed-mesh',{name:'test-private.glb',mimeType:'model/gltf-binary',buffer});
  await addStandingMesh(Buffer.alloc(36));
  await p.waitForFunction(()=>/GLB/.test(document.querySelector('#fitStatus').textContent));
  assert(await p.isHidden('#posed-remove'));
  await addStandingMesh(Buffer.from(phantom()));
  await p.waitForSelector('#posed-remove');
  const spanLabel=p.locator('#fitPosed .sfPrivacy').first();
  assert.match(await spanLabel.innerText(),/GNM Body.*paired leg/);
  const suggested=await spanLabel.innerText();
  await p.uncheck('#posed-gnm');
  assert.doesNotMatch(await spanLabel.innerText(),/GNM Body/);
  await p.check('#posed-gnm');
  assert.equal(await spanLabel.innerText(),suggested);
  await p.click('#fitPosed summary');
  const span=await spanLabel.innerText();
  await p.locator('#posed-rise').press('End');
  assert.notEqual(await spanLabel.innerText(),span);
  await p.click('#posed-reset');
  assert.equal(await spanLabel.innerText(),span);
  await p.selectOption('#posed-bottom','loose');await p.click('#fitReplace');
  assert.match(await p.textContent('#fitStatus'),/Separate avatar/);
  // Both missing and corrupt optional responses must leave the current
  // avatar intact. A real optional pack also exercises the rig swap.
  const packURL='**/avatar/GNM-Body.pack';
  for(const status of [204,200]){
   await p.route(packURL,r=>r.fulfill({status,body:status===204?'':'invalid'}));
   await p.click('#posed-native');
   await p.waitForFunction(()=>!document.querySelector('#posed-native').disabled);
   assert(!await p.isChecked('#posed-native'));
   assert.match(await p.innerText('#fitPosed'),/Native mesh unavailable/);
   await p.unroute(packURL)
  }
  if(process.env.SELENE_TEST_NATIVE==='1'){
   await p.check('#posed-native');
   await p.waitForFunction(()=>document.querySelector('#fitPosed').innerText.includes('Native mesh ready'));
   await p.click('#fitReplace');
   assert.match(await p.textContent('#fitStatus'),/Native GNM Body/);
   await p.click('#posed-reset');
   assert.match(await spanLabel.innerText(),/Native GNM Body/);
   await p.uncheck('#posed-native');await p.click('#fitReplace');
   assert.doesNotMatch(await p.textContent('#fitStatus'),/Native GNM Body/);
   console.log('PASS native GNM swap and return to transfer')
  }
  await p.click('#posed-remove');
  assert.match(await spanLabel.innerText(),/Photo fit/);
  await p.click('#fitResetPhotos');
  assert(await p.isHidden('#fitPosed')&&await p.isHidden('#fullGNM'));
  assert.equal(await p.locator('.sfAdded').count(),0);
  assert.deepEqual(await p.evaluate(()=>window.atelier.appearance()),prior);
  assert.equal(writes.length,postCount);
  console.log('PASS angled portraits, new body, allowances, isolated activewear and clearing');
  assert(writes.every(body=>!body.includes('test-private')&&!body.includes('data:image')&&!body.includes('landmarks')&&!body.includes('selene-gnm4')&&!body.includes('selene-source-1')));
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS local worker, full figure and face, pinned waist, clothing, save and reload, optional pack, isolation')
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,540));process.exitCode=1})

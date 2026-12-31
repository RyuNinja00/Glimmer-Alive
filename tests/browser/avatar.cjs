const assert=require('assert'),fs=require('fs');
(async()=>{
 const browser=await require('./launch.cjs')();
 try{
 const p=await browser.newPage({deviceScaleFactor:process.env.GLIMMER_TEST_DPR?Number(process.env.GLIMMER_TEST_DPR):1,viewport:{width:1420,height:930}});
 const errors=[],ext=[],live=process.argv.includes('live'),n=+process.argv[3];
 p.on('pageerror',e=>{console.log(e.message,e.stack?.split('\n').slice(0,2));errors.push(e.message)});
 p.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,200))});
 p.on('dialog',d=>d.accept());
 p.on('request',r=>{if(!/^(http:\/\/127\.0\.0\.1:|blob:|data:)/.test(r.url()))ext.push(r.url().split(':')[0])});
 p.setDefaultTimeout(20000);
 await p.goto(process.argv[2]);await p.waitForFunction(()=>!!state&&!busy);
 const gpu=label=>{try{console.log(label,require('child_process').execFileSync('nvidia-smi',['--query-gpu=memory.free','--format=csv,noheader'],{windowsHide:true}).toString().trim())}catch{console.log('GPU counters unavailable')}};gpu('Free before avatar');
 await p.click('[data-tab=atelier]');
 await p.waitForFunction(()=>document.querySelector('#vInfo').textContent.startsWith('VRM')||document.querySelector('#vInfo').classList.contains('error'));
 const info=await p.textContent('#vInfo');console.log('panel',info);assert(info.startsWith('VRM'));
 const snap=async name=>{await p.waitForTimeout(450);await p.locator('#vStage').screenshot({path:'scratch/close'+name+'.png'})};
 const display=await p.locator('#vDisplay canvas').evaluate(c=>{const g=c.getContext('webgl2');return g.getParameter(g.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL||g.RENDERER)});
 console.log(display); assert(display);gpu('Free after avatar');
 await snap('first');
 await p.click('#vDetail');assert.equal(await p.getAttribute('#vDetail','aria-pressed'),'true');
 await snap('portrait-detail');
 await p.click('#vZoom');assert.equal(await p.getAttribute('#vDetail','aria-pressed'),'false');
 await snap('full');await p.click('#vZoom');
 await p.check('#vEnable');
 await p.click('[data-tab=chat]');await p.waitForSelector('#vDock canvas');
 await snap('dock');
 await p.click('[data-tab=atelier]');
 const fields=()=>p.evaluate(()=>Object.fromEntries([...document.querySelectorAll('[id^=field-]')].map(e=>[e.id.slice(6),e.value])));
 const ask=async q=>{
  await p.fill('#vBrief',q);await p.click('#vAsk');await p.waitForFunction(()=>!busy,null,{timeout:100000});
  console.log('decision',await p.textContent('#vInfo'),JSON.stringify(await fields()),(await p.textContent('#vWhy')).slice(0,120));
  assert((await p.textContent('#vInfo')).includes('Preview'));
 };
 await ask(n>=4?'Try broader shoulders and amber eyes with an elegant jacket. Choose the other details.':n>=3?'Design an outfit with an embroidered fern motif, for a walk in my garden. Pick the rest yourself.':'A warm playful smile and a thoughtful tilt for a quiet evening. Pick your own style.');
 await p.click('#vKeep');await p.waitForTimeout(280);const selected=await fields();
 await p.reload();await p.waitForFunction(()=>!!state&&!busy);await p.click('[data-tab=atelier]');await p.waitForSelector('#field-expression');assert.deepEqual(await fields(),selected);
 await p.setInputFiles('#vFile',{name:'invalid.vrm',mimeType:'application/octet-stream',buffer:Buffer.alloc(29)});
 await p.waitForFunction(()=>document.querySelector('#vInfo').className==='error');assert.deepEqual(await fields(),selected);
 await p.setInputFiles('#vFile',process.env.APP_UNDER_TEST+'/avatar/selene.vrm');
 await p.waitForFunction(()=>document.querySelector('#vModels').value!=='mira');await p.waitForTimeout(200);
 await p.click('#vRemove');await p.waitForFunction(()=>document.querySelector('#vModels').value==='mira');
 if(n>=2){
 for(const [garment,hair,item,color] of [['jacket','bob','pearls','forest'],['wrap_dress','bun','scarf','midnight'],['sweater','waves','moon_pin','plum']]){
  await p.selectOption('#field-garment',garment);await p.selectOption('#field-hairstyle',hair);await p.selectOption('#field-jewelry',item);await p.selectOption('#field-fabric',color);await p.click('#vZoom');await snap(garment);await p.click('#vZoom')
 }
 await p.click('#vUndo');assert.equal((await fields()).fabric,'midnight');
 }
 if(n>=3){
 await p.selectOption('#field-motif','stars');await p.selectOption('#field-fabric','plum');await p.selectOption('#field-hairstyle','waves');await p.selectOption('#field-border','stitched');
 await snap('stars');
 const original=await p.locator('#vSwatch').evaluate(c=>c.toDataURL());
 await p.selectOption('#field-motif','fern');await p.selectOption('#field-fabric','forest');await p.selectOption('#field-garment','jacket');
 assert.notEqual(original,await p.locator('#vSwatch').evaluate(c=>c.toDataURL()));await snap('fern');
 const dl=await Promise.all([p.waitForEvent('download'),p.click('#vExportTile')]);const data=fs.readFileSync(await dl[0].path());assert(data.readUInt32BE(16)===1024&&data.readUInt32BE(20)===1024);
 console.log('pattern changed, PNG 1024 OK');
 }
 if(n>=4){
 await p.click('#vZoom');
 for(const [shoulders,waist,hips,jaw,eyes,headShape] of [['broad','fitted','full','broad','amber','wide'],['slim','relaxed','slim','soft','violet','narrow']]){
 for(const [k,val] of Object.entries({shoulders,waist,hips,jaw,eyes,headShape}))await p.selectOption('#field-'+k,val);
 await snap(shoulders);
 await p.selectOption('#field-garment',shoulders==='slim'?'wrap_dress':'jacket');
 for(const pose of ['sit','lean','walk','reach','stand']){await p.selectOption('#vFit',pose);await snap(shoulders+pose)}
 }
 await p.selectOption('#field-headShape','wide');await p.click('#vUndo');assert.equal((await fields()).headShape,'narrow');await p.click('#vZoom');
 await snap('eyes');console.log('face & fit endpoints, undo OK')
 }
 if(n>=5){
 await p.selectOption('#field-eyes','amber');await p.selectOption('#rule-eyes','pin');
 await p.selectOption('#field-fabric','forest');await p.selectOption('#vTarget','fabric');await p.click('#vLike');assert((await p.textContent('#vRatings')).includes('forest'));
 await p.click('#vAlbum summary');await p.fill('#vTitle','My garden');const fav=await fields();await p.click('#vStar');
 await p.selectOption('#field-fabric','rose');await p.locator('#vShelf button').first().click();assert.deepEqual(await fields(),fav);
 await p.selectOption('#vStyle','please');await ask('Try a new formal style with violet eyes, using what you know about my likes.');assert.equal((await fields()).eyes,'amber');
 assert.doesNotMatch(await p.textContent('#vWhy'),/\bviolet eyes\b/i);
 await p.selectOption('#vInitiative','invite');await p.click('#vKeep');await p.waitForTimeout(350);
 const kept=await fields();await p.reload();await p.waitForFunction(()=>!!state&&!busy);await p.click('[data-tab=atelier]');await p.waitForSelector('#field-expression');assert.deepEqual(await fields(),kept);
 assert.equal(await p.inputValue('#rule-eyes'),'pin');assert((await p.textContent('#vShelf')).includes('My garden'));assert((await p.textContent('#vRatings')).includes('forest'));
 console.log('pin, preference and restored favorite OK');
 let invite=null;
 p.on('request',r=>{if(r.url().endsWith('/api')&&r.method()==='POST'){const d=r.postDataJSON();if(d.op==='style_plan')invite=d}});
 await p.click('[data-tab=chat]');
 const sayChat=async q=>{await p.fill('#msg',q);await p.click('#send');await p.waitForFunction(()=>!busy&&document.getElementById('msg').value==='',null,{timeout:120000})};
 await sayChat('Which color are your eyes and what are you wearing now? One short sentence please.');
 const line=await p.evaluate(()=>state.history.at(-1).reply);console.log('grounding',line.slice(0,165));assert.equal(invite,null);if(live)assert(/amber/i.test(line));
 await sayChat('Pick an outfit for our sunset walk. One short sentence.');
 assert(invite?.taste?.partnerLikes?.includes('fabric=forest'));assert(!invite.choices.eyes&&!invite.choices.shoulders);assert(invite.taste.lastThree.length>0);
 await p.click('[data-tab=atelier]');console.log('initiative',await p.textContent('#vInfo'),JSON.stringify(await fields()));
 assert((await p.textContent('#vInfo')).includes('Glimmer chose'));assert.equal((await fields()).eyes,'amber');assert.equal((await fields()).shoulders,kept.shoulders);assert.notEqual((await fields()).garment,kept.garment);gpu('Free in Chat');await p.click('#vUndo');assert.deepEqual(await fields(),kept);
 await p.click('#vClearVotes');await p.click('#vClearPicks');assert(!(await p.textContent('#vRatings')).includes('forest'));
 await p.click('#vSettings > details:last-of-type summary');await p.click('#vForget');await p.waitForFunction(()=>!document.querySelector('#vEnable').checked);
 assert.equal((await fields()).eyes,'original');assert.equal(await p.inputValue('#vInitiative'),'manual');
 console.log('initiative, live appearance, undo and clear OK');
 }
 // NEXT
 await p.setViewportSize({width:390,height:860});await p.waitForTimeout(200);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert(!errors.length&&!ext.length);
 console.log('PASS Stage',n,live?'local Studio':'fake')
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,480),e.stack.split('\n').filter(x=>x.includes('avatar.cjs')).at(-1));process.exit(1)})


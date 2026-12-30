// Continue the live Freeform run in a new tab with the saved skinned import.
const assert=require('node:assert/strict');
(async()=>{
 const browser=await require('./launch.cjs')();
 try{
  const p=await browser.newPage({viewport:{width:1300,height:940}});
  const calls=[],errors=[],saves=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{
   if(r.url().endsWith('/wardrobe')&&r.request().postDataJSON()?.op==='save')saves.push(r)
  });
  p.on('request',r=>{
   if(!/^(http:\/\/127\.0\.0\.1:|blob:|data:)/.test(r.url()))errors.push('unexpected external request');
   if(r.url().endsWith('/api')&&r.postDataJSON().op==='style_plan')calls.push(r.postDataJSON())
  });
  const open=async()=>{
   await p.waitForFunction(()=>!!state&&!busy);
   await p.click('[data-tab=atelier]');
   await p.waitForSelector('#vMaterial');
   assert.equal(await p.inputValue('#rule-eyes'),'pin');
   assert.equal(await p.inputValue('#field-eyes'),'amber')
  };
  await p.goto(process.argv[2]);await open();
  await p.click('#vPattern summary');await p.check('#vAutomaticPatterns');
  await p.selectOption('#vInitiative','evolve');await p.click('#vKeep');
  await p.waitForFunction(()=>document.querySelector('#vInfo').textContent.startsWith('Saved for this model.'));
  const look=()=>p.evaluate(()=>window.atelier.appearance());
  const prior=await look();saves.length=0;
  await p.click('[data-tab=chat]');
  const messages=['What is a peaceful sound?','Tell me about a quiet garden.','Which flower would you grow?'];
  for(const [i,text] of messages.entries()){
   await p.fill('#msg',text+' One short sentence please.');await p.click('#send');
   await p.waitForFunction(n=>!busy&&state.history.length===n&&state.history.at(-1).reply.trim(),i+1,{timeout:480000});
   assert.equal(calls.length,i===2?1:0)
  }
  const decision=await p.textContent('#vHint');
  assert.match(decision,/^(New look|Kept this look)/);
  assert(calls[0].evolve&&!calls[0].originate&&calls[0].choices.panels&&!calls[0].choices.eyes);
  const after=await look();
  assert.equal(after.eyes,'amber');
  const cadence=await p.textContent('#vCadence');
  assert.match(cadence,/in ([3-9]|1[0-2])\./);
  if(!saves.length)await p.waitForResponse(r=>r.url().endsWith('/wardrobe')&&r.request().postDataJSON()?.op==='save');
  assert.equal(saves.length,1);
  const saved=await saves[0].json();
  assert(!saved.error&&Number.isInteger(saved.revision));
  await p.reload();await open();
  assert.deepEqual(await look(),after);assert.equal(await p.textContent('#vCadence'),cadence);
  assert.deepEqual(errors,[]);
  const changes=Object.keys(after).filter(k=>after[k]!==prior[k]);
  console.log('PASS live autonomous decision after three Chat replies, pinned eyes and reload',
   decision.split(' · ')[0],changes.join(', '),cadence.split('Next check ')[1])
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.split('http:')[0].slice(0,240));process.exit(1)})

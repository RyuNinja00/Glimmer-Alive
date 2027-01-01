// A separate temporary wardrobe and a deterministic model, never a real profile.
const assert=require('node:assert/strict');
(async()=>{
 const browser=await require('./launch.cjs')();
 try{
  const p=await browser.newPage({viewport:{width:1250,height:820}});
  p.setDefaultTimeout(70000);
  const plans=[],errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{
   if(r.postData()?.includes('"constructionRules"'))plans.push(JSON.parse(r.postData()))
  });
  const set=(id,v)=>p.locator('#'+id).evaluate((el,v)=>{
   if(typeof v==='boolean')el.checked=v;else el.value=v;
   el.dispatchEvent(new Event('change'))
  },v);
  async function open(){
   await p.waitForFunction(()=>!!state&&!busy);
   await p.click('[data-tab=atelier]');
   await p.waitForSelector('#field-waist',{state:'attached'});
   if(await p.textContent('#vPose')==='Pause')await p.click('#vPose');
   await p.click('#vPhoto summary');await p.click('#fitExample');
   await p.waitForSelector('#vDisplay canvas[data-surface=reconstructed]');
   await p.click('#laceFit summary');
  }
  await p.goto(process.argv[2]);await open();
  assert.equal(await p.inputValue('#studioBust'),'100');
  assert.equal(await p.inputValue('#studioSolver'),'4');
  await set('studioSolver',0);
  await p.waitForFunction(()=>document.querySelector('#solverStatus').textContent==='XPBD');
  await p.click('#solverMeasure');
  await p.waitForFunction(()=>document.querySelector('#solverStatus').textContent.includes('posed frames/s'));
  assert.equal(await p.isDisabled('#studioSolver'),false);
  await set('studioBust',50);await set('studioMotion',false);
  await p.click('#studioRelaxed');
  assert.equal(await p.inputValue('#studioBust'),'128');
  assert.equal(await p.inputValue('#studioFullness'),'26');
  assert.equal(await p.inputValue('#studioDrop'),'48');
  assert(!await p.isChecked('#studioMotion'));
  await p.click('#studioReset');
  assert(await p.isChecked('#studioMotion'));
  await set('studioBust',135);await set('studioWidth',31);await set('studioDrop',-18);await set('studioFullness',40);await set('studioSpacing',23);await set('studioMotion',false);
  await p.click('#laceTeal');
  assert.match(await p.textContent('#sewFit'),/^10 attached pieces/);
  await p.check('#studioDrape');
  assert.match(await p.textContent('#sewFit'),/^11 attached pieces/);
  await p.uncheck('#studioDrape');
  assert.match(await p.textContent('#sewFit'),/^10 attached pieces/);
  await p.check('#studioDrape');await p.click('#sewLike');
  await p.waitForSelector('#sewSaved option',{state:'attached'});
  await p.click('#sewAuto');await p.waitForFunction(()=>document.querySelector('#sewAuto').checked);
  await set('vEnable',true);await set('vAutomaticPatterns',true);await set('vInitiative','invite');
  await set('rule-panels','free');await set('rule-garment','free');await set('rule-fabric','free');
  await p.click('#vKeep');await p.waitForTimeout(400);
  await p.reload();await open();
  assert(!await p.isChecked('#studioDrape'));
  assert(await p.isChecked('#sewAuto'));assert(await p.isChecked('#vEnable'));
  assert.equal(await p.inputValue('#studioBust'),'135');
  for(const [key,value] of Object.entries({Width:31,Drop:-18,Fullness:40,Spacing:23}))assert.equal(await p.inputValue('#studio'+key),String(value));
  assert(!await p.isChecked('#studioMotion'));
  await p.click('#sewRecall');assert.equal(await p.inputValue('#sew-bodice'),'corset');
  await set('rule-fabric','pin');
  await p.click('#sewAsk');
  assert.match(await p.textContent('#laceMessage'),/permissions/);
  await set('rule-fabric','free');
  // Hold a valid response until the selected fitting has changed.
  let release;
  const gate=new Promise(r=>{release=r});
  const hold=async route=>{await gate;await route.continue()};
  await p.route('**/api',hold);
  await p.click('#sewAsk');
  await p.waitForFunction(()=>busy);
  await set('sew-neckline','scoop');
  release();await p.waitForFunction(()=>!busy);
  await p.unroute('**/api',hold);
  assert.equal(await p.inputValue('#sew-neckline'),'scoop');
  assert.equal(plans.length,1);plans.length=0;
  await p.click('[data-tab=chat]');
  const invite=(text,mode='chat')=>p.evaluate(d=>window.atelier.after(d),{text,mode});
  await invite('Design a new outfit.','private');await invite('Do not design a new outfit.');
  assert.equal(plans.length,0);
  await invite('Design a new outfit from scratch.');
  await p.waitForFunction(()=>!busy&&document.querySelector('#sew-bodice').value==='separates');
  assert.equal(await p.inputValue('#studioBust'),'135');
  for(const [key,value] of Object.entries({Width:31,Drop:-18,Fullness:40,Spacing:23}))assert.equal(await p.inputValue('#studio'+key),String(value));
  assert(!JSON.stringify(plans[0]).includes('studioShape'));
  assert.equal(plans.length,1);assert(plans[0].taste.likes.includes('bodice=corset'));
  assert(!plans[0].choices.bodice.includes('corset'));
  assert(!JSON.stringify(plans[0]).includes('selene-lace-1'));
  assert.equal((await p.evaluate(()=>window.atelier.appearance())).garment,'separates leggings');
  assert.deepEqual(errors,[]);
  console.log('PASS persisted fitting and opt-in, pin, private and negative prompts, automatic Chat design')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

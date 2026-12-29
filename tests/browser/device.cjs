const assert=require('assert');
(async()=>{
 const browser=await require('./launch.cjs')();
 try{
 const p=await browser.newPage({deviceScaleFactor:process.env.GLIMMER_TEST_DPR?Number(process.env.GLIMMER_TEST_DPR):1,viewport:{width:1380,height:1000}});
 const live=process.argv[3]==='live',errors=[],leaks=[],calls=[];
 await p.route('**/*',async r=>{
   let u=new URL(r.request().url());
   if(u.hostname!=='127.0.0.1'){leaks.push(u.hostname);return r.abort()}
   if(u.pathname==='/handy'){
    const d=r.request().postDataJSON();if(d.op==='wire')calls.push(d.path);
   }
   return r.continue()
 });
 p.setDefaultTimeout(live?90000:8500);
 p.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message.slice(0,160))});
 p.on('console',msg=>{if(msg.type()==='error')console.log('console',msg.text().replaceAll(process.argv[2],'[link]').slice(0,150))});
 p.on('dialog',d=>d.accept());
 await p.goto(process.argv[2]);await p.waitForFunction(()=>!busy&&!!state);
 await p.click('[data-tab=atelier]');await p.waitForSelector('#field-garment');await p.check('#vEnable');
 // A software WebGL frame can take longer than a synthetic reply. Keep the
 // avatar visible and its settings live while testing event order on Linux.
 if(process.platform!=='win32')await p.click('#vPose');
 await p.selectOption('#vInitiative','often');await p.selectOption('#field-fabric','forest');await p.click('#vKeep');await p.waitForTimeout(300);
 const stable=await p.evaluate(()=>JSON.stringify(window.atelier.appearance()));
 assert(stable.includes('forest'));
 let plans=0;p.on('request',r=>{if(r.url().endsWith('/api')&&r.method()==='POST'&&r.postDataJSON().op==='style_plan')plans++});
 const open=async()=>{
  await p.check('#adult');await p.click('#enter');await p.click('#loadDevice');
  const frame=await (await p.waitForSelector('#liveMount iframe')).contentFrame();
  await frame.waitForSelector('#handy_key');await p.waitForTimeout(220);
  console.log('panel:',await frame.textContent('#notice'));
  assert.equal(await p.textContent('#deviceState'),'Locked · no motion');
  return frame
 };
 await p.click('[data-tab=close]');let f=await open();
 await p.screenshot({path:'scratch/va25-adaptive-room.png'});
 
 assert.equal(calls.length,0);
 const setup=async transport=>{
  await f.fill('#handy_key','test-key');await f.selectOption('#handy_transport',transport);await f.fill('#handy_appid','app-test');
  await f.fill('#handy_maxspeed','33');await f.fill('#handy_floor','22');await f.fill('#handy_ceil','71');await f.fill('#handy_safeword','copper');
 };
 const arm=async(mode='glimmer')=>{
  await f.check('#ready');await f.click('#'+mode);
  await f.waitForFunction(()=>document.querySelector('#lock').textContent.toLowerCase().includes('arm')||document.querySelector('#lock').textContent==='Manual');
 };
 const send=async q=>{
  await p.fill('#whisper',q);await p.click('#privateForm button')
 };
 const stopped=async()=>{await f.waitForFunction(()=>document.querySelector('#lock').textContent==='Locked');await p.waitForFunction(()=>!busy)};
 const wait=async()=>{await p.waitForFunction(()=>!busy);await p.waitForTimeout(300)};
 const confirm=async()=>{
  await f.waitForSelector('#handy_calib_next');await p.screenshot({path:'scratch/va25-sessiongate.png'});await f.click('#handy_calib_next',{timeout:2600})
 };
 if(process.argv.includes('init'))return;
 await setup('hsp');await f.click('#handy_test');await f.waitForFunction(()=>document.querySelector('#handy_status').textContent.includes('connected'));
 await f.click('#store summary');await f.check('#remember');await arm();
 await send(live?'Use a single hidden Handy tag for the available teasing act at intensity 0.2 with a duration of 10 seconds now, plus one short sentence.':'violet-puzzle');
 await wait();
 console.log('output',await p.locator('#exchange p').last().textContent({timeout:3000}),'notice',await f.textContent('#notice'));
 assert(!calls.includes('/hsp/play'));await confirm();
 await f.waitForFunction(()=>window.handyAdaptive.actEngine.running);await p.waitForTimeout(750);
 console.log('playing',calls.slice(-8));assert(calls.includes('/hsp/add')&&calls.includes('/hsp/play'));
 await f.click('[data-steer=hold]');
 await f.click('[data-fb=love]');
 await p.click('#deviceStop');await stopped();
 assert(calls.includes('/hsp/stop'));
 assert(!await f.evaluate(()=>handyAdaptive.active()));

 if(!live){
  await arm();await send('slow reply');await p.waitForFunction(()=>busy);
  await p.click('#deviceStop');await stopped();
  const count=()=>calls.filter(p=>p==='/hsp/play').length;
  assert.equal(count(),1,'delayed reply restarted motion');
  await arm();await send('ordinary test');await wait();await f.waitForFunction(()=>handyAdaptive.actEngine.running);
  await send('there is a copper sign on my wall');await stopped();assert(!await f.evaluate(()=>handyAdaptive.active()));
  await p.click('#leaveRoom');await p.waitForTimeout(300);
  f=await open();
  assert.equal(await f.inputValue('#handy_key'),'');assert.equal(await f.inputValue('#handy_appid'),'');
  assert.equal(await f.inputValue('#handy_ceil'),'71');assert.equal(await f.inputValue('#handy_safeword'),'copper');
  for(const transport of ['hdsp','hssp']){
   await setup(transport);await arm('manual');
   const n=calls.length;
   await send('motion request in manual mode');await wait();assert.equal(calls.length,n);
   await f.click('#handy_play');if(transport==='hdsp')await confirm();
   await f.waitForFunction(()=>handyAdaptive.actEngine.running);await p.waitForTimeout(780);
   console.log('transport',transport,await f.textContent('#notice'),calls.slice(-6));
   assert(calls.includes(transport==='hdsp'?'/hdsp/xpt':'/hssp/play'));
   await f.click('#handy_stop');await stopped()
  }
  await f.selectOption('#handy_transport','hsp');await arm();await send('slow reply');await p.waitForFunction(()=>busy);
  await p.fill('#whisper','copper');await p.press('#whisper','Enter');await stopped();
  assert(!await f.evaluate(()=>handyAdaptive.active()));
  await arm('manual');await send('slow reply');await p.waitForFunction(()=>busy);
  await p.fill('#whisper','copper');await p.press('#whisper','Enter');await stopped();
  await arm('manual');
  await f.click('#options summary');
  await f.evaluate(()=>{for(let el=document.querySelector('#handy_cal_start');el;el=el.parentElement)if(el.tagName==='DETAILS')el.open=true});
  await f.click('#handy_cal_start');await f.click('#handy_calib_next');
  await p.waitForTimeout(480);assert(calls.slice(-3).includes('/hdsp/xpt'),'calibration did not begin');
  await f.click('#handy_calib_cancel');await stopped();assert(!await f.evaluate(()=>handyAdaptive.calib.active));
  console.log('v3 calibration and cancel passed');
  await f.click('#options summary');
  await f.selectOption('#handy_transport','hdsp');await arm();await send('pattern sample');await wait();await p.waitForTimeout(470);
  console.log('pattern',calls.slice(-5),await f.textContent('#notice'));
  assert(calls.includes('/hamp/start'));
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden});
  await stopped();assert(!await f.evaluate(()=>handyAdaptive.active()));
  await arm();await f.press('#brake','Escape');await stopped();
  await p.click('#leaveRoom');await p.waitForTimeout(350);f=await open();
  await setup('hsp');await f.fill('#handy_key','fault-key');
  await f.fill('#handy_ceil','10');await f.check('#ready');await f.click('#glimmer');
  assert((await f.textContent('#notice')).includes('ceiling'));assert.equal(await f.textContent('#lock'),'Locked');
  await f.fill('#handy_ceil','59');await arm();await send('ordinary request');await wait();await confirm();
  await f.waitForFunction(()=>handyAdaptive.actEngine.running);await p.click('#deviceStop');
  await f.waitForSelector('#ack');assert((await p.textContent('#deviceState')).includes('unconfirmed'));
  assert(await f.isDisabled('#glimmer'));
  await f.click('#ack');await stopped();
  assert(!await f.isChecked('#ready'));assert(!await f.evaluate(()=>handyAdaptive.active()));
  console.log('invalid limits and unconfirmed STOP require intervention');
  console.log('HAMP pattern, hidden tab, Escape and manual generation stop passed');
  console.log('STOP during generation, native STOP, typed custom safeword, saved limits and manual-only isolation passed')
 }

 await p.click('#leaveRoom');
 assert(!await p.locator('#liveMount iframe').count());
 assert(!errors.length&&!leaks.length);
 assert.equal(plans,0);assert.equal(await p.evaluate(()=>JSON.stringify(window.atelier.appearance())),stable);console.log('No style writes triggered by private context');
 console.log('browser PASS',live?'live model':'simulated responses',calls.length,'requests, external',leaks.length)
 }finally{await browser.close()}
})().catch(e=>{console.log('failure',e.message.slice(0,720),e.stack.split('\n').filter(x=>x.includes('device.cjs')).at(-1));process.exit(1)});


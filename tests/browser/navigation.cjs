const {chromium}=require('playwright');
const assert=require('assert');
(async()=>{
const browser=await require('./launch.cjs')();
try{
const p=await browser.newPage({viewport:{width:1240,height:845}});
p.setDefaultTimeout(9500);
let errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
p.on('dialog',d=>d.accept());
await p.goto(process.argv[2]);await p.waitForFunction(()=>!busy&&!!state);
const click=async sel=>{await p.click(sel);await p.waitForFunction(()=>!busy)};
const btn=async n=>{await p.getByRole('button',{name:n,exact:true}).first().click();await p.waitForFunction(()=>!busy)};
const tab=async k=>click('[data-tab="'+k+'"]');

await p.screenshot({path:'scratch/main20.png'});
for(const k of ['scene','memory','profile','together','journal','history','work','data','pilot'])await tab(k);
await btn('Start local pilot');
await p.fill('#pilotReview','Synthetic week 1.');await click('#saveReview');
assert((await p.textContent('#reviews')).includes('Synthetic week'));
await tab('close');await click('#adult');await click('#enter');
await p.locator('#room details summary').first().click();await p.fill('#wishes','Synthetic opaque code 82');await click('#storeWishes');
assert(await p.evaluate(()=>!JSON.stringify(state).includes('opaque code 82')));
await p.screenshot({path:'scratch/room20.png'});
await click('#leaveRoom');await click('#adult');await click('#enter');await click('#loadWishes');
assert.equal(await p.inputValue('#wishes'),'Synthetic opaque code 82');await click('#forgetWishes');
await tab('chat');
for(const error of ['Busy GPU','Offline','Wrong session','Unloaded model','Stream lost']){
 await p.route('**/api',async r=>{
  if(error==='Offline')return r.abort();
  if(error==='Wrong session')return r.fulfill({status:403});
  if(error==='Busy GPU')return r.fulfill({status:409});
  return r.fulfill({status:200,body:(error==='Stream lost'?'{"part":"hello"}\n':'')+JSON.stringify({error})+'\n'})
 },{times:1});
 await p.fill('#msg','Draft '+error);await click('#send');assert.equal(await p.inputValue('#msg'),'Draft '+error);
}
await click('#sync');assert.equal(await p.inputValue('#msg'),'Draft Stream lost');await click('#send');assert.equal(await p.inputValue('#msg'),'');
await tab('pilot');assert((await p.textContent('#progress')).includes('1 / 200'));
await tab('journal');for(const k of ['backgroundMode','pauseAll','natural','spaceOut'])await click('#'+k);
await tab('work');await click('#toolsOff');assert(await p.evaluate(()=>state.toolsOff));
await p.setViewportSize({width:398,height:828});
for(const k of ['chat','scene','memory','profile','close','journal','pilot']){await tab(k);console.log(k,await p.evaluate(()=>document.documentElement.scrollWidth))}
await p.screenshot({path:'scratch/mobile20.png'});console.log('Pilot, wishes, timing, Workshop toggle, five draft failures, sync and retry OK');
assert.equal(errors.length,0);
}finally{await browser.close()}
})().catch(e=>{console.error(e.message.split('Call log:')[0]);process.exit(1)});

const {chromium}=require('playwright');
const assert=require('assert'),fs=require('fs');
(async()=>{
const browser=await require('./launch.cjs')();
try{
const p=await browser.newPage({viewport:{width:1220,height:860}});
p.setDefaultTimeout(25000);
let errors=[],external=[];
p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
p.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:')&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))external.push(r.resourceType())});
await p.goto(process.argv[2]);await p.waitForFunction(()=>!busy&&!!state);
const btn=n=>p.getByRole('button',{name:n,exact:true}).first();
await p.click('[data-tab="together"]');await p.waitForFunction(()=>!busy);await p.click('[data-tab=close]');await p.check('#adult');await p.click('#enter');await p.click('#motion summary');
await p.fill('#whisper','I would like gentle affection today. Do you have a favorite way of feeling close? One short sentence.');await btn('Send privately').click();
await p.waitForSelector('#exchange p');
await btn('Ask for a tempo').click();await p.waitForFunction(()=>!busy);
console.log('suggestion',await p.locator('#motion p').last().textContent());
await p.locator('#motion select').last().selectOption('gentle');
await btn('Preview 15 seconds').click();
console.log('preview',await p.locator('#motion p').last().textContent());
const [dl]=await Promise.all([p.waitForEvent('download'),btn('Export .funscript').click()]);
const a=JSON.parse(fs.readFileSync(await dl.path())).actions;assert(a.length>3&&a.every((v,i)=>v.pos>=20&&v.pos<=80&&(!i||Math.abs(v.pos-a[i-1].pos)*1000<=(v.at-a[i-1].at)*140)));
await btn('Show extension cue').click();assert((await p.locator('#motion p').last().textContent()).includes('<handy act='));
await btn('Like this rhythm').click();
await p.locator('#motion input[type=file]').setInputFiles({name:'library.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({acts:{custom:{rate:{mean:1},amp:{mean:42},center:{mean:58},motifs:[]}}}))});
await p.waitForFunction(()=>document.querySelector('#motion select').value==='custom');await btn('Preview 15 seconds').click();await btn('Less like this').click();
await p.click('#leaveRoom');
assert(await p.evaluate(()=>room.length===0&&!window.motionFeedback&&!$('#exchange').textContent&&!$('#whisper').value));
await p.click('[data-tab=chat]');
await p.evaluate(()=>{Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{throw Error('denied')}})});
for(let i=0;i<20;i++){await p.click('#dictate');await p.waitForFunction(()=>$('#micStatus').textContent.includes('unavailable'))}
const latency=await p.evaluate(async()=>{
 const samples=[];if(!audioCtx)audioCtx=new AudioContext();await audioCtx.resume();
 for(let i=0;i<50;i++){
  playing=audioCtx.createBufferSource();playing.buffer=audioCtx.createBuffer(1,48000,48000);playing.connect(audioCtx.destination);
  const source=playing;const stop=new Promise(ok=>source.onended=ok);source.start();const t=performance.now();silence();await stop;samples.push(performance.now()-t);
 }return samples.sort((a,b)=>a-b)[47]
});
console.log('50 stop-to-ended p95',latency,'ms. 20 denied microphone runs. Errors/external',errors.length,external.length);assert(!errors.length&&!external.length&&latency<250)
}finally{await browser.close()}
})().catch(e=>{console.error(e.message.split('Call log:')[0]);process.exit(1)});

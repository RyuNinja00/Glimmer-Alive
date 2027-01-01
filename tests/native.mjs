// Standalone real-time walk on one unmodified renderer. Local Playwright
// interception serves only the sample, the viewer modules and this fixture.
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import {resolve,join} from 'node:path';
import {readFileSync,writeFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const {values:o}=parseArgs({options:{
 root:{type:'string',default:'.'},dur:{type:'string',default:'10'},runs:{type:'string',default:'3'},
 modes:{type:'string',default:'0,4,10,30'},drape:{type:'boolean'},software:{type:'boolean'},
 native:{type:'boolean'},profile:{type:'string'},garment:{type:'boolean'},sport:{type:'boolean'},layers:{type:'boolean'}
}});
assert([o.garment,o.sport,o.drape,o.layers,o.native].filter(Boolean).length<=1,'Choose one outfit');
const base=resolve(o.root,'Companion-2.5/avatar');
const browser=await chromium.launch({channel:process.env.GLIMMER_TEST_CHROMIUM?undefined:'chromium',
 executablePath:process.env.GLIMMER_TEST_CHROMIUM,
 args:o.software?['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader']:['--enable-gpu']});
try{
 const p=await browser.newPage({viewport:{width:720,height:900}});
 p.on('pageerror',err=>console.error(err.message));
 p.on('console',msg=>{if(msg.type()==='error')console.error(msg.text().slice(0,300))});
 await p.route('**/*',async r=>{
  const url=new URL(r.request().url()),key=url.pathname.slice(1);
  if(url.origin!=='http://127.0.0.1')return r.abort();
  if(key==='')return r.fulfill({contentType:'text/html',body:'<!doctype html><body style="margin:0"></body>'});
  if(o.native&&key==='GNM-Body.pack'){
   const home=process.env.SELENE_GNM_HOME||join(homedir(),'.selene-gnm-v4');
   return r.fulfill({path:join(home,key),contentType:'application/octet-stream'})
  }
  if(key==='scene.js')return r.fulfill({contentType:'text/javascript',body:readFileSync(new URL('studio-scene.mjs',import.meta.url))});
  if(!/^(?:[a-z0-9-]+\.js|selene-studio\.(?:json|png))$/.test(key))return r.abort();
  return r.fulfill({path:join(base,key)})
 });
 await p.goto('http://127.0.0.1/');
 const info=await p.evaluate(async o=>{
  const {loadStudio}=await import('/scene.js');
  const get=async type=>await (await fetch('/selene-studio.'+type)).blob();
  const pack=o.native?await (await import('/native-body.js')).decodeBody(await (await fetch('/GNM-Body.pack')).arrayBuffer()):null;
  const ctx=await loadStudio('/',await get('png'),JSON.parse(await (await get('json')).text()),o.drape,
   o.garment||o.layers?{material:'linen',ease:8,grain:0,layers:o.layers?2:1}:undefined,o.sport,pack);
  const {live,T,view,motion}=ctx;
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setSize(720,900);document.body.append(renderer.domElement);
  const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
  const webgl=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  const a=adapter?.info;
  const physics=live.physics;
  const target={weights:{},roll:0,pitch:0};
  window.testWalk=async(mode,duration,warm)=>{
   if(warm){
    await physics.pending;
    await physics.enable(mode,o.software);
    if(mode&&!physics.stats.status.startsWith('NeDO'))throw Error(physics.stats.status)
   }
   const stats=physics.stats;
   const state=window.walk??={a:view.presence(()=>.42,true),clock:{}};
   const frames=[],poses=[],reads=[],render=[],kernels=[],workers=[],poll=()=>new Promise(requestAnimationFrame);
   let contactEvents=0,peakMM=0,residualMM=0,interruptions=0,serial;
   let last=state.last,first,previous=stats.steps,accepted=0,eligible=0;
   const start={...stats};
   do{
    const ts=await poll();
    if(!motion.frameDue(state.clock,ts,true))continue;
    const now=performance.now();
    if(previous!==stats.steps){
     reads.push(stats.ms);
     if(stats.kernelMS)kernels.push(stats.kernelMS);
     if(stats.workerMS)workers.push(stats.workerMS);
     if(state.stale===stats.stale)accepted+=stats.accepted;
     previous=stats.steps
    }
    state.stale=stats.stale;
    const delta=last?ts-last:16.67;
    if(first===undefined)first=now;
    else frames.push(now-state.now);
    state.now=now;
    const blink=view.advancePresence(state.a,delta>250?(delta<2000?.075:0):Math.min(delta*.001,.1),target,0,0,0,false);
    last=state.last=ts;
    if(!physics.pending)eligible++;
    live.pose(state.a,{expression:'auto'},'walk',false,blink,true);
    const end=performance.now();
    if(serial!==undefined&&live.motion?.serial!==serial)interruptions++;
    serial=live.motion?.serial;
    renderer.render(live.scene,live.frame(.8,true,false,0,'walk'));
    for(const r of live.foundation.userData.contact??[]){
     contactEvents+=r.hits;peakMM=Math.max(peakMM,r.penetrationMM);residualMM=Math.max(residualMM,r.residualMM)
    }
    poses.push(end-now);render.push(performance.now()-end)
   }while(performance.now()-first<duration*1000||frames.length<2);
   function pct(data){
    data.sort((a,b)=>a-b);
    return data.length?[.5,.9,.95,.99].map(q=>+data[Math.ceil(data.length*q)-1].toFixed(3)):null
   }
   return {mode,path:stats.status,frames:poses.length,elapsedMS:Math.round(performance.now()-first),
    interval:pct(frames),pose:pct(poses),render:pct(render),solver:pct(reads),
    batches:stats.steps-start.steps,stale:stats.stale-start.stale,busyFrames:mode?poses.length-eligible:0,
    kernel:pct(kernels),worker:pct(workers),accepted:stats.acceptedTotal==null?accepted:stats.acceptedTotal-start.acceptedTotal,applied:stats.applied-start.applied,expired:stats.expired==null?accepted-(stats.applied-start.applied):stats.expired-start.expired,
    cancelled:stats.cancelled==null?null:stats.cancelled-start.cancelled,interruptions,
    contactEvents,peakMM,residualMM,bytes:stats.bytes,particles:stats.particles,triangles:renderer.info.render.triangles}
  };
  return {webgl,native:!!live.rig?.native,vertices:live.foundation.geometry.attributes.position.count,webgpu:a&&[a.vendor,a.architecture,a.description].join(' '),fallback:a?.isFallbackAdapter,full:live.fit.full===true}
 },o);
 console.log(JSON.stringify({...info,browser:browser.version(),drape:!!o.drape,garment:!!o.garment,sport:!!o.sport,layers:!!o.layers}));
 if(o.native)assert(info.native&&info.vertices===21187&&info.full);
 if(!o.software){
  assert.match(info.webgl,/NVIDIA.*4070 Ti/i);assert.match(info.webgpu,/nvidia/i);assert(!info.fallback)
 }
 const cdp=o.profile&&await p.context().newCDPSession(p);
 if(cdp)await cdp.send('Profiler.enable');
 for(const mode of o.modes.split(',').map(Number)){
  await p.evaluate(mode=>window.testWalk(mode,3,true),mode);
  if(cdp)await cdp.send('Profiler.start');
  for(let run=1;run<=Number(o.runs);run++){
   const start=Date.now();
   const row=await p.evaluate(([mode,seconds])=>window.testWalk(mode,seconds,false),[mode,Number(o.dur)]);
   console.log(JSON.stringify({start,end:Date.now(),run,...row}));
   assert(row.triangles>(o.native?80000:300000)&&(!mode||row.path.startsWith('NeDO')&&row.batches>0))
  }
  if(cdp){
   const {profile}=await cdp.send('Profiler.stop');
   writeFileSync(o.profile+mode+'.cpuprofile',JSON.stringify(profile))
  }
 }
}finally{await browser.close()}

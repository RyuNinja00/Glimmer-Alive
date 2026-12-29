"use strict";
$('#stopSound').onclick=silence;
$('#msg').addEventListener('input',silence);
$('#voices').onchange=e=>run({op:'voice',value:e.target.value});
$('#portrait').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>10000000)throw Error();
  const b=await createImageBitmap(f),n=Math.min(b.width,b.height);
  const c=document.createElement('canvas');c.width=c.height=288;
  c.getContext('2d').drawImage(b,(b.width-n)/2,(b.height-n)/2,n,n,0,0,288,288);b.close();
  await run({op:'portrait',image:c.toDataURL('image/jpeg',.82)})
 }catch{say('Choose a JPG, PNG or WebP up to 10 MB.')}
};
$('#removePic').onclick=()=>run({op:'portrait',image:''});
let generation=0;
window.dropMotion=()=>{generation++;window.motionFeedback='';window.applyTempo=null};
function checkedLibrary(l){
 if(!l||!l.acts||Array.isArray(l.acts))throw Error();
 const ids=Object.keys(l.acts);
 if(!ids.length||ids.length>250)throw Error();
 for(const k of ids){
  if(!/^[a-z0-9][a-z0-9_ -]{0,63}$/i.test(k)||Object.hasOwn(Object.prototype,k))throw Error();
  const a=l.acts[k],motifs=a.motifs||[];
  if(!Array.isArray(motifs)||motifs.length>10000)throw Error();
  for(const m of motifs){
   if(typeof m.id!=='string'||Object.hasOwn(Object.prototype,m.id)||m.id.length>200||!Array.isArray(m.strokes)||m.strokes.length>5000||!m.strokes.every(t=>Array.isArray(t)&&Number.isFinite(t[0])&&t[0]>0&&Number.isFinite(t[1])))throw Error()
  }
 }
 return l
}
window.openMotion=async()=>{
 const ticket=++generation,host=$('#motion');
 const block=add(host,'details');add(block,'summary','Handy Adaptive · offline preview');
 let engine;try{engine=await import('./synth.js')}catch{return add(block,'p','Optional motion engine unavailable. Conversation still works.')}
 if(ticket!==generation)return;
 let lib=engine.STARTER_LIBRARY,prefs={motifs:Object.create(null),acts:Object.create(null)},current=null;
 add(block,'p','Choose the category yourself. Glimmer can suggest a tempo from your last exchange. Session ratings guide the next preview. Nothing connects to a device.');
 const source=add(block,'small','Built-in motion library'),file=add(block,'input');file.type='file';file.accept='.json';file.setAttribute('aria-label','Import motion library');
 const row=add(block,'div','','grid'),act=add(add(row,'label','Category'),'select'),pace=add(add(row,'label','Tempo'),'select');
 for(const name of ['gentle','steady','varied','rest'])add(pace,'option',name).value=name;
 const level=add(add(block,'label','Intensity ceiling (5–60%)'),'input');level.type='range';level.min=5;level.max=60;level.value=25;
 const readout=add(block,'output','25%');
 const pick=button(block,'Ask for a tempo',async()=>{
  if(!room.length)return say('Start with a private exchange.');
  await run({op:'tempo',ticket,adult:$('#adult').checked,scene:JSON.stringify([act.value,$('#redlines').value,window.motionFeedback||'',...room.at(-1)]).slice(0,3400)})
 });
 const preview=button(block,'Preview 15 seconds',make);
 const canvas=add(block,'canvas');canvas.width=880;canvas.height=180;
 const ctx=canvas.getContext('2d'),status=add(block,'p'),actions=add(block,'div');
 function reset(){current=null;actions.hidden=true;status.textContent='';ctx.clearRect(0,0,880,180)}
 function populate(){act.replaceChildren();for(const key of Object.keys(lib.acts))add(act,'option',key).value=key;reset()}
 populate();
 file.onchange=async()=>{
  const f=file.files[0];if(!f)return;
  try{
   if(f.size>20000000)throw Error();
   const parsed=checkedLibrary(JSON.parse(await f.text()));
   if(ticket!==generation)return;
   lib=parsed;source.textContent=Object.keys(lib.acts).length+' imported categories · this session only';populate()
  }catch{say('Invalid motion library. Use a trainer library with acts and motifs, up to 20 MB.')}
  file.value=''
 };
 level.oninput=()=>{readout.textContent=level.value+'%';reset()};act.onchange=pace.onchange=reset;
 window.applyTempo=(v,id)=>{if(ticket!==id||id!==generation)return;reset();pace.value=v;status.textContent='Suggested tempo · '+v};
 function make(){
  reset();if(pace.value==='rest'){status.textContent='Paused.';return}
  try{
   const intent={act:act.value,intensity:Number(level.value)/100*(pace.value==='gentle'?.55:1),variation:pace.value==='varied'?.7:.2};
   const limits={floor:20,ceil:80,minMs:100,maxVel:140};
   const result=engine.synthesize({lib,intent,prefs,limits,durationMs:15000});
   const points=result.actions;
   if(points.length<2||!points.every((p,i)=>Number.isInteger(p.at)&&Number.isInteger(p.pos)&&p.pos>=20&&p.pos<=80&&p.at>=0&&(!i||p.at>points[i-1].at)))throw Error();
   const duration=points.at(-1).at;
   ctx.beginPath();points.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](p.at*880/duration,176-p.pos*1.7));ctx.lineWidth=3;ctx.strokeStyle='#f4b79f';ctx.stroke();
   current={points,intent,used:result.used};
   status.textContent=act.value+' · '+points.length+' points · '+(duration/1000).toFixed(1)+' s after limits. Check device calibration separately before external use.';
   actions.hidden=false
  }catch{status.textContent='No valid preview. Try a different category or library.'}
 }
 for(const [label,reward] of [['Like this rhythm',1],['Less like this',-1]]){
  button(actions,label,()=>{
   if(!current)return;
   for(const id of new Set(current.used.map(x=>x.motif).filter(Boolean)))engine.reinforce(prefs.motifs,id,reward);
   const k=current.intent.act;
   prefs.acts[k]={rateMul:reward>0?1:.8,ampMul:reward>0?1:.8};
   window.motionFeedback='My preview feedback: '+(reward>0?'liked':'please change')+' the '+pace.value+' rhythm for '+k+'.';
   status.textContent='Feedback applied to this room only.';actions.hidden=true;current=null
  })
 }
 button(actions,'Export .funscript',()=>{
  if(!current||ticket!==generation)return;
  const blob=new Blob([JSON.stringify({version:'1.0',inverted:false,range:100,actions:current.points})],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='companion-preview.funscript';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 });
 button(actions,'Show extension cue',()=>{
  if(!current)return;
  const i=current.intent;
  status.textContent='Manual cue only. Your extension will resynthesize with its own settings. <handy act="'+i.act+'" intensity="'+i.intensity.toFixed(2)+'" variation="'+i.variation+'" duration="15"/>'
 })
};

const mic=$('#dictate'),signal=$('#micStatus');
let capture=null;
function asWave(data){
 const b=new ArrayBuffer(44+data.length*2),v=new DataView(b);
 function str(n,s){Array.from(s).forEach((c,i)=>v.setUint8(n+i,c.charCodeAt(0)))}
 function d(n,x){v.setUint32(n,x,true)}function w(n,x){v.setUint16(n,x,true)}
 str(0,'RIFF');d(4,b.byteLength-8);str(8,'WAVEfmt ');d(16,16);w(20,1);w(22,1);d(24,16000);d(28,32000);w(32,2);w(34,16);str(36,'data');d(40,b.byteLength-44);
 for(let i=0;i<data.length;i++)v.setInt16(44+2*i,Math.max(-1,Math.min(1,data[i]))*32767,true);
 const bytes=new Uint8Array(b);let t='';for(let i=0;i<bytes.length;i+=16384)t+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(t)
}
function endMic(use=false){
 const a=capture;if(!a)return;capture=null;clearTimeout(a.timer);
 if(a.proc){a.proc.onaudioprocess=null;a.proc.disconnect()}
 a.stream?.getTracks().forEach(t=>t.stop());a.ctx?.close();signal.textContent='';
 if(use&&a.pcm.length>3000&&tab===a.tab&&!busy)run({op:'transcribe',wav:asWave(a.pcm)});
 a.pcm=[]
}
mic.onpointerdown=async e=>{
 if(capture||busy||e.button!==0)return;
 e.preventDefault();silence();mic.setPointerCapture(e.pointerId);
 const a=capture={tab,pcm:[]};signal.textContent='Waiting for microphone…';
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:true});
  if(capture!==a){stream.getTracks().forEach(t=>t.stop());return}
  a.stream=stream;a.ctx=new AudioContext({sampleRate:16000});
  const input=a.ctx.createMediaStreamSource(stream),proc=a.proc=a.ctx.createScriptProcessor(2048,1,1);
  proc.onaudioprocess=ev=>{if(capture===a&&a.pcm.length<320000)a.pcm.push(...ev.inputBuffer.getChannelData(0))};
  input.connect(proc);proc.connect(a.ctx.destination);signal.textContent='Listening locally · release for an editable draft';
  a.timer=setTimeout(()=>endMic(true),20000)
 }catch{if(capture===a){endMic();signal.textContent='Microphone unavailable. Typing still works.'}}
};
mic.onpointerup=()=>endMic(true);mic.onpointercancel=mic.onlostpointercapture=()=>endMic();
window.addEventListener('blur',()=>endMic());window.addEventListener('pagehide',()=>endMic());
document.addEventListener('visibilitychange',()=>{if(document.hidden)endMic()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')endMic()});
document.addEventListener('click',e=>{if(e.target!==mic)endMic()},true);

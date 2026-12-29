// Small Companion host contract. Device decisions, queuing and feedback belong to the upstream module.
const port=parent.liveHandy.attach(window), el=id=>document.getElementById(id);
let rev=0,saveTimer,keep=false,chain=Promise.resolve(),disposed=false,extensionPrompt='',bridgeReady=false;
const handlers={},cleanups=[];
function notice(text,bad=false){
 el('notice').textContent=text;el('notice').className=bad?'error':''
}
window.toastr=Object.fromEntries(['info','success','error','warning'].map(k=>[k,t=>notice(t,k==='error'||k==='warning')]));
// Require a local browser voice for optional private read-aloud, including the default voice.
if(window.speechSynthesis){
 const speech=window.speechSynthesis,get=speech.getVoices.bind(speech),speak=speech.speak.bind(speech);
 speech.getVoices=()=>get().filter(v=>v.localService);
 speech.speak=u=>{
  const available=speech.getVoices();
  if(!u.voice?.localService)u.voice=available.find(v=>v.default)||available[0]||null;
  if(!u.voice?.localService){notice('No local speech voice available.',true);throw Error('No local voice')}
  speak(u)
 }
}
const ext={connectionManager:{profiles:[{id:'companion',name:'Local Glimmer'}]}};
const prefs=()=>ext.handy_adaptive;
function write(op='save'){
 clearTimeout(saveTimer);
 if(op==='save'&&!keep)return;
 const data={...prefs()};
 for(const key of ['connectionKey','appId','veniceKey','apiBase','apiV3Base','uploadUrl'])delete data[key];
 const snapshot=op==='save'?structuredClone(data):undefined;
 chain=chain.then(async()=>{
  const res=await port.api({op,revision:rev,settings:snapshot});
  rev=res.revision;
  el('stored').textContent=op==='save'?'Protected settings saved':'Saved file removed'
 }).catch(e=>notice('Could not save settings. '+e.message,true))
}
function changed(){if(bridgeReady&&keep&&!disposed){clearTimeout(saveTimer);saveTimer=setTimeout(()=>write(),500)}}
const context={
 name1:'You',name2:port.character.name,characterId:0,characters:[port.character],chat:[],extensionSettings:ext,
 saveSettingsDebounced:changed,
 eventTypes:{MESSAGE_RECEIVED:'reply',MESSAGE_SENT:'user',CHAT_CHANGED:'change',GROUP_MEMBER_DRAFTED:'speaker'},
 eventSource:{on:(event,f)=>{handlers[event]=f}},
 setExtensionPrompt:(k,v)=>{extensionPrompt=v},
 onCleanup:cb=>cleanups.push(cb),
 executeSlashCommandsWithOptions:async command=>{if(command==='/trigger'&&!disposed)port.trigger()},
 ConnectionManagerRequestService:{sendRequest:async(id,messages)=>{if(id!=='companion')throw Error('Unavailable profile');return port.traits(messages)}}
};
window.SillyTavern={getContext:()=>context};
const bases={v2:'https://www.handyfeeling.com/api/handy/v2',v3:'https://www.handyfeeling.com/api/handy-rest/v3',script:'https://scripts01.handyfeeling.com/api/script/v0/temp/upload'};
const validLimits=()=>['handy_maxspeed','handy_floor','handy_ceil'].every(id=>{
 const input=el(id);return Number.isFinite(input.valueAsNumber)&&input.checkValidity()
})&&el('handy_floor').valueAsNumber<el('handy_ceil').valueAsNumber;
const config=()=>({valid:validLimits(),device:prefs().connectionKey,application:prefs().appId,transport:prefs().transport,enabled:prefs().enabled});
window.fetch=async(url,opts={})=>{
 // Forward only the original device operations through the loopback owner and watchdog.
 const version=Object.keys(bases).find(k=>url===bases[k]||url.startsWith(bases[k]+'/'));
 if(!version||disposed)throw Error('Unsupported or closed device route.');
 const path=url.slice(bases[version].length);
 const data=version==='script'?JSON.parse(await opts.body.get('file').text()):opts.body?JSON.parse(opts.body):null;
 const q={version,path,method:opts.method||'GET',data};
 if(q.method==='GET'&&!port.active())Object.assign(q,config());
 const response=await port.wire(q,opts.signal);
 return new Response(JSON.stringify(response),{status:200,headers:{'Content-Type':'application/json'}})
};
function show(which){
 const locked=which==='locked',active=['glimmer','manual'].includes(which);
 el('lock').textContent={locked:'Locked',checking:'Checking…',stopping:'Stopping…',manual:'Manual',glimmer:'Glimmer armed'}[which];
 for(const k of ['manual','glimmer','ready','handy_key','handy_appid','handy_transport'])el(k).disabled=!locked;
 el('panel').inert=!active;
 if(!active)el('ready').checked=false;
 if(locked)el('ack').hidden=true;
 for(const k of ['handy_cal_start','handy_calib_btn'])if(el(k))el(k).inert=!active;
 if(active)notice('Armed. STOP or Escape disarms. Check the setup prompt before first motion.')
}
function message(text,user){
 const msg={is_user:user,mes:text,name:user?'You':port.character.name};
 context.chat=[msg];try{handlers[user?'user':'reply'](0);return msg.mes}finally{context.chat=[]}
}
async function init(){
 const result=await port.api({op:'load'});
 rev=result.revision;
 if(result.settings){
  keep=true;el('remember').checked=true;
  ext.handy_adaptive=result.settings
 }
 await import('./index.js');
 await new Promise((resolve,reject)=>{
  let count=0;
  const check=()=>{if(window.handyAdaptive)resolve();else if(++count>150)reject(Error('Engine unavailable'));else setTimeout(check,20)};
  check()
 });
 const H=window.handyAdaptive;
 // First open and reconnect never authorize motion. Keep the original confirmation gate.
 H.userPause('Locked on entry');
 for(const id of ['handy_key','handy_transport','handy_appid','handy_test','handy_maxspeed','handy_floor','handy_safeword']){
  const node=el(id);
  el('credentials').append(id==='handy_test'?node.parentElement:node.closest('label'))
 }
 for(const id of ['handy_key','handy_appid','handy_safeword'])el(id).autocomplete='off';
 for(const id of ['handy_api','handy_upload']){el(id).readOnly=true;el(id).title='Only the official Handy endpoint is available in this host.'}
 // Never let a changed connection key inherit a previously confirmed setup.
 let bound='';
 for(const id of ['handy_key','handy_appid']){
  el(id).addEventListener('input',()=>{
   if(bound&&bound!==JSON.stringify([prefs().connectionKey,prefs().appId])){
    port.pause('Device changed');el('ready').checked=false;
    el('manual').hidden=el('glimmer').hidden=true;
    notice('Close and reopen the room before arming a different device.',true)
   }
  })
 }
 el('panel').append(el('handy_panel'));
 for(const elmt of document.querySelectorAll('.menu_button,.handy-stop,.handy-btn')){
  elmt.tabIndex=0;elmt.setAttribute('role','button');
  if(!elmt.textContent.trim()&&elmt.title)elmt.textContent=elmt.title;
  elmt.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();elmt.click()}})
 }
 for(const id of ['handy_maxspeed','handy_floor','handy_ceil']){
  el(id).addEventListener('change',()=>{
   if(port.active()&&!validLimits()){port.pause('Invalid limits');notice('Check speed and stroke limits before rearming.',true)}
  })
 }
 el('handy_esc').checked=true;el('handy_esc').disabled=true;
 el('handy_esc').closest('label').title='Escape always disarms control in Companion.';
 el('manual').onclick=()=>port.arm('manual');
 el('glimmer').onclick=()=>port.arm('glimmer');
 el('brake').onclick=()=>port.pause('STOP');
 el('handy_stop').addEventListener('click',()=>port.pause('Handy STOP',true));
 el('handy_calib_cancel').addEventListener('click',()=>port.pause('Calibration cancelled'));
 el('handy_enabled').addEventListener('change',()=>{if(!prefs().enabled)port.pause('Disabled')});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')port.pause('Escape')},true);
 for(const ev of ['pointerdown','keydown'])document.addEventListener(ev,port.activity,true);
 el('remember').onchange=()=>{
  keep=el('remember').checked;
  if(keep)write();else{clearTimeout(saveTimer);el('stored').textContent='Saving paused for this visit. Erase to remove the saved copy and turn it off for future visits.'}
 };
 el('erase').onclick=()=>{
  if(!confirm('Remove the separate saved settings and learning file? This room keeps its current values until closed.'))return;
  keep=false;el('remember').checked=false;write('forget')
 };
 el('ack').onclick=async()=>{
  try{await port.api({op:'ack',ticket:crypto.randomUUID()});show('locked');notice('Verify setup before arming again.')}
  catch(e){notice(e.message,true)}
 };
 const gate=el('handy_calib');
 let shown=false;
 new MutationObserver(()=>{
  const visible=gate.offsetHeight>0;
  if(visible&&!shown)port.reveal();
  shown=visible
 }).observe(gate,{attributes:true,attributeFilter:['style']});
 const current=()=>el('handy_now').textContent;
 const changes=new MutationObserver(port.update);
 changes.observe(el('handy_now'),{childList:true,subtree:true,characterData:true});
 const bridge={show,config,current,canAdjust:()=>H.active()&&!H.calib.active,quick(action){
  if(!port.active()||H.calib.active||!H.active())return;
  const button=document.querySelector(action==='hold'?'#handy_panel [data-steer="hold"]':'#handy_panel [data-fb="'+action+'"]');
  if(button&&!button.disabled)button.click()
 },confirmed:()=>el('ready').checked,notice(text,bad){
  notice(text,bad);
  if(/unconfirmed/i.test(text))el('ack').hidden=false
 },version:()=>H.stopGeneration(),user:t=>message(t,true),reply:t=>message(t,false),
 stop:why=>H.userPause(why),resume(){
  bound=JSON.stringify([prefs().connectionKey,prefs().appId]);H.resumeMotion()
 },context(){H.refreshPrompt();return extensionPrompt},
 dispose(){
  if(disposed)return;
  changes.disconnect();H.voice.stop();if(H.hr?.device?.gatt?.connected)H.hr.device.gatt.disconnect();
  clearTimeout(saveTimer);if(keep)write();
  disposed=true;cleanups.forEach(cb=>cb());context.chat=[]
 }};
 bridgeReady=true;
 show('locked');notice('Enter a connection key, choose transport, then check your limits.');
 const latest=await port.api({op:'status',ticket:crypto.randomUUID()});
 if(latest.uncertain)bridge.notice('STOP unconfirmed. Check the device directly.',true);
 port.ready(bridge)
}
window.addEventListener('pagehide',()=>{port.lost()});
init().catch(e=>notice('Could not open the panel. '+e.message,true));


'use strict';
// Only this tab holds its current lease. No chat or profile is sent to the Handy service.
window.liveHandy=(()=>{
 let panel=null, frame=null, lease='',mode='',checking='',heartbeat=null,serial=0,queued=null;
 const live=()=>tab==='close'&&!$('#room').hidden&&$('#adult').checked;
 const status=msg=>{$('#deviceState').textContent=msg};
 const token=()=>crypto.randomUUID();
 async function api(d,keepalive=false,signal){
  const res=await fetch('/handy',{method:'POST',keepalive,signal,headers:{'X-Key':key,'Content-Type':'application/json'},body:JSON.stringify(d)});
  if(!res.ok)throw Error('Local device bridge unavailable.');
  const v=await res.json();if(v.error)throw Error(v.error);return v
 }
 async function traits(messages){
  if(!live())throw Error('Room closed');
  const r=await fetch('/api',{method:'POST',headers:{'X-Key':key,'Content-Type':'application/json'},body:JSON.stringify({op:'device_traits',messages,rev:state.rev,adult:true})});
  if(!r.ok)throw Error('Glimmer is busy.');
  const out=await r.json();if(!out.traits)throw Error('Character reading unavailable.');
  return out.traits
 }
 function view(enabled){
  $('#quickHandy').hidden=!enabled;
  $('#toPanel').hidden=$('#toPrivate').hidden=!enabled;
  for(const btn of all('[data-quick]'))btn.disabled=!enabled||!panel.canAdjust();
  $('#nowHandy').textContent=enabled?(panel.current()||'Armed · waiting for a cue'):''
 }
 $('#toPanel').onclick=()=>{if(frame){frame.scrollIntoView({block:'center'});timeRoom()}};
 $('#toPrivate').onclick=()=>{$('#whisper').focus();$('#privateForm').scrollIntoView({block:'end'});timeRoom()};
 for(const btn of all('[data-quick]'))btn.onclick=()=>{
  if(!lease||!live()||!panel)return;
  timeRoom();
  try{panel.quick(btn.dataset.quick)}catch{pause('Control unavailable')}
 };
 function locked(){
  view(false);
  clearInterval(heartbeat);heartbeat=null;lease='';mode='';checking='';serial++;clearTimeout(queued);queued=null
 }
 function emergency(){
  const warning='STOP unconfirmed. Use the physical stop control now.';
  status(warning);say(warning);panel?.notice(warning,true)
 }
 async function observeStop(t,id){
  const slow=setTimeout(()=>{if(id===serial&&!lease&&!checking)emergency()},2500);
  try{
   let out=await api({op:'release',ticket:t},true);
   while(out.stopping&&serial===id){
    await new Promise(r=>setTimeout(r,300));out=await api({op:'status',ticket:t})
   }
   if(out.uncertain)return emergency();
   if(id===serial&&!lease&&!checking){
    status(out.busy?'Locked · another session is active':'Locked · verify the device is still');
    panel?.show('locked')
   }
  }catch{emergency()}finally{clearTimeout(slow)}
 }
 function pause(reason='Stop',native=false){
  const previous=lease||checking;if(!previous)return;
  // Initiate the extension's own stop first. Server revocation also covers a late start or a missing tab.
  try{if(!native)panel?.stop(reason)}catch{}
  locked();
  status('Stopping · verify at device');
  observeStop(previous,serial);
  if(privateId){
   const id=privateId;privateId='';
   fetch('/api',{method:'POST',headers:{'X-Key':key,'X-Cancel':id},body:'{}'}).catch(()=>{})
  }
  panel?.show('stopping')
 }
 function close(){
  pause('Room closed');
  $('#room').prepend($('.brake'));
  try{panel?.dispose()}catch{}
  panel=null;frame=null;$('#liveMount').replaceChildren();$('#deviceStop').hidden=true;$('#loadDevice').hidden=false
 }
 async function arm(choice){
  if(!live()||!panel||lease||checking)return;
  if(busy)return panel.notice('Wait for the current reply before arming.',true);
  const who=panel,info=who.config();
  if(!info.enabled)return who.notice('Enable Handy Adaptive first.',true);
  if(!info.valid)return who.notice('Check speed and stroke limits. The stroke floor must be below the ceiling.',true);
  if(!info.device)return who.notice('Enter the device connection key.',true);
  if(!who.confirmed())return who.notice('Confirm that the setup and stop controls are ready.',true);
  const t=checking=token();serial++;
  status('Checking connection…');who.show('checking');
  try{
   await api({op:'arm',ticket:t,adult:true,mode:choice,...info});
   if(!live()||checking!==t||panel!==who||document.hidden){if(checking===t)pause('Tab changed');else await api({op:'release',ticket:t});return}
   checking='';lease=t;mode=choice;
   const beat=async()=>{
    try{await api({op:'heartbeat',ticket:t},false,AbortSignal.timeout(2400))}
    catch{if(lease===t){pause('Heartbeat lost');emergency()}}
   };
   heartbeat=setInterval(beat,1250);
   who.resume();who.show(choice);view(true);status(choice==='glimmer'?'Armed · Glimmer':'Armed · manual');timeRoom()
  }catch(e){
   if(t===checking||lease===t){pause('Connection failed');who.notice(e.message,true)}
  }
 }
 function capture(){
  if(!live()||!lease||mode!=='glimmer')return {};
  return {lease,deviceContext:panel.context(),stopVersion:panel.version()}
 }
 function answer(d,reply){
  if(!d.lease)return reply;
  if(!live()||!panel||d.lease!==lease||d.stopVersion!==panel.version()||mode!=='glimmer')return '';
  // Only the current, completed model turn reaches Adaptive. Never parse the user's message as a control.
  try{return panel.reply(reply)||'[Handy cue]'}
  catch{pause('Invalid reply');say('Control paused. Check the device.');return ''}
 }
 function user(text,inFlight){
  if(!panel||!lease||!text)return false;
  if(/^(please )?(stop|pause|red|no|end session)[.! ]*$/i.test(text)){
   pause('Stop requested');leaveRoom();return true
  }
  const v=panel.version();
  panel.user(text);
  if(panel.version()!==v){
   pause('Stop requested',true);$('#whisper').value='';return true
  }
  if(inFlight){say('Waiting for Glimmer. STOP and your safeword remain available.');return true}
  return false
 }
 function trigger(){
  if(!lease||mode!=='glimmer'||queued)return;
  const t=lease;
  function next(){
   queued=null;if(t!==lease||!live())return;
   if(busy){queued=setTimeout(next,450);return}
   privateTalk('Respond to the latest Handy Adaptive feedback or game event. Continue naturally without inventing a user message.',true)
  }
  queued=setTimeout(next,200)
 }
 async function wire(v,signal){
  const t=lease||token();
  if(!lease&&!(v.method==='GET'&&['/connected','/info'].includes(v.path)))throw Error('Arm the room first.');
  const out=await api({...v,ticket:t,op:'wire'},false,signal);
  return out.response
 }
 $('#loadDevice').onclick=()=>{
  if(!live()||frame)return;
  frame=add($('#liveMount'),'iframe');
  frame.title='Handy Adaptive controls';
  frame.allow='bluetooth';
  frame.src='/adaptive/host.html';
  $('#deviceStop').hidden=false;$('#loadDevice').hidden=true;status('Locked · loading panel')
 };
 $('#deviceStop').onclick=()=>pause('Emergency STOP');
 $('#whisper').addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&lease){
   e.preventDefault();privateTalk(e.target.value.trim())
  }
 });
 window.addEventListener('pagehide',()=>pause('Page hidden'),true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause('Tab hidden')});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')pause('Escape')},true);
 return {capture,answer,user,close,pause,active:()=>!!lease,refresh:()=>view(!!lease),reset(){status('');$('#close').before($('.brake'))},
  attach(win){
   if(!frame||win!==frame.contentWindow||!live())throw Error('Open the private room first.');
   const p=state.profile;
   return {api,traits,wire,arm,pause,trigger,reveal:()=>frame?.scrollIntoView({block:'center'}),active:()=>!!lease,update:()=>{if(lease&&frame?.contentWindow===win)view(true)},activity:()=>{if(live())timeRoom()},
    character:{name:p.name,avatar:'companion',description:p.story,personality:p.voice,scenario:p.relationship},
    ready(bridge){if(!frame||win!==frame.contentWindow)return;panel=bridge;status('Locked · no motion')},
    lost(){if(frame&&win===frame.contentWindow)pause('Panel closed')}}
  }}
})();


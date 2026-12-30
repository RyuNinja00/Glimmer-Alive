'use strict';
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const key=location.hash.slice(1);
let shownIdea='';
let state,meta,tab='chat',busy=false,mode='chat',draft={chat:'',scene:''};
const say=t=>$('#status').textContent=t;
function add(parent,tag,text='',cls=''){
 const el=document.createElement(tag); el.textContent=text;el.className=cls;parent.append(el);return el;
}
function button(el,text,fn){const b=add(el,'button',text);b.type='button';b.onclick=fn;return b}
const labels={atelier:'Avatar',pilot:"Pilot",close:'Intimacy',together:'Together',journal:'Journal',history:'History',chat:'Chat',scene:'Scene',memory:'Memories',profile:'Character',work:'Workshop',data:'Privacy'};
const dials=['warmth','teasing','initiative'];
for(const k of dials){
 const label=add($('#dials'),'label',k[0].toUpperCase()+k.slice(1)+'   ');
 const out=add(label,'output'),range=add(label,'input');
 range.type='range';range.min=0;range.max=10;range.name=k;range.oninput=()=>out.textContent=range.value+' / 10'
}
function bubble(who,t,me=false,time=''){
 const el=add($('#feed'),'div','','bubble'+(me?' mine':''));
 add(el,'small',who+(time?'   ·   '+new Date(time).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):''));
 return add(el,'span',t)
}
function scroll(){const feed=$('#feed');feed.scrollTop=feed.scrollHeight}
function render(){
 $('#avatar').hidden=!state.portrait;
 if(state.portrait)$('#avatar').src=state.portrait;else $('#avatar').removeAttribute('src');
 if(state.voiceID&&Array.from($('#voices').options).some(o=>o.value===state.voiceID))$('#voices').value=state.voiceID;
 $('#toolsOff').checked=!!state.toolsOff;
 $('#webOff').checked=!!state.webOff;
 $('#discover').hidden=tab!=='chat'||!!state.webOff;
 window.atelier?.sync();
 if(tab==='pilot')drawPilot();
 $('#welcome').checked=!!state.welcome;
 const p=state.profile,chat=tab==='chat'||tab==='scene';
 $('#lamp').textContent='●  Local model connected';
 $('#buildnum').textContent=meta.session.version;
 $('#enginepath').textContent=meta.session.mode+' · '+meta.model;
 $('#model').textContent=meta.model;$('#detail').textContent=meta.model+'  ·  '+meta.context.toLocaleString()+' token window. Localhost only.';
 $('#copies').replaceChildren();$('#restore').hidden=!meta.backups.length;
 for(const b of meta.backups)add($('#copies'),'option',new Date(b.at*1000).toLocaleString()+' · '+b.name).value=b.name;
 $('#copies').onchange();
 $('#periodlist').replaceChildren();
 $('#recent').hidden=$('#past').hidden=true;
 $('#recaps').checked=state.recaps;
 $('#periods').hidden=!state.recaps;
 $('#semantic').checked=state.semantic!==false;
 $('#engine').textContent=$('#semantic').checked?meta.engine:'Keywords only';
 $('#results').replaceChildren();
 $('#nickname').value=meta.nickname||'';
 $('#where').textContent='Private Inbox · '+meta.inbox+'\nTool code · '+meta.workshop;
 $('#count').textContent=state.notes.filter(n=>n.kind!=='retired').length;
 for(const b of all('nav button'))b.classList.toggle('on',b.dataset.tab===tab);
 $('#name').textContent=chat?p.name:labels[tab];
 $('#eyebrow').textContent=chat?(mode==='scene'?'FICTION  /  MEMORY OFF':'CHAT  /  '+meta.tone.toUpperCase()):'GLIMMER  /  COMPANION';
 $('#new').hidden=!chat;
 $('#due').textContent=(state.proposal?1:0)+state.journal.filter(n=>!n.done&&['thread','plan'].includes(n.kind)&&n.date<=meta.day).length||'';
 const ideaKey=JSON.stringify(state.proposal);
 if(ideaKey!==shownIdea){
    $('#ideatext').value=state.proposal?.text||'';
    shownIdea=ideaKey
 }
 if(tab==='journal')drawJournal();
 if(tab==='together')$('#storyrows').replaceChildren();
 if(tab==='history'&&!$('#matches').children.length)$('#scope').value=mode;
 if(tab==='memory')$('#review').textContent=(state.reflection.status||'No recent background suggestions.')+' · '+meta.review_count+' eligible turns since review';
 for(const el of all('section'))el.hidden=el.id!==(chat?'conversation':tab);
 if(chat){
  const feed=$('#feed');feed.replaceChildren();
  const epoch=mode==='scene'?state.scene_epoch:state.epoch;
  const rows=state.history.filter(h=>h.mode===mode);
  const greeting=state.checkins.at(-1);
  $('#greeting').hidden=mode==='scene'||!greeting||greeting.epoch!==epoch||!!(rows.length&&rows.at(-1).at>greeting.at);
  $('#greeting').textContent=$('#greeting').hidden?'':greeting.text;
  if(!rows.length||rows.at(-1).epoch!==epoch){
    const intro=add(feed,'div','','intro');add(intro,'div','✦','orb');
    add(intro,'h3',mode==='chat'?'Time with '+p.name:'Set the scene');
    add(intro,'p',mode==='chat'?'Bring a thought, a little mischief or the details of your day.':'A separate fictional conversation. Your character and boundaries carry over. Personal memories stay in Chat.');
    const prompts=mode==='chat'?['Plan a date for us','Tell me an unpopular opinion','I had a long day']:['We meet on a night train','Surprise me with a first date'];
    for(const text of prompts)button(intro,text,()=>{$('#msg').value=text+'. ';$('#msg').focus()})
    if(rows.length)button(intro,'Show earlier messages',()=>{intro.remove();paint(rows)})
  }else paint(rows.filter(h=>h.epoch===epoch));
  function paint(list){
    for(const h of list){
      bubble('You',h.user,true,h.at);const box=bubble(h.receipt?'Connection status':h.speaker||p.name,h.reply,false,h.at).parentElement;
      if(h.toolResult&&mode==='chat')showToolResult(box,h);
      const line=add(box,'div','','extras');
      if(h.grounding)add(line,'small','Recall · '+h.grounding);
      if(h.elapsed&&!h.receipt&&!h.grounding)add(line,'small',h.first+'s to start · '+h.elapsed+'s total');
      button(line,'Listen',()=>readReply(h));
      button(line,'Stop audio',silence);
      const fit=state.responseFit;
      if(mode==='chat'&&fit&&fit.id===h.id)button(line,'Response fit',()=>{
        const area=box.querySelector('.responseFit')||add(box,'div','','source responseFit');
        if(area.children.length){area.remove();return}
        const origin={request:'You asked for this approach',selected:'Your saved choice',pattern:'Based on repeated preferences','follow-up':'Continuing your previous reply',open:'No style assumed'};
        add(area,'small',fit.label+' · '+origin[fit.source]);
        if(fit.value)add(area,'p',fit.options[fit.value]);
        add(area,'p','Which approach would fit next time? One vote per exchange.');
        const vote=value=>run({op:'response_feedback',id:fit.id,value});
        for(const [key,text] of Object.entries(fit.options)){
          const b=button(area,text,()=>vote(key));
          b.setAttribute('aria-pressed',String(fit.vote===key))
        }
        button(area,'Forget this pattern',()=>vote(''))
      });
      if(mode==='chat'&&!h.receipt&&!h.toolResult)button(line,'Save moment',()=>{draft[mode]=$('#msg').value;tab='journal';render();editEntry(null);$('#entrytext').value=h.user.slice(0,400);$('#day').value=h.at.slice(0,10);$('#entrytext').focus()});
      if(mode==='chat'&&h.sources?.length)button(line,'Why this memory?',()=>{
        const area=box.querySelector('.why')||add(box,'div','','why');
        if(area.children.length)area.replaceChildren();else run({op:'sources',id:h.id,area:undefined},area)
      });
      if(h.truncated)add(feed,'small','Reply reached the output limit. Ask to continue.');
      if(h.epoch!==epoch&&h===list.at(-1))add(feed,'small','Earlier messages are outside the current context.');
    }
    scroll()
  }
  $('#tune').hidden=mode!=='chat'||!rows.length||rows.at(-1).epoch!==epoch;
  $('#hint').textContent=(mode==='scene'?'Scene saved separately · Learning off':((p.learn?'Chat learning on':'Learning paused')+(state.webOff?' · Web off':' · Review before searching')))+'  ·  Shift + Enter for a new line';
 }
 if(tab==='memory'){
  const list=$('#notes');list.replaceChildren();
  if(!state.notes.length)add(list,'p','No memories yet. Try “I love rainy picnics.” in Chat.');
  for(const n of [...state.notes].reverse()){
   const div=add(list,'div','','entry');div.dataset.key=n.id;
   add(div,'small',(n.applied?'DIAL FEEDBACK':n.kind.toUpperCase())+'  ·  '+(n.active?'Eligible for recall':'Outside recall')+'  ·  '+n.at.slice(0,10));
   add(div,'p',n.text);
   add(div,'small','Chat · '+(n.origin||'saved')+' · revision '+(n.revision||1)+(n.until?' · until '+new Date(n.until).toLocaleString():''));
   if(n.evidence.length){let e=add(div,'details');add(e,'summary',n.evidence.length+' source message(s)');for(const x of n.evidence)add(e,'small',x.at.slice(0,10)+' · '+x.quote)}
   button(div,n.kind==='review'?'Review & pin':'Edit & pin',()=>{let t=prompt('Save as a confirmed memory',n.text);if(t)run({op:'note',id:n.id,text:t})});
   button(div,'Review impact',()=>run({op:'impact',id:n.id}));
   if(n.active&&n.slot!=='nickname'&&n.kind!=='pattern')button(div,'Set lifetime',()=>{
      const days=prompt('Keep for 1, 7 or 30 days. Enter 0 to keep indefinitely.','7');
      if(days!==null&&days.trim())run({op:'lifetime',id:n.id,days:Number(days)})
   });
   button(div,'Forget',()=>{if(confirm('Forget this entry and start fresh context? This does not erase the transcript.'))run({op:'forget',id:n.id})})
  }
 }
 if(tab==='profile'){
  $('#rollbackarea').hidden=!state.revisions.length;
  if(state.revisions.length)$('#before').textContent=state.revisions.at(-1).profile.name+' · '+state.revisions.at(-1).at.slice(0,10)+' · Your current boundaries and learning settings will remain.';
  $('#discard').hidden=true;
  const f=$('#character').elements;
  f.idle.checked=p.idle;f.reach.checked=p.reach;
  for(const k of ['name','age','voice','limits','story','relationship','interests','quietStart','quietEnd',...dials]){f[k].value=p[k];if(dials.includes(k))f[k].oninput()}
  f.learn.checked=p.learn;$('#changes').replaceChildren();
  $('#undo').hidden=!state.changes.length;
  if(!state.changes.length)add($('#changes'),'p','Dial adjustments will appear here.');
  for(const x of state.changes.slice(-12).reverse())add($('#changes'),'p',x.at.slice(0,10)+'  ·  '+x.key+'  '+x.old+' → '+x.new+'  ·  '+x.reason)
 }
}
function showToolResult(box,h){
 const result=h.toolResult;
 const group=add(box,'div','','toolResult');
 if(!result.links.length){
  add(group,'small',result.tool==='calculate'?'Local calculator':'Local Workshop · '+result.tool.replaceAll('_',' '));
  return
 }
 add(group,'small',(result.tool==='recommend'?'Recommended for you':'Web search')+' · '+result.query);
 for(const item of result.links){
  let url;
  try{url=new URL(item.url)}catch{continue}
  if(url.protocol!=='https:'||url.username||url.password||url.port)continue;
  const link=add(group,'a','','toolLink');
  link.href=url.href;link.target='_blank';link.rel='noopener noreferrer nofollow';link.referrerPolicy='no-referrer';
  add(link,'strong',item.title+' ↗');add(link,'small',url.hostname+' · '+item.provider);
 }
 add(group,'small','Links responded at search time. Based on search excerpts.');
 if(result.tool==='recommend'&&state.adapt&&state.profile.learn&&h.epoch===state.epoch&&state.history.slice(-80).includes(h)&&
    /^[\p{L}\p{N}_ '+-]{2,65}$/u.test(result.query)){
  const votes=add(group,'div','','actions');
  for(const [value,label] of [['more','More on this topic'],['less','Less on this topic']]){
   const active=h.topicVote===value;
   const b=button(votes,label,()=>run({op:'topic_vote',id:h.id,value:active?'':value}));
   b.setAttribute('aria-pressed',String(active))
  }
 }
}
function reviewTool(plan,text){
 const panel=$('#toolReview'),field=$('#toolQuery'),web=['search','recommend'].includes(plan.tool);
 $('#toolTitle').textContent=web?(plan.tool==='recommend'?'Find a recommendation':'Search the web'):'Run a local tool';
 $('#toolLabel').textContent=web?'Search terms':plan.tool.replaceAll('_',' ');
 field.value=plan.text;field.readOnly=!web;field.maxLength=web?160:400;
 $('#toolDisclosure').textContent=web?
  'Only these terms go to Bing and Wikipedia. The app checks public result pages directly. Those sites see your IP address. Edit out any private details.':
  'Review the input before running this tool locally. The result stays in this Chat transcript.';
 $('#approveTool').textContent=web?'Search once':'Run once';
 $('#approveTool').onclick=()=>{
   if(web&&!field.value.trim()){field.focus();return}
   const query=field.value;
   panel.close();run({op:'talk',mode:'chat',text,approval:plan.token,query})
 };
 $('#skipTool').onclick=()=>{panel.close();run({op:'talk',mode:'chat',text,chatOnly:true})};
 $('#cancelTool').onclick=()=>panel.close();
 panel.onclose=()=>{field.value='';$('#approveTool').onclick=$('#skipTool').onclick=null;if(!busy)$('#msg').focus()};
 panel.showModal();
 if(web)field.focus();else $('#cancelTool').focus()
}
$('#webOff').onchange=e=>run({op:'webOff',enabled:e.target.checked});
$('#discover').onclick=()=>{
 const msg=$('#msg');
 if(msg.value.trim())return say('Finish your draft first, or ask for a link in Chat.');
 msg.value='Send me a link to something I might enjoy.';msg.focus()
};
async function run(d,area=null){
 if(busy)return false;
 busy=true;
 const talking=d.op==='talk',initial=performance.now();
 if(talking||d.op==='private')d.appearance=window.atelier?.appearance();
 if(talking)silence();
 if(talking)d.requestId=crypto.randomUUID();
 let target,review=null,ok=false,note='',last='';
 function timer(){say('Waiting for local '+(d.op==='tool'?'Workshop':'Glimmer')+'  ·  '+Math.floor((performance.now()-initial)/1000)+' s')}
 if(talking){bubble('You',d.text,true);target=bubble(state.profile.name,'');scroll()}
 const tick=setInterval(timer,1000);
 all('button,input,select,textarea').forEach(b=>b.disabled=true);
 $('#stopSound').disabled=false;
 if(tab==='close'){
  $('#leaveRoom').disabled=$('#deviceStop').disabled=false;
  if(window.liveHandy?.active()){
   for(const b of all('#privateForm button,#whisper,#toPanel,#toPrivate'))b.disabled=false
  }
 }
 if(talking){
  const cancel=$('#cancel');
  cancel.hidden=false;cancel.disabled=false;$('#send').hidden=true;
  cancel.onclick=async()=>{
   cancel.disabled=true;
   try{
    const res=await fetch('/api',{method:'POST',headers:{'X-Key':key,'X-Cancel':d.requestId},body:'{}'});
    if(!res.ok&&busy&&cancel.onclick)cancel.disabled=false;
   }catch{say('Could not reach Companion. Check the saved reply before resending.')}
  }
 }
 try{
  const res=await fetch('/api',{method:'POST',headers:{'X-Key':key,'Content-Type':'application/json','X-Room':d.op==='private'?'1':'0','X-Media':['portrait','transcribe'].includes(d.op)?'1':'0'},body:JSON.stringify({...d,rev:state?.rev})});
  if(!res.ok)throw Error(res.status===409?'Busy. Wait for the other request.':'Invalid session. Use the link in the Companion window.');
  let buf='';
  for await(const chunk of res.body.pipeThrough(new TextDecoderStream())){
    buf+=chunk;
    const lines=buf.split('\n');buf=lines.pop();
    for(const line of lines){
      const ev=JSON.parse(line);
      if(ev.error)throw Error(ev.error);
      if(ev.design)window.atelier?.receive(ev.design);
      if(ev.nochange)ok=true;
      if(ev.review)review=ev.review;
      if(ev.roomPrefs&&!$('#room').hidden){$('#wishes').value=ev.roomPrefs.style;$('#redlines').value=ev.roomPrefs.limits;note='Private fields loaded.'}
      if(ev.transcript){const el=$('#msg');el.value+=(el.value?' ':'')+ev.transcript;el.focus();note='Check the draft before sending.'}
      if(ev.tempo)window.applyTempo?.(ev.tempo,d.ticket);
      if(ev.compare){$('#originalVoice').textContent=ev.compare[0];$('#draftVoice').textContent=ev.compare[1]}
      if(ev.whisper&&d.requestId===privateId){
        const answer=window.liveHandy?.answer(d,ev.whisper)??ev.whisper;
        if(answer)showWhisper(d.text,answer,d.auto)
      }
      if(ev.draft){
       const f=$('#character').elements;for(const k of ['voice','story','relationship'])f[k].value=ev.draft[k];
       $('#discard').hidden=false;note='Draft ready. Review the three fields and save when ready.';
      }
      if(ev.plan){
       $('#tool').value=ev.plan.tool;$('#tool').onchange();$('#arg').value=ev.plan.text;
       note='Check the proposed input, then use Run Workshop.';
      }
      if(ev.audio){
       const bytes=Uint8Array.from(atob(ev.audio),c=>c.charCodeAt(0));
       const buffer=await audioCtx.decodeAudioData(bytes.buffer);
       if(d.seq===playSeq){
        playing=audioCtx.createBufferSource();playing.buffer=buffer;
        playing.connect(audioCtx.destination);window.atelier?.audio(playing,audioCtx);playing.start();
       }
      }
      if(ev.goal||ev.opinion)editEntry(null);
      if(ev.goal){$('#kind').value='goal';$('#kind').onchange();$('#entrytext').value=ev.goal;note='Review this goal before saving it.'}
      if(ev.opinion){$('#kind').value='opinion';$('#kind').onchange();$('#entrytext').value=ev.opinion;note='Review this opinion before saving it.'}
      if(ev.impact)note=ev.impact.connections+' connections and '+ev.impact.replies+' replies reference this version. Changes rebuild recaps. History and backups remain.';
      if(ev.report){
        $('#resources').textContent=(ev.free==null?'GPU unavailable':ev.free+' MiB free on GPU')+' · '+ev.report.uptime+' seconds connected';
        $('#recentlog').textContent=ev.report.events.slice(-6).map(x=>x.mode+' '+x.outcome+(x.first==null?'':' in '+x.first+'s to first text')).join(' · ')||'No requests yet.'
      }
      if(ev.together)drawTogether(ev.together);
      if(ev.digest){
        area.replaceChildren();add(area,'small','Local summary · check the numbered sources');add(area,'p',ev.digest.text);showCards(add(area,'div'),ev.digest.source)
      }
      if(ev.timeline)showTimeline(ev.timeline);
      if(ev.cards){
        showCards(area||$('#results'),ev.cards);
        if($('#semantic').checked)$('#engine').textContent=ev.engine
      }
      if(ev.matches)showHistory(ev,d);
      if(ev.retrying){target.textContent='';say('Rewriting a repeated reply…')}
      if(ev.part){target.textContent+=ev.part;scroll()}
      if(ev.notice)note=ev.notice;
      if(ev.stopped){silence();document.body.textContent='Companion stopped. You can close this tab.';return true}
      if(ev.result!==undefined){
        const dims=ev.result?.measurements?.extents;
        $('#outtitle').textContent=dims?dims.join(' × ')+' mm':'Workshop result';
        $('#out').textContent=JSON.stringify(ev.result,null,2)
      }
      if(ev.state){state=ev.state;meta=ev;ok=true;render();applyFilter()}
    }
  }
  if(!ok)throw Error('Connection lost. Refresh to check the last saved reply.');
  if(review)render();
  else if(talking){$('#msg').value='';draft[mode]=''}
  if(d.op==='note')$('#note').value='';
  if(d.op==='purge'||d.op==='trim'||d.op==='restore'){$('#storyrows').replaceChildren();$('#links').replaceChildren();$('#feelwhich').replaceChildren();$('#stylelist').replaceChildren();$('#linka').replaceChildren();$('#linkb').replaceChildren();$('#review').textContent='';$('#meaning').value='';$('#export').reset();$('#restorepass').value=''}
  if(['purge','clear','restore','trim'].includes(d.op)){
   clearSearch();silence();$('#query').value='';$('#matches').replaceChildren();
   if(d.op!=='clear'){draft={chat:'',scene:''};$('#msg').value='';$('#note').value='';$('#notes').replaceChildren();$('#feed').replaceChildren();$('#changes').replaceChildren();$('#before').textContent='';$('#filter').value='';$('#tool').onchange();editEntry(null);$('#task').value=$('#out').textContent=$('#outtitle').textContent='';$('#greeting').textContent='';$('#brief').value='';$('#character').reset();$('#journalList').replaceChildren();$('#contacts').replaceChildren()}
  }
  if(['purge','clear'].includes(d.op)){if(d.op==='purge'||d.mode===mode)$('#msg').value='';if(d.op==='clear')draft[d.mode]='';$('#feed').replaceChildren()}
  last=note||({response_feedback:d.value?'Response preference recorded. Review in Together.':'Pattern cleared.',trim:'Older messages and source quotes removed.',nickname:'Name saved. Fresh Chat started.',profile:'Character saved.',dial:'Dial adjusted. Undo in Character.',new:'Fresh context for this mode. Your memories are kept.',forget:'Forgotten. New context started.'}[d.op]||'')
 }catch(err){if(talking)render();last=err.message;if(last.includes('Another tab'))last+=' Use Sync to keep your draft.'}
 finally{if(talking){$('#cancel').hidden=true;$('#cancel').onclick=null;$('#send').hidden=false}clearInterval(tick);busy=false;all('button,input,select,textarea').forEach(b=>b.disabled=false);window.atelier?.refreshControls?.();window.liveHandy?.refresh();if($('#status'))say(last);if(talking)$('#msg').focus()}
 if(ok&&review)reviewTool(review,d.text);
 else if(ok&&talking&&!d.approval&&!state.history.at(-1)?.toolResult)window.atelier?.after(d);
 return ok
}
for(const b of all('nav button'))b.onclick=()=>{
 if(busy||!state)return;
 if(tab==='data'){$('#export').reset();$('#restorepass').value=''}
 if(tab==='close')leaveRoom();
 if(tab==='pilot')$('#pilotReview').value='';
 draft[mode]=$('#msg').value;tab=b.dataset.tab;
 if(['chat','scene'].includes(tab)){mode=tab;$('#msg').value=draft[mode]}
 silence();say('');render();applyFilter();if(tab==='together')run({op:'together'})
};
$('#talk').onsubmit=e=>{
 e.preventDefault();
 const text=$('#msg').value.trim();
 if(mode==='chat'){
  if(/^\/workshop\s+./i.test(text)){
   const request=text.replace(/^\/workshop\s+/i,'');
   $('#msg').value='';draft.chat='';tab='work';render();
   $('#out').textContent=$('#outtitle').textContent='';$('#task').value=request;run({op:'plan',text:request});return
  }
  let match=text.match(/^\/(calc|measure|csv|map)\s+(.+)$/i);
  if(/^how tall is (?:the |my )?(?:original )?(?:drybox )?tray lid\??$/i.test(text))match=['','measure','tray_lid'];
  if(match){
    $('#msg').value='';draft.chat='';tab='work';render();
    const tool=({calc:'calculate',measure:'inspect_cad',csv:'summarize_csv',map:'project_map'})[match[1].toLowerCase()];
    $('#tool').value=tool;$('#tool').onchange();$('#arg').value=match[2];
    run({op:'tool',tool,text:match[2]});return
  }
 }
 run({op:'talk',mode,text})
};
$('#msg').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('#talk').requestSubmit()}};
function showCards(target,cards){
 target.replaceChildren();
 if(!cards.length)add(target,'p',target.id==='results'?'No close match. Try a different phrase.':'These sources are no longer active.','sub');
 for(const n of cards){
  const box=add(target,'div','','source');
  add(box,'small',n.date+' · '+n.kind+' · '+n.reason);
  add(box,'p',n.text);if(n.feeling)add(box,'small',n.feeling);
  if(n.evidence?.length){const e=add(box,'details');add(e,'summary','Source wording');for(const x of n.evidence)add(e,'p',x)}
  if(!['pattern','message'].includes(n.kind)&&n.slot!=='nickname')button(box,n.quiet?'Allow suggestions':'Wrong memory · direct only',()=>run({op:'quiet_record',key:n.key,enabled:!n.quiet}));
  if(n.kind!=='message')button(box,'Open source',()=>openSource(n));
  else button(box,'Hide from recall',()=>{if(confirm('Exclude the original message and its sourced replies from future prompts, reflection and recaps? The transcript will remain.'))run({op:'hide_excerpt',key:n.key})})
 }
}
function openSource(n){
 const note=state.notes.some(x=>x.id===n.id);
 if(note)$('#filter').value='';
 $('[data-tab='+(note?'memory':'journal')+']').click();
 const el=all('.entry').find(x=>x.dataset.key===n.id);
 if(el){el.scrollIntoView({block:'center'});el.classList.add('target')}
}
$('#explore').onsubmit=e=>{e.preventDefault();run({op:'search',text:$('#meaning').value})};
$('#semantic').onchange=()=>run({op:'semantic',enabled:$('#semantic').checked});
$('#identity').onsubmit=e=>{e.preventDefault();run({op:'nickname',text:$('#nickname').value})};
$('#trim').onsubmit=e=>{e.preventDefault();if(confirm('Trim both transcripts, check-ins and memory evidence? Backups remain.'))run({op:'trim',days:Number($('#days').value)})};
$('#export').onsubmit=async e=>{
 e.preventDefault();
 if($('#pass').value!==$('#repeat').value)return say('Passphrases do not match.');
 const password=$('#pass').value;
 $('#export').reset();await run({op:'export',password})
};
$('#copies').onchange=()=>{
 const portable=$('#copies').value.endsWith('.gc4');
 $('#pwbox').hidden=!portable;$('#restorepass').required=portable;$('#restorepass').value=''
};
$('#pin').onsubmit=e=>{e.preventDefault();run({op:'note',text:$('#note').value})};
$('#character').onsubmit=e=>{
 e.preventDefault();if(formProfile().name!==state.profile.name&&!confirm('Rename this same character and keep all their history? For a new character use Separate profile.cmd.'))return;run({op:'profile',profile:formProfile()})
};
for(const b of all('[data-dial]'))b.onclick=()=>run({op:'dial',key:b.dataset.dial,delta:Number(b.dataset.delta||1)});
for(const op of ['undo','reflect','backup','new','checkin','rollback','clear_checkins'])$('#'+op).onclick=()=>run({op,mode});
for(const id of ['stop','end'])$('#'+id).onclick=()=>run({op:'stop'});
for(const m of ['Chat','Scene'])$('#clear'+m).onclick=()=>{if(confirm('Permanently clear '+m+' messages? Memories remain.'))run({op:'clear',mode:m.toLowerCase()})};
$('#purge').onclick=async()=>{if(confirm('Reset all active data, including your character and conversations? Backups remain.')&&await run({op:'purge'})){draft={chat:'',scene:''};$('#msg').value='';$('#note').value='';$('#feed').replaceChildren();$('#notes').replaceChildren()}};
$('#restore').onsubmit=async e=>{e.preventDefault();const password=$('#restorepass').value;$('#restorepass').value='';if(confirm('Restore this backup? The current state will be backed up first.')&&await run({op:'restore',password,name:$('#copies').value})){draft={chat:'',scene:''};$('#msg').value='';$('#note').value=''}};
$('#tool').onchange=()=>{
 let [label,val]=({inspect_cad:['Sample or Inbox CAD file','tray_lid'],calculate:['Expression','(12.5 + 3) * 2'],tray_report:['',''],summarize_csv:['Inbox CSV file','WorkshopDemo.csv'],list_files:['Folder','Inbox'],project_map:['Project folder','Inbox/RateDemo']})[$('#tool').value];
 $('#argtitle').textContent=label;$('#arg').value=val;$('#arglabel').hidden=!label;$('#arg').required=!!label;$('#out').textContent=$('#outtitle').textContent=''
};
$('#tool').onchange();
$('#planner').onsubmit=e=>{e.preventDefault();$('#out').textContent=$('#outtitle').textContent='';run({op:'plan',text:$('#task').value})};
$('#tools').onsubmit=e=>{e.preventDefault();$('#out').textContent=$('#outtitle').textContent='';run({op:'tool',tool:$('#tool').value,text:$('#arg').value})};
let editing=null,voices=[],nextOffset=0;
const speech=window.speechSynthesis;
function refreshVoices(){
 const sel=$('#voices'),prev=sel.value;
 voices=speech?speech.getVoices().filter(v=>v.localService):[];
 sel.replaceChildren();
 add(sel,'option','Windows desktop (Zira if installed)').value='windows';
 for(const v of voices)add(sel,'option',v.name+' · '+v.lang).value=v.voiceURI;
 if(voices.some(v=>v.voiceURI===prev))sel.value=prev;
}
let playing=null,audioCtx=null,playSeq=0;
function silence(){
 window.atelier?.quiet();
 playSeq++;
 if(speech)speech.cancel();
 if(playing){playing.stop();playing=null}
}
async function readReply(row){
 silence();
 const text=row.reply;
 if($('#voices').value==='windows'){
  const seq=playSeq;
  try{
   if(!audioCtx)audioCtx=new AudioContext();
   await audioCtx.resume();
   if(playSeq===seq)run({op:'speak',id:row.id,seq});
  }catch(e){say('Browser audio is unavailable. Check the site sound setting.')}
  return
 }
 const voice=voices.find(v=>v.voiceURI===$('#voices').value);
 if(!voice||!voice.localService)return say('Select an installed local voice in Privacy.');
 const msg=new SpeechSynthesisUtterance(text);msg.voice=voice;msg.lang=voice.lang;
 msg.onerror=e=>{if(!['canceled','interrupted'].includes(e.error))say('Voice playback failed. Check Windows voices.')};
 window.atelier?.speech(msg);
 speech.speak(msg);
}
function formProfile(){
 const f=$('#character').elements,p={};
 for(const k of ['name','voice','limits','story','relationship','interests'])p[k]=f[k].value;
 for(const k of ['age','quietStart','quietEnd',...dials])p[k]=Number(f[k].value);
 for(const k of ['learn','idle','reach'])p[k]=f[k].checked;
 return p
}
function applyFilter(){
 const needle=$('#filter').value.toLowerCase();
 for(const item of all('#notes .entry'))item.hidden=!item.textContent.toLowerCase().includes(needle)
}
function editEntry(n){
 editing=n?.id||null;
 $('#entrytext').value=n?.text||'';$('#day').value=n?.date||meta.day;$('#kind').value=n?.kind||'moment';
 $('#eventtype').value=n?.event||'milestone';$('#kind').onchange();
 $('#record').textContent=n?'Save changes':'Save entry';
 $('#cancelentry').hidden=!n
}
function drawJournal(){
 for(const k of ['pauseAll','backgroundMode','spaceOut','natural'])$('#'+k).checked=!!state[k];
 $('#weekideas').checked=state.projects;$('#callbacks').checked=state.callbacks;
 $('#projecttitle').textContent=state.profile.name+'’s projects';
 $('#keepidea').hidden=!!state.proposal?.question;
 $('#skipidea').textContent=state.proposal?.key?'Dismiss & pause project':'Dismiss';
 $('#idea').hidden=!state.proposal;$('#propose').hidden=!!state.proposal;
 $('#ideahead').textContent=state.proposal?.question?'Add a confirmed outcome below before continuing':state.proposal?.key?'Review the next step':'Review a new goal';
 if(!$('#day').value)editEntry(null);
 const box=$('#journalList');box.replaceChildren();
 if(!state.journal.length)add(box,'p','Your first shared moment will appear here.','sub');
 for(const n of [...state.journal].sort((a,b)=>Number(a.done)-Number(b.done)||b.date.localeCompare(a.date))){
  const e=add(box,'div','','entry');e.dataset.key=n.id;add(e,'small',n.date+' · '+(n.event||n.kind).toUpperCase()+(n.done?' · ARCHIVED':''));
  add(e,'p',n.text);
  if(!n.done)button(e,'Discuss in Chat',()=>{
   if(draft.chat&&!confirm('Replace your unsent Chat draft?'))return;
   $('[data-tab="chat"]').click();
   const prompt={relationship:'Can we talk about this moment?',goal:'What would you like to try next for this goal?',thread:'Let’s pick up this follow-up.',moment:'Let’s talk about this moment from our journal.',opinion:'What makes you feel that way?',plan:'Let’s revisit this plan.'}[n.kind];
   $('#msg').value=prompt+' “'+n.text+'”';$('#msg').focus()
  });
  for(const step of n.steps||[])add(e,'p',step.date+' · '+step.text,'sub');
  if(n.kind==='goal')goalEditor(e,n);
  if(!n.done&&n.phase!=='paused'&&n.kind==='goal'&&!state.proposal&&n.date<=meta.day&&!['hard','private'].includes(n.feeling)&&!(n.snooze>meta.day)){
    button(e,'Suggest next step',async()=>{if(await run({op:'project_idea',id:n.id}))$('#ideatext').focus()})
  }
  if(n.steps?.length)button(e,'Undo last step',()=>run({op:'undo_step',id:n.id}));
  if(!n.done&&(['thread','plan','goal'].includes(n.kind)||n.feeling)){
    const paused=n.snooze>meta.day;
    button(e,paused?'Resume reminders · '+n.snooze:'Snooze 7 days',()=>run({op:'snooze',id:n.id,resume:paused}))
  }
  button(e,'Edit',()=>{editEntry(n);$('#entrytext').focus()});
  button(e,n.done?'Reopen':'Archive',()=>run({op:'complete',id:n.id}));
  button(e,'Delete',async()=>{if(confirm('Remove this journal entry?')&&await run({op:'remove_entry',id:n.id})&&editing===n.id)editEntry(null)})
 }
 const contacts=$('#contacts');contacts.replaceChildren();
 for(const item of state.checkins.slice().reverse()){
  const el=add(contacts,'div','','entry');add(el,'small',new Date(item.at).toLocaleString()+' · '+(item.manual?'Requested':'Automatic'));
  add(el,'p',item.text);
  const reason=add(el,'details');add(reason,'summary','Why now?');add(reason,'p',item.why||(item.manual?'You asked for a check-in.':'Earlier automatic check-in.'));
  const topic=state.journal.find(n=>n.id===item.topic_id);
  if(topic){
   button(el,'Later · 7 days',()=>run({op:'snooze',id:topic.id}));
   button(el,topic.skip?'Allow this topic':'Skip this topic',()=>run({op:'skipTopic',id:topic.id,enabled:!topic.skip}))
  }
  if(!state.spaceOut)button(el,'Less often',()=>run({op:'timing',key:'spaceOut',enabled:true}));
  if(item.epoch===state.epoch&&item===state.checkins.at(-1))button(el,'Reply in Chat',()=>{$('[data-tab="chat"]').click();$('#msg').focus()})
 }
}
function showHistory(ev,d){
 const box=$('#matches');if(!d.offset)box.replaceChildren();
 $('#total').textContent=ev.total+' matching exchanges';
 for(const h of ev.matches){
  const row=add(box,'div','','entry');
  add(row,'small',new Date(h.at).toLocaleString()+' · '+h.mode);
  add(row,'p','You · '+h.user);add(row,'p',(h.speaker||state.profile.name)+' · '+h.reply)
 }
 nextOffset=(d.offset||0)+ev.matches.length;
 $('#older').hidden=nextOffset>=ev.total
}
function find(offset){run({op:'history',text:$('#query').value,mode:$('#scope').value,offset})}
function clearSearch(){
 $('#matches').replaceChildren();$('#total').textContent='';$('#older').hidden=true;nextOffset=0;
}
function initialize(){
 refreshVoices();
 if(speech)speech.onvoiceschanged=refreshVoices;
 $('#silence').onclick=silence;
 $('#compose').onclick=()=>run({op:'draft',brief:$('#brief').value,profile:formProfile()});
 $('#discard').onclick=()=>{render();say('Draft discarded.')};
 $('#filter').oninput=applyFilter;
 $('#aspire').onclick=()=>{const t=prompt('What might your companion want to explore?');if(t)run({op:'goal',text:t})};
 $('#suggest').onclick=()=>{const t=prompt('What should your companion have an opinion about?');if(t)run({op:'opinion',text:t})};
 $('#addentry').onsubmit=async e=>{
  e.preventDefault();
  if(await run({op:'journal',id:editing,event:$('#eventtype').value,kind:$('#kind').value,date:$('#day').value,text:$('#entrytext').value}))editEntry(null)
 };
 $('#cancelentry').onclick=()=>editEntry(null);
 $('#find').onsubmit=e=>{e.preventDefault();find(0)};
 $('#query').oninput=$('#scope').onchange=clearSearch;
 $('#older').onclick=()=>find(nextOffset);
 setInterval(()=>{
  if(!state||busy||tab!=='chat'||$('#msg').value)return;
  const p=state.profile;
  if(state.backgroundMode)return run({op:'sync'});
  if(state.pauseAll)return;
  if((p.learn&&p.idle&&(meta.review_count>=4||state.projects&&!state.proposal))||p.reach)run({op:'idle'})
 },30000)
}
initialize();run({op:'state'});

function showTimeline(rows){
 const target=$('#periodlist');target.replaceChildren();
 if(!rows.total)add(target,'p','No recaps for this period yet.','sub');
 for(const g of rows.groups){
  const el=add(target,'details','','period');
  add(el,'summary',(rows.level==='weeks'?'Week of ':'')+g.date+' · '+g.cards.length+' highlights');
  const digest=add(el,'div');
  button(el,'Summarize with Glimmer',()=>run({op:'digest',level:rows.level,period:g.date},digest));
  showCards(add(el,'div'),g.cards);
  el.open=g===rows.groups[0]
 }
 for(const [sel,offset] of [['#past',rows.offset+8],['#recent',rows.offset-8]]){
  $(sel).hidden=offset<0||offset>=rows.total;
  $(sel).onclick=()=>run({op:'timeline',level:rows.level,offset})
 }
}
for(const b of all('[data-period]'))b.onclick=()=>run({op:'timeline',level:b.dataset.period});
$('#recaps').onchange=()=>run({op:'recaps',enabled:$('#recaps').checked});

$('#kind').onchange=()=>$('#eventlabel').hidden=$('#kind').value!=='relationship';
$('#addbond').onclick=()=>{
 $('[data-tab=journal]').click();editEntry(null);
 $('#kind').value='relationship';$('#kind').onchange();$('#entrytext').focus()
};
async function changeLink(payload){if(await run(payload))await run({op:'together'})}
$('#linkform').onsubmit=e=>{
 e.preventDefault();changeLink({op:'link',a:$('#linka').value,b:$('#linkb').value,rel:$('#relation').value})
};
function drawTogether(info){
 {const box=$('#matchEvents');box.replaceChildren();
 const events=info.events.filter(n=>!n.done&&!n.quiet&&n.feeling!=='private'&&n.kind==='relationship');
 for(const a of events.filter(n=>n.event==='unresolved')){
  const terms=new Set(a.text.toLowerCase().match(/[a-z]{5,}/g)||[]);
  const b=events.find(n=>n.event==='repair'&&n.date>=a.date&&(n.text.toLowerCase().match(/[a-z]{5,}/g)||[]).some(w=>terms.has(w)));
  if(b&&!state.links.some(l=>[l.a,l.b].includes(a.key)&&[l.a,l.b].includes(b.key))){
   add(box,'p','Related moments? '+a.text+' · '+b.text);
   button(box,'Link these moments and leave the issue open',()=>run({op:'link',a:a.key,b:b.key,rel:'repair'}))
  }
 }
 }
 const box=$('#storyrows'),links=$('#links');
 box.replaceChildren();links.replaceChildren();
 if(!info.events.length)add(box,'p','Save a milestone, a kindness or a disagreement you want to return to.','sub');
 for(const n of info.events){
   const row=add(box,'div','','source');
   add(row,'small',n.date+' · '+n.event.toUpperCase()+(n.done?' · Archived':''));
   add(row,'p',n.text);button(row,'Open journal',()=>openSource(n))
 }
 drawStyles(info);
 const byKey=new Map(info.nodes.map(n=>[n.key,n]));
 for(const id of ['#linka','#linkb']){
   const el=$(id);el.replaceChildren();add(el,'option','Choose a memory').value='';
   for(const n of info.nodes)add(el,'option',n.kind+' · '+n.text).value=n.key
 }
 $('#linkform').hidden=info.nodes.length<2;
 if(info.nodes.length<2)add(links,'p','Save at least two memories or journal entries to connect them.','sub');
 for(const edge of state.links){
   const a=byKey.get(edge.a),b=byKey.get(edge.b);if(!a||!b)continue;
   const row=add(links,'div','','entry');
   add(row,'p',a.text);add(row,'small',edge.rel.toUpperCase());add(row,'p',b.text);
   button(row,'Open first',()=>openSource(a));button(row,'Open second',()=>openSource(b));
   button(row,'Unlink',()=>changeLink({op:'unlink',a:edge.a,b:edge.b}))
 }
}

$('#autoStyle').onchange=()=>changeLink({op:'auto_style',enabled:$('#autoStyle').checked});
$('#resetTone').onclick=()=>{
 if(confirm('Clear the current tone, response feedback and unconfirmed patterns? Your chosen styles will stay.'))changeLink({op:'reset_tone'})
};
$('#adapt').onchange=()=>changeLink({op:'adapt',enabled:$('#adapt').checked});
$('#feelform').onsubmit=e=>{e.preventDefault();changeLink({op:'feeling',key:$('#feelwhich').value,value:$('#feelvalue').value})};
function drawStyles(info){
 $('#adapt').checked=state.adapt;
 $('#autoStyle').checked=state.dialogue.auto;
 $('#quietSupport').hidden=!info.waiting;
 $('#prediction').hidden=!state.adapt||!state.profile.learn;
 $('#toneBlend').textContent=!state.adapt?'Adaptation paused':!state.profile.learn?'Learning paused · Only chosen styles apply':
   info.tones.length?'Current tone · '+info.tones.join(' · '):'Current tone · Open';
 const context=$('#stylelist'),feels=$('#feelvalue'),which=$('#feelwhich');
 context.replaceChildren();which.replaceChildren();feels.replaceChildren();
 add(which,'option','Choose an active memory').value='';
 for(const n of info.nodes)if(n.slot!=='nickname')add(which,'option',(n.feeling?'['+info.feelings[n.feeling]+'] ':'')+n.text).value=n.key;
 for(const [key,text] of Object.entries(info.feelings))add(feels,'option',text).value=key;
 which.onchange=()=>feels.value=info.nodes.find(n=>n.key===which.value)?.feeling||'';
 context.hidden=!state.adapt;
 for(const row of info.styles){
  const box=add(context,'div','','source');
  const label=add(box,'label',row.label);
  const sel=add(label,'select');add(sel,'option','Follow the character’s usual style').value='';
  for(const [key,text] of Object.entries(row.options))add(sel,'option',text).value=key;
  sel.value=row.selected;
  const save=value=>changeLink({op:'style',key:row.key,value});
  button(box,'Apply',()=>save(sel.value));
  if(row.selected)button(box,'Reset',()=>save(''));
  if(row.seen)add(box,'small',row.seen+' matching choices · '+row.days+(row.days===1?' day':' days')+(row.using?' · In use automatically':''));
  if(row.candidate){
    add(box,'p',row.candidate);
    button(box,'Accept suggestion',()=>save(Object.keys(row.options).find(k=>row.options[k]===row.candidate)));
  }
  if(row.seen)button(box,'Forget pattern',()=>changeLink({op:'dismiss_signal',key:row.key}))
 }
}

$('#weekideas').onchange=()=>run({op:'projects',enabled:$('#weekideas').checked});
$('#callbacks').onchange=()=>run({op:'callbacks',enabled:$('#callbacks').checked});
$('#propose').onclick=()=>run({op:'project_idea'});
$('#keepidea').onclick=()=>run({op:'accept_project',text:$('#ideatext').value});
$('#skipidea').onclick=()=>run({op:'dismiss_project'});

$('#checksession').onclick=()=>run({op:'status'});

let room=[], privateId='',roomTimer;
function timeRoom(){clearTimeout(roomTimer);roomTimer=setTimeout(leaveRoom,600000)}
function leaveRoom(){
 window.liveHandy?.close();
 if(privateId)fetch('/api',{method:'POST',headers:{'X-Key':key,'X-Cancel':privateId},body:'{}'}).catch(()=>{});
 clearTimeout(roomTimer);room=[];privateId='';$('#room').hidden=true;$('#gate').hidden=false;$('#adult').checked=false;
 for(const el of all('#room textarea'))el.value='';
 $('#exchange').replaceChildren();$('#motion').replaceChildren();window.dropMotion?.();silence()
}
function showWhisper(q,a,auto=false){
 privateId='';room.push([auto?'[Handy feedback]':q,a]);room=room.slice(-6);if(!auto&&$('#whisper').value.trim()===q)$('#whisper').value='';$('#exchange').replaceChildren();
 for(const [u,r] of room){add($('#exchange'),'p',u,'bubble mine');add($('#exchange'),'p',r,'bubble')}
 $('#exchange').scrollTop=$('#exchange').scrollHeight;timeRoom()
}
$('#welcome').onchange=e=>run({op:'welcome',enabled:e.target.checked});
$('#compare').onclick=()=>run({op:'compare',profile:formProfile()});
$('#enter').onclick=()=>{if(!$('#adult').checked)return say('Confirm the adults-only session first.');$('#gate').hidden=true;$('#room').hidden=false;$('#whisper').focus();timeRoom();window.openMotion?.();window.liveHandy?.reset()};
$('#room').oninput=timeRoom;$('#leaveRoom').onclick=leaveRoom;window.addEventListener('pagehide',leaveRoom);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#room').hidden)leaveRoom()});
$('#privateForm').onsubmit=e=>{e.preventDefault();privateTalk($('#whisper').value.trim())};
async function privateTalk(text,auto=false){
 if(!auto&&window.liveHandy?.user(text,busy))return;
 if(/^(please )?(stop|pause|red|no|end session)[.! ]*$/i.test(text))return leaveRoom();
 if(busy||!text||$('#room').hidden)return;
 privateId=crypto.randomUUID();
 const live=window.liveHandy?.capture()||{};
 if(auto&&!live.lease){privateId='';return}
 if(window.liveHandy?.active()&&!auto)$('#whisper').value='';
 const ok=await run({op:'private',text,auto,...live,requestId:privateId,room,style:$('#wishes').value.slice(0,300)+' '+(window.motionFeedback||''),limits:$('#redlines').value,adult:$('#adult').checked});
 if(!ok&&live.lease&&privateId){
  window.liveHandy?.pause('Reply interrupted');
  if(!auto&&!$('#whisper').value&&!$('#room').hidden)$('#whisper').value=text
 }
 privateId=''
};

function goalEditor(e,n){
 const box=add(e,'details');add(box,'summary','Project progress · '+(n.phase||(n.done?'archived':'active')));const phase=add(box,'select');
 for(const k of ['active','paused','completed','abandoned'])add(phase,'option',k).value=k;
 phase.value=n.phase||(n.done?'completed':'active');
 const fields={};
 for(const [k,title] of Object.entries({motivation:'Why this matters',constraint:'Constraints',outcome:'Last confirmed outcome',decision:'Open decision'})){
  const t=add(add(box,'label',title),'textarea');t.value=n[k]||'';t.maxLength=350;fields[k]=t
 }
 if(n.confirmed_at)add(box,'small','Owner update · '+new Date(n.confirmed_at).toLocaleString());
 button(box,'Save progress',()=>run({op:'goal_state',phase:phase.value,id:n.id,...Object.fromEntries(Object.entries(fields).map(([k,t])=>[k,t.value]))}))
}

for(const k of ['pauseAll','backgroundMode','spaceOut','natural'])$('#'+k).onchange=e=>run({op:'timing',key:k,enabled:e.target.checked});
$('#sync').onclick=()=>run({op:'state'});

$('#toolsOff').onchange=e=>run({op:'toolsOff',enabled:e.target.checked});

function drawPilot(){
 const p=state.pilot,b=$('#progress'),o=$('#observations'),r=$('#reviews'),stats=meta.pilotCounts;
 b.replaceChildren();o.replaceChildren();r.replaceChildren();
 button(b,p?.active?'Pause tracking':p?'Resume tracking':'Start local pilot',()=>run({op:'pilot',action:p?.active?'pause':'start'}));
 for(const id of ['stats','resetPilot'])$('#'+id).hidden=!p;
 $('#pilotReview').parentNode.hidden=$('#saveReview').hidden=!p?.active;
 if(!p)return;
 add(b,'p',stats.calendarDays+' / 30 calendar days · '+stats.activeDays+' / 20 active days · '+stats.chatTurns+' / 200 Chat turns · '+stats.weeklyReviews+' / 4 reviews');
 add(b,'p',stats.welcome+' welcome out of '+stats.rated+' check-ins rated · target 80% across 30.');
 add(b,'small',stats.sampleReached?'Sample reached. Owner review and release checks still required.':'Pilot evidence incomplete. This remains a release candidate.');
 for(const v of Object.values(p.reviews))add(r,'p',v.day+' · '+v.text);
 if(!p.active)return;
 for(const [items,options] of [[state.checkins.filter(h=>!h.manual),['welcome','intrusive']],[state.history.filter(h=>h.mode==='chat'),['listened','helpful','missed','mistake','repeated','believable']]]){
  for(const h of items.filter(h=>h.at>=(p.startedAt||p.start)).slice(-6).reverse()){
   const el=add(o,'details');add(el,'summary',h.at.slice(0,10)+' · '+(h.text||h.reply).slice(0,100));
   for(const value of options)button(el,value,()=>run({op:'pilot',action:'rate',id:h.id,value}))
  }
 }
}
$('#saveReview').onclick=async()=>{if(await run({op:'pilot',action:'review',text:$('#pilotReview').value}))$('#pilotReview').value=''};
$('#stats').onclick=()=>{if(!meta.pilotCounts)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(meta.pilotCounts,null,2)],{type:'application/json'}));a.download='companion-pilot-counts.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)};
$('#resetPilot').onclick=()=>{if(confirm('Erase local pilot counts and reviews? Existing backups remain.'))run({op:'pilot',action:'clear'})};

$('#storeWishes').onclick=async()=>{
 if(confirm('Save only these two fields to this profile and future backups?')&&await run({op:'room_save',adult:$('#adult').checked,save:true,style:$('#wishes').value,limits:$('#redlines').value}))say('Saved for manual use in this room.')
};
$('#loadWishes').onclick=()=>run({op:'room_read',adult:$('#adult').checked});
$('#forgetWishes').onclick=async()=>{if(await run({op:'room_forget'})){$('#wishes').value=$('#redlines').value='';say('Cleared saved preferences. Existing backups remain.')}};

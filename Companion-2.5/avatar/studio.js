'use strict';
window.atelier=(()=>{
 const $v=id=>document.getElementById('v'+id),blank=()=>({id:'mira',list:{},active:false,looks:{},history:[],rules:{},fabrics:{},aliases:{},reasons:{},favorites:[],taste:{},style:'',initiative:'manual'});
 let store=blank(),revision=0,initialized=false,mod,design,viewer,model,info={},request=null,loaded='',opening=false,dead=false;
 let current={},prior=[],serial=Promise.resolve();
 const tell=(s,bad=false)=>{$v('Info').textContent=s;$v('Info').className=bad?'error':''};
 function fail(msg){tell(msg,true);$v('Enable').checked=false;store.active=false;viewer?.show(false);document.body.classList.remove('withAvatar');$v('Dock').hidden=true}
 async function api(d){
  const binary=d instanceof File;
  const r=await fetch('/wardrobe',{method:'POST',headers:{'X-Key':key,'Content-Type':binary?'application/octet-stream':'application/json'},body:binary?d:JSON.stringify(d)});
  if(!r.ok)throw Error('Avatar store unavailable.');
  if(r.headers.get('Content-Type')?.startsWith('application/octet-stream'))return r.arrayBuffer();
  const data=await r.json();if(data.error)throw Error(data.error);return data
 }
 function write(op='save',id){
  const data=op==='save'?structuredClone(store):undefined;
  serial=serial.then(async()=>{if(dead)return;const a=await api({op,revision,data,id});revision=a.revision}).catch(e=>{dead=true;tell('Unsaved. '+e.message,true)});
  return serial
 }
 const defaultModels=()=>({mira:'Mira · original',...store.list});
 function updateList(){
  $v('Models').replaceChildren();
  for(const [k,name] of Object.entries(defaultModels()))add($v('Models'),'option',name).value=k;
  $v('Models').value=store.id;$v('Remove').hidden=store.id==='mira';
  $v('Enable').checked=store.active
 }
 function normalize(x){return normalizeFor(info,x)}
 function normalizeFor(fields,x){return Object.fromEntries(Object.entries(fields).map(([k,values])=>[k,values.includes(x?.[k])?x[k]:values[0]]))}
 const nice=k=>k.replace(/([A-Z])/g,' $1').replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
 const rules=()=>store.rules[loaded]??={};
 const permission=k=>rules()[k]||(/^(jaw|eyes|headShape|shoulders|hips|waist|shape\d+)$/.test(k)?'preview':'free');
 function policy(row,k){
  const select=add(row,'select','','vRule');select.id='rule-'+k;
  select.setAttribute('aria-label',nice(k)+' change permission');
  for(const [id,text] of [['free','Free'],['preview','Preview'],['pin','Fixed']])add(select,'option',text).value=id;
  select.value=permission(k);
  select.onchange=()=>{rules()[k]=select.value;write();tell(nice(k)+' · '+select.selectedOptions[0].textContent)}
 }
 function controls(){
  const box=$v('Fields');box.replaceChildren();
  if(!model.starter){
   const card=add(box,'div','','vCard');add(card,'h3','Fabric material');
   add(card,'small','Select a clothing material if detection misses it. Switching the material reloads the saved look.');
   const menu=add(card,'select');menu.id='vMaterial';menu.setAttribute('aria-label','Fabric material');
   add(menu,'option','Detect automatically').value='';
   add(menu,'option','Leave fabric alone').value='off';
   model.materials.forEach((mat,i)=>add(menu,'option',(i+1)+' · '+(mat.name||'Unnamed')).value=String(i));
   menu.value=store.fabrics[loaded]||'';
   menu.onchange=async()=>{
    if(opening)return;
    const prev=store.fabrics[loaded];store.fabrics[loaded]=menu.value;
    if(await open(loaded))write();else{menu.value=prev||'';store.fabrics[loaded]=prev}
   }
  }
  let card=add(box,'div','','vCard');add(card,'h3','Expression & pose');
  for(const [k,values] of Object.entries(info)){
   if(k==='garment'||k==='fabric'&&!info.garment||k==='hairTint'&&!info.fabric&&!info.garment){card=add(box,'div','','vCard');add(card,'h3','Wardrobe')}
   if(k==='motif'){
    card=add(box,'div','','vCard');add(card,'h3','Fabric designer');
    const canvas=add(card,'canvas');canvas.id='vSwatch';canvas.width=canvas.height=240;
    const btn=button(card,'Export fabric PNG',()=>{});btn.id='vExportTile';
    add(card,'small','A new 1024 × 1024 tile made locally. Imported outfits use the detected fabric material and its own UV layout.')
   }
   if(k==='eyes'||k==='headShape'&&!info.eyes){
    card=add(box,'div','','vCard');add(card,'h3','Face & fit');
    add(card,'small',model.starter?'Proportions adjust the clothing at the same time.':'Imported models offer head width and any compatible eye materials or named shape expressions. Check the fit in full length.')
   }
   const row=add(card,'div','','vRow');add(row,'span',model.labels?.[k]||nice(k));
   const widget=add(row,'select');widget.id='field-'+k;widget.setAttribute('aria-label',nice(k));policy(row,k);
   for(const x of values)add(widget,'option',nice(x)).value=x;
   widget.value=current[k];widget.onchange=()=>apply({...current,[k]:widget.value},'')
  }
 }
 function apply(x,why='',remember=true){
  if(!model)return;
  const next=normalize(x);
  try{design.dress(model,next)}catch(err){
   model.lastKey=null;design.dress(model,current);tell('Unable to fit that design. Previous look retained.',true);
   for(const [k,v] of Object.entries(current))document.getElementById('field-'+k).value=v;
   return false
  }
  if(remember){prior.unshift({look:current,why:$v('Why').textContent});prior=prior.slice(0,20)}
  current=next;viewer.look(current,meta?.tone);
  for(const [k,v] of Object.entries(current)){const e=document.getElementById('field-'+k);if(e)e.value=v}
  $v('Why').textContent=why;return true
 }
 async function open(id,file){
  if(opening||!initialized||dead)return;opening=true;let candidate;
  try{
   tell('Loading model…');
   mod??=await import('./view.js');design??=await import('./design.js');
   if(file&&file.size>67108864)throw Error('The file exceeds 64 MiB.');
   const buf=file?await file.arrayBuffer():id==='mira'?await (await fetch('/avatar/mira.vrm')).arrayBuffer():await api({op:'read',id});
   candidate=await mod.parse(buf,!file&&id==='mira');
   if(file){
    const hash=await crypto.subtle.digest('SHA-256',buf);
    id=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
   }
   const choices=design.fields(candidate,store.fabrics[id]);
   const first=!loaded;
   const previous=store.looks[id]||{};
   const outfit=normalizeFor(choices,{...previous,...(!first&&id!==loaded?{expression:current.expression,pose:current.pose}:{})});
   design.dress(candidate,outfit,false);
   viewer??=mod.viewer($v('Display'),fail);
   if(file){
    const result=await api(file);if(id!==result.id)throw Error('Model changed during import.');
    store.list[id]=file.name.slice(0,70)
   }
   viewer.put(candidate);model=candidate;candidate=null;
   store.id=loaded=id;info=choices;prior=[];current=outfit;
   if(!first&&matchMedia('(prefers-reduced-motion: no-preference)').matches)$v('Display').animate([{opacity:.25},{opacity:1}],{duration:240});
   controls();apply(current,store.reasons[id]||'',false);updateList();memoryUI();sync();
   tell('VRM '+model.version+' · '+model.parts.length+' meshes · '+Object.keys(model.exp).length+' expression controls'+(model.textures.mib?' · approx. '+model.textures.mib+' MiB textures'+(model.textures.resized?' (preview reduced)':''):''));
   return true
  }catch(e){
   if(candidate)mod.dispose(candidate);
   if(!model){fail('Cannot display model. '+e.message);if(id!=='mira'&&store.list[id])store.id=id}else tell('Previous model retained. '+e.message,true);
   updateList();return false
  }finally{opening=false}
 }
 function sync(){
  if(!initialized||!state||!$v('Stage'))return;
  const studio=tab==='atelier',dock=store.active&&['chat','scene','close'].includes(tab);
  if((studio||dock)&&!model&&!opening&&!dead){open(store.id);return}
  $v('Name').textContent=state.profile.name;
  const parent=dock?$v('Dock'):$('#stageHome');
  if($v('Stage').parentNode!==parent)parent.append($v('Stage'));
  document.body.classList.toggle('withAvatar',dock&&!!model);
  $v('Dock').hidden=!dock||!model;
  if(!studio){$v('Fit').value='stand';viewer?.fit('stand')}
  viewer?.look(current,meta.tone);viewer?.show(studio||dock);visit()
 }
 let turns=0,welcomed=false,lastModel='',pendingSwap=null;
 const desc=x=>[x.fabric,x.motif,x.garment,x.hairstyle,x.jewelry].filter(Boolean).join(' · ').replaceAll('_',' ')||'Custom look';
 const entry=()=>({id:loaded,look:{...current},why:$v('Why').textContent,at:Date.now()});
 const ours=list=>list.filter(x=>x.id===loaded);
 const localVotes=()=>store.taste[loaded]||{};
 const locked=()=>window.liveHandy?.active()||!$('#room').hidden;
 function summary(){
  const likes=[],less=[],repeated={},counts={};
  for(const [k,n] of Object.entries(localVotes()))if(n)(n>0?likes:less).push(k);
  for(const x of ours(store.history).slice(0,12))for(const [k,v] of Object.entries(x.look)){
   if(!x.keys.includes(k)||['auto','original','plain','none','natural'].includes(v)||/^shape\d+$|^variant$/.test(k))continue;
   const key=k+'='+v;
   counts[key]=(counts[key]||0)+1;
   if(counts[key]>=2)repeated[key]=counts[key]
  }
  const signatures=Object.keys(repeated).sort((a,b)=>repeated[b]-repeated[a]).slice(0,6);
  return {yourOwnRecurringChoices:signatures,partnerLikes:likes.slice(-10),partnerDislikes:less.slice(-10),direction:store.style||'balanced',lastThree:ours(store.history).slice(0,3).map(x=>desc(x.look)),controls:model?.labels}
 }
 function shelf(){
  const t=summary(),fmt=l=>l.map(v=>v.replace('=',' ').replaceAll('_',' ')).join(', ');
  $v('Signature').textContent=t.yourOwnRecurringChoices.length?'Recurring choices · '+fmt(t.yourOwnRecurringChoices):'Recurring choices will appear after Glimmer returns to a detail.';
  $v('Ratings').textContent=[t.partnerLikes.length?'Liked · '+fmt(t.partnerLikes):'',t.partnerDislikes.length?'Less often · '+fmt(t.partnerDislikes):''].filter(Boolean).join(' / ')||'No ratings yet. Your feedback is kept separate from Glimmer’s choices.';
  for(const [list,id] of [['favorites','Shelf'],['history','Log']]){
   const el=$v(id);el.replaceChildren();
   const items=ours(store[list]);
   if(!items.length)add(el,'small',list==='history'?'No choices remembered yet.':'No favorites for this model.');
   for(const x of items){
    const item=add(el,'div','','vEntry');
    add(item,'strong',x.title||desc(x.look));add(item,'small',(x.title?desc(x.look)+' · ':'')+new Date(x.at).toLocaleString());
    if(x.why)add(item,'p',x.why);
    const row=add(item,'div','','vRow');
    button(row,'Try on',()=>{apply(x.look,x.why);tell('Preview · Save look to keep it.')});
    button(row,'Remove',()=>{store[list]=store[list].filter(y=>y!==x);shelf();write()})
   }
  }
  $v('Alias').value=store.aliases[loaded]||'';
  $v('Catalog').textContent=Object.values(store.aliases).join(' · ')||'No named models yet.';
  $v('Back').hidden=!lastModel||!defaultModels()[lastModel]||loaded===lastModel
 }
 function memoryUI(){
  const sel=$v('Target');sel.replaceChildren();add(sel,'option','Whole look').value='*';
  for(const k of Object.keys(info))add(sel,'option',model.labels[k]||nice(k)).value=k;
  $v('Initiative').value=store.initiative;$v('Style').value=store.style||'balanced';shelf()
 }
 function vote(n){
  if(!loaded)return;
  const key=$v('Target').value,ratings=store.taste[loaded]??={};
  const fields=key==='*'?['garment','fabric','hairstyle','hairTint','jewelry','motif','thread','eyes'].filter(k=>current[k]):[key];
  for(const k of fields){
   const tag=k+'='+current[k],v=Math.max(-4,Math.min(4,(ratings[tag]||0)+n));delete ratings[tag];if(v)ratings[tag]=v
  }
  while(Object.keys(ratings).length>48)delete ratings[Object.keys(ratings)[0]];
  shelf();write()
 }
 $v('Like').onclick=()=>vote(1);$v('Less').onclick=()=>vote(-1);
 $v('ClearVotes').onclick=()=>{delete store.taste[loaded];shelf();write()};
 $v('ClearPicks').onclick=()=>{store.history=store.history.filter(x=>x.id!==loaded);delete store.reasons[loaded];$v('Why').textContent='';prior=[];shelf();write()};
 $v('Star').onclick=()=>{if(!loaded)return;store.favorites.unshift({...entry(),title:$v('Title').value.trim()||desc(current)});store.favorites.length=Math.min(store.favorites.length,36);$v('Title').value='';shelf();write()};
 $v('Style').onchange=e=>{store.style=e.target.value;write()};
 $v('Initiative').onchange=e=>{store.initiative=e.target.value;turns=0;welcomed=true;write()};
 $v('Register').onclick=()=>{
  if(!loaded)return;
  const name=$v('Alias').value.trim();
  if(!name)delete store.aliases[loaded];
  else if(!/^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,31}$/.test(name)||Object.entries(store.aliases).some(([k,v])=>k!==loaded&&name.toLowerCase()===v.toLowerCase())){tell('Use a unique outfit name with letters, spaces, numbers or dashes.',true);return}
  else store.aliases[loaded]=name;
  shelf();write()
 };
 async function switchTo(id,why){
  const from=loaded;
  if(id!==from&&await open(id)){
   lastModel=from;shelf();write();
   if(why)$v('Why').textContent=why
  }
 }
 $v('Back').onclick=()=>switchTo(lastModel);
 $v('Switch').onclick=()=>ask(false,'',true);
 function saveLook(){
  store.looks[loaded]={...current};store.reasons[loaded]=$v('Why').textContent;write()
 }
 function canAuto(){
  return model&&store.active&&!dead&&!busy&&!opening&&!request&&tab==='chat'&&mode==='chat'&&!document.hidden&&!locked()&&!$('#msg').value.trim()&&
   JSON.stringify(normalize(store.looks[loaded]))===JSON.stringify(current)
 }
 function visit(){
  if(welcomed||store.initiative!=='visit'||!store.active||tab!=='chat'||!model)return;
  welcomed=true;setTimeout(()=>{if(canAuto()&&store.initiative==='visit')ask(true,'Pick your own look for the start of this visit.')},1100)
 }
 function after(d){
  if(d.mode!=='chat'||!store.active||!model||locked())return;
  let brief='';
  if(store.initiative==='often'&&++turns>=3)brief='We have been chatting for a while. Pick a look that suits your current mood.';
  if(store.initiative==='invite'&&!/\b(?:don.t|do not|no need|stop|never|avoid|please no)\b/i.test(d.text)&&/\b(?:change (?:your |the )?(?:look|clothes|outfit|hair|dress)|dress up|pick (?:an? |your )?(?:outfit|look)|try on|surprise me with (?:a |your )?(?:look|outfit))\b/i.test(d.text))brief=d.text.slice(0,370);
  if(brief&&canAuto()){turns=0;ask(true,brief)}
 }
 async function ask(auto=false,occasion='',swap=false){
  if(!model||opening||busy||request||locked()||dead)return;
  const choices=swap?{outfit:Object.values(store.aliases)}:Object.fromEntries(Object.entries(info).filter(([k])=>permission(k)==='free'||!auto&&permission(k)==='preview'));
  if(swap&&choices.outfit.length<2){tell('Name at least two models first.');return}
  if(!Object.keys(choices).length){tell('No features available to change.');return}
  const prompt=occasion||$v('Brief').value;
  if(!swap&&(auto&&store.initiative==='invite'||!prompt.trim()||store.style==='explore')){
   const keys=/\bhair\b/i.test(prompt)?['hairstyle','hairTint']:/\bcolou?r\b/i.test(prompt)?['fabric','hairTint']:['garment','fabric','motif','jewelry','hairstyle'];
   const visible=keys.find(k=>choices[k]?.length>1&&!prompt.toLowerCase().includes(current[k].replaceAll('_',' ')));
   if(visible)choices[visible]=choices[visible].filter(x=>x!==current[visible]);
  }
  const ticket=request={model,choices,auto,swap};
  tell('Glimmer is considering a look.');
  if(auto)$v('Hint').textContent='Choosing a look…';
  const ok=await run({op:'style_plan',brief:occasion||$v('Brief').value,choices,prior:current,taste:summary()});
  if(!ok&&request===ticket){tell('No change. See the message above.',true);$v('Hint').textContent='Previous look kept'}
  if(request===ticket)request=null;
  if(pendingSwap){const [id,why]=pendingSwap;pendingSwap=null;await switchTo(id,why)}
 }
 function receive(result){
  if(request?.model!==model||!model||locked())return;
  const {auto,swap,choices}=request;
  if(!Object.entries(choices).every(([k,v])=>v.includes(result.look?.[k])))return;
  if(swap){
   const id=Object.keys(store.aliases).find(k=>store.aliases[k]===result.look.outfit);
   if(id===loaded){tell('Glimmer picked the current model.');$v('Why').textContent=result.why}
   else if(id&&confirm('Switch the whole avatar to '+store.aliases[id]+'? '+result.why))pendingSwap=[id,result.why];
   return
  }
  if(auto&&(tab!=='chat'||document.hidden||!store.active)){$v('Hint').textContent='Previous look kept';return}
  const changes=Object.fromEntries(Object.keys(choices).map(k=>[k,result.look[k]]));
  const changed=Object.entries(changes).some(([k,v])=>v!==current[k]);
  if(!apply({...current,...changes},result.why,changed))return;
  if(state.profile.learn!==false){
   store.history.unshift({...entry(),keys:Object.keys(changes)});store.history=store.history.slice(0,24);shelf();if(!auto)write()
  }
  if(auto&&!changed){$v('Hint').textContent='Kept this look';tell('Glimmer kept this look.');return}
  if(auto){saveLook();$v('Hint').textContent='New look · Avatar to undo';tell('Glimmer chose this look. Undo and save to restore the previous one.')}
  else tell('Preview · Save look to keep it.')
 }
 function appearance(){return store.active&&model?{...current,outfit:store.aliases[loaded]}:undefined}

 $v('Ask').onclick=()=>ask();
 $v('Keep').onclick=()=>{if(!model||opening||dead)return;saveLook();tell('Saved for this model.')};
 $v('Undo').onclick=()=>{const last=prior.shift();if(last)apply(last.look,last.why,false);else tell('No earlier preview for this model.')};
 $v('Zoom').onclick=()=>{$v('Zoom').textContent=viewer?.zoom()?'Portrait':'Full length'};
 $v('Reset').onclick=()=>viewer?.center();
 $v('Fit').onchange=()=>{if(viewer?.fit($v('Fit').value))$v('Zoom').textContent='Portrait'};
 $v('Pose').onclick=()=>{$v('Pose').textContent=viewer?.pause()?'Animate':'Pause'};
 $v('Enable').onchange=()=>{if(!viewer||!model||dead){$v('Enable').checked=false;return}store.active=$v('Enable').checked;sync();write()};
 $v('Models').onchange=async e=>{if(await open(e.target.value))write();else updateList()};
 $v('File').onchange=async e=>{const f=e.target.files[0];if(f&&await open(null,f))write();e.target.value=''};
 $v('Remove').onclick=async()=>{
  const id=store.id;if(id==='mira'||!confirm('Remove this imported model and its saved look from this profile? The source file is untouched.'))return;
  if(!await open('mira'))return;
  for(const k of ['looks','list','rules','taste','aliases','reasons','fabrics'])delete store[k][id];
  for(const k of ['history','favorites'])store[k]=store[k].filter(x=>x.id!==id);
  lastModel='';updateList();shelf();await write();await write('remove',id)
 };
 $v('Forget').onclick=async()=>{
  if(!confirm('Clear saved appearance choices, favorites and preferences? Imported files will remain available.'))return;
  store={...blank(),list:store.list};lastModel='';loaded='';turns=0;welcomed=false;$v('Hint').textContent='Drag to turn';$v('Brief').value=$v('Title').value='';await open('mira');await write()
 };
 api({op:'load'}).then(x=>{
  revision=x.revision;store={...blank(),...x.data};initialized=true;updateList();sync()
 }).catch(e=>{dead=true;fail(e.message)});
 return {sync,receive,after,appearance,audio:(n,ctx)=>viewer?.audio(n,ctx),quiet:()=>viewer?.quiet(),speech(u){
  u.addEventListener('start',()=>viewer?.voice(true));for(const k of ['end','error'])u.addEventListener(k,()=>viewer?.voice(false))
 }}
})();

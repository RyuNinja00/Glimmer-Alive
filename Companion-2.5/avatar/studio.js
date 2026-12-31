'use strict';
window.atelier=(()=>{
 const $v=id=>document.getElementById('v'+id),blank=()=>({id:'mira',list:{},active:false,looks:{},previous:{},history:[],rules:{},fabrics:{},mappings:{},samples:{},creative:{},aliases:{},reasons:{},favorites:[],taste:{},style:'',initiative:'manual'});
 let store=blank(),revision=0,initialized=false,mod,design,viewer,model,info={},request=null,loaded='',opening=false,dead=false;
 let patternEditor=null,saveFailed=false,photo=null,fitLib,wasStudio=false;
 let current={},prior=[],serial=Promise.resolve();
 const tell=(s,bad=false)=>{if(dead&&!bad)return;$v('Info').textContent=s;$v('Info').className=bad?'error':''};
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
  serial=serial.then(async()=>{
   if(dead)return false;
   const a=await api({op,revision,data,id});revision=a.revision;
   if(op==='save')saveFailed=false;
   return true
  }).catch(e=>{
   saveFailed=true;
   if(!e.message.startsWith('Wardrobe full.'))dead=true;
   $v('Hint').textContent='Preview only · save failed';
   tell('Unsaved. '+e.message,true);return false
  });
  return serial
 }
 const defaultModels=()=>({mira:'Selene · realistic human',...store.list});
 function updateList(){
  $v('Models').replaceChildren();
  for(const [k,name] of Object.entries(defaultModels()))add($v('Models'),'option',name).value=k;
  $v('Models').value=store.id;$v('Remove').hidden=store.id==='mira';
  $v('Enable').checked=store.active
 }
 function normalize(x){return normalizeFor(info,x)}
 function normalizeFor(fields,x){
  const normalized=Object.fromEntries(Object.entries(fields).map(([k,values])=>[k,design.accepts(k,values,x?.[k])?x[k]:values[0]]));
  if(fields.garment&&x?.photoFit&&fitLib){
   const fit=fitLib.cleanFit(x.photoFit);
   if(Object.keys(fit).length)normalized.photoFit=fit
  }
  return normalized
 }
 const names={bun:'Ponytail',wrap_dress:'Halter dress',lingerie:'Ruffled skirt set',underwear:'Tank and shorts',base_layer:'Camisole and shorts'};
 const nice=k=>Object.hasOwn(names,k)?names[k]:k.replace(/([A-Z])/g,' $1').replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
 const rules=()=>store.rules[loaded]??={};
 const permission=k=>rules()[k]||(anatomyKey(k)?'preview':'free');
 function policy(row,k){
  const select=add(row,'select','','vRule');select.id='rule-'+k;
  select.setAttribute('aria-label',nice(k)+' change permission');
  for(const [id,text] of [['free','Free'],['preview','Preview'],['pin','Fixed']])add(select,'option',text).value=id;
  select.value=permission(k);
  select.onchange=()=>{rules()[k]=select.value;write();tell(nice(k)+' · '+select.selectedOptions[0].textContent)}
 }
 for(const btn of document.querySelectorAll('[data-avatar-jump]'))btn.onclick=()=>{
  const target=document.getElementById(btn.dataset.avatarJump);
  if(!target)return;
  const section=target.closest('details');
  if(section)section.open=true;
  (section||target).scrollIntoView({block:'start'});
  (section?.querySelector('summary')||target.querySelector('summary')||target).focus({preventScroll:true})
 };
 const anatomyKey=k=>/^(jaw|eyes|headShape|shoulders|hips|waist|bust|stature|headSize|torso|arms|armBuild|hands|legs|thighs|calves|feet|neck|skin|faceLength|eyeSize|eyeSpacing|brows|nose|cheeks|chin|lips|lipTint|ears|freckles|hairLength|hairVolume|shape\d+)$/.test(k);
 const pref=()=>store.creative[loaded]??={};
 const allowedSwatches=id=>[...new Set([...(store.samples[id]?.palette||[]),store.looks[id]?.fabric,
  ...[...store.history,...store.favorites].filter(x=>x.id===id).map(x=>x.look.fabric)].filter(v=>design.isSwatch(v)))].slice(0,14);
 function mappingControls(box){
  const card=add(box,'details','','vCard');card.open=true;
  add(card,'summary','Imported materials');
  add(card,'small','Automatic mapping skips shared or ambiguous surfaces. Selecting a material tints the whole surface. For a shared texture, try Approximate by position and adjust facial alignment. Mapping changes reload the saved look.');
  for(const [key,label,id] of [['fabric','Fabric','vMaterial'],['hair','Hair','vHairMaterial'],['eyes','Eyes','vEyeMaterial']]){
   const row=add(card,'label',label,'vRow'),menu=add(row,'select');menu.id=id;
   const record=key==='fabric'?store.fabrics:(store.mappings[loaded]??={}),slot=key==='fabric'?loaded:key;
   add(menu,'option','Detect automatically').value='';
   add(menu,'option','Leave alone').value='off';
   if(key==='fabric')add(menu,'option','Drawn panels only').value='panels';
   else add(menu,'option','Approximate by position').value='region';
   model.materials.forEach((mat,i)=>add(menu,'option',(i+1)+' · '+(mat.name||'Unnamed')+(model.uncertain.has(mat)?' · check atlas':'')).value=String(i));
   menu.value=record[slot]||'';
   menu.onchange=async()=>{
    if(opening)return;
    const prev=record[slot];record[slot]=menu.value;
    if(await open(loaded))write();else{menu.value=prev||'';record[slot]=prev}
   }
  }
 }
 function alignControls(box){
  const card=add(box,'details','','vCard');card.id='vAlign';
  add(card,'summary','Align facial features');
  add(card,'small','Use Portrait and Pause. Try a visible change such as fuller lips first. Move its target area if the effect is too high, low or wide. Offsets are in millimeters on the normalized preview. They stay with this model.');
  const controls={},values=model.rig.calibration;
  function refresh(){
   for(const [k,[slider,label]] of Object.entries(controls)){
    slider.value=values[k]||0;label.textContent=slider.value+' mm'
   }
  }
  function commit(){
   if(opening||busy||dead||request)return refresh();
   const previous={...values};
   for(const [k,[slider]] of Object.entries(controls))values[k]=Number(slider.value);
   if(apply(current,$v('Why').textContent,false)){
    (store.mappings[loaded]??={}).alignment={...values};write();
    tell('Saved target positions for this model.')
   }else{model.rig.key=null;Object.assign(values,previous);apply(current,'',false)}
   refresh()
  }
  for(const [k,title] of [['eyes','Eye height'],['spacing','Eye distance from center'],['mouth','Lip height relative to eyes'],['depth','Face depth']]){
   const row=add(card,'label',title,'vRow'),slider=add(row,'input'),label=add(row,'small');
   slider.type='range';slider.min=-20;slider.max=20;slider.id='vAlign-'+k;
   slider.oninput=()=>label.textContent=slider.value+' mm';slider.onchange=commit;
   controls[k]=[slider,label]
  }
  button(card,'Reset alignment',()=>{for(const [slider] of Object.values(controls))slider.value=0;commit()}).id='vAlignReset';
  refresh()
 }
 function compatibility(){
  const showName=name=>String(name).replace(/[^\p{L}\p{N} ._-]/gu,'').slice(0,58)||'Unnamed';
  const missing=['blink','aa','happy','sad','surprised','angry','relaxed'].filter(k=>!model.exp[k]);
  const mapped=set=>[...set].map(mat=>1+model.materials.indexOf(mat)).join(', ')||'none';
  const names=model.materials.map((m,i)=>(i+1)+' · '+showName(m.name)+(model.uncertain.has(m)?' (check atlas)':''));
  const expressions=Object.keys(model.exp).slice(0,64).map(showName);
  $v('ReportText').textContent=[
   'VRM '+model.version+' · '+model.textures.mib+' MiB estimated textures after sizing',
   'Bones · '+Object.keys(model.bones).map(showName).join(', '),
   'Missing expressions · '+(missing.join(', ')||'none'),
   'Expressions and shapes · '+(expressions.join(', ')||'none'),
   'Fabric · '+(model.panelFabric?'drawn panels only':mapped(model.fabrics))+'   Hair · '+mapped(model.strands)+'   Eyes · '+mapped(model.eyeMats),
   ...(model.rig.regions?.eyes||model.rig.regions?.hair?['Position-based coloring · '+Object.keys(model.rig.regions).filter(k=>model.rig.regions[k]).join(', ')]:[]),
   'Drawing surfaces · '+design.charts(model.rig).join(', '),
   model.starter?'Selene · fitted clothing and freehand panels. Legacy looks adapt to the new wardrobe.':'Joint and mesh edits · '+model.rig.parts.filter(e=>e.skin).length+' skinned primitives. Existing clothing stays under drawn panels.',
   'Body and face controls · '+Object.keys(info).filter(anatomyKey).map(nice).join(', '),
   ...names].join('\n')
 }
 function paletteUI(){
  const s=store.samples[loaded],box=$v('Palette');box.replaceChildren();
  $v('ClearSample').hidden=!s;
  if(!s)return;
  add(box,'small',(s.outline?nice(s.outline.garment)+' · ':'')+nice(s.pattern)+' · '+(info.fabric?'Choose a colour to try it.':'Map a fabric to use these colours.'));
  for(const v of s.palette.filter(design.isSwatch)){
   const btn=button(box,'#'+v.slice(7),()=>{if(info.fabric)apply({...current,fabric:v})});
   const c=add(btn,'canvas');c.width=c.height=18;const ctx=c.getContext('2d');ctx.fillStyle='#'+v.slice(7);ctx.fillRect(0,0,18,18)
  }
 }
 function creativeUI(){
  const rule=$('#rule-panels');rule.value=permission('panels');
  rule.onchange=()=>{rules().panels=rule.value;write()};
  $v('AutomaticPatterns').checked=!!pref().patterns;
  $v('AutomaticPatterns').onchange=e=>{pref().patterns=e.target.checked;write()};
  patternEditor=design.editor(model,(panels,fresh)=>{
   if(opening||busy||request||dead||locked())return false;
   const base=fresh&&panels!=='[]'&&model.starter&&permission('garment')!=='pin'?{garment:'base_layer'}:{};
   return apply({...current,...base,panels})
  },()=>!opening&&!busy&&!request&&!dead&&!locked());
  $v('Intimates').checked=!!pref().intimates;$v('IntimateRow').hidden=!model.starter;
  $v('UseNotes').checked=!!pref().useNotes;
  $v('Learned').textContent='';
  $v('Outline').hidden=true;$v('Report').open=false;$v('ReportText').textContent='';
  $v('Report').ontoggle=()=>{if($v('Report').open)compatibility()};
  paletteUI()
 }
 function controls(){
  const box=$v('Fields');box.replaceChildren();
  if(!model.starter){mappingControls(box);alignControls(box)}
  let card;
  function group(title,open=true){
   card=add(box,'details','','vCard');card.open=open;add(card,'summary',title)
  }
  group('Expression & pose');
  for(const [k,values] of Object.entries(info)){
   if(k==='panels')continue;
   if(k==='garment'||k==='fabric'&&!info.garment||k==='hairTint'&&!info.fabric&&!info.garment)group('Wardrobe');
   if(k==='motif'){
    group('Fabric designer');
    const canvas=add(card,'canvas');canvas.id='vSwatch';canvas.width=canvas.height=240;
    const btn=button(card,'Export fabric PNG',()=>{});btn.id='vExportTile';
    add(card,'small',model.panelFabric?'Only drawn panels using Fabric receive this tile. The export keeps its material.':'A 1024 × 1024 tile made locally. Imported outfits use the mapped material and its own UV layout.')
   }
   if(k==='contour'){
    group('Pattern cutting');
    add(card,'small','Choose a new garment in Wardrobe to adjust its cut. Dimmed settings apply to other designs.')
   }
   if(k==='eyes'||k==='headShape'&&!info.eyes){
    group('Face & fit');
    add(card,'small',model.starter?'Clothes follow the body in each pose.':'Check mapped shapes on your export before enabling automatic changes.')
   }
   if(k==='headSize')group('Body proportions',false);
   if(k==='skin')group('Facial features & coloring',false);
   const row=add(card,'div','','vRow');add(row,'span',model.labels?.[k]||nice(k));
   if(k==='stitches'||k==='contour'){
    const widget=add(row,'input');widget.id='field-'+k;widget.setAttribute('aria-label',nice(k));
    widget.readOnly=true;widget.title=k==='contour'?'Chest, waist, hip and hem fullness':'Eight rows of stitches';
    policy(row,k);drawingControls(card,k);continue
   }
   const widget=add(row,'select');widget.id='field-'+k;widget.setAttribute('aria-label',nice(k));policy(row,k);
   for(const x of values)add(widget,'option',design.isSwatch(x)?'#'+x.slice(7):nice(x)).value=x;
   widget.value=current[k];widget.onchange=()=>apply({...current,[k]:widget.value},'')
  }
 }
 function drawingControls(card,k){
  const editor=add(card,'details','','vDrawing');editor.id='vDraw-'+k;
  add(editor,'summary',k==='contour'?'Adjust the silhouette':'Draw an original repeat');
  if(k==='contour'){
   for(const [i,label] of ['Chest','Waist','Hip','Hem'].entries()){
    const line=add(editor,'label',label,'vRow'),slider=add(line,'input');
    slider.type='range';slider.min=0;slider.max=9;slider.id='vEase'+i;
    slider.onchange=()=>apply({...current,contour:current.contour.slice(0,i)+slider.value+current.contour.slice(i+1)})
   }
  }else{
   const grid=add(editor,'div','','vStitches');
   for(let i=0;i<64;i++){
    const btn=button(grid,'',()=>{
     const digits=current.stitches.split(''),index=Math.floor(i/4);
     digits[index]=(parseInt(digits[index],16)^(8>>(i%4))).toString(16);
     apply({...current,motif:'custom',stitches:digits.join('')})
    });
    btn.setAttribute('aria-label','Stitch '+(1+Math.floor(i/8))+', '+(1+i%8))
   }
  }
 }
 function refreshCut(){
  patternEditor?.sync(current.panels);
  if(current.stitches)document.querySelectorAll('.vStitches button').forEach((b,i)=>{
   b.setAttribute('aria-pressed',!!(parseInt(current.stitches[Math.floor(i/4)],16)&(8>>(i%4))))
  });
  if(!model.starter)return;
  for(let i=0;i<4;i++)document.getElementById('vEase'+i).value=current.contour[i];
  const visible=design.activeKeys(current);
  for(const key of Object.keys(design.patternFields)){
   document.getElementById('field-'+key)?.parentElement.classList.toggle('vDormant',!visible.has(key))
  }
 }
 function refreshPalette(){
  if(info.fabric){
   info.fabric=[...new Set([...info.fabric.filter(v=>!design.isSwatch(v)),...allowedSwatches(loaded),current.fabric])];
   controls();design.fabricUI(model);refreshCut()
  }
  paletteUI()
 }
 $v('Sample').onchange=async e=>{
  const f=e.target.files[0],origin=model;e.target.value='';
  if(!f||!origin||opening||locked()||dead)return;
  try{
   const {sample,guess,outline}=await design.sample(f,$v('SampleType').value==='flat');
   if(origin!==model||locked()||opening||dead)return;
   store.samples[loaded]=sample;refreshPalette();write();
   $v('Outline').hidden=!guess;
   if(guess){
    const menu=$v('Guess');menu.replaceChildren();
    for(const cut of ['sweater','wrap_dress','jacket',...design.cuts])add(menu,'option',nice(cut)).value=cut;
    menu.value=guess;
    $v('OutlineInfo').textContent='Estimated outline · '+[outline.pieces+' piece',outline.hem,outline.top].join(' · ')+'. Check or change the cut.';
    $v('AcceptCut').onclick=()=>{
     if(origin!==model||store.samples[loaded]!==sample)return;
     sample.outline=menu.value===guess?{...outline,garment:guess}:{garment:menu.value};
     $v('Outline').hidden=true;paletteUI();write();tell('Added this cut as inspiration.')
    };
    $v('IgnoreCut').onclick=()=>{$v('Outline').hidden=true}
   }
   tell('Saved colours and a pattern estimate. Glimmer can use them on the next design.')
  }catch(err){tell('Sample unavailable. '+err.message,true)}
 };
 $v('ClearSample').onclick=()=>{$v('Outline').hidden=true;delete store.samples[loaded];refreshPalette();write();tell('Reference removed. Existing looks keep their colours.')};
 $v('UseNotes').onchange=e=>{pref().useNotes=e.target.checked;$v('Learned').textContent='';write()};
 $v('Intimates').onchange=e=>{pref().intimates=e.target.checked;write()};
 function setAnatomy(value){
  if(!model)return;
  for(const k of Object.keys(info))if(anatomyKey(k)&&permission(k)!=='pin'){
   rules()[k]=value;document.getElementById('rule-'+k).value=value
  }
  write();tell(value==='free'?'Unpinned proportions and features are Free. Choose an initiative for automatic changes.':'Unpinned proportions and features are now Preview only.')
 }
 $v('Evolve').onclick=()=>setAnatomy('free');
 $v('PreviewOnly').onclick=()=>setAnatomy('preview');
 function preview(x,why,remember=true){
  if(patternEditor?.dirty()&&(x.panels||'[]')!==current.panels&&!confirm('Discard the unfinished drawing and replace the fitted panels?'))return false;
  return apply(x,why,remember)
 }
 function apply(x,why='',remember=true){
  if(!model)return;
  if(info.fabric&&design.isSwatch(x.fabric)&&!info.fabric.includes(x.fabric)){
   info.fabric.push(x.fabric);controls()
  }
  const next=normalize(x);
  try{design.dress(model,next)}catch(err){
   model.lastKey=null;design.dress(model,current);tell('Unable to fit that design. Previous look retained.',true);
   for(const [k,v] of Object.entries(current)){const el=document.getElementById('field-'+k);if(el)el.value=v}
   return false
  }
  if(remember){prior.unshift({look:current,why:$v('Why').textContent});prior=prior.slice(0,20)}
  if(Object.keys(next).some(k=>!['pose','expression'].includes(k)&&JSON.stringify(next[k])!==JSON.stringify(current[k])))photo?.wardrobe();
  current=next;photo?.sync();refreshCut();viewer.look(current,meta?.tone);
  for(const [k,v] of Object.entries(current)){const e=document.getElementById('field-'+k);if(e){
   e.value=v;
   if(e.options?.[0]?.value==='original'){
    const fit=current.photoFit;
    e.options[0].textContent=fit&&(Object.hasOwn(fit,k)||Object.hasOwn(fit,k+'Depth')||k==='hips'&&Object.hasOwn(fit,'hipDepth'))?'Fitted':nice('original')
   }
  }}
  $v('Why').textContent=why;return true
 }
 async function open(id,file,confirmed=false){
  if(opening||!initialized||dead)return;
  if(!confirmed&&patternEditor?.dirty()&&!confirm('Discard the unfinished drawing and load the saved look?'))return false;
  opening=true;let candidate;
  try{
   tell('Loading model…');
   mod??=await import('./view.js');design??=await import('./design.js');
   if(file&&file.size>67108864)throw Error('The file exceeds 64 MiB.');
   const buf=file?await file.arrayBuffer():id==='mira'?await (await fetch('/avatar/selene.vrm')).arrayBuffer():await api({op:'read',id});
   candidate=await mod.parse(buf,!file&&id==='mira');
   if(file){
    const hash=await crypto.subtle.digest('SHA-256',buf);
    id=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
   }
   const choices=design.fields(candidate,store.fabrics[id],store.mappings[id],allowedSwatches(id));
   if(candidate.starter)fitLib??=await import('./fit.js');
   const first=!loaded;
   const previous=store.looks[id]||{};
   const outfit=normalizeFor(choices,{...previous,...(!first&&id!==loaded?{expression:current.expression,pose:current.pose}:{})});
   design.dress(candidate,outfit,false);
   viewer??=mod.viewer($v('Display'),fail);
   if(file){
    const result=await api(file);if(id!==result.id)throw Error('Model changed during import.');
    store.list[id]=file.name.slice(0,70)
   }
   photo?.clear();$v('Photo').open=false;$v('Photo').hidden=!candidate.starter;
   viewer.put(candidate);model=candidate;candidate=null;
   $v('Detail').hidden=!model.wardrobe;
   detail(false);
   store.id=loaded=id;info=choices;prior=[];current=outfit;
   if(!first&&matchMedia('(prefers-reduced-motion: no-preference)').matches)$v('Display').animate([{opacity:.25},{opacity:1}],{duration:240});
   controls();creativeUI();apply(current,store.reasons[id]||'',false);updateList();memoryUI();sync();
   tell('VRM '+model.version+' · '+model.parts.length+' meshes · '+Object.keys(model.exp).length+' expression controls'+(model.textures.mib?' · approx. '+model.textures.mib+' MiB textures'+(model.textures.resized?' (preview reduced)':''):''));
   return true
  }catch(e){
   if(candidate)mod.dispose(candidate);
   if(!model){fail('Cannot display model. '+e.message);if(id!=='mira'&&store.list[id])store.id=id}else tell('Previous model retained. '+e.message,true);
   updateList();return false
  }finally{opening=false}
 }
 $v('Photo').ontoggle=async()=>{
  if(!$v('Photo').open||photo||!model?.starter)return;
  try{
   const {mountFit}=await import('./fitting.js');
   if(!model?.starter||photo)return;
   photo=mountFit($v('PhotoPanel'),{
    sewing:{
     read:()=>store.sewing,
     readShape:()=>store.studioShape,
     saveShape:async next=>{
      if(dead||locked()||!model?.starter||tab!=='atelier')return false;
      const previous=store.studioShape;store.studioShape=next;
      if(await write())return true;
      if(store.studioShape===next)store.studioShape=previous;
      return false
     },
     save:async next=>{
      if(dead||locked()||!model?.starter||tab!=='atelier')return false;
      const previous=store.sewing;store.sewing=next;
      if(await write())return true;
      if(store.sewing===next)store.sewing=previous;
      return false
     },
     refresh:()=>viewer?.look(current,meta?.tone),
     design:sew
    },
    sample:async()=>{
     const [image,rows]=await Promise.all(['png','json'].map(ext=>fetch('/avatar/selene-studio.'+ext)));
     if(!image.ok||!rows.ok)throw Error('Missing studio example');
     return {sheet:await image.blob(),rows:await rows.json()}
    },
    onAnalysis:active=>viewer?.measuring(active),
    onLive:scene=>{
     if(scene&&(!model?.starter||opening||request||dead||locked()||tab!=='atelier'))return false;
     viewer.live(scene);return true
    },
    portrait:data=>{
     if(!model?.starter)return;
     model.portrait?.(data);viewer.look(current,meta?.tone)
    },
    get:()=>current,locked:k=>permission(k)==='pin',
    put(next,why){
     if(!model?.starter||opening||busy||request||dead||locked()||tab!=='atelier')return false;
     if(!preview(next,why))return false;
     tell('Preview only · Save look to keep it.');return true
    },
    focus(face){
     $v('Fit').value='stand';const wide=viewer.fit('stand');
     if(wide===face)viewer.zoom();
     detail(face);viewer.center();$v('Zoom').textContent=face?'Full length':'Portrait'
    }
   })
  }catch{tell('Could not open photo fitting. Verify the installation.',true)}
 };
 function sync(){
  if(!initialized||!state||!$v('Stage'))return;
  if($v('Learned').dataset.rev!==String(state.rev))$v('Learned').textContent='';
  const studio=tab==='atelier',dock=store.active&&['chat','scene','close'].includes(tab);
  if((studio||dock)&&!model&&!opening&&!dead){open(store.id);return}
  $v('Name').textContent=state.profile.name;
  const parent=dock?$v('Dock'):$('#stageHome');
  if($v('Stage').parentNode!==parent)parent.append($v('Stage'));
  document.body.classList.toggle('withAvatar',dock&&!!model);
  $v('Dock').hidden=!dock||!model;
  if(!studio){
   if(wasStudio){photo?.leave();$v('Photo').open=false}
   $v('Fit').value='stand';viewer?.fit('stand')
  }
  wasStudio=studio;
  viewer?.look(current,meta.tone);viewer?.show(studio||dock);visit()
 }
 let turns=0,welcomed=false,lastModel='',pendingSwap=null;
 const desc=x=>[design?.describe(x.panels),x.fabric,x.motif,names[x.garment]||x.garment,names[x.hairstyle]||x.hairstyle,x.jewelry].filter(Boolean).join(' · ').replaceAll('_',' ')||'Custom look';
 const entry=()=>({id:loaded,look:{...current},why:$v('Why').textContent,at:Date.now()});
 const ours=list=>list.filter(x=>x.id===loaded);
 const localVotes=()=>store.taste[loaded]||{};
 const locked=()=>window.liveHandy?.active()||!$('#room').hidden;
 function summary(){
  const likes=[],less=[],repeated={},counts={};
  for(const [k,n] of Object.entries(localVotes()))if(n)(n>0?likes:less).push(k);
  for(const x of ours(store.history).slice(0,12))for(const [k,v] of Object.entries(x.look)){
   if(k==='panels'||!x.keys.includes(k)||['auto','original','plain','none','natural'].includes(v)||/^shape\d+$|^(variant|stitches|contour)$/.test(k))continue;
   const key=k+'='+v;
   counts[key]=(counts[key]||0)+1;
   if(counts[key]>=2)repeated[key]=counts[key]
  }
  const signatures=Object.keys(repeated).sort((a,b)=>repeated[b]-repeated[a]).slice(0,6);
  return {yourOwnRecurringChoices:signatures,partnerLikes:likes.slice(-10),partnerDislikes:less.slice(-10),direction:store.style||'balanced',sample:store.samples[loaded],lastThree:ours(store.history).slice(0,3).map(x=>desc(x.look)),controls:model?.labels}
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
    button(row,'Try on',()=>{if(preview(x.look,x.why))tell('Preview · Save look to keep it.')});
    button(row,'Remove',()=>{store[list]=store[list].filter(y=>y!==x);shelf();write()})
   }
  }
  $v('Alias').value=store.aliases[loaded]||'';
  $v('Catalog').textContent=Object.values(store.aliases).join(' · ')||'No named models yet.';
  $v('Back').hidden=!lastModel||!defaultModels()[lastModel]||loaded===lastModel
 }
 function cadence(){
  $v('Cadence').textContent=store.initiative==='evolve'?'Starts after 3 eligible Chat replies. Glimmer can keep this look or redesign it, then wait 3–12 replies. Next check in '+Math.max(1,(pref().next||3)-turns)+'.':''
 }
 function memoryUI(){
  $v('Previous').hidden=!store.previous[loaded];
  turns=0;cadence();
  const sel=$v('Target');sel.replaceChildren();add(sel,'option','Whole look').value='*';
  for(const k of Object.keys(info))add(sel,'option',model.labels[k]||nice(k)).value=k;
  $v('Initiative').value=store.initiative;$v('Style').value=store.style||'balanced';shelf()
 }
 function vote(n){
  if(!loaded)return;
  const key=$v('Target').value,ratings=store.taste[loaded]??={};
  const fields=key==='*'?[...(current.panels&&current.panels!=='[]'?['panels']:[]),'garment','fabric','hairstyle','hairTint','jewelry','motif','thread','eyes',...design.activeKeys(current)].filter(k=>current[k]):[key];
  for(const k of fields){
   const tag=k+'='+(k==='panels'?(design.describe(current.panels)||'no panels'):current[k]),v=Math.max(-4,Math.min(4,(ratings[tag]||0)+n));delete ratings[tag];if(v)ratings[tag]=v
  }
  while(Object.keys(ratings).length>48)delete ratings[Object.keys(ratings)[0]];
  shelf();write()
 }
 $v('Like').onclick=()=>vote(1);$v('Less').onclick=()=>vote(-1);
 $v('ClearVotes').onclick=()=>{delete store.taste[loaded];shelf();write()};
 $v('ClearPicks').onclick=()=>{store.history=store.history.filter(x=>x.id!==loaded);delete store.reasons[loaded];$v('Why').textContent='';prior=[];shelf();write()};
 $v('Star').onclick=()=>{if(!loaded)return;store.favorites.unshift({...entry(),title:$v('Title').value.trim()||desc(current)});store.favorites.length=Math.min(store.favorites.length,36);$v('Title').value='';shelf();write()};
 $v('Style').onchange=e=>{store.style=e.target.value;write()};
 $v('Initiative').onchange=e=>{store.initiative=e.target.value;turns=0;welcomed=true;cadence();write()};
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
 $v('Previous').onclick=()=>{
  const previous=store.previous[loaded];
  if(previous&&preview(previous.look,previous.why))tell('Previous save previewed. Save look to restore it.')
 };
 function saveLook(){
  const saved=normalize(store.looks[loaded]);
  if(JSON.stringify(saved)!==JSON.stringify(current)){
   store.previous[loaded]={look:saved,why:store.reasons[loaded]||''};$v('Previous').hidden=false
  }
  store.looks[loaded]={...current};store.reasons[loaded]=$v('Why').textContent;return write()
 }
 function canAuto(){
  return !state?.pauseAll&&model&&store.active&&!saveFailed&&!dead&&!busy&&!opening&&!request&&tab==='chat'&&mode==='chat'&&!patternEditor?.dirty()&&!document.hidden&&!locked()&&!$('#msg').value.trim()&&
   JSON.stringify(normalize(store.looks[loaded]))===JSON.stringify(current)
 }
 function visit(){
  if(welcomed||store.initiative!=='visit'||!store.active||tab!=='chat'||!model)return;
  welcomed=true;setTimeout(()=>{if(canAuto()&&store.initiative==='visit')ask(true,'Pick your own look for the start of this visit.')},1100)
 }
 function shortBrief(text){
  let out='',n=0;
  const enc=new TextEncoder();
  for(const character of text){n+=enc.encode(character).length;if(n>380)break;out+=character}
  return out
 }
 // Only direct requests belong to the invitation mode. 'From scratch'
 // also occurs in cooking, projects and reported speech.
 function invitation(text){
  let line=text.trim().toLowerCase();
  const name=state.profile.name.trim().toLowerCase();
  if(name&&line.startsWith(name+','))line=line.slice(name.length+1).trimStart();
  line=line.replace(/^(?:hey|hi|okay|ok)[, ]+/, '')
   .replace(/^(?:please[, ]+)?(?:(?:can|could|would|will) you |i (?:want|would like) you to |i['’]d like you to )?(?:please[, ]+)?/, '');
  const request=line.split(/[.!?;\n]/,1)[0];
  if(/^(?:change (?:your |the )?(?:look|clothes|clothing|outfit|hair|dress|appearance|face|body|proportions)|dress up|try on|surprise me with (?:a |your )?(?:look|outfit))\b/.test(request))return 'catalog';
  if(!/^(?:draft|design|create|make|sew|invent|pick|choose)\b/.test(request))return '';
  if(!/\b(?:outfits?|looks?|clothes|clothing|garments?|dresses|dress|underwear|lingerie|skirts?|pants|shorts|shirts?|tops?|blouses?|bras?|bralettes?|briefs|bodysuits?|jumpsuits?|sweaters?|jackets?|costumes?|sleeves?|trousers|camisoles?)\b/.test(request))return '';
  return /\b(?:from scratch|original|new pattern|blank pattern)\b/.test(request)?'draft':'catalog'
 }
 function after(d){
  if(d.mode!=='chat'||tab!=='chat'||!store.active||!model||locked()||state?.pauseAll)return;
  if(/["“”<>`]|\b(?:don.t|do not|do n.t|not|no|stop|never|avoid|wouldn.t|can.t|won.t|said|quote|asked|pretend|imagine|hypothetically|if|unless|cancel|keep wearing|leave it)\b/i.test(d.text))return;
  let brief='';
  if(store.initiative==='evolve'&&canAuto()){
   turns++;cadence();
   if(turns>=(pref().next||3))brief='Decide whether to keep this look or evolve it in your own direction.'
  }
  if(store.initiative==='often'&&++turns>=3)brief='We have been chatting for a while. Pick a look that suits your current mood.';
  if(store.initiative==='invite'){
   const intent=invitation(d.text);
   if(intent==='draft'){
    if(!canAuto())return;
    if(!pref().patterns||permission('panels')!=='free'){
     $v('Hint').textContent='Design paused · check pattern permissions in Avatar';return
    }
    turns=0;ask(true,shortBrief(d.text),false,true);return
   }
   if(intent)brief=shortBrief(d.text)
  }
  if(brief&&canAuto()){turns=0;ask(true,brief)}
 }
 async function sew(spec,occasion,auto){
  const allowed=()=>model?.starter&&!dead&&!opening&&!locked()&&
   ['garment','fabric','panels'].every(k=>permission(k)!=='pin'&&(!auto||permission(k)==='free'))&&
   (auto?canAuto()&&pref().patterns&&photo?.lace.enabled&&store.initiative!=='manual':tab==='atelier');
  if(request||busy||!allowed())throw Error('Check garment, fabric and panel permissions. Previous fitting kept.');
  const choices={...spec.choices};
  if(!pref().intimates&&(auto||!/\b(?:underwear|lingerie|corset|teddy|stockings|briefs)\b/i.test(occasion))){
   choices.bodice=['fitted','separates'];choices.lower=['shorts','leggings'];
   choices.stockings=['none'];choices.overskirt=['none']
  }
  const ticket=request={model,sewing:true,initiative:store.initiative};
  const evolve=auto&&store.initiative==='evolve';
  const {partnerLikes,partnerDislikes,direction}=summary();
  try{
   const ok=await run({op:'style_plan',choices,prior:spec.prior,
    taste:{...spec.taste,partnerLikes,partnerDislikes,direction},
    brief:shortBrief(occasion||'Design an original fitted look for Selene using the sewing choices.'),
    useNotes:!!pref().useNotes,partial:evolve,evolve});
   if(!ok||ticket!==request)return
  }finally{if(request===ticket)request=null}
  if(ticket.model!==model||!allowed()||auto&&ticket.initiative!==store.initiative)return;
  const result=ticket.result;
  if(evolve&&result){
   pref().next=Number.isInteger(result.revisit)&&result.revisit>=3&&result.revisit<=12?result.revisit:6;
   turns=0;cadence();write()
  }
  return result
 }
 async function ask(auto=false,occasion='',swap=false,originate=false){
  if(!model||opening||busy||request||locked()||dead)return;
  if(auto&&!swap&&photo?.lace.enabled){
   $v('Hint').textContent='Designing a fitting…';
   try{
    const ok=await photo.lace.auto(occasion);
    $v('Hint').textContent=ok?'Studio fitting ready':'Previous fitting kept'
   }catch(e){$v('Hint').textContent=e.message}
   return
  }
  if(!auto&&!swap&&patternEditor?.dirty()&&!confirm('Replace unfitted panel edits with Glimmer’s next design?'))return;
  const choices=swap?{outfit:Object.values(store.aliases)}:Object.fromEntries(Object.entries(info).filter(([k])=>permission(k)==='free'||!auto&&permission(k)==='preview'));
  if(originate&&!choices.panels){tell('Set Original panels to Preview or Free in the pattern studio.',true);return}
  if(originate){
   for(const k of ['garment',...Object.keys(design.patternFields)])if(k!=='finish')delete choices[k]
  }else if(!pref().patterns||!auto)delete choices.panels;
  if(choices.garment&&current.garment!=='base_layer')choices.garment=choices.garment.filter(k=>k!=='base_layer');
  if(swap&&choices.outfit.length<2){tell('Name at least two models first.');return}
  if(!Object.keys(choices).length){tell('No features available to change.');return}
  const prompt=occasion||$v('Brief').value;
  if(!swap&&choices.garment&&!pref().intimates&&(auto||!/\b(?:underwear|lingerie|bra|bralette|briefs|bustier)\b/i.test(prompt))){
   choices.garment=choices.garment.filter(k=>!design.intimate.includes(k))
  }
  const evolve=auto&&store.initiative==='evolve';
  if(!originate&&!swap&&!evolve&&(auto&&store.initiative==='invite'||!prompt.trim()||store.style==='explore')){
   const keys=/\b(?:body|face|proportions)\b/i.test(prompt)?Object.keys(choices).filter(anatomyKey):/\bhair\b/i.test(prompt)?['hairstyle','hairTint']:/\bcolou?r\b/i.test(prompt)?['fabric','hairTint']:['garment','fabric','motif','jewelry','hairstyle'];
   const visible=keys.find(k=>choices[k]?.length>1&&!prompt.toLowerCase().includes(current[k].replaceAll('_',' ')));
   if(visible)choices[visible]=choices[visible].filter(x=>x!==current[visible]);
  }
  const ticket=request={model,choices,auto,swap,originate,initiative:store.initiative,baseline:JSON.stringify(current)};
  tell('Glimmer is considering a look.');
  if(auto)$v('Hint').textContent='Choosing a look…';
  const surfaces=choices.panels?design.charts(model.rig):[];
  const ok=await run({op:'style_plan',brief:shortBrief(prompt),choices,prior:{...current,photoFit:undefined},surfaces,originate,taste:summary(),partial:!swap,drawing:!swap,evolve,useNotes:!swap&&!!pref().useNotes});
  if(!ok&&request===ticket){tell('No change. See the message above.',true);$v('Hint').textContent='Previous look kept'}
  if(request===ticket)request=null;
  if(pendingSwap){const [id,why]=pendingSwap;pendingSwap=null;await switchTo(id,why)}
 }
 function receive(result){
  if(request?.model!==model||!model||locked())return;
  if(request.sewing){request.result=result;return}
  const {auto,swap,choices}=request;
  if(!result.look||request.baseline!==JSON.stringify(current)||dead||opening||
   !Object.entries(result.look).every(([k,v])=>Object.hasOwn(choices,k)&&design.accepts(k,choices[k],v)&&
   (swap||permission(k)==='free'||!auto&&permission(k)==='preview')))return;
  if(!Object.entries(choices).every(([k,v])=>Object.hasOwn(result.look,k)||design.accepts(k,v,current[k])))return;
  if(swap){
   const id=Object.keys(store.aliases).find(k=>store.aliases[k]===result.look.outfit);
   if(id===loaded){tell('Glimmer picked the current model.');$v('Why').textContent=result.why}
   else if(id&&confirm('Switch the whole avatar to '+store.aliases[id]+'? '+result.why))pendingSwap=[id,result.why];
   return
  }
  if(auto&&(saveFailed||patternEditor?.dirty()||tab!=='chat'||mode!=='chat'||document.hidden||!store.active||state.pauseAll||$('#msg').value.trim()||request.initiative!==store.initiative)){$v('Hint').textContent='Previous look kept';return}
  if(auto&&store.initiative==='evolve'){
   pref().next=Number.isInteger(result.revisit)&&result.revisit>=3&&result.revisit<=12?result.revisit:6;
   cadence();
   if(result.keep){
    $v('Hint').textContent='Kept this look';$v('Why').textContent=result.why;
    tell('Glimmer decided to keep this look.');write();return
   }
  }
  const changes={...result.look};
  if(request.originate&&(!changes.panels||changes.panels==='[]'||changes.panels===current.panels))return;
  if(changes.panels){
   if(auto&&(!pref().patterns||patternEditor?.dirty()))return;
   if(changes.panels!=='[]'&&model.starter&&!changes.garment&&(permission('garment')==='free'||!auto&&permission('garment')==='preview'))changes.garment='base_layer'
  }
  if(model.starter){
   const visible=design.activeKeys({...current,...changes});
   for(const k of Object.keys(design.patternFields))if(!visible.has(k))delete changes[k]
  }
  $v('Learned').dataset.rev=String(state.rev);
  $v('Learned').textContent=pref().useNotes?(result.preferences?.length?'From Chat memories · '+result.preferences.join(' · '):'No eligible style preferences for this choice.'):'';

  if((changes.motif||current.motif)!=='custom')delete changes.stitches;
  const changed=Object.entries(changes).some(([k,v])=>v!==current[k]);
  if(!apply({...current,...changes},result.why,changed))return;
  if(state.profile.learn!==false){
   store.history.unshift({...entry(),keys:Object.keys(changes)});store.history=store.history.slice(0,24);shelf();if(!auto)write()
  }
  if(auto&&!changed){write();$v('Hint').textContent='Kept this look';tell('Glimmer kept this look.');return}
  if(auto){saveLook();$v('Hint').textContent='New look · Avatar to undo';tell('Glimmer chose this look. Undo and save to restore the previous one.')}
  else tell('Preview · Save look to keep it.')
 }
 function appearance(){
  if(!store.active||!model)return;
  const look={...current,outfit:store.aliases[loaded]},visible=design.activeKeys(look);
  for(const k of Object.keys(design.patternFields))if(!visible.has(k))delete look[k];
  if(look.panels&&look.panels!=='[]'){
   const pieces=JSON.parse(look.panels);
   look.construction=pieces.length+' original panels';
   look.drape=[...new Set(pieces.map(p=>p[0]))].join(' ').slice(0,32);
   look.panelColors=[...new Set(pieces.map(p=>p[1].replace('#','')))].join(' ').slice(0,32);
  }
  if(model.panelFabric&&!(look.panels&&JSON.parse(look.panels).some(p=>p[1]==='fabric'))){
   for(const k of ['fabric','motif','scale','placement','variant','border'])delete look[k]
  }
  if(model.starter)look.starter='selene';
  const fitting=photo?.lace.look;
  if(fitting){
   look.garment=fitting.bodice+' '+fitting.lower;
   look.fabric=fitting.dye==='keep'?fitting.textile:fitting.dye+' '+fitting.textile;
   look.construction=fitting.neckline+' '+fitting.sleeves;
   delete look.drape;delete look.panelColors
  }
  delete look.photoFit;delete look.panels;delete look.stitches;delete look.contour;
  return look
 }

 $v('Ask').onclick=()=>ask();
 $v('Draft').onclick=()=>ask(false,'',false,true);
 $v('Keep').onclick=async()=>{
  if(!model||opening||dead)return;
  if(patternEditor?.dirty()){tell('Fit or discard your panel edits before saving.',true);return}
  const saved=current;
  if(await saveLook()&&current===saved){
   $v('Hint').textContent='Drag to turn';tell('Saved for this model.')
  }
 };
 $v('Undo').onclick=()=>{const last=prior[0];
  if(!last)tell('No earlier preview for this model.');
  else if(preview(last.look,last.why,false))prior.shift()};
 function detail(on){
  viewer?.detail(on);
  $v('Detail').setAttribute('aria-pressed',String(on));
  $v('Detail').textContent=on?'Portrait':'Close-up'
 }
 $v('Detail').onclick=()=>{
  if(!viewer||!model?.wardrobe)return;
  $v('Fit').value='stand';
  if(viewer.fit('stand'))viewer.zoom();
  $v('Zoom').textContent='Full length';
  detail($v('Detail').getAttribute('aria-pressed')!=='true')
 };
 $v('Zoom').onclick=()=>{detail(false);$v('Zoom').textContent=viewer?.zoom()?'Portrait':'Full length'};
 $v('Reset').onclick=()=>viewer?.center();
 $v('Fit').onchange=()=>{detail(false);if(viewer?.fit($v('Fit').value))$v('Zoom').textContent='Portrait'};
 $v('Pose').onclick=()=>{$v('Pose').textContent=viewer?.pause()?'Animate':'Pause'};
 $v('Enable').onchange=()=>{if(!viewer||!model||dead){$v('Enable').checked=false;return}store.active=$v('Enable').checked;sync();write()};
 $v('Models').onchange=async e=>{if(await open(e.target.value))write();else updateList()};
 $v('File').onchange=async e=>{const f=e.target.files[0];if(f&&await open(null,f))write();e.target.value=''};
 $v('Remove').onclick=async()=>{
  const id=store.id;if(id==='mira'||!confirm('Remove this imported model and its saved look from this profile? The source file is untouched.'))return;
  if(!await open('mira',null,true))return;
  for(const k of ['looks','previous','list','rules','taste','aliases','reasons','fabrics','creative','mappings','samples'])delete store[k][id];
  for(const k of ['history','favorites'])store[k]=store[k].filter(x=>x.id!==id);
  lastModel='';updateList();shelf();if(await write())await write('remove',id)
 };
 $v('Forget').onclick=async()=>{
  if(!confirm('Clear saved appearance choices, favorites and preferences? Imported files will remain available.'))return;
  store={...blank(),list:store.list};lastModel='';loaded='';turns=0;welcomed=false;$v('Hint').textContent='Drag to turn';$v('Brief').value=$v('Title').value='';await open('mira',null,true);await write()
 };
 api({op:'load'}).then(x=>{
  revision=x.revision;store={...blank(),...x.data};initialized=true;updateList();sync()
 }).catch(e=>{dead=true;fail(e.message)});
 return {sync,receive,after,appearance,refreshControls:()=>patternEditor?.refresh(),audio:(n,ctx)=>viewer?.audio(n,ctx),quiet:()=>viewer?.quiet(),speech(u){
  u.addEventListener('start',()=>viewer?.voice(true));for(const k of ['end','error'])u.addEventListener(k,()=>viewer?.voice(false))
 }}
})();

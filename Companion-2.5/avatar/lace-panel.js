import {sizeRange,shape,baseline,relaxed} from './bust.js';
import {techniques,choices,original,describe,draft,recall} from './seam.js';
import {teal,complete,interpret,trace,recipe,limits} from './couture.js';

async function pixels(file){
 if(!file)return;
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>16*1024**2)
  throw Error('Choose a PNG, JPG or WebP up to 16 MiB.');
 const pic=await createImageBitmap(file,{imageOrientation:'from-image'});
 try{
  if(pic.width*pic.height>36000000||Math.min(pic.width,pic.height)<128)throw Error('Choose a 128 px or larger crop up to 36 megapixels.');
  const canvas=document.createElement('canvas'),ratio=Math.min(1,900/Math.max(pic.width,pic.height));
  canvas.width=Math.round(pic.width*ratio);canvas.height=Math.round(pic.height*ratio);
  const c=canvas.getContext('2d');c.drawImage(pic,0,0,canvas.width,canvas.height);
  return c.getImageData(0,0,canvas.width,canvas.height)
 }finally{pic.close()}
}

export function mountLace(host,focus,bridge){
 let active,version=0,pattern=teal;
 function add(parent,tag,label){
  const el=document.createElement(tag);parent.append(el);
  if(label)el.textContent=label;
  return el
 }
 const pane=add(host,'details');pane.hidden=true;pane.id='laceFit';
 add(pane,'summary','Selene Atelier · design and fit');
 const body=add(pane,'div');body.className='sewBody';
 const sizeLabel=add(body,'label','Bust size'),readout=add(sizeLabel,'output');
 const size=add(body,'input');size.id='studioBust';size.type='range';
 size.min=sizeRange[0];size.max=sizeRange[1];size.step=1;
 sizeLabel.htmlFor=size.id;readout.setAttribute('for',size.id);
 const advanced=add(body,'details');
 add(advanced,'summary','Adjust shape');
 const shapeInputs={};
 for(const [key,label] of Object.entries({width:'Base width',drop:'Lower position',fullness:'Lower fullness',spacing:'Spacing'})){
  const l=add(advanced,'label',label),out=add(l,'output'),input=add(advanced,'input');
  input.id=l.htmlFor='studio'+key[0].toUpperCase()+key.slice(1);
  input.type='range';input.min=-100;input.max=100;input.step=1;
  input.oninput=resize;input.onchange=storeShape;
  shapeInputs[key]={input,out}
 }
 const options=add(body,'div');options.className='laceRow';
 const effect=add(options,'label'),motion=add(effect,'input');
 motion.type='checkbox';motion.id='studioMotion';
 effect.append(' Natural movement');
 const style=add(body,'label'),walk=add(style,'input');
 walk.type='checkbox';walk.id='studioWalk';
 style.append(' Use motion capture for Walk');
 walk.onchange=()=>{if(active)active.captured=walk.checked};
 add(body,'small','Adapted from Bandai Namco Research Inc. · CC BY-NC 4.0 · Noncommercial use');
 const bodyNote=add(body,'small');
 const quality=add(body,'select');
 quality.id='studioSolver';quality.setAttribute('aria-label','Cloth solver');
 for(const [value,label] of [[4,'NeDO · real time (4)'],[10,'NeDO · detail (10)'],[30,'NeDO · research (30)'],[0,'XPBD · CPU']]){
  const option=add(quality,'option',label);option.value=value
 }
 const collision=add(body,'label'),dense=add(collision,'input');
 dense.type='checkbox';dense.id='studioDense';
 collision.append(' Measure swept clearances · slower');
 dense.onchange=()=>{if(active)active.physics.dense=dense.checked};
 const feedback=add(body,'small');feedback.id='solverStatus';
 const benchmark=button(body,'Measure 10 seconds','solverMeasure',measureSolver);
 let sampleTimer,reportTimer;
 function report(){
  const s=active?.physics?.stats;
  if(!s)return;
  feedback.textContent=s.status+(s.mode&&s.ms?' · '+s.particles+' particles · '+s.ms.toFixed(1)+' ms last batch · '+(s.bytes/1048576).toFixed(1)+' MiB buffers':'')
 }
 quality.onchange=async()=>{
  if(!active)return;
  clearInterval(reportTimer);reportTimer=setInterval(report,1000);
  const ready=active.physics.enable(Number(quality.value));
  report();await ready;report()
 };
 function measureSolver(){
  const scene=active,s=scene.physics.stats;
  const expired=s.expired,skipped=s.skipped;
  const frames=[],batches=[];
  let last,closest=Infinity,depth=0,residual=0,contact=0,uncertain=false;
  const swept=!!scene.physics.dense;
  let arm=0,inter=0,layerTime=0,layerResidual=0;
  scene.physics.observe=(now,rows)=>{
   if(last)frames.push(now-last);
   last=now;
   let longest=0;
   for(const r of rows||[]){
    if(swept){
     if(!r.sweptBounded&&r.sweptLowMM!=null)closest=Math.min(closest,r.sweptLowMM);
     if(r.uncertain)uncertain=true
    }else if(!r.bounded)closest=Math.min(closest,r.minMM);
    depth=Math.max(depth,r.penetrationMM);
    residual=Math.max(residual,r.residualMM);
    longest=Math.max(longest,r.durationMS)
   }
   contact+=rows?.durationMS??longest;
   const cloth=scene.scene.getObjectByName('Sewn top')?.userData.cloth;
   if(cloth){
    arm=Math.max(arm,cloth.armDepthMM);inter=Math.max(inter,cloth.layerDepthMM);
    layerResidual=Math.max(layerResidual,cloth.layerResidualMM);layerTime+=cloth.layerMS
   }
  };
  scene.physics.onBatch=ms=>batches.push(ms);
  function pct(a){
   if(!a.length)return '—';
   a.sort((a,b)=>a-b);
   return [.5,.95].map(q=>a[Math.ceil(a.length*q)-1].toFixed(1)).join(' / ')+' ms'
  }
  const start=performance.now(),base=s.steps,hits=s.applied,poses=s.poses,stale=s.stale;
  dense.disabled=benchmark.disabled=quality.disabled=true;
  clearInterval(reportTimer);
  feedback.textContent='Measuring. Keep the animation playing and this window visible.';
  sampleTimer=setTimeout(()=>{
   scene.physics.observe=scene.physics.onBatch=null;
   if(scene!==active)return;
   const duration=(performance.now()-start)/1000;
   feedback.textContent=s.status+' · '+((s.poses-poses)/duration).toFixed(1)+' posed frames/s · '+
    (s.steps-base)+' completed batches · '+(s.applied-hits)+' panel updates · '+
    (s.stale-stale)+' stale batches · '+(s.expired-expired)+' expired panels · '+(s.skipped-skipped)+' busy frames · '+
    'p50 / p95 frame '+pct(frames)+' · solver '+pct(batches)+' · '+(s.bytes/1048576).toFixed(1)+' MiB buffers'+
    (worn||top?(swept?' · swept margin lower bound ':' · nearest endpoint margin ')+
     (Number.isFinite(closest)?closest.toFixed(3)+' mm':'outside probe range')+(uncertain?' (uncertain)':'')+
    ' · peak deficit '+depth.toFixed(2)+' mm · residual '+residual.toFixed(2)+' mm · contact span '+contact.toFixed(1)+' ms':'')+
    (top?' · substep arm correction '+arm.toFixed(2)+' mm · layer deficit '+inter.toFixed(2)+
     ' mm · layer residual '+layerResidual.toFixed(2)+' mm · layer contact span '+layerTime.toFixed(1)+' ms':'');
   dense.disabled=benchmark.disabled=quality.disabled=false
  },10000)
 }
 const saveEstimate=button(body,'Save estimated shape','studioSaveEstimate',storeShape);
 saveEstimate.hidden=true;
 const row=add(pane,'div');row.className='laceRow';
 const message=add(pane,'p');message.id='laceMessage';message.setAttribute('role','status');
 function button(parent,label,id,action){
  const el=add(parent,'button',label);el.type='button';el.id=id;
  el.onclick=async()=>{
   const token=++version;
   try{await action(token)}catch(e){if(version===token)message.textContent=e.message}
  };
  return el
 }
 const shapeHint=bridge?'Saved with Selene, independently of patterns.':'Applies to all outfits until you close this page.';
 function displayShape(value){
  for(const [key,{input,out}] of Object.entries(shapeInputs))out.value=input.value=value[key]??0;
  size.value=String(value.size);motion.checked=value.motion;
  readout.value=value.size+'%';size.setAttribute('aria-valuetext',readout.value);
  bodyNote.textContent=shapeHint
 }
 function resize(){
  if(!active)return;
  const settings={size:Number(size.value),motion:motion.checked};
  for(const [key,{input,out}] of Object.entries(shapeInputs)){
   out.value=input.value;settings[key]=Number(input.value)
  }
  if(Object.keys(settings).some(k=>settings[k]!==active.studioShape[k]))
   active.setStudioShape(settings);
  readout.value=settings.size+'%';size.setAttribute('aria-valuetext',readout.value);
  if(bridge)bridge.refresh();else focus()
 }
 async function storeShape(){
  resize();
  if(!active||!bridge)return;
  const scene=active,value=scene.studioShape;
  const saved=await bridge.saveShape(value);
  if(saved&&active===scene)saveEstimate.hidden=true;
  if(scene===active&&Object.keys(value).every(k=>value[k]===scene.studioShape[k]))
   bodyNote.textContent=saved?shapeHint:'Preview only. Could not save the body settings.'
 }
 size.oninput=resize;size.onchange=motion.onchange=storeShape;
 button(options,'Fuller, relaxed fit','studioRelaxed',()=>{
  displayShape({...relaxed,motion:motion.checked});return storeShape()
 });
 button(options,'Reset body','studioReset',()=>{
  displayShape(baseline);return storeShape()
 });
 const overlay=add(body,'label'),drape=add(overlay,'input');
 drape.type='checkbox';drape.id='studioDrape';overlay.append(' Draped neckline · session only');
 drape.onchange=()=>{if(active&&worn)show(pattern,'Neckline updated.',false,false)};
 const inputs={},selectors={},files=[];
 let worn=false,history=[],records=[],enabled=false;
 const atelier=add(body,'details');
 add(atelier,'summary','Sewn top · session only');
 add(atelier,'small','Cut two panels over the studio shirt. Ease adds width to the pattern. Grain rotates the warp relative to the vertical.');
 const weave={};
 for(const [key,label,values] of [
  ['material','Fabric',[['linen','Linen'],['silk','Silk'],['knit','Knit']]],
  ['layers','Layers',[[1,'Single'],[2,'Add cropped overlay']]],
  ['grain','Grain',[0,-45,45,90].map(v=>[v,v+'°'])]
 ]){
  const title=add(atelier,'label',label),select=add(atelier,'select');
  title.htmlFor=select.id='top-'+key;
  for(const [v,text] of values)add(select,'option',text).value=v;
  weave[key]=select
 }
 const easeLabel=add(atelier,'label','Ease'),amount=add(easeLabel,'output');
 const ease=weave.ease=add(atelier,'input');
 easeLabel.htmlFor=ease.id='top-ease';ease.type='range';ease.min=4;ease.max=14;ease.step=1;
 ease.oninput=()=>{amount.value=ease.value+'%';ease.setAttribute('aria-valuetext',amount.value)};
 function populate(cut={material:'linen',ease:8,grain:0,layers:1}){
  for(const key of Object.keys(weave))weave[key].value=cut[key];
  ease.oninput()
 }
 let top=null;
 button(atelier,'Cut and wear top','topWear',()=>{
  const spec={material:weave.material.value,layers:Number(weave.layers.value),grain:Number(weave.grain.value),ease:Number(ease.value)};
  show(null,'Sewn top fitted for this preview.',false,true,spec)
 });
 const status=add(pane,'p');status.id='sewFit';
 function show(next,label,auto=false,remember=true,cut=null){
  const clean=active.wear(next&&recipe(next),drape.checked,cut);
  if(remember)history=[{look:worn?pattern:null,top},...history].slice(0,8);
  top=cut;if(top)populate(top);
  worn=!!clean;
  const fit=active.foundation.userData.fit;
  status.textContent=clean?[fit.parts+' attached pieces',fit.corrected+' hip points adjusted',...fit.notes].join(' · '):top?fit.parts+' sewn panels · '+top.material+' · '+top.ease+'% ease · '+top.grain+'° grain':'Studio base layer';
  if(clean){
   pattern=clean;
   for(const [k,el] of Object.entries(selectors))el.value=(clean.construction??original)[k];
   for(const [key,input] of Object.entries(inputs)){
    input.value=pattern[key];
    if(input.type==='range')input.nextSibling.value=input.value
   }
  }
  message.textContent=label;
  pane.dataset.worn=String(!!clean);if(auto)bridge.refresh();else focus()
 }
 button(row,'Wear Obsession teal','laceTeal',()=>show(teal,'Three-view pattern · lined floral lace and fishnets.'));
 button(row,'Restore studio outfit','laceOff',()=>show(null,'Original studio outfit restored.'));
 button(row,'Undo fitting','sewUndo',()=>{
  if(!history.length)throw Error('No earlier fitting.');
  show(history[0].look,'Previous fitting restored.',false,false,history[0].top);history.shift()
 });
 add(pane,'p','For a similar cut, choose a clear front crop from shoulders through stocking tops. Use a plain background and saturated fabric. Rear and second front views are optional. Photos stay in this tab.');
 const picks=add(pane,'div');picks.className='laceFiles';
 for(const [i,view] of ['Front','Back','Second angle'].entries()){
  const label=add(picks,'label',view),input=add(label,'input');
  input.type='file';input.id='laceView'+i;input.accept='image/png,image/jpeg,image/webp';
  input.onchange=()=>{++version};files.push(input)
 }
 function forget(){++version;for(const f of files)f.value='';load.value=''}
 async function measure(token,infer){
  const picked=files.map(f=>f.files[0]);
  if(!picked[0])throw Error('Choose a front view first.');
  const views=await Promise.all(picked.map(pixels));
  if(token!==version||!active)return;
  const {pattern,measured,evidence,borrowed}=infer?complete(interpret(...views),records):trace(...views);
  const estimated=Object.keys(limits).filter(k=>!measured.includes(k)).map(k=>limits[k][0].toLowerCase());
  show(pattern,'Fitted from '+picked.filter(Boolean).length+' view(s). '+(borrowed||'Pattern defaults for '+estimated.join(', ')+'.'));
  if(evidence)message.textContent+=' Suggested construction from '+evidence.join(', ')+'. Check fabric and fastenings by eye.';
  forget()
 }
 button(pane,'Measure and fit lace','laceMeasure',token=>measure(token,false));
 button(pane,'Infer a new cut','sewTrace',token=>measure(token,true));
 button(pane,'Clear files','laceClear',()=>{forget();message.textContent='Reference files cleared.'});
 const construction=add(pane,'div');construction.className='sewGrid';
 for(const [k,values] of Object.entries(techniques)){
  const el=selectors[k]=add(add(construction,'label',k),'select');el.id='sew-'+k;
  for(const v of values)add(el,'option',v.replaceAll('_',' ')).value=v;
  el.onchange=()=>{
   ++version;
   const plan={...(pattern.construction??original),[k]:el.value};
   if(k==='neckline'&&el.value!=='straps'&&plan.bodice==='corset')plan.bodice='fitted';
   if(k==='sleeves'&&el.value!=='bare'&&['straps','one_shoulder'].includes(plan.neckline)){
    plan.neckline='scoop';if(plan.bodice==='corset')plan.bodice='fitted'
   }
   if(k==='stockings'&&el.value!=='none')plan.lower='brief';
   show({...pattern,construction:plan},'Fitting updated.')
  }
 }
 const controls=add(pane,'div');controls.className='laceFields';
 for(const [key,[name,min,max]] of Object.entries({color:['Fabric'],...limits})){
  const label=add(controls,'label',name),el=inputs[key]=add(label,'input');el.id='lace-'+key;
  el.type=key==='color'?'color':'range';
  if(el.type==='range'){
   el.min=min;el.max=max;
   const out=add(label,'output');out.value=pattern[key];el.oninput=()=>{out.value=el.value}
  }
  el.value=pattern[key];
  el.onchange=()=>{++version;show({...pattern,[key]:key==='color'?el.value:Number(el.value)},'Preview updated. Save the pattern to reuse it.')}
 }
 const actions=add(pane,'div');actions.className='laceRow';
 button(actions,'Save pattern','laceSave',()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(pattern)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='Selene-Lace.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
 });
 const load=add(add(actions,'label','Load pattern'),'input');load.type='file';load.accept='.json';load.id='laceLoad';
 load.onchange=async()=>{
  const file=load.files[0],token=++version;load.value='';
  if(!file)return;
  try{
   if(file.size>2048)throw Error();
   const data=recipe(JSON.parse(await file.text()));
   if(token===version&&active)show(data,'Saved pattern fitted.')
  }catch{if(token===version)message.textContent='Invalid lace pattern. Current outfit retained.'}
 };

 const shelf=add(pane,'div');shelf.className='laceRow';
 const saved=add(shelf,'select');saved.id='sewSaved';saved.setAttribute('aria-label','Rated patterns');
 const note=add(pane,'p');
 function redraw(){
  saved.replaceChildren();
  for(const [i,row] of records.entries()){
   const p=row.pattern,q=describe(p);
   add(saved,'option',(row.vote===1?'Liked':'Avoid')+' · '+q.textile+' '+q.bodice+' '+p.color).value=i
  }
  saved.hidden=!records.length;
  const {likes,avoid}=recall(records,pattern);
  note.textContent=[bridge?'Ratings save up to 12 fitted patterns in your wardrobe.':'Ratings last until this page closes.',likes.length?'Favors '+likes.slice(0,3).join(', '):'',avoid.length?'Avoids '+avoid.slice(0,3).join(', '):''].filter(Boolean).join(' ')
 }
 async function commit(rows,on=enabled){
  const token=version;
  if(bridge&&!(await bridge.save({records:rows,enabled:on})))throw Error('Could not save ratings.');
  if(token!==version&&!active)return;
  records=rows;enabled=on;redraw();
  if(toggle)toggle.checked=on;
  message.textContent='Sewing preferences updated.'
 }
 function rate(vote){
  if(!worn)throw Error('Wear a pattern before rating it.');
  return commit([{pattern,vote},...records.filter(r=>JSON.stringify(r.pattern)!==JSON.stringify(pattern))].slice(0,12))
 }
 button(shelf,'Like','sewLike',()=>rate(1));
 button(shelf,'Dislike','sewDislike',()=>rate(-1));
 button(shelf,'Recall','sewRecall',()=>{
  if(!records.length)throw Error('Rate a fitting first.');
  show(records[saved.value].pattern,'Rated fitting restored.')
 });
 button(shelf,'Remove rating','sewForget',()=>commit(records.filter((_,i)=>i!==Number(saved.value))));
 button(shelf,'Clear ratings','sewErase',()=>commit([]));
 let toggle,brief;
 async function generate(token,occasion,auto){
  const {favorite,likes,avoid}=recall(records,pattern);
  const prior=describe(pattern);
  const taste={likes,avoid,referenceColor:pattern.color,closestLiked:favorite?describe(favorite):undefined,
   constructionRules:'Corset uses straps. Straps and one_shoulder use bare arms. Shorts and leggings replace stockings. Separates omit bows. Keep uses the current dye.'};
  message.textContent='Glimmer is drafting a fitting…';
  const result=await bridge.design({choices,prior,taste},occasion,auto);
  if(!active||token!==version)return false;
  if(!result?.look)throw Error('No valid plan returned. Current fitting retained.');
  if(result.keep){message.textContent='Glimmer kept this fitting.';return true}
  const next=draft(pattern,{...prior,...result.look});
  show(next,'Glimmer · '+result.why,auto);
  return true
 }
 if(bridge){
  const section=add(pane,'div');section.className='sewAI';
  brief=add(add(section,'label','Design brief'),'input');brief.maxLength=310;
  brief.placeholder='A wine satin wrap for an evening out';brief.id='sewBrief';
  button(section,'Ask Glimmer to design','sewAsk',token=>generate(token,brief.value,false));
  const label=add(section,'label');
  toggle=add(label,'input');toggle.type='checkbox';toggle.id='sewAuto';
  label.append(' Use this studio in Chat with my existing initiative and pattern permissions.');
  toggle.onchange=async()=>{
   ++version;
   const next=toggle.checked;toggle.checked=enabled;
   try{await commit(records,next)}catch(e){message.textContent=e.message}
  };
  add(section,'p','Glimmer receives the brief, fabric choices, color and rating summary. Photos stay here. Automatic changes require Free garment, fabric and panel settings and original pattern permission.')
 }
 return {forget,get enabled(){return !!active&&enabled},
  get look(){return worn&&enabled?describe(pattern):null},
  auto(occasion){return generate(++version,occasion,true)},
  preview(estimate){
   if(!active)return;
   const next=shape({...active.studioShape,...estimate});
   displayShape(next);resize();pane.open=true;advanced.open=true;
   bodyNote.textContent=(estimate.size?'Clothed profile estimate. Adjust for support and fabric.':'Front silhouette only. Depth and position are unchanged.')+' Preview only until you save or adjust a control.';
   saveEstimate.hidden=!bridge
  },
  attach(scene,initial=false){
   clearInterval(reportTimer);clearTimeout(sampleTimer);
   dense.disabled=benchmark.disabled=quality.disabled=false;
   saveEstimate.hidden=true;
   if(active?.physics)active.physics.observe=active.physics.onBatch=null;
   dense.checked=false;
   forget();active=scene;pane.hidden=!scene;pane.dataset.worn='false';
   top=null;populate();drape.checked=false;worn=false;pattern=teal;history=[];records=[];enabled=false;
   if(brief)brief.value='';
   if(!scene)return;
   walk.checked=scene.captured;
   quality.value=String(scene.physics.stats.mode);
   report();reportTimer=setInterval(report,1000);
   let settings=baseline;
   try{settings=shape(bridge?.readShape()??baseline)}catch{}
   active.setStudioShape(settings);displayShape(settings);
   const data=bridge?.read();
   if(Array.isArray(data?.records))for(const r of data.records.slice(0,12)){
    try{if(r?.vote===1||r?.vote===-1)records.push({pattern:recipe(r.pattern),vote:r.vote})}catch{}
   }
   enabled=data?.enabled===true;if(toggle)toggle.checked=enabled;redraw();
   for(const [k,el] of Object.entries(selectors))el.value=original[k];
   for(const [k,el] of Object.entries(inputs)){el.value=teal[k];if(el.type==='range')el.nextSibling.value=el.value}
   status.textContent='';
   message.textContent='This fitting lasts until you release the animation. Save a pattern or rate it to reuse it.';
   if(initial)show(teal,'Three-view pattern · lined floral lace and fishnets.')
  }}
}

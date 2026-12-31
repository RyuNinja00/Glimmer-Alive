import {silhouette} from './bust.js';
import {mountLace} from './lace-panel.js';
import {importFull,sourceFile} from './full-fit.js';
// Shared by the installed atelier and the single-file offline viewer.
import {bodyFields,faceFields,cleanFit,mergeFit,estimate,owner,readFit,dense,fixed} from './fit.js';
import {reconstruct,profileRows} from './rebuild.js';
import {living} from './living.js';
import {inspect} from './inspector.js';
const slots={front:'Front',side:'Side',back:'Back',portrait:'Portrait',profile:'Profile'};
const maxBytes=24*1024*1024;
const create=(parent,tag,label,cls)=>{
 const el=document.createElement(tag);
 if(label)el.textContent=label;
 if(cls)el.className=cls;
 parent.append(el);return el
};
const action=(row,text,fn,cls)=>{
 const el=create(row,'button',text,cls);el.type='button';el.onclick=fn;return el
};
async function picture(file){
 if(file.size>maxBytes||!['image/jpeg','image/png','image/webp'].includes(file.type))
  throw Error('Select a JPG, PNG or WebP up to 24 MiB.');
 let image;
 try{image=await createImageBitmap(file,{imageOrientation:'from-image'})}
 catch{throw Error('Could not read that photo. Try exporting a JPG.')}
 const w=image.width,h=image.height,max=Math.max(w,h);
 if(Math.min(w,h)<128||w*h>52000000||max>12500){
  image.close();throw Error('Select a clear image between 128 px per side and 52 megapixels.')
 }
 if(max<=1440)return image;
 try{
  return await createImageBitmap(image,{resizeWidth:Math.round(1440*w/max),resizeHeight:Math.round(1440*h/max),resizeQuality:'high'})
 }finally{image.close()}
}
export function mountFit(host,{sewing,get,put,locked=()=>false,focus,packData,workerSource,sample,portrait,onLive,onAnalysis}){
 host.classList.add('sf');
 const inputs={},images={},notes={},titles={},touched={},toggles={};
 let payload=null,worker=null,timer=0,epoch=0,proposal=null,before=null,after=null;
 create(host,'p','Use photos of one adult with permission. Stand straight in fitted clothes, feet visible and arms slightly away from the waist. For a 3D surface, use front and side views. Add a close neutral portrait and a left-facing profile for the face. Choose Clear photos before switching people.','sfIntro');
 let scanData=null,closeScan,extra={};
 let animated=false,replacing=false,loadingSample=false,exampleActive=false;
 const keepLabel=create(host,'label','','sfDense');
 const keepExample=create(keepLabel,'input');
 keepExample.type='checkbox';keepExample.id='fitKeepExample';
 create(keepLabel,'span','Keep the other example views when replacing a photo');
 keepLabel.hidden=true;
 const depthNote=()=>scanData?.points&&scanData.b&&!scanData.profileReady?
  (images.profile?' Profile skipped. Depth estimated from other views. Try a left-facing photo with the crown and chin visible.':' Using estimated head depth. Add a left profile to refine it.'):'';

 function wardrobe(){
  if(!animated)return;
  lace.attach(null);onLive(null);animated=false;liveLabel();
  report('Wardrobe restored. Your photo fit settings are unchanged.')
 }
 function liveLabel(){
  const ready=!!(onLive&&scanData?.offsets.sections&&scanData?.offsets.relief&&scanData?.front?.[477]);
  replace.hidden=!(animated&&replacing&&ready);
  full.hidden=!(ready&&images.portrait&&images.profile&&scanData.profileReady);
  animate.textContent=animated?'Return to wardrobe':'Animate reconstruction';
  animate.setAttribute('aria-pressed',String(animated));
  animate.hidden=!animated&&!ready
 }
 function toggleLive(){
  if(animated)return wardrobe();
  activate()
 }
 function activate(){
  if(!scanData||worker)return;
  let next,committed=false;
  try{
   next=living(scanData,images);
   if(onLive(next)===false){next.dispose();return report('Finish the current action before switching to the reconstruction.',true)}
   committed=true;lace.attach(scanData.studio?next:null);animated=true;replacing=false;focus(true);
   scanData.profileReady=next.fit.profileP90!=null;
   liveLabel();
   if(images.profile)notes.profile.textContent=scanData.profileReady?'Profile fitted':'Profile skipped';
   report('Animated reconstruction · '+(next.fit.full?'Full GNM v4 head · 729 landmarks':'Quick GNM v4 head')+' · Portrait median error '+next.fit.cameras[0].medianPx.toFixed(1)+' px · '+(scanData.studio?'Open Selene Atelier to fit a new outfit.':'Keeps the photographed outfit during this session, including Chat. Use Return to wardrobe to change clothing.')+depthNote());
   return true
  }catch(e){
   if(!committed)next?.dispose();
   report(/^(Use |Show |Incomplete |Keep )/.test(e.message)?e.message:'Could not animate this scan. Try a neutral portrait and a standing pose.',true)
  }
 }
 let fitFromPhotos;
 if(sample){
  async function studio(estimate){
   if(worker||loadingSample)return;
   tryIt.disabled=true;loadingSample=true;
   try{
    resetPhotos();
    const token=epoch;
    busy(true);
    report('Fitting the studio example…');
    const {sheet,rows}=await sample();
    if(epoch!==token)return;
    const img=await createImageBitmap(sheet);
    try{
     if(img.width!==1536||img.height!==1024)throw Error('Invalid sheet');
     const views=[[0,0,383,1024],[384,0,335,1024],[720,0,392,1024],[1112,0,424,518],[1112,519,424,505]];
     const files=await Promise.all(views.map(([x,y,w,h])=>{
      const c=document.createElement('canvas');c.width=w;c.height=h;
      c.getContext('2d').drawImage(img,x,y,w,h,0,0,w,h);
      return new Promise(resolve=>c.toBlob(resolve,'image/png'))
     }));
     if(token!==epoch)return;
     await Promise.all(Object.keys(slots).map((k,i)=>select(k,files[i])));
    }finally{img.close()}
    if(token!==epoch||Object.keys(images).length!==5)return;
    busy(false);
    for(const r of rows){
     const mask=r.body?.mask||r.profile;
     if(!mask)continue;
     if(!(mask.w>0&&mask.h>0&&mask.w*mask.h<=1440**2))throw Error('Invalid mask');
     let i=0;mask.bits=new Uint8Array(mask.w*mask.h);
     for(const [index,len] of mask.runs.entries()){
      if(index%2)mask.bits.fill(1,i,i+len);
      i+=len
     }
     if(i!==mask.bits.length)throw Error('Incomplete mask');
    }
    exampleActive=true;keepLabel.hidden=false;
    proposalFrom(rows);
    if(!animate.hidden&&activate()&&estimate)lace.preview(estimate)
   }catch{report('Could not load the sample.',true)}
   finally{if(loadingSample)busy(false);loadingSample=false;tryIt.disabled=false}
  }
  const tryIt=action(host,'Try the studio example',()=>studio(),'sfPrimary');
  tryIt.id='fitExample';
  fitFromPhotos=action(host,'',()=>{
   if(!exampleActive&&scanData?.a){
    const settings=silhouette(scanData);
    if(settings)studio(settings)
   }
  });
  fitFromPhotos.hidden=true;fitFromPhotos.id='fitStudioShape'
 }
 const lace=mountLace(host,()=>focus(false),sewing);
 const grid=create(host,'div','','sfGrid');
 const report=(text,error=false)=>{msg.textContent=text;msg.classList.toggle('sfError',error)};
 function dispose(slot){
  const image=images[slot];
  if(image){image.close();delete images[slot]}
  inputs[slot].value='';titles[slot].replaceChildren();
  notes[slot].textContent=slot==='front'?'Full length':slot==='side'?'Profile depth':slot==='back'?'Optional':slot==='profile'?'Face left':'Face detail';
  titles[slot].parentNode.classList.remove('sfAdded')
 }
 function busy(active){
  for(const field of Object.values(inputs))field.disabled=active;
  run.disabled=active;load.disabled=active;pack.disabled=active;
  reset.textContent=active?'Cancel':'Clear photos';
  onAnalysis?.(active);
  host.setAttribute('aria-busy',String(active))
 }
 function stop(){
  ++epoch;clearTimeout(timer);worker?.terminate();worker=null;busy(false);manual.disabled=false
 }
 function forgetScan(keepLive=false){
  if(fitFromPhotos)fitFromPhotos.hidden=true;
  if(!keepLive)wardrobe();
  closeScan?.();closeScan=null;scanData=null;extra={};
  surface.hidden=true;liveLabel();portrait?.(null)
 }
 function resetPhotos(keepLive=false){
  exampleActive=false;keepLabel.hidden=true;keepExample.checked=false;
  forgetScan(keepLive);
  stop();proposal=null;review.hidden=true;
  for(const k of Object.keys(slots)){touched[k]=(touched[k]||0)+1;dispose(k)}
  report('Photos cleared. Applied settings stay until you change them.')
 }
 async function select(k,file){
  if(!file)return;
  // Start with the actual upload, never a mixture of demo and user
  // measurements unless the user explicitly keeps the remaining views.
  if(!loadingSample&&exampleActive&&!keepExample.checked)resetPhotos();
  const token=touched[k]=(touched[k]||0)+1;
  replacing=animated;forgetScan(animated);dispose(k);review.hidden=true;proposal=null;
  notes[k].textContent='Reading…';
  try{
   const sample=await picture(file);
   if(touched[k]!==token){sample.close();return}
   images[k]=sample;
   const canvas=create(titles[k],'canvas');
   canvas.width=120;canvas.height=136;
   const scale=Math.min(120/sample.width,136/sample.height);
   const x=sample.width*scale,y=sample.height*scale;
   canvas.getContext('2d').drawImage(sample,(120-x)/2,(136-y)/2,x,y);
   titles[k].parentNode.classList.add('sfAdded');notes[k].textContent='Ready';
   report('Choose Analyze photos when ready.')
  }catch(e){if(touched[k]===token){dispose(k);report(e.message,true)}}
 }
 for(const [slot,title] of Object.entries(slots)){
  const tile=create(grid,'div','','sfTile');
  const label=create(tile,'label');
  titles[slot]=create(label,'span','','sfThumb');
  create(label,'strong',title);
  const file=inputs[slot]=create(label,'input');
  file.type='file';file.accept='image/jpeg,image/png,image/webp';
  file.id='fit-'+slot;file.setAttribute('aria-label',title+' photo');
  file.onchange=()=>select(slot,file.files[0]);
  notes[slot]=create(tile,'small');
  const del=action(tile,'×',()=>{
   if(worker||loadingSample)return;
   touched[slot]++;forgetScan();dispose(slot);proposal=null;review.hidden=true;report('Photo removed.')
  },'sfDel');
  del.setAttribute('aria-label','Remove '+title.toLowerCase());
  dispose(slot)
 }
 create(host,'small','Processing stays on this device. Fits save numeric shape data. A GLB export includes recognizable face and clothing colors.','sfPrivacy');
 const buttons=create(host,'div','','sfActions');
 const run=action(buttons,'Analyze photos',()=>scan(),'sfPrimary');run.id='fitAnalyze';
 const reset=action(buttons,'Clear photos',()=>{
  if(!loadingSample&&host.getAttribute('aria-busy')==='true'){
   stop();liveLabel();
   return report(animated?'Analysis cancelled. Current animation kept.':'Analysis cancelled. Photos retained.')
  }
  loadingSample=false;resetPhotos()
 });
 reset.id='fitResetPhotos';
 const packLabel=create(host,'label','Choose Selene-Vision.pack once for this session.','sfPack');
 const pack=create(packLabel,'input');pack.type='file';pack.accept='.pack';packLabel.hidden=true;
 pack.onchange=async()=>{
  const file=pack.files[0];pack.value='';
  if(!file)return;
  if(file.size<10000000||file.size>12580000){report('Choose the supplied vision pack.',true);return}
  payload=await file.arrayBuffer();packLabel.hidden=true;report('Ready to analyze photos.')
 };
 const msg=create(host,'p','Use a front view for width, a side view for depth, or a portrait on its own.','sfStatus');
 msg.id='fitStatus';msg.setAttribute('role','status');
 const animate=action(host,'Animate reconstruction',toggleLive,'sfPrimary sfMesh');
 animate.id='fitLive';animate.hidden=true;
 const replace=action(host,'Replace animation',activate,'sfPrimary sfMesh');
 replace.id='fitReplace';replace.hidden=true;
 const full=create(host,'details');full.id='fullGNM';full.hidden=true;
 create(full,'summary','Full GNM · local photo fitting');
 create(full,'p','The studio example already includes a full fit. For your photos, run Setup-GNM.cmd once from the extracted Windows package. Export the two close-ups here, drop the file on Full-GNM.cmd, then load the result below.','sfIntro');
 const pairAction=action(full,'Export private pair',()=>{
  if(worker||full.hidden)return;
  const a=document.createElement('a'),url=URL.createObjectURL(sourceFile(images));
  a.href=url;a.download='Selene.selene-source';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
 },'sfPrimary');
 pairAction.id='fitExportPair';
 const labelFull=create(full,'label','Load .gnmfit','sfImport');
 const fileFull=create(labelFull,'input');fileFull.type='file';fileFull.accept='.gnmfit';fileFull.id='fitFullFile';
 create(full,'p','The pair contains the original close-up pixels at preview resolution. Both files are private. Clear photos releases the preview. Delete exported files separately.','sfPrivacy');
 fileFull.onchange=async()=>{
  const file=fileFull.files[0],token=epoch,target=scanData;
  fileFull.value='';
  if(!target||!file||worker||full.hidden)return;
  fileFull.disabled=true;
  try{
   const model=await importFull(file,images);
   if(epoch!==token||target!==scanData||worker)return;
   scanData={...target,studio:false,fullHead:model};
   if(!activate())scanData=target
  }catch{
   if(epoch===token&&target===scanData)report('Could not verify this full fit. Choose the .gnmfit made from the same two close-ups.',true)
  }finally{fileFull.disabled=false}
 };
 const surface=action(host,'View 3D reconstruction',()=>{
  if(scanData){closeScan?.();closeScan=inspect(scanData,images,t=>report(t,true))}
 },'sfPrimary sfMesh');
 surface.hidden=true;surface.id='fitSurface';
 const review=create(host,'section','','sfReview');review.hidden=true;
 create(review,'h3','Review fit');
 const row=create(review,'label','Fit strength','sfRange');
 const strength=create(row,'input');strength.type='range';strength.min=0;strength.max=100;strength.value=100;
 strength.id='fitStrength';
 const output=create(row,'output','100%');strength.oninput=()=>output.textContent=strength.value+'%';
 const checks=create(review,'div','','sfActions');
 for(const k of ['Body','Face']){
  const label=create(checks,'label');
  toggles[k]=create(label,'input');toggles[k].type='checkbox';toggles[k].checked=true;
  create(label,'span',k)
 }
 const detail=create(review,'label','','sfDense');
 const refine=create(detail,'input');refine.type='checkbox';refine.id='fitRefine';
 const caption=create(detail,'span');
 const tint=create(review,'label','','sfDense');
 const shade=create(tint,'input');shade.type='checkbox';shade.id='fitColor';
 create(tint,'span','Project portrait detail on Selene for this session');
 const changes=create(review,'div');
 const apply=action(review,'Preview on Selene',preview,'sfPrimary');apply.id='fitPreview';
 const tools=create(host,'div','','sfActions');
 const revert=action(tools,'Undo fit',undo);revert.id='fitUndo';revert.hidden=true;
 action(tools,'Check in shorts',()=>{
  if(locked('garment'))return report('The outfit is fixed.',true);
  if(put({...get(),garment:'base_layer'},'Fitted outfit for checking proportions.'))focus(false);
 });
 const manual=action(tools,'Adjust by hand',()=>{
  showProposal({...Object.fromEntries([...Object.keys(bodyFields),...Object.keys(faceFields)].map(k=>[k,0])),...cleanFit(get().photoFit)},true);
  report('Adjust the sliders, then preview your changes.')
 });
 const files=create(host,'div','','sfActions');
 const save=action(files,'Export fit',()=>{
  const values=cleanFit(get().photoFit);
  if(!Object.keys(values).length)return report('Preview a fit before exporting.',true);
  const url=URL.createObjectURL(new Blob([JSON.stringify({schema:'selene-fit-1',values})],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='Selene-Fit.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
 });
 const loadLabel=create(files,'label','Import fit','sfImport'),load=create(loadLabel,'input');
 load.type='file';load.accept='.json,application/json';load.id='fitImport';
 load.onchange=async()=>{
  const file=load.files[0];load.value='';
  if(!file)return;
  const token=epoch;
  try{
   if(file.size>4096)throw Error();
   const fit=readFit(await file.text());
   if(token===epoch){forgetScan();showProposal(fit);report('Fit loaded. Review it before applying.')}
  }catch{if(token===epoch)report('That file is not a valid Selene fit.',true)}
 };
 const clear=action(files,'Remove fit',()=>{
  const x=get(),left=Object.fromEntries(Object.entries(cleanFit(x.photoFit)).filter(([k])=>fixed(k,locked)));
  const next={...x};delete next.photoFit;
  if(Object.keys(left).length)next.photoFit=left;
  if(put(next,'Removed unlocked fit settings.')){portrait?.(null);resetState();report('Unlocked fit settings removed.')}
 });
 create(host,'small','A fit estimates proportions. Perspective, hair and loose clothes can change the result. Export fit saves shape settings. Portrait color is temporary.','sfPrivacy');
 function resetState(){before=after=null;revert.hidden=true;save.disabled=clear.disabled=!Object.keys(cleanFit(get()?.photoFit)).length}
 function showProposal(values,hand=false){
  before=after=null;revert.hidden=true;
  extra=Object.fromEntries(Object.entries(values).filter(([k])=>dense(k)));
  proposal=Object.fromEntries(Object.entries(values).filter(([k])=>!dense(k)));
  const useFace=extra.relief&&!fixed('relief',locked),useBody=extra.sections&&!fixed('sections',locked);
  detail.hidden=!(useFace||useBody);refine.checked=!detail.hidden;
  caption.textContent=[useFace?'3D facial contours':'',useBody?'Body cross sections':''].filter(Boolean).join(' + ');
  tint.hidden=!(portrait&&scanData?.points&&useFace);shade.checked=!tint.hidden;
  changes.replaceChildren();
  strength.value=100;strength.oninput();
  for(const [name,fields] of [['Body',bodyFields],['Face',faceFields]]){
   const keys=Object.keys(fields).filter(k=>Object.hasOwn(values,k));
   const toggle=toggles[name];toggle.checked=!!keys.length;toggle.disabled=!keys.length;
   if(!keys.length)continue;
   const group=create(changes,'details');group.open=hand;
   create(group,'summary',name+' adjustments · '+keys.length);
   for(const k of keys){
    const label=create(group,'label',fields[k],'sfRange');
    const slider=create(label,'input');slider.type='range';slider.min=-100;slider.max=100;slider.value=values[k];
    slider.disabled=locked(owner(k));slider.id='fitValue-'+k;
    const read=create(label,'output',slider.disabled?'Fixed':values[k].toString());
    slider.oninput=()=>{proposal[k]=Number(slider.value);read.textContent=slider.value}
   }
  }
  review.hidden=false
 }
 function proposalFrom(rows){
  const {values,reports}=estimate(rows);
  for(const [k,v] of Object.entries(reports))notes[k].textContent=v;
  const n=Object.keys(values).length;
  if(images.profile&&!images.portrait)notes.profile.textContent='Add portrait';
  if(!n)return report(images.profile&&!images.portrait?'Use the left profile with a straight-on portrait and full body views.':'No usable view. Check the notes above and retry.',true);
  try{
   scanData=reconstruct(rows,reports);
   scanData.studio=exampleActive&&loadingSample;
   scanData.profileReady=!!profileRows(scanData.profile);
   if(images.profile&&images.portrait)notes.profile.textContent=scanData.profileReady?'Profile fitted':'Profile skipped';
   surface.hidden=!(scanData.a&&scanData.b&&scanData.offsets.sections);
  }catch{scanData=null;surface.hidden=true}
  if(fitFromPhotos){
   const settings=!exampleActive&&scanData?.a&&silhouette(scanData);
   fitFromPhotos.hidden=!settings;
   fitFromPhotos.textContent='Clear photos and preview '+(settings?.size?'estimated shape':'width only')+' on Selene'
  }
  showProposal({...values,...scanData?.offsets});
  liveLabel();
  const pin=Object.keys(extra).some(k=>fixed(k,locked));
  const status=surface.hidden?'Use front and side views for a 3D body.':animate.hidden?'3D surface ready. For motion, include a clear face in the front view and a portrait.':'Animate with the photographed clothing for this session, or preview the fit on the wardrobe model.';
  report((animated?'Current animation kept. ':'')+n+' adjustments estimated. '+status+depthNote()+(pin?' Fixed controls limit detail in that region.':''))
 }
 async function scan(){
  const keys=Object.keys(images);
  if(!keys.length)return report('Choose a photo first.',true);
  if(Object.values(notes).some(el=>el.textContent==='Reading…'))return report('Wait for the photo to open.',true);
  replacing=animated;forgetScan(animated);stop();busy(true);manual.disabled=true;
  const token=epoch,rows=[],copies=[];
  review.hidden=true;proposal=null;
  function finish(){stop();manual.disabled=false}
  function fail(reason){
   if(token!==epoch)return;
   finish();report(reason,true)
  }
  try{
   report('Starting local analysis… Holding the current view.');
   let data;
   if(packData)data=packData();
   else if(payload)data=payload.slice(0);
   else{
    const resp=await fetch('/avatar/Selene-Vision.pack');
    if(!resp.ok){if(token===epoch)packLabel.hidden=false;throw Error('Load the offline vision pack, or import a fit.')}
    data=await resp.arrayBuffer()
   }
   if(token!==epoch)return;
   for(const slot of keys)copies.push({slot,image:await createImageBitmap(images[slot])});
   if(token!==epoch){for(const o of copies)o.image.close();return}
   const url=workerSource?URL.createObjectURL(new Blob([workerSource],{type:'text/javascript'})):null;
   try{worker=new Worker(url||'/avatar/photo-worker.js')}finally{if(url)URL.revokeObjectURL(url)}
   timer=setTimeout(()=>fail('Analysis timed out. Try a smaller photo or adjust by hand.'),80000);
   worker.onerror=e=>{e.preventDefault();fail('Local analysis stopped. Try Chrome or Edge with WebGL 2 enabled.')};
   worker.onmessage=({data:r})=>{
    if(token!==epoch)return;
    if(r.error){if(payload){payload=null;packLabel.hidden=false}fail(r.error);return}
    if(!r.done){
     rows.push(r);report('Analyzed '+rows.length+' of '+keys.length+' views…');return
    }
    finish();proposalFrom(rows)
   };
   worker.postMessage({pack:data,images:copies},[data,...copies.map(o=>o.image)]);
  }catch(e){
   for(const o of copies)o.image.close();
   fail(e.message.startsWith('Load the offline')?e.message:'Could not start local analysis. Try a smaller image.')
  }
 }
 function preview(){
  if(!proposal)return;
  const values={};
  for(const [k,v] of Object.entries(proposal)){
   if(locked(owner(k))||!toggles[Object.hasOwn(faceFields,k)?'Face':'Body'].checked)continue;
   values[k]=Math.round(v*Number(strength.value)/100)
  }
  const n=Object.keys(values).length;
  if(!n)return report('Select a measured, unlocked area first.',true);
  const x=get();
  const prev=x===after?before:x;
  // Reapplying a lower strength or deselecting an area must not accumulate
  // the preceding preview. Retain controls that have since been pinned.
  let base=prev;
  if(prev!==x){
   base={...prev,photoFit:cleanFit(prev.photoFit)};
   for(const k of Object.keys(x.photoFit||{}))if(fixed(k,locked)){
    base.photoFit[k]=x.photoFit[k];if(!dense(k))base[owner(k)]=x[owner(k)]
   }
  }
  const next=mergeFit(base,values,locked);
  for(const [key,group] of [['sections','Body'],['relief','Face']]){
   if(!toggles[group].checked||fixed(key,locked))continue;
   if(extra[key]&&refine.checked)next.photoFit[key]=extra[key].map(v=>Math.round(v*Number(strength.value)/100));
   else delete next.photoFit[key]
  }
  wardrobe();
  if(!put(next,'Fitted '+n+' body and face controls.'))return report('Could not apply while the studio is busy.',true);
  portrait?.(!tint.hidden&&shade.checked&&refine.checked&&toggles.Face.checked&&!fixed('relief',locked)&&images.portrait?
   {image:images.portrait,points:scanData.points,weight:Number(strength.value)/100}:null);
  before=prev;after=get();save.disabled=clear.disabled=revert.hidden=false;
  focus(!Object.keys(values).some(k=>Object.hasOwn(bodyFields,k)));
  report('Preview applied. '+n+' controls fitted. Use Undo fit to compare.')
 }
 function undo(){
  if(!before||!after)return;
  const x=get(),next={...x},fit=cleanFit(x.photoFit),old=cleanFit(before.photoFit);
  for(const k of ['relief','sections']){
   if(fixed(k,locked)||JSON.stringify(fit[k])!==JSON.stringify(after.photoFit?.[k]))continue;
   if(old[k])fit[k]=old[k];else delete fit[k]
  }
  for(const k of Object.keys(after.photoFit||{})){
   if(dense(k))continue;
   const key=owner(k);
   if(locked(key)||x[key]!==after[key]||fit[k]!==after.photoFit[k])continue;
   if(k===key)next[key]=before[key];
   if(old[k]==null)delete fit[k];else fit[k]=old[k]
  }
  if(Object.keys(fit).length)next.photoFit=fit;else delete next.photoFit;
  if(put(next,'Reverted the photo fit.')){portrait?.(null);resetState();report('Fit undone. You can preview it again.')}
 }
 resetState();
 return {lace,wardrobe,leave(){
  lace.forget();loadingSample=false;
  if(!animated){resetPhotos();resetState();return}
  // The running scene owns copies of the albedo maps. Forget the input
  // bitmaps and measurement records as soon as the user leaves Atelier.
  resetPhotos(true);resetState();
  report('Animated reconstruction is active for this session. Return to wardrobe to remove it.')
 },clear(){loadingSample=false;resetPhotos();manual.disabled=false;resetState()},sync(){
  save.disabled=clear.disabled=!Object.keys(cleanFit(get()?.photoFit)).length;
  if(get()!==after&&!get()?.photoFit)revert.hidden=true
 }}
}

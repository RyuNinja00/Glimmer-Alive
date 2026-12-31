// Shared by the installed atelier and the single-file offline viewer.
import {bodyFields,faceFields,cleanFit,mergeFit,estimate,owner,readFit,dense,fixed} from './fit.js';
import {reconstruct,profileRows} from './rebuild.js';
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
export function mountFit(host,{get,put,locked=()=>false,focus,packData,workerSource,sample,portrait}){
 host.classList.add('sf');
 const inputs={},images={},notes={},titles={},touched={},toggles={};
 let payload=null,worker=null,timer=0,epoch=0,proposal=null,before=null,after=null;
 create(host,'p','Use photos of one adult with permission. Stand straight in fitted clothes, feet visible and arms slightly away from the waist. For a 3D surface, use front and side views. Add a close neutral portrait and a left-facing profile for the face.','sfIntro');
 let scanData=null,closeScan,extra={};
 if(sample){
  const tryIt=action(host,'Try the studio example',async()=>{
   tryIt.disabled=true;
   try{
    resetPhotos();
    const token=epoch;
    const files=await sample();
    if(epoch!==token)return;
    await Promise.all(Object.entries(files).map(([k,file])=>select(k,file)));
    if(epoch===token&&Object.keys(images).length===5)await scan(true)
   }catch{report('Could not load the sample.',true)}
   finally{tryIt.disabled=false}
  },'sfPrimary');
  tryIt.id='fitExample'
 }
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
  host.setAttribute('aria-busy',String(active))
 }
 function stop(){
  ++epoch;clearTimeout(timer);worker?.terminate();worker=null;busy(false);manual.disabled=false
 }
 function forgetScan(){
  closeScan?.();closeScan=null;scanData=null;extra={};surface.hidden=true;portrait?.(null)
 }
 function resetPhotos(){
  forgetScan();
  stop();proposal=null;review.hidden=true;
  for(const k of Object.keys(slots)){touched[k]=(touched[k]||0)+1;dispose(k)}
  report('Photos cleared. Applied settings stay until you change them.')
 }
 async function select(k,file){
  if(!file)return;
  const token=touched[k]=(touched[k]||0)+1;
  forgetScan();dispose(k);review.hidden=true;proposal=null;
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
   if(worker)return;
   touched[slot]++;forgetScan();dispose(slot);proposal=null;review.hidden=true;report('Photo removed.')
  },'sfDel');
  del.setAttribute('aria-label','Remove '+title.toLowerCase());
  dispose(slot)
 }
 create(host,'small','Processing stays on this device. Fits save numeric shape data. A GLB export includes recognizable face and clothing colors.','sfPrivacy');
 const buttons=create(host,'div','','sfActions');
 const run=action(buttons,'Analyze photos',()=>scan(false),'sfPrimary');run.id='fitAnalyze';
 const reset=action(buttons,'Clear photos',resetPhotos);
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
 async function scan(example=false){
  const keys=Object.keys(images);
  if(!keys.length)return report('Choose a photo first.',true);
  if(Object.values(notes).some(el=>el.textContent==='Reading…'))return report('Wait for the photo to open.',true);
  forgetScan();stop();busy(true);manual.disabled=true;
  const token=epoch,rows=[],copies=[];
  review.hidden=true;proposal=null;
  function finish(){stop();manual.disabled=false}
  function fail(reason){
   if(token!==epoch)return;
   finish();report(reason,true)
  }
  try{
   report('Starting local analysis…');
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
    const {values,reports}=estimate(rows);
    finish();
    for(const [k,v] of Object.entries(reports))notes[k].textContent=v;
    const n=Object.keys(values).length;
    if(images.profile&&!images.portrait)notes.profile.textContent='Add portrait';
    if(!n)return report(images.profile&&!images.portrait?'Use the left profile with a straight-on portrait and full body views.':'No usable view. Check the notes above and retry.',true);
    try{
     scanData=reconstruct(rows,reports);
     if(images.profile&&images.portrait)notes.profile.textContent=profileRows(scanData.profile)?'Outline ready':'Face left, retry';
     surface.hidden=!(scanData.a&&scanData.b&&scanData.offsets.sections);
    }catch{scanData=null;surface.hidden=true}
    showProposal({...values,...scanData?.offsets});
    if(example&&!surface.hidden)surface.scrollIntoView({block:'center',behavior:'instant'});
    const pin=Object.keys(extra).some(k=>fixed(k,locked));
    const status=surface.hidden?'Use front and side views for a 3D body.':'3D surface ready. Rotate it or preview on Selene.';
    report(n+' adjustments estimated. '+status+(pin?' Fixed controls limit detail in that region.':''))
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
 return {clear(){resetPhotos();manual.disabled=false;resetState()},sync(){
  save.disabled=clear.disabled=!Object.keys(cleanFit(get()?.photoFit)).length;
  if(get()!==after&&!get()?.photoFit)revert.hidden=true
 }}
}

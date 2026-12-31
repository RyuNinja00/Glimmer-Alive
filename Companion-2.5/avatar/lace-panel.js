import {teal,trace,recipe,limits} from './couture.js';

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

export function mountLace(host,focus){
 let active,version=0,pattern=teal;
 function add(parent,tag,label){
  const el=document.createElement(tag);parent.append(el);
  if(label)el.textContent=label;
  return el
 }
 const pane=add(host,'details');pane.hidden=true;pane.id='laceFit';
 add(pane,'summary','Lace studio · fitted teddy and stockings');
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
 const inputs={},files=[];
 function show(next,label){
  const clean=next&&recipe(next);
  active.wear(clean);
  if(clean){
   pattern=clean;
   for(const [key,input] of Object.entries(inputs)){
    input.value=pattern[key];
    if(input.type==='range')input.nextSibling.value=input.value
   }
  }
  message.textContent=label;
  pane.dataset.worn=String(!!clean);focus()
 }
 button(row,'Wear Obsession teal','laceTeal',()=>show(teal,'Three-view pattern · lined floral lace and fishnets.'));
 button(row,'Restore studio outfit','laceOff',()=>show(null,'Original studio outfit restored.'));
 add(pane,'p','For a similar cut, choose a clear front crop from shoulders through stocking tops. Use a plain background and saturated fabric. Rear and second front views are optional. Photos stay in this tab.');
 const picks=add(pane,'div');picks.className='laceFiles';
 for(const [i,view] of ['Front','Back','Second angle'].entries()){
  const label=add(picks,'label',view),input=add(label,'input');
  input.type='file';input.id='laceView'+i;input.accept='image/png,image/jpeg,image/webp';
  input.onchange=()=>{++version};files.push(input)
 }
 function forget(){++version;for(const f of files)f.value='';load.value=''}
 button(pane,'Measure and fit','laceMeasure',async token=>{
  const picked=files.map(f=>f.files[0]);
  if(!picked[0])throw Error('Choose a front view first.');
  const views=await Promise.all(picked.map(pixels));
  if(token!==version||!active)return;
  const {pattern,measured}=trace(...views);
  const estimated=Object.keys(limits).filter(k=>!measured.includes(k)).map(k=>limits[k][0].toLowerCase());
  show(pattern,'Fitted from '+picked.filter(Boolean).length+' view(s). Pattern defaults for '+estimated.join(', ')+'.');
  forget()
 });
 button(pane,'Clear files','laceClear',()=>{forget();message.textContent='Reference files cleared.'});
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
 return {forget,attach(scene,worn=false){
  forget();active=scene;pane.hidden=!scene;pane.dataset.worn=String(worn);
  message.textContent='The fitted outfit stays active in Chat until you release the animation. Save a pattern to reuse it.';
  if(worn)show(teal,'Three-view pattern · lined floral lace and fishnets.')
 }}
}

import {charts,decode,describe,empty} from './panels.js';
const names={body:'Body',arms:'Both arms',legs:'Both legs',leftarm:'Left arm',rightarm:'Right arm',leftleg:'Left leg',rightleg:'Right leg'};
const by=k=>document.getElementById('v'+k);
const select=(e,choices)=>{e.replaceChildren(...choices.map(([k,label])=>new Option(label,k)))};
const limit=(n,max=100)=>Math.min(max,Math.max(0,Math.round(Number(n)||0)));
const row=k=>by(k).value;
const pos=([u,v])=>[70+u*5.08,48+v*5.10];
const axes=['Across','Down','Lift'];

export function editor(model,wear,canEdit=()=>true){
 const places=charts(model.rig),paper=by('Paper'),ctx=paper.getContext('2d');
 select(by('Surface'),places.map(s=>[s,names[s]]));
 by('SurfaceHint').textContent=model.starter?
  'New designs use a fitted camisole and shorts unless the base garment is Fixed. Use Fit panel for each piece and Save look for the whole outfit.':
  'Draw over the exported outfit. Leave room for the original clothing or choose a close-fitting base model.';
 let saved=empty,list=[],index=0,points=[],corner=-1,drag=-1,dirty=false;
 const status=(t,bad=false)=>{by('DraftStatus').textContent=t;by('DraftStatus').className=bad?'error':''};
 function paint(){
  const g=ctx;
  g.fillStyle='#f8efdf';g.fillRect(0,0,640,610);
  g.lineWidth=1;g.strokeStyle='#decdb9';
  for(let i=0;i<=100;i+=5){
   const [x,y]=pos([i,i]);
   g.beginPath();g.moveTo(x,48);g.lineTo(x,558);g.moveTo(70,y);g.lineTo(578,y);g.stroke()
  }
  g.fillStyle='#674e4c';g.font='19px system-ui';g.textAlign='center';
  for(const [u,title] of [[0,'Back'],[25,'Side'],[50,'Front'],[75,'Side'],[100,'Back']]){
   const x=pos([u,0])[0];g.fillText(title,x,30);
   g.beginPath();g.moveTo(x,48);g.lineTo(x,558);g.strokeStyle='#b9a694';g.stroke();
   g.fillText(String(u),x,588)
  }
  const body=row('Surface')==='body',arm=row('Surface').includes('arm');
  const levels=body?[[0,'Neck'],[15,'Bust'],[28,'Waist'],[40,'Hip'],[50,'50'],[72,'Knee'],[100,'Foot']]:
   [[0,arm?'Top':'Hip'],[50,arm?'Elbow':'Knee'],[100,arm?'Wrist':'Foot']];
  g.font='17px system-ui';
  for(const [n,label] of levels){
   const y=pos([0,n])[1];
   g.fillText(label,33,y+6);g.fillText(String(n),608,y+6);
   g.beginPath();g.moveTo(70,y);g.lineTo(578,y);g.strokeStyle='#b8a28a';g.stroke()
  }
  const polygon=(p,color,active)=>{
   if(!p.length)return;
   g.beginPath();p.forEach((v,i)=>g[i?'lineTo':'moveTo'](...pos(v)));g.closePath();
   g.globalAlpha=active?.39:.14;
   g.fillStyle=color==='thread'?'#c58417':color==='fabric'?'#47566b':color;g.fill();
   g.globalAlpha=1;g.strokeStyle=active?'#81394d':'#938177';g.lineWidth=active?4:1.5;g.stroke();
  };
  list.forEach(([where,color,_,p],i)=>{if(i!==index&&where===row('Surface'))polygon(p,color,false)});
  polygon(points,dye(),true);
  points.forEach((p,i)=>{
   const [x,y]=pos(p);g.fillStyle=i===corner?'#9f3757':'#272037';
   g.beginPath();g.arc(x,y,i===corner?17:14,0,Math.PI*2);g.fill();
   g.fillStyle='#fff';g.font='bold 16px system-ui';g.fillText(String(i+1),x,y+5)
  })
 }
 function dye(){return row('Dye')==='custom'?row('Ink'):row('Dye')}
 // The application temporarily disables all form controls during model work.
 // Restore editor-specific availability after the application unlocks them.
 function refresh(){
  by('RemovePanels').disabled=by('ExportPattern').disabled=!list.length;
  by('DeletePanel').disabled=!list[index];
  by('DropPoint').disabled=corner<0
 }
 function pointUI(){
  select(by('Corner'),points.length?points.map((_,i)=>[i,'Corner '+(i+1)]):[[-1,'No corners']]);
  by('Corner').value=corner;
  if(corner>=0)axes.forEach((k,i)=>by(k).value=points[corner][i]);
  refresh();by('Ink').hidden=row('Dye')!=='custom';
  paint()
 }
 function change(){dirty=true;status('Unfitted changes · Fit panel to see them on the avatar.');pointUI()}
 function load(i){
  index=Math.max(0,Math.min(i,list.length));
  by('Pieces').value=index;
  by('PatternData').value=saved;
  const [where,col,fold,p]=list[index]||['body','fabric',0,[]];
  points=structuredClone(p);corner=points.length-1;drag=-1;dirty=false;
  by('Surface').value=where;by('Dye').value=col.startsWith('#')?'custom':col;
  if(col.startsWith('#'))by('Ink').value=col;
  by('Folds').value=fold;pointUI();
  status(points.length?'Drag the numbered points or edit a coordinate.':'Start with three corners. Adjust lift for each corner.')
 }
 function sync(value,force=false){
  if(!force&&saved===value)return;
  saved=value||empty;list=decode(saved,places);
  by('PatternName').textContent=describe(saved)||'Blank pattern · no added panels';
  select(by('Pieces'),[...list.map(([where],i)=>[i,(i+1)+' · '+names[where]]),[list.length,'Blank panel']]);
  load(Math.min(index,Math.max(0,list.length-1)))
 }
 function fit(data,original=false){
  try{
   const value=JSON.stringify(data);decode(value,places);
   if(!wear(value,original))throw Error('The previous outfit was kept. Check the fit.');
   sync(value,true);status('Fitted · use Save look to keep the outfit.')
  }catch(e){status(e.message,true)}
 }
 const append=(a,b)=>{
  if(points.length>=18)return status('A panel can have at most 18 corners.',true);
  points.push([a,b,limit(row('Lift'),36)]);corner=points.length-1;change()
 };
 const coords=e=>{
  const box=paper.getBoundingClientRect();
  return [limit(((e.clientX-box.left)*640/box.width-70)/5.08),limit(((e.clientY-box.top)*610/box.height-48)/5.1)]
 };
 paper.onpointerdown=e=>{
  if(!canEdit())return;
  const [x,y]=coords(e);const found=points.findIndex(([a,b])=>Math.hypot(a-x,b-y)<4.2);
  if(found<0){if(points.length>=18)return status('A panel can have at most 18 corners.',true);append(x,y)}else{corner=found;pointUI()}
  drag=corner;paper.setPointerCapture(e.pointerId)
 };
 paper.onpointermove=e=>{
  if(drag<0||!canEdit()||!paper.hasPointerCapture(e.pointerId))return;
  const [x,y]=coords(e);points[drag]=[x,y,points[drag][2]];change()
 };
 paper.onlostpointercapture=paper.onpointerup=()=>drag=-1;
 by('AddPoint').onclick=()=>append(limit(row('Across')),limit(row('Down')));
 by('DropPoint').onclick=()=>{if(corner>=0){points.splice(corner,1);corner=Math.min(corner,points.length-1);change()}};
 for(const k of axes)by(k).onchange=()=>{
  if(corner>=0){points[corner][axes.indexOf(k)]=limit(row(k),k==='Lift'?36:100);change()}
 };
 for(const k of ['Dye','Ink','Folds','Surface'])by(k).onchange=()=>change();
 by('Corner').onchange=()=>{corner=Number(row('Corner'));pointUI()};
 by('RevertPanel').onclick=()=>sync(saved,true);
 const choose=i=>{
  if(!dirty||confirm('Discard the unfitted changes to this panel?'))load(i);else by('Pieces').value=index
 };
 by('NewPanel').onclick=()=>choose(list.length);by('Pieces').onchange=()=>choose(Number(row('Pieces')));
 by('DeletePanel').onclick=()=>fit(list.filter((_,i)=>i!==index));
 by('RemovePanels').onclick=()=>fit([]);
 by('WearPanel').onclick=()=>{
  const next=list.slice();next[index]=[row('Surface'),dye(),limit(row('Folds'),20),points];
  fit(next,!list.length)
 };
 by('PatternData').oninput=()=>{dirty=true;status('Unfitted changes · use Fit pattern to apply the edited data.')};
 by('ApplyData').onclick=()=>{
  try{fit(decode(JSON.stringify(JSON.parse(row('PatternData'))),places),true)}
  catch(e){status('Check pattern data. '+e.message,true)}
 };
 by('ExportPattern').onclick=()=>{
  const a=document.createElement('a');a.download='Glimmer-pattern.json';
  a.href=URL.createObjectURL(new Blob([saved],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
 };
 sync(empty,true);
 return {sync,refresh,dirty:()=>dirty}
}

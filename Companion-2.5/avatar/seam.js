// The model chooses construction techniques. Nothing from its reply is
// evaluated as JS, GLSL, a path, a topology or a free-floating transform.
export const techniques={
 bodice:['corset','fitted','separates'],
 neckline:['straps','scoop','cross_wrap','high','one_shoulder'],
 sleeves:['bare','cap','short','wrist'],
 lower:['brief','shorts','leggings'],
 textile:['lace','rib','satin','matte'],
 overskirt:['pleats','none'],
 ribbons:['bows','none'],
 stockings:['fishnet','opaque','none']
};
export const original=Object.fromEntries(Object.entries(techniques).map(([k,v])=>[k,v[0]]));
export function construction(input){
 const clean={};
 for(const [k,values] of Object.entries(techniques)){
  if(!values.includes(input?.[k]))throw Error('Unknown pattern choice for '+k+'.');
  clean[k]=input[k]
 }
 return clean
}
export function resolve(input){
 const plan=construction(input),notes=[];
 function use(k,v,reason){
  if(plan[k]===v)return;
  plan[k]=v;notes.push(reason)
 }
 if(plan.bodice==='corset')use('neckline','straps','Corset cups use straps.');
 if(['straps','one_shoulder'].includes(plan.neckline))use('sleeves','bare','Open shoulders need bare arms.');
 if(plan.lower!=='brief')use('stockings','none','Leg panels replace suspenders.');
 if(plan.bodice==='separates')use('ribbons','none','Remove bows over the waist gap.');
 return {plan,notes}
}

const palette={wine:'#8e2948',jade:'#145349',orchid:'#784d89',ink:'#292a42',pearl:'#d3b6a4',indigo:'#464985',ocean:'#125463'};
export const choices={...techniques,dye:['keep',...Object.keys(palette)],volume:['measured','close','sweeping'],length:['measured','mini','longer']};
export function describe(pattern){
 return {...(pattern.construction??original),dye:Object.keys(palette).find(k=>palette[k]===pattern.color)||'keep',volume:'measured',length:'measured'}
}
export function draft(pattern,look){
 for(const [k,list] of Object.entries(choices))if(!list.includes(look?.[k]))throw Error('Incomplete sewing plan. Kept the previous outfit.');
 return {...pattern,construction:construction(look),color:palette[look.dye]??pattern.color,
  flare:({close:22,sweeping:65})[look.volume]??pattern.flare,
  drop:({mini:98,longer:166})[look.length]??pattern.drop}
}
// Ratings and examples are explicit, local and replaceable. A fitted
// pattern stores the final measurements, including user refinements.
export function recall(records,pattern){
 const ask=describe(pattern),scores=new Map(),matches=[];
 for(const {pattern:p,vote} of records){
  const row=describe(p);
  const similarity=Object.keys(techniques).filter(k=>row[k]===ask[k]).length;
  for(const k of [...Object.keys(techniques),'dye']){
   const key=k+'='+row[k];
   if(key!=='dye=keep')scores.set(key,(scores.get(key)||0)+vote)
  }
  if(vote===1)matches.push({similarity,pattern:p})
 }
 const names=sign=>[...scores].filter(([,v])=>v*sign>0).sort((a,b)=>sign*(b[1]-a[1])).slice(0,6).map(([k])=>k);
 const favorite=matches.sort((a,b)=>b.similarity-a.similarity)[0]?.pattern;
 return {likes:names(1),avoid:names(-1),favorite}
}

// The source is decoded only in this tab. Persist only palette, texture and
// optionally approved silhouette labels. No file name, pixel grid, metadata or raw image goes into the closet.
export const swatch=v=>/^swatch_[0-9a-f]{6}$/.test(v);
export const tone=v=>swatch(v)?'#'+v.slice(7):null;
export function analyse(data,width,height){
 const bins=new Map();
 let horizontal=0,vertical=0,occupied=0;
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]<128)continue;
  const rgb=[data[i],data[i+1],data[i+2]];
  const key=rgb.map(v=>v>>5).join(',');
  const b=bins.get(key)||{rgb:[0,0,0],n:0};
  for(let k=0;k<3;k++)b.rgb[k]+=rgb[k];
  b.n++;bins.set(key,b);occupied++;
  function delta(step){
   if(data[i-step+3]<128)return 0;
   return rgb.reduce((sum,v,k)=>sum+Math.abs(v-data[i-step+k]),0)/3
  }
  if((i/4)%width)horizontal+=delta(4);
  if(i>=4*width)vertical+=delta(4*width)
 }
 if(occupied<width*height*.04)throw Error('Select a sample with more visible colour.');
 const palette=[];
 for(const {rgb,n} of [...bins.values()].sort((a,b)=>b.n-a.n)){
  const mean=rgb.map(v=>Math.round(v/n));
  if(!palette.some(x=>Math.hypot(...x.map((v,i)=>v-mean[i]))<52))palette.push(mean);
  if(palette.length===3)break
 }
 const pattern=(horizontal+vertical)/occupied<5?'plain':horizontal>vertical*2?'vertical_stripes':
  vertical>horizontal*2?'horizontal_stripes':(horizontal+vertical)/occupied>48?'checks':'textured';
 return {palette:palette.map(rgb=>'swatch_'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('')),pattern}
}
export async function sample(file,flat=false){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error('Choose a PNG, JPEG or WebP up to 8 MiB.');
 const image=await createImageBitmap(file,{resizeWidth:96,resizeHeight:96,resizeQuality:'high'});
 try{
  const c=document.createElement('canvas');c.width=c.height=96;
  const g=c.getContext('2d');g.drawImage(image,0,0);
  const data=g.getImageData(0,0,96,96).data;
  return flat?flatLay(data,96,96):{sample:analyse(data,96,96)}
 }finally{image.close()}
}

// A flat lay is deliberately a different input from a fabric close-up.
// Estimate a foreground mask against the corners, then compare horizontal spans.
// Return only an editable guess. The mask is never saved or sent to the model.
export function flatLay(data,w,h){
 const at=(x,y)=>(y*w+x)*4;
 const corners=[];
 for(let y=0;y<4;y++)for(let x=0;x<4;x++)for(const i of [at(x,y),at(w-1-x,y),at(x,h-1-y),at(w-1-x,h-1-y)]){
  corners.push(data.subarray(i,i+4))
 }
 const bg=[0,1,2,3].map(k=>corners.map(c=>c[k]).sort((a,b)=>a-b)[32]);
 const distance=c=>Math.hypot(c[0]-bg[0],c[1]-bg[1],c[2]-bg[2]);
 if(bg[3]>127&&corners.filter(c=>distance(c)<42).length<54)throw Error('Use a plain background visible in all four corners.');
 const masked=data.slice(),rows=[];
 for(let y=0;y<h;y++){
  let left=w,right=-1,count=0;
  for(let x=0;x<w;x++){
   const i=at(x,y);
   if(data[i+3]<128||(bg[3]>127&&distance(data.subarray(i,i+3))<56)){masked[i+3]=0;continue}
   left=Math.min(left,x);right=x;count++
  }
  if(count>=4)rows.push({y,span:right-left+1,count})
 }
 if(rows.length<h*.24||rows.length>h*.98)throw Error('Center the whole garment with space on every side.');
 const widthAt=t=>rows[Math.floor((rows.length-1)*t)].span;
 const gaps=rows.map((r,i)=>i?r.y-rows[i-1].y:0);
 const split=gaps.indexOf(Math.max(...gaps));
 const two=gaps[split]>4&&split>rows.length*.2&&split<rows.length*.8;
 const flare=widthAt(.93)/Math.max(1,widthAt(.43));
 const straps=rows.slice(0,Math.max(3,Math.floor(rows.length*.13))).some(r=>r.span>10&&r.count/r.span<.48);
 const guess=two?(flare>1.45?'skirt_set':straps?(split/rows.length<.52?'underwear':'lingerie'):'lounge_set'):
  flare>1.23?(straps?'slip_dress':'day_dress'):straps?'slip_dress':'sweater';
 return {sample:analyse(masked,w,h),guess,outline:{pieces:two?'two':'one',hem:flare>1.45?'flared':'straight',top:straps?'strapped':'broad'}}
}

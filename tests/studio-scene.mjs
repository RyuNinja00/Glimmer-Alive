// Rebuild the bundled sample from the same pixels and masks as fitting.js.
// This runs inside a browser. There is no Companion server or profile.
export async function loadStudio(base, sheet, rows, draped=false, garment, sport=false, nativeBody=null){
 const [{living},{reconstruct},{estimate},{teal},T,view,motion]=await Promise.all(
  ['living','rebuild','fit','couture','three','view','motion'].map(key=>import(base+key+'.js')));
 const image=await createImageBitmap(sheet),images={};
 const crops={front:[0,0,383,1024],side:[384,0,335,1024],back:[720,0,392,1024],
  portrait:[1112,0,424,518],profile:[1112,519,424,505]};
 for(const r of rows){
  const [x,y,w,h]=crops[r.slot];
  images[r.slot]=await createImageBitmap(image,x,y,w,h);
  const m=r.body?.mask||r.profile;
  if(!m)continue;
  m.bits=new Uint8Array(w*h);
  let i=0;
  for(const [k,n] of m.runs.entries()){
   if(k%2)m.bits.fill(1,i,i+n);
   i+=n
  }
  if(i!==w*h)throw Error('Invalid sample mask')
 }
 image.close();
 let scan;
 if(nativeBody){
  const [{posedFit},{fitBody}]=await Promise.all(['posed','body-fit'].map(key=>import(base+key+'.js')));
  scan={...fitBody(posedFit(rows)),nativeBody}
 }else scan=reconstruct(rows,estimate(rows).reports);
 const live=living({...scan,studio:true},images);
 if(!nativeBody)live.wear(garment||sport?null:teal,draped,garment);
 return {images,live,teal,T,view,motion,fromPhotos:(overrides={})=>living({...scan,...overrides},images),scan,dispose(){
  live.dispose();
  for(const img of Object.values(images))img.close()
 }}
}

// One short-lived classic worker per batch. No image, filename or model is
// sent over the network. The only executable bundle allowed is the pinned one.
'use strict';
const expected='24619d4588fc326944b4934cddab1292c884b9b6ed9cc18ba4eaab953b3401e5';
async function assets(pack){
 const stream=new Blob([pack]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
 const raw=new Uint8Array(21398557);
 let pos=0;
 for(;;){
  const {value,done}=await stream.read();
  if(done)break;
  raw.set(value,pos);pos+=value.length
 }
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),v=>v.toString(16).padStart(2,'0')).join('');
 if(pos!==raw.length||digest!==expected)throw Error('Check vision pack');
 const view=new DataView(raw.buffer);
 pos=0;
 const next=()=>{const n=view.getUint32(pos,true);pos+=4;return raw.subarray(pos,(pos+=n))};
 const url=type=>URL.createObjectURL(new Blob([next()],{type}));
 const lib=await import(url('text/javascript'));
 const files={wasmLoaderPath:url('text/javascript'),wasmBinaryPath:url('application/wasm')};
 return {lib,files,pose:next(),face:next(),segment:next()}
}
function coords(points,w,h){
 return points.map(p=>({x:p.x*w,y:p.y*h,z:(p.z||0)*w,v:p.visibility??1}))
}
function detectBody(engine,image,segment){
 const {width:w,height:h}=image;
 return new Promise((resolve,reject)=>{
  engine.detect(image,out=>{
   if(out.landmarks.length!==1){
    reject(Error(out.landmarks.length?'Use one person per photo.':'No standing figure found.'));return
   }
   const pose=coords(out.landmarks[0],w,h);
   segment.segment(image,seg=>{
    const mask=seg.confidenceMasks[0];
    const data=mask.getAsFloat32Array();
    const bits=Uint8Array.from(data,v=>v>=.53?1:0);
    // Depth is a weak cue. The posed fitter uses the detector's
    // hip-centred skeleton only for foreshortening and segment ratios.
    const world=out.worldLandmarks?.[0]?.map(({x,y,z})=>({x,y,z}));
    resolve({w,h,pose,world,mask:{w:mask.width,h:mask.height,bits}})
   })
  })
 })
}
function detectFace(engine,image,body){
 let w=image.width,h=image.height;
 if(body){
  // The face detector sees a crop at the original working resolution.
  const p=body.pose,span=Math.hypot(p[11].x-p[12].x,p[11].y-p[12].y);
  const size=Math.min(w,h,Math.max(span*1.19,h*.26));
  const x=Math.min(w-size,Math.max(0,p[0].x-size/2)),y=Math.min(h-size,Math.max(0,p[0].y-size*.55));
  if(Math.abs(p[2].x-p[5].x)<12)return;
  const crop=new OffscreenCanvas(512,512);
  crop.getContext('2d').drawImage(image,x,y,size,size,0,0,512,512);
  image=crop;w=h=512
 }
 const result=engine.detect(image);
 if(result.faceLandmarks.length===1)return coords(result.faceLandmarks[0],w,h);
 if(!body)throw Error(result.faceLandmarks.length?'Use a solo portrait.':'No clear face found.')
}
self.onmessage=async({data:{pack,images}})=>{
 let pose,face,segment;
 try{
  const a=await assets(pack);
  const opts=buffer=>({baseOptions:{modelAssetBuffer:buffer,delegate:'CPU'},runningMode:'IMAGE'});
  if(images.some(o=>o.slot!=='portrait')){
   pose=await a.lib.PoseLandmarker.createFromOptions(a.files,{...opts(a.pose),numPoses:2});
   segment=await a.lib.ImageSegmenter.createFromOptions(a.files,{...opts(a.segment),outputConfidenceMasks:true})
  }
  if(images.some(o=>o.slot==='front'||o.slot==='portrait')){
   face=await a.lib.FaceLandmarker.createFromOptions(a.files,{...opts(a.face),numFaces:2})
  }
  for(const {slot,image} of images){
   try{
    if(slot==='profile'){
     let landmarks;
     // A second three-quarter portrait can constrain another camera.
     // Keep the silhouette usable when a true profile has only one eye.
     if(face)try{landmarks=detectFace(face,image)}catch{}
     segment.segment(image,out=>{
      const mask=out.confidenceMasks[0];
      const bits=Uint8Array.from(mask.getAsFloat32Array(),v=>v>=.53?1:0);
      self.postMessage({slot,landmarks,profile:{bits,w:mask.width,h:mask.height}},[bits.buffer])
     });
     continue
    }
    const body=slot==='portrait'?null:await detectBody(pose,image,segment);
    const landmarks=slot==='front'||slot==='portrait'?detectFace(face,image,body):null;
    self.postMessage({slot,body,landmarks},body?[body.mask.bits.buffer]:[])
   }catch(e){
    self.postMessage({slot,warning:/^(Use |No )/.test(e.message)?e.message:'Try a clearer image.'})
   }finally{image.close()}
  }
  self.postMessage({done:true})
 }catch(e){
  self.postMessage({error:e.message==='Check vision pack'?'Vision pack verification failed.':'Vision unavailable. Try a current Chrome or Edge with WebGL 2 enabled.'})
 }finally{pose?.close();face?.close();segment?.close()}
}

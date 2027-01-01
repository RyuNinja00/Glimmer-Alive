// Run with node tests/eyes.mjs. Playwright serves the bundled files in memory.
// Read back actual WebGL pixels. No profile, network, screenshot files or live model.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import launch from './browser/launch.cjs';

const software=process.argv.includes('--software');
const browser=await launch({software});
try{
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const origin='https://glimmer.invalid';
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Eyes</title>'});
  if(!/^\/(?:[\w-]+\.js|selene\.vrm)$/.test(url.pathname))return route.abort();
  return route.fulfill({path:fileURLToPath(new URL('../Companion-2.5/avatar'+url.pathname,import.meta.url)),
   contentType:url.pathname.endsWith('.js')?'text/javascript':'application/octet-stream'})
 });
 await page.goto(origin);
 const report=await page.evaluate(async antialias=>{
  const T=await import('./three.js');
  const {parse,dispose}=await import('./view.js');
  const {fields,dress}=await import('./design.js');
  const {prepareEyes,tintEyes,updateEyes}=await import('./eyes.js');
  const bytes=await (await fetch('./selene.vrm')).arrayBuffer();
  // Importing even the very same mesh as an ordinary VRM must preserve its authoring.
  const imported=await parse(bytes.slice(0),false);
  const material=imported.parts.find(o=>o.material.name==='iris').material;
  const prior=material.onBeforeCompile;
  prepareEyes(imported);tintEyes(imported,{eyes:'ocean'});updateEyes(imported,.032,false);
  if(material.onBeforeCompile!==prior||imported.eyeDetail)throw Error('Import received the starter shader');
  dispose(imported);

  const m=await parse(bytes,true);
  prepareEyes(m);
  const choices=fields(m),defaults=Object.fromEntries(Object.entries(choices).map(([key,values])=>[key,values[0]]));
  const w=1120,h=480,height=.05;
  // With D3D11 MSAA, even two identical draws can resolve different
  // subpixels along the eyelashes. Keep the exact RGBA checks on a
  // single sample target on Windows. The app still uses MSAA.
  const renderer=new T.WebGLRenderer({antialias}),scene=new T.Scene();
  renderer.setSize(w,h);
  const key=new T.DirectionalLight(0xffefda,2.26);
  key.position.set(2.35,1.9,3.6);
  scene.add(new T.HemisphereLight(0xfff3eb,0xe0c3ce,1.24),key,m.stage);
  const gl=renderer.getContext(),camera=new T.PerspectiveCamera(14,w/h,.01,40);
  const center=new T.Vector3().lerpVectors(m.bones.rightEye.getWorldPosition(new T.Vector3()),
    m.bones.leftEye.getWorldPosition(new T.Vector3()),.5);
  center.z+=.013;
  camera.position.copy(center);camera.position.z+=height/(2*Math.tan(camera.fov*Math.PI/360));
  camera.lookAt(center);
  function draw(eyes,blink=0,gaze=0){
   const look={...defaults,eyes};
   dress(m,look,false);tintEyes(m,look);
   for(const [bone,rest] of m.cache){bone.position.copy(rest.p);bone.quaternion.copy(rest.q)}
   m.pose?.();
   for(const eye of [m.bones.leftEye,m.bones.rightEye]){
    const {axes}=m.cache.get(eye);
    eye.rotateOnAxis(axes[1],gaze);eye.rotateOnAxis(axes[0],.039)
   }
   for(const {obj,i,weight} of m.exp.blink)obj.morphTargetInfluences[i]=blink*weight;
   updateEyes(m,.032,false);
   renderer.render(scene,camera);
   const pixels=new Uint8Array(w*h*4);
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   if(gl.getError()!==gl.NO_ERROR)throw Error('Could not read the rendered eyes');
   return pixels
  }
  function difference(a,b){
   const irises=[0,0];
   let sclera=0,total=0;
   // Sample four small patches about 9 mm either side of the visual axes.
   const offset=h/height;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4;
    if(a[i]===b[i]&&a[i+1]===b[i+1]&&a[i+2]===b[i+2])continue;
    total++;
    const dx=Math.abs(x-w/2)/offset-.0304,dy=Math.abs(y-h/2)/offset;
    if(Math.abs(dx)<.006&&dy<.004)irises[x<w/2?0:1]++;
    if(Math.abs(Math.abs(dx)-.009)<.0003&&dy<.0006)sclera++
   }
   return {irises,sclera,total}
  }
  const original=draw('original');
  const identical=difference(original,draw('original'));
  const colors=choices.eyes.filter(k=>k!=='original').map(k=>difference(original,draw(k)));
  const reset=difference(original,draw('original')),shift=difference(original,draw('original',0,.12));
  const closed=difference(draw('original',1),draw('ocean',1));
  dispose(m);renderer.dispose();
  return {identical,colors,reset,shift,closed}
 },software||process.platform!=='win32');
 assert.deepEqual(errors,[]);
 assert.equal(report.identical.total,0,'unchanged eyes should render identical pixels');
 assert.equal(report.colors.length,5);
 for(const {irises,sclera} of report.colors){
  assert(irises.every(n=>n>500),'both iris colors should respond');
  assert.equal(sclera,0,'eye color must leave whites untouched')
 }
 assert.equal(report.reset.total,0,'restoring original should reproduce the rendered eyes');
 assert.equal(report.closed.total,0,'no iris visible at full blink');
 assert(report.shift.irises.every(n=>n>500),'both eyes should follow gaze');
 console.log('PASS untouched import, five iris colors, sclera, restore, full blink and gaze')
}finally{await browser.close()}

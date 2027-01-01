// Build a standalone, offline two-scene viewer using the exact tracked
// reference modules. No profile, service, image generation or CDN.
import {once} from 'node:events';
import {spawn,execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createRequire} from 'node:module';
const root=fileURLToPath(new URL('../',import.meta.url));
const out=resolve(process.argv[2]||'scratch/comparison');
mkdirSync(out,{recursive:true});
const dir='Companion-2.5/avatar/';
const ref='9dc668248f34523f73baa76751a1d11985af2a73';
const load=(tag,key)=>tag==='before'?execFileSync('git',['show',ref+':'+dir+key],{cwd:root,maxBuffer:5e6}):readFileSync(join(root,dir,key));
const imports={};
function pack(tag,key){
 const id=tag+'/'+key;
 if(id in imports)return;
 imports[id]='';
 const src=load(tag,key).toString().replace(/(from\s*|import\s*\(\s*|import\s*)['"]\.\/([\w.-]+\.js)['"]/g,(_,prefix,file)=>{
  pack(tag,file);return prefix+"'"+tag+'/'+file+"'"
 });
 imports[id]='data:text/javascript;base64,'+Buffer.from(src).toString('base64')
}
for(const tag of ['before','after']){
 for(const name of ['living','fit','rebuild','couture','three','view','motion'])pack(tag,name+'.js');
 for(const file of ['selene-studio.png','selene-studio.json']){
  if(!load('before',file).equals(load('after',file)))throw Error('Sample changed')
 }
}
const scene=readFileSync(join(root,'tests/studio-scene.mjs'),'utf8').replace('export async','async');
const target=join(out,'Selene comparison.html');
writeFileSync(target,readFileSync(join(root,'tools/compare.html'),'utf8')
 .replace('/*MAP*/',()=>JSON.stringify({imports})).replace('/*SCENE*/',()=>scene)
 .replace('/*FIT*/',()=>process.argv.includes('--relaxed')?'relaxed':'baseline')
 .replace('/*ROWS*/',()=>load('before','selene-studio.json').toString())
 .replace('/*SHEET*/',()=>load('before','selene-studio.png').toString('base64')));
if(!process.argv.includes('--capture'))process.exit(0);
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.GLIMMER_TEST_CHROMIUM?undefined:'chromium',
 executablePath:process.env.GLIMMER_TEST_CHROMIUM,args:['--enable-gpu']});
try{
 const page=await browser.newPage({viewport:{width:1480,height:1020}});
 const errors=[];
 page.on('pageerror',e=>{console.error(e.message.slice(0,500));errors.push(e.message)});
 page.on('console',msg=>{if(msg.type()==='error'){console.error(msg.text().slice(0,500));errors.push(msg.text())}});
 await page.route(/^https?:/,r=>{errors.push('external request');return r.abort()});
 await page.goto(pathToFileURL(target).href);
 await page.waitForFunction(()=>window.ready||document.body.dataset.failed,null,{timeout:90000});
 if(!await page.evaluate(()=>!!window.ready))throw Error('Viewer load failed');
 console.log(await page.evaluate(()=>window.rendererInfo));
 await page.screenshot({path:join(out,'controls.png')});
async function movie(garment,study=false){
 const hz=60,path=join(out,garment+(study?'-walk':'-motion')+'.mp4');
 const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-c:v','mjpeg',
  '-framerate',String(hz),'-i','pipe:0','-an','-c:v','libx264','-threads','6','-pix_fmt','yuv420p',
  '-preset','fast','-crf','16','-movflags','+faststart',path],{windowsHide:true,stdio:['pipe','ignore','inherit']});
 const done=once(ff,'close');
 let finished=false;
 try{
  for(let k=0;k<hz*13;k++){
   const frame=await page.evaluate(([study,...args])=>study?window.walkStudy(...args):window.animateSample(...args),[study,k,hz,garment]);
   if(!ff.stdin.write(Buffer.from(frame.split(',')[1],'base64')))await once(ff.stdin,'drain');
   if(!(k%hz))console.log(garment,k/hz,'s')
  }
  ff.stdin.end();
  if((await done)[0]!==0)throw Error('Failed to save '+path);
  finished=true
 }finally{if(!finished)ff.kill()}
}
 const pick=process.argv.find(x=>x.startsWith('--only='))?.slice(7).split(',');
 const requested=name=>!pick||pick.includes(name);
 const scenarios=[
  ['photo','full',0,'studio','stand','photo'],['photo-side','full',-90,'studio','stand','photo'],
  ['photo-walk','full',36,'side','walk','photo'],['photo-neck','neck',30,'studio','stand','photo'],
  ['portrait','face',0],['profile','face',90],['left','face',-90,'soft'],['oblique','face',45,'side'],
  ['eyes','eyes',0],['neck','neck',-48],['back','face',156,'side'],
  ['sports','full',0],['rear','full',180,'soft'],['side','full',90],
  ['upper-angle','upper',-42],['upper-fill','upper',38,'soft'],['upper-lean','upper',-62,'side','lean'],
  ['waist','torso',30],['reach','torso',-22,'side','reach'],['wrist','hand',-25],
  ['palm','hand',76,'soft'],['knuckles','hand',-103,'side'],['hand-front','hand',0],
  ['hip','hip',-33],['hip-back','hip',157,'soft'],['ankle','foot',-37,'side'],
  ['lap','full',-32,'studio','sit','sport'],['lap-side','full',90,'side','sit','sport'],
  ['lap-fitted','full',22,'soft','sit','photo'],['lap-front','full',0,'studio','sit','sport'],
  ['walk','full',-30,'studio','walk','teal'],['seated','full',55,'soft','sit','drape'],
  ['neckline','torso',20,'studio','stand','drape'],['blinking','face',-24,'studio','stand','sport','blink'],
  ['smile','face',22,'soft','stand','sport','smile'],['high','face',-55,'studio','stand','sport','neutral',28],
  ['low','face',36,'side','stand','sport','neutral',-24],['woven','torso',-20,'studio','stand','woven'],
  ['woven-back','torso',160,'soft','walk','woven'],['layers','torso',23,'side','lean','layers']
 ];
 for(const params of scenarios){
  const [name,...options]=params;if(!requested(name))continue;
  const data=await page.evaluate(async args=>await window.capture(...args),options);
  writeFileSync(join(out,name+'.png'),Buffer.from(data.split(',')[1],'base64'));
  console.log(name,data.length)
 }
 for(const slot of ['front','side','back','portrait','profile']){
  for(const tag of ['source','calibrated','upper','refit']){
   if(!requested(tag+'-'+slot)||tag!=='source'&&['portrait','profile'].includes(slot))continue;
   const data=await page.evaluate(([key,style,upper])=>window.triptych(key,style,upper),
    [slot,['source','upper'].includes(tag)?'sport':'calibrated',['upper','refit'].includes(tag)]);
   writeFileSync(join(out,tag+'-'+slot+'.png'),Buffer.from(data.split(',')[1],'base64'))
  }
 }
 // Orbit on both sides at regular angles under each lighting preset.
 for(const full of [false,true])for(const light of ['studio','soft','side']){
  const name=(full?'body-':'orbit-')+light;
  if(!requested(name))continue;
  const data=await page.evaluate(args=>window.orbitSheet(...args),[light,full]);
  writeFileSync(join(out,name+'.jpg'),Buffer.from(data.split(',')[1],'base64'))
 }
 for(const mode of ['sport','teal','drape','woven','layers']){
  if(process.argv.includes('--movie='+mode))await movie(mode);
  if(process.argv.includes('--walk='+mode))await movie(mode,true)
 }
 await page.check('#reference');
 await page.click('#watch');
 await page.waitForFunction(()=>window.played>3);
 await page.click('#play');
 await page.selectOption('#pace','.5');
 await page.selectOption('#stance','stand');
 await page.screenshot({path:join(out,'reference-controls.png')});
 await page.uncheck('#reference');
 await page.evaluate(()=>window.played=0);
 await page.selectOption('#outfit','layers');
 await page.selectOption('#grain','45');
 await page.selectOption('#material','silk');
 await page.selectOption('#ease','14');
 await page.click('#play');await page.waitForFunction(()=>window.played>4);
 await page.click('#play');
 await page.setViewportSize({width:390,height:900});
 await page.screenshot({path:join(out,'mobile.png')});
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Overflow');
 if(errors.length)throw Error('Browser or shader errors')
}finally{await browser.close()}

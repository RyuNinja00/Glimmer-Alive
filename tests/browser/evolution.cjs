const assert=require('node:assert/strict');
(async()=>{
 const b=await require('./launch.cjs')();
 try{
  const p=await b.newPage({viewport:{width:1220,height:860},deviceScaleFactor:.75});
  p.setDefaultTimeout(30000);
  const errors=[],plans=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{
   if(!/^(http:\/\/127\.0\.0\.1:|blob:|data:)/.test(r.url()))errors.push('Unexpected external request');
   if(r.url().endsWith('/api')&&r.postDataJSON().op==='style_plan')plans.push(r.postDataJSON())
  });
  await p.goto(process.argv[2]);
  const avatar=async()=>{
   await p.waitForFunction(()=>!!state&&!busy);
   await p.click('[data-tab=atelier]');await p.waitForSelector('#field-garment');
   await p.evaluate(()=>document.getElementById('vPose').click())
  };
  const field=k=>p.inputValue('#field-'+k);
  const set=(k,v)=>p.selectOption('#field-'+k,v);
  const idle=()=>p.waitForFunction(()=>!busy);
  await avatar();
  await p.click('#vReport summary');
  // The details toggle event populates the report after the click.
  await p.waitForFunction(()=>document.querySelector('#vReportText').textContent.length>0);
  assert.match(await p.textContent('#vReportText'),/Bones · .*hips/);
  assert.match(await p.textContent('#vReportText'),/Eyes · \d+/);
  await p.check('#vUseNotes');await p.check('#vEnable');
  await set('eyes','amber');await p.selectOption('#rule-eyes','pin');
  const png=await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=c.height=96;const ctx=c.getContext('2d');
   ctx.fillStyle='#145841';ctx.fillRect(0,0,96,96);ctx.fillStyle='#e2b762';
   for(let x=0;x<96;x+=12)ctx.fillRect(x,0,3,96);
   return c.toDataURL().split(',')[1]
  });
  await p.setInputFiles('#vSample',{name:'secret-test-file.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await p.waitForSelector('#vPalette button');await p.fill('#vBrief','Make an original dress inspired by my swatch.');
  await p.click('#vAsk');await idle();
  assert.match(await p.textContent('#vInfo'),/Preview/);
  assert.equal(plans.length,1);assert(!plans[0].choices.garment.includes('underwear'));
  assert.equal(await field('garment'),'day_dress');assert.equal(await field('fabric'),'swatch_145841');
  assert.equal(await field('contour'),'3268');assert.equal(await field('stitches'),'183c664242663c18');
  assert.equal(await field('eyes'),'amber');assert.equal(await field('nose'),'larger');
  assert.match(await p.textContent('#vLearned'),/forest green dresses/);
  const tile=()=>p.locator('#vSwatch').evaluate(c=>c.toDataURL());
  const initial=await tile();
  await p.click('#vDraw-stitches summary');await p.locator('.vStitches button').first().click();
  assert.notEqual(await tile(),initial);await p.click('#vUndo');assert.equal(await tile(),initial);
  await p.click('#vEvolve');assert.equal(await p.inputValue('#rule-eyes'),'pin');
  assert.equal(await p.inputValue('#rule-legs'),'free');
  await p.check('#vIntimates');await p.selectOption('#vInitiative','evolve');
  await p.click('#vKeep');await p.waitForTimeout(300);
  await p.click('[data-tab=chat]');
  const turns=async n=>{
   await p.evaluate(n=>{for(let i=0;i<n;i++)window.atelier.after({mode:'chat',text:'Good morning.'})},n);
   await idle()
  };
  await p.evaluate(()=>{
   for(const text of ['Please do not pick an outfit','He said “pick an outfit”','Imagine you change your look']){
    window.atelier.after({mode:'scene',text});window.atelier.after({mode:'chat',text})
   }
  });
  await turns(2);assert.equal(plans.length,1);
  await turns(1);assert.equal(plans.length,2);assert(plans[1].choices.garment.includes('underwear'));
  const visible=await p.evaluate(()=>window.atelier.appearance());
  assert.equal(visible.garment,'underwear');assert.equal(visible.eyes,'amber');assert.equal(visible.legs,'shorter');
  assert(!('stitches' in visible)&&!('length' in visible)&&!('contour' in visible));
  await turns(3);assert.equal(plans.length,2);
  await turns(1);assert.equal(plans.length,3);assert.equal(await p.textContent('#vHint'),'Kept this look');
  await p.waitForTimeout(300);await p.reload();await avatar();
  assert.equal(await field('garment'),'underwear');assert.equal(await field('nose'),'smaller');
  assert.equal(await p.inputValue('#rule-eyes'),'pin');assert.match(await p.textContent('#vCadence'),/in 9/);
  await p.click('#vPrevious');assert.equal(await field('garment'),'day_dress');
  await p.click('#vUndo');assert.equal(await field('garment'),'underwear');
  const flat=await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=c.height=96;const ctx=c.getContext('2d');
   ctx.fillStyle='white';ctx.fillRect(0,0,96,96);ctx.fillStyle='#362333';
   ctx.fillRect(32,10,32,34);
   for(let y=44;y<86;y++)ctx.fillRect(32-(y-44)/2,y,32+(y-44),1);
   return c.toDataURL().split(',')[1]
  });
  await p.selectOption('#vSampleType','flat');
  await p.setInputFiles('#vSample',{name:'secret-test-file.png',mimeType:'image/png',buffer:Buffer.from(flat,'base64')});
  await p.waitForSelector('#vGuess');assert.equal(await p.inputValue('#vGuess'),'day_dress');
  await p.selectOption('#vGuess','slip_dress');await p.click('#vAcceptCut');
  assert.match(await p.textContent('#vPalette'),/Slip dress/);
  await p.click('#vClearSample');await p.click('#vPreviewOnly');assert.equal(await p.inputValue('#rule-legs'),'preview');
  await p.waitForTimeout(300);
  console.log('PASS sample, memory, custom repeat, editable silhouette, automatic timing, keep, pins, persistence and undo');
  const checks=await p.evaluate(async()=>{
   const v=await import('/avatar/view.js'),d=await import('/avatar/design.js');
   const rig=await v.parse(await (await fetch('/avatar/selene.vrm')).arrayBuffer(),true);
   const fields=d.fields(rig),names=Object.keys(fields),original=rig.parts.length;
   const all=i=>Object.fromEntries(names.map(k=>[k,fields[k].at(i)]));
   const low=all(1),high=all(-1);
   d.dress(rig,low,false);
   const headWidth=()=>{
    const body=rig.shell.body.geometry.attributes.position;
    let left=Infinity,right=-Infinity;
    for(let i=0;i<body.count;i++)if(body.getY(i)>1.41){
     left=Math.min(left,body.getX(i));right=Math.max(right,body.getX(i))
    }
    return right-left
   };
   const narrow=headWidth();
   d.dress(rig,{...low,headShape:'wide'},false);
   if(!(headWidth()>narrow))throw Error('Skinned head width no longer applied');
   let disposed=0;
   const assets=new Set(rig.parts.map(o=>o.geometry)),coverage=new Set();
   for(const g of assets)g.addEventListener('dispose',()=>disposed++);
   const initial=rig.shell.body.geometry.getIndex();
   for(let i=0;i<36;i++){
    const x={...(i%2?high:low),garment:fields.garment[i%fields.garment.length],contour:String(i*227).padStart(4,'0')};
    d.dress(rig,x,false);
    const active=rig.shell.cloth.filter(e=>e.o.visible);
    if(!active.length||active.some(e=>!e.mat.name.startsWith('cloth_'+x.garment+'_')))throw Error('Wrong active clothing');
    if(rig.shell.hair.filter(e=>e.o.visible).length!==1)throw Error('Wrong active hair');
    coverage.add(rig.shell.body.geometry.drawRange.count);
    if(rig.shell.body.geometry.getIndex()!==initial)throw Error('New GPU buffer per outfit');
    for(const part of rig.parts){
     if(!part.isSkinnedMesh||!assets.has(part.geometry))throw Error('Unexpected mesh allocation');
     if(!part.geometry.attributes.position.array.every(Number.isFinite))throw Error('Invalid cut')
    }
    if(rig.parts.length!==original)throw Error('Old cut still attached');
    for(const [bone,c] of rig.cache)bone.position.copy(c.p);
    rig.pose();rig.stage.updateMatrixWorld(true);
    if([...rig.cache.keys()].some(b=>!b.matrixWorld.elements.every(Number.isFinite)))throw Error('Invalid joint')
   }
   d.dress(rig,all(0),false);
   const count=rig.parts.length;
   v.dispose(rig);
   return {assets:assets.size,disposed,original,count,masks:coverage.size}
  });
  assert.equal(checks.original,checks.count);assert(checks.masks>=8);assert.equal(checks.assets,checks.disposed);
  assert.deepEqual(errors,[]);console.log('PASS 36 refits, geometry disposal',checks)
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,300),e.stack.split('\n').find(x=>x.includes('evolution.cjs')));process.exit(1)})

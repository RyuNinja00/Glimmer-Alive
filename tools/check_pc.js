// Loaded only in a disposable verification session. Report fixed step IDs,
// never design content, conversation text, GPU strings or credentials.
(async()=>{
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 let step='start';
 async function report(status){
  const response=await fetch('/check-result',{method:'POST',headers:{'X-Key':key,'Content-Type':'application/json'},
   body:JSON.stringify({status,step})});
  if(!response.ok)throw Error('Check server unavailable')
 }
 async function passed(name){step=name;await report('pass')}
 async function until(condition,limit=45000){
  const end=performance.now()+limit;
  while(!condition()){
   if(performance.now()>end)throw Error('Timeout');
   await sleep(90)
  }
 }
 const verify=condition=>{if(!condition)throw Error('Unexpected result')};
 const set=(selector,value)=>{
  const el=$(selector);el.value=value;verify(el.value===value);el.dispatchEvent(new Event('change',{bubbles:true}))
 };
 const pieces=()=>JSON.parse($('#vPatternData').value);
 const wait=()=>until(()=>!busy,900000);
 async function design(brief){
  set('#field-eyes','amber');set('#rule-eyes','pin');$('#vEvolve').click();
  $('#vBrief').value=brief;$('#vDraft').click();
  await wait();
  const pattern=pieces();
  verify(pattern.length>=2&&pattern.some(p=>p[0]==='body')&&pattern.some(p=>p[0].includes('arm')));
  verify($('#field-eyes').value==='amber'&&$('#rule-eyes').value==='pin');
  return pattern
 }
 try{
  await until(()=>state&&!busy);
  const prior=sessionStorage.getItem('expected');
  if(!prior){
   step='chat';
   $('#msg').value='Hello. Please reply with one short greeting.';$('#send').click();await wait();
   verify(state.history.length===1&&state.history[0].reply.trim());
   await passed(step)
  }
  step=prior?'reload':'webgl';
  $('[data-tab=atelier]').click();
  await until(()=>$('#field-headShape')&&$('#vInfo').textContent.startsWith('VRM '));
  const gl=$('#vDisplay canvas').getContext('webgl2');
  verify(gl&&!gl.isContextLost());
  if(prior){
   verify($('#vModels').value!=='mira'&&$('#vMaterial').value==='panels');
   verify($('#field-eyes').value==='amber'&&$('#rule-eyes').value==='pin');
   verify($('#field-nose').value==='smaller'&&$('#field-waist').value==='fitted');
   verify($('#vPatternData').value===prior);
   sessionStorage.removeItem('expected');
   await passed('reload');step='complete';await report('done');return
  }
  await passed(step);
  const dbg=gl.getExtension('WEBGL_debug_renderer_info');
  const renderer=dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'';
  await passed(/swiftshader|llvmpipe|software|basic render/i.test(renderer)?'software':
   /4070\s*Ti/i.test(renderer)?'4070ti':/NVIDIA|Intel|AMD|Radeon/i.test(renderer)?'graphics':'unknown');
  $('#vZoom').click();
  step='selene';
  const first=await design('Invent a two-tone outfit from scratch with a body panel and one left arm sleeve. Decide the outline of each piece.');
  verify($('#field-garment').value==='base_layer');
  await passed(step);
  step='rejection';
  $('#vPatternData').value=JSON.stringify([['body','thread',0,[[0,0,1],[100,100,1],[100,0,1],[0,100,1]]]]);
  $('#vApplyData').click();verify($('#vDraftStatus').classList.contains('error'));
  $('#vRevertPanel').click();verify(JSON.stringify(first)===$('#vPatternData').value);
  await passed(step);
  step='import';
  const {fixture}=await import('/check-rig.mjs');
  const transfer=new DataTransfer();
  transfer.items.add(new File([fixture(false,true)],'Verification.vrm',{type:'application/octet-stream'}));
  $('#vFile').files=transfer.files;$('#vFile').dispatchEvent(new Event('change'));
  await until(()=>$('#vModels').value!=='mira'&&$('#vInfo').textContent.startsWith('VRM 1.0')&&$('#vMaterial'));
  const originalMenu=$('#vMaterial');set('#vMaterial','panels');
  await until(()=>$('#vMaterial')!==originalMenu&&$('#field-fabric')?.value==='plum');
  await passed(step);
  step='transfer';
  $('#vPatternData').value=JSON.stringify(first);$('#vApplyData').click();
  verify(!$('#vDraftStatus').classList.contains('error')&&pieces().length===first.length);
  $('#vUndo').click();verify(!pieces().length);
  await passed(step);
  step='imported-design';
  const second=await design('Design an original long outfit with a flared body panel and at least one arm sleeve. Change nose to smaller and waist to fitted.');
  await passed(step);
  step='anatomy';
  verify($('#field-nose').value==='smaller'&&$('#field-waist').value==='fitted');
  await passed(step);
  step='poses';
  for(const pose of ['stand','sit','lean','walk','reach','stand']){
   set('#vFit',pose);
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   verify(!gl.isContextLost()&&gl.getError()===gl.NO_ERROR)
  }
  await passed(step);
  step='save';$('#vKeep').click();
  await until(()=>$('#vInfo').textContent.startsWith('Saved for this model.'));
  sessionStorage.setItem('expected',JSON.stringify(second));
  await passed(step);location.reload()
 }catch{await report('fail')}
})();

import {reshape} from './form.js';
const three=(a,b)=>['original',a,b];
const length=three('shorter','longer'),size=three('smaller','larger'),build=three('slim','full');
const skin={original:'#efad89',porcelain:'#ffdbbe',honey:'#d89560',bronze:'#aa6445',umber:'#79462e',espresso:'#523025'};
const lips={original:'#b54657',berry:'#88354d',nude_rose:'#ba6e63',cherry:'#bf293e',mulberry:'#632d53'};
const shoes={original:'#583945',onyx:'#2a2331',sand:'#c18b65',wine:'#743452',cream:'#e5cdae'};
const scales={stature:length,headSize:size,torso:length,arms:length,armBuild:build,hands:size,legs:length,
 thighs:build,calves:build,feet:size,neck:length};
const face={skin:Object.keys(skin),faceLength:length,eyeSize:size,eyeSpacing:three('closer','wider'),
 brows:three('lower','higher'),nose:size,cheeks:three('slim','round'),chin:length,lips:three('fine','full'),
 lipTint:Object.keys(lips),ears:size,freckles:['original','none','strong'],hairLength:length,hairVolume:build};
const scale=(k,x,range)=>1+([0,-1,1][k.indexOf(x)]||0)*range;
export function addAnatomy(m,fields){
 fields.headSize=size;
 Object.assign(fields,{bust:build,...scales,...face,shoeTint:Object.keys(shoes)});
 const r=m.rig;
 for(const mat of m.strands)r.rank.set(mat,'hair');
 for(const mat of m.fabrics)r.rank.set(mat,'cloth');
 for(const mat of m.eyeMats)r.rank.set(mat,'eye');
 if(!r.limbs.leftarm&&!r.limbs.rightarm)for(const k of ['arms','armBuild','hands'])delete fields[k];
 if(!r.limbs.leftleg&&!r.limbs.rightleg)for(const k of ['thighs','calves','feet'])delete fields[k];
 if(!r.regions?.hair&&!r.parts.some(e=>e.type==='hair'||m.strands.has(e.mat)))for(const k of ['hairLength','hairVolume'])delete fields[k];
 if(!r.parts.some(e=>e.type==='foot'))delete fields.shoeTint
 m.baseHeight=m.stage.scale.y
}
export function anatomy(m,x){
 m.stage.scale.setScalar(m.baseHeight*scale(scales.stature,x.stature,.064));
 reshape(m,x)
}

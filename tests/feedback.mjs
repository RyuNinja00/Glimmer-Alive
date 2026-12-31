// Node 22.15+. Observe the torso callback in memory during this one test.
// The released modules stay untouched. No alternate rendering or pose code.
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
const target=new URL('../Companion-2.5/avatar/dress.js',import.meta.url).href;
const control=globalThis.__testContact={count:0,enabled:true};
const hook=registerHooks({load(url,context,next){
 const loaded=next(url,context);
 if(url!==target)return loaded;
 const src=loaded.source.toString();
 const modified=src.replace('fitted(mesh,bust.contact,physics)',
  'fitted(mesh,(...args)=>{const c=globalThis.__testContact;c.count++;if(c.enabled)bust.contact(...args)},physics)');
 assert.notEqual(modified,src);
 return {...loaded,source:modified}
}});
try{
 process.argv.push('--pressure');
 await import('./couture.mjs')
}finally{hook.deregister();delete globalThis.__testContact}

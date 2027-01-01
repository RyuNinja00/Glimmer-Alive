import assert from 'node:assert/strict';
import {phantom} from './mesh-fixture.mjs';
import {measureReference,refinePosed} from '../Companion-2.5/avatar/glb-fit.js';
import {posedFit} from '../Companion-2.5/avatar/posed.js';
import {readFileSync} from 'node:fs';

const a=measureReference(phantom());
const b=measureReference(phantom({rotate:1.7,wide:1.14,calf:403,body:1.1}));
for(const view of [a,b]){
 assert(Math.abs(view.knee-495)<=12);
 assert(Math.abs(view.shin-361)<20);
 assert(Math.abs(view.waist[2]-1100)<=22);
 assert(view.legs.every(l=>l.rows.length>48))
}
assert(Math.abs(a.waist[0]-232)<12&&b.waist[0]>a.waist[0]+12);
assert(b.peak>a.peak+.09);
const r=measureReference(phantom({rotate:-1.63}));
assert(Math.abs(a.waist[0]-r.waist[0])<.01);
const rows=JSON.parse(readFileSync(new URL('../Companion-2.5/avatar/selene-studio.json',import.meta.url)));
for(const row of rows){
 const m=row.body?.mask||row.profile;
 if(m)m.bits=Uint8Array.from(m.runs.flatMap((n,i)=>Array(n).fill(i%2)))
}
const base=posedFit(rows),copy=JSON.stringify(base.angled),inner=base.tailored.inner.slice();
const first=refinePosed(base,a),second=refinePosed(base,b);
assert(second.angled.referenceSections>=12);
assert(second.angled.peak>first.angled.peak+.075);
assert(second.angled.calf>first.angled.calf+.044);
assert(second.tailored.inner[32]>first.tailored.inner[32]);
const changed=refinePosed(base,a,{rise:31,leg:25,knee:-20,pelvis:9,thigh:12,calf:-9});
assert(Math.abs(changed.angled.waist-changed.angled.hip-(first.angled.waist-first.angled.hip)-31)<1e-5);
assert(changed.angled.knee<first.angled.knee);
assert(changed.angled.hip>first.angled.hip+24);
assert(changed.tailored.inner[32]>first.tailored.inner[32]*1.09);
assert(changed.tailored.inner[44]<first.tailored.inner[44]*.93);
assert.equal(JSON.stringify(base.angled),copy);assert.deepEqual(base.tailored.inner,inner);
assert.deepEqual(refinePosed(base,a).angled,first.angled);
assert.equal(first.a.ankle.y,base.a.ankle.y);
for(const change of [
 j=>j.buffers[0].uri='remote.bin',
 j=>j.nodes[0].children=[0],
 j=>j.nodes[0].skin=0,
 j=>j.bufferViews[0].byteOffset=8e6,
 j=>j.bufferViews[0].byteStride=9,
 j=>j.accessors[1].count=2**31,
 (j,p)=>{p[7]=Infinity},
 (j,p,i)=>{i[2]=8132466},
 j=>j.meshes[0].primitives[0].mode=5
])assert.throws(()=>measureReference(phantom({change})),/GLB/);
assert.throws(()=>measureReference(phantom().slice(0,51)),/GLB/);
console.log('PASS rotated GLB, ankle and knee level, calf height, shape edits, isolation, invalid files',a.shin,a.peak,b.peak)

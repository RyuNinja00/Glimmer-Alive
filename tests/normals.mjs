// Compare the dynamic panel buffer update with Three's general path.
import assert from 'node:assert/strict';
import * as T from '../Companion-2.5/avatar/three.js';
import {panelNormals} from '../Companion-2.5/avatar/cloth.js';
import {gridIndex} from '../Companion-2.5/avatar/contact.js';
const g=new T.BufferGeometry();
const points=new T.BufferAttribute(new Float32Array(65*37*3),3);
g.setAttribute('position',points);
g.setIndex(Array.from(gridIndex(65,37)));
g.computeVertexNormals();
let max=0;
for(let k=0;k<24;k++){
 for(let i=0;i<points.count;i++){
  const x=i%65,y=i/65|0;
  points.setXYZ(i,x*.023,y*.017,k===0?0:.041*Math.sin(k*.4+x*.73+.04*y*y))
 }
 if(k%4===0)points.setXYZ(0,points.getX(1),points.getY(1),points.getZ(1));
 const copy=g.clone();
 copy.computeVertexNormals();panelNormals(g);
 const a=copy.attributes.normal.array,b=g.attributes.normal.array;
 for(let i=0;i<a.length;i++)max=Math.max(max,Math.abs(a[i]-b[i]));
 copy.dispose()
}
assert(max<1e-6);
g.dispose();
console.log('PASS indexed panel normals against Three.js, maximum component difference',max)

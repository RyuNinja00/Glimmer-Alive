// Analytic standing phantom. No personal geometry, textures or files.
export function phantom({wide=1,rotate=.37,calf=354,ankle=134,body=1,change=()=>{}}={}){
 const points=[],triangles=[];
 function tube(rows,n=24){
  const first=points.length/3;
  for(const [r,row] of rows.entries()){
   const [y,cx,cz,w,d]=row;
   for(let j=0;j<n;j++){
    const a=2*Math.PI*j/n;
    points.push((cx+w*.5*Math.cos(a))*.001,y*.001,(cz+d*.5*Math.sin(a))*.001);
    if(r){
     const i=first+r*n+j,k=first+r*n+(j+1)%n;
     triangles.push(i-n,i,k,k,k-n,i-n)
    }
   }
  }
 }
 for(const sign of [-1,1])tube([
  [0,105*sign,35,82,226],[67,105*sign,0,75,128],[ankle,105*sign,0,62,76],
  [257,105*sign,0,89*wide,94],[calf,105*sign,0,120*wide,123],
  [446,105*sign,0,111,116],[470,105*sign,0,108,116],
  [525,105*sign,0,117,122],[630,105*sign,0,148*wide,167],
  [718,105*sign,0,172*wide,194],[760,105*sign,0,180*wide,207]
 ]);
 tube([[748,0,0,454,330],[895,0,0,391,263],[1100,0,0,232*body,177],
  [1230,0,0,270,202],[1310,0,0,392,193],[1384,0,0,409,160],
  [1450,0,0,113,115],[1580,0,0,160,200],[1720,0,0,15,10]]);
 const data=new Float32Array(points),ids=new Uint32Array(triangles);
 const json={asset:{version:'2.0'},scenes:[{nodes:[0]}],nodes:[{mesh:0,rotation:[0,Math.sin(rotate/2),0,Math.cos(rotate/2)]}],
  buffers:[{byteLength:data.byteLength+ids.byteLength}],
  bufferViews:[{buffer:0,byteLength:data.byteLength},{buffer:0,byteOffset:data.byteLength,byteLength:ids.byteLength}],
  accessors:[{bufferView:0,componentType:5126,count:points.length/3,type:'VEC3'},
   {bufferView:1,componentType:5125,count:triangles.length,type:'SCALAR'}],
  meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}]};
 change(json,data,ids);
 let header=JSON.stringify(json);while(header.length%4)header+=' ';
 const base=28+header.length,out=new ArrayBuffer(base+data.byteLength+ids.byteLength);
 const bytes=new Uint8Array(out),view=new DataView(out);
 function uint(i,v){view.setUint32(i,v,true)}
 uint(0,0x46546c67);uint(4,2);uint(8,bytes.length);uint(12,header.length);uint(16,0x4e4f534a);
 bytes.set(new TextEncoder().encode(header),20);uint(base-8,bytes.length-base);uint(base-4,0x004e4942);
 bytes.set(new Uint8Array(data.buffer),base);bytes.set(new Uint8Array(ids.buffer),base+data.byteLength);
 return out
}

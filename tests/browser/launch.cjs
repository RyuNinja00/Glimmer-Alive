// Retain the existing Windows path. Linux CI can supply a local Chromium with SwiftShader.
const {chromium}=require('playwright');
module.exports=({software=false}={})=>{
 const executablePath=process.env.GLIMMER_TEST_CHROMIUM;
 const args=!software&&process.platform==='win32'?['--enable-gpu','--use-angle=d3d11']:
  ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
 return chromium.launch({executablePath,args})
}

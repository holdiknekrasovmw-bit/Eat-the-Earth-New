// Optional art bake. The portraits in the wardrobe come from the actual
// 3D rigs at full scale, with transparent backgrounds and a shared crop.
const {chromium}=require('playwright');
const {buildSync}=require('esbuild');
const {join}=require('node:path');
const {writeFileSync}=require('node:fs');
const {strict:assert}=require('node:assert');
const cwd=join(__dirname,'..');
async function main(){
  const source=buildSync({absWorkingDir:cwd,entryPoints:['tools/standees.js'],bundle:true,
    write:false,minify:true,target:'es2022',format:'iife',loader:{'.webp':'dataurl'}}).outputFiles[0].text;
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage();
    page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,350))});
    await page.addScriptTag({content:source});
    const result=await page.evaluate(ids=>window.standees(ids.length?ids:null),process.argv.slice(2));
    for(const {id,data,box} of result){
      const [x,y,X,Y]=box;
      assert(x>0&&y>0&&X<671&&Y<1151&&Y-y>730&&X-x>245,id+' cropped or empty '+box);
      assert(data.startsWith('data:image/webp;base64,'));
      const bytes=Buffer.from(data.split(',')[1],'base64');
      writeFileSync(join(cwd,'src/interface/'+id+'.webp'),bytes);
      console.log(id,box,bytes.length);
    }
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});

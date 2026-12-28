// Bake discovery thumbnails once with the same Three.js volume shader as
// the live bites. Nothing in the menus creates a second WebGPU context.
const {chromium}=require('playwright');
const {buildSync}=require('esbuild');
const {writeFileSync}=require('node:fs');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');

async function bake(){
  const {outputFiles}=buildSync({entryPoints:[join(__dirname,'samples.js')],bundle:true,write:false,
    minify:true,format:'iife',target:'es2022',loader:{'.webp':'empty'}});
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--mute-audio']});
  try{
    const page=await browser.newPage();
    page.on('pageerror',e=>console.error(e.message));
    page.on('console',c=>{if(c.type()==='error')console.error(c.text().slice(0,300))});
    await page.goto(pathToFileURL(join(__dirname,'../README.md')).href);
    await page.addScriptTag({content:outputFiles[0].text});
    const tiles=await page.evaluate(()=>window.samples);
    const {keys}=await import('../src/recipes.js');
    if(keys.some(key=>!tiles[key]))throw Error('Missing samples');
    const code='// Rendered from recipes.js by tools/samples.cjs\nexport const samples='+JSON.stringify(tiles,null,2)+';\n';
    writeFileSync(join(__dirname,'../src/samples.js'),code);
    console.log('Baked',Object.keys(tiles).length,'flavors in',code.length,'bytes.');
    if(process.argv[2]){
      await page.setViewportSize({width:840,height:184*Math.ceil(keys.length/4)});
      await page.setContent('<body style="background:#142026;margin:0;display:grid;grid-template-columns:repeat(4,210px)">'+
        Object.values(tiles).map(s=>'<img src="'+s+'" width="210" height="184" style="object-fit:contain">').join(''));
      await page.screenshot({path:process.argv[2]});
    }
  }finally{await browser.close()}
}
bake().catch(e=>{console.error(e);process.exitCode=1});


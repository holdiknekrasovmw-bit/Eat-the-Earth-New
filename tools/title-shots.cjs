// node tools/title-shots.cjs [folder-for-proof-frames]
// Bake the first frame of the real shader for the instant menu, reduced
// motion and browsers without WebGL2. Normal builds use the baked file.
const {chromium}=require('playwright'),sharp=require('sharp'),esbuild=require('esbuild');
const {resolve}=require('node:path');
const {readFileSync,mkdirSync}=require('node:fs');
const proof=process.argv[2];
const file=path=>resolve(__dirname,'..',path);
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--mute-audio']});
  try{
    const page=await browser.newPage();
    page.on('console',m=>console.log(m.text().slice(0,160)));
    const code=esbuild.buildSync({entryPoints:[file('src/title-globe.js')],bundle:true,
      write:false,format:'iife',globalName:'title'}).outputFiles[0].text;
    await page.addScriptTag({content:code});
    const maps=['continents','cloudbanks'].map(s=>'data:image/webp;base64,'+
      readFileSync(file('src/terrain/'+s+'.webp')).toString('base64'));
    await page.evaluate(async maps=>{
      const images=await Promise.all(maps.map(async(src,i)=>{
        const im=new Image(),w=i?1536:2560;im.src=src;await im.decode();
        return createImageBitmap(im,{resizeWidth:w,resizeHeight:w/2,resizeQuality:'high'});
      }));
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=1600;
      const pass=title.globe(canvas,...images);
      if(!pass)throw Error('WebGL2 is required to bake the title.');
      window.render=t=>{pass.draw(t);return canvas.toDataURL().split(',')[1]};
    },maps);
    if(proof)mkdirSync(proof,{recursive:true});
    for(const t of proof?[0,5.5,16.5]:[0]){
      const data=await page.evaluate(t=>render(t),t);
      const still=sharp(Buffer.from(data,'base64'));
      if(proof)await still.resize(770).flatten({background:'#0c2754'}).jpeg({quality:96}).toFile(resolve(proof,'disk-'+t+'.jpg'));
      else console.log(await still.webp({quality:90}).toFile(file('src/interface/title/globe.webp')));
    }
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});

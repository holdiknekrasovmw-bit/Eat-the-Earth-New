const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const {deflateSync}=require('node:zlib');
const {base64Bytes}=require('./src/decode-bytes.js');

// wasm-bindgen already accepts a Response. Let it compile the exact
// Rapier module as it inflates instead of running the JS base64 loop
// over the entire uncompressed binary on the first turn of the page.
function physicsModule(encoded){
  const bytes=typeof encoded==='string'?base64Bytes(encoded):encoded;
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Response(stream,{headers:{'Content-Type':'application/wasm'}});
}

// The opening uses long PCM16 recordings even in builds that resume
// straight to play. Encode signed differences in blocks of 64 samples,
// using just the bits needed for the largest difference in each block.
function packPCM(encoded,cuts){
  const source=Buffer.from(encoded,'base64'),count=source.length/2;
  if(!Number.isInteger(count))throw Error('Incomplete PCM sample');
  // Keep the original timestamps and every played sample. Gaps between
  // score cues can be silence on the wire, which compresses to almost zero.
  const raw=cuts?Buffer.alloc(source.length):source;
  if(cuts)for(const [,,,length,offset] of cuts){
    const start=Math.round(offset*24000)*2,end=Math.round((offset+length)*24000)*2;
    source.copy(raw,start,start,end);
  }
  const data=Buffer.alloc(4+Math.ceil(count/64)+raw.length);
  data.writeUInt32LE(count);
  let pos=4,last=0;
  const delta=new Int16Array(64);
  for(let i=0;i<count;i+=64){
    const n=Math.min(64,count-i);
    let width=1,bits=0,word=0;
    for(let j=0;j<n;j++){
      const sample=raw.readInt16LE((i+j)*2);
      delta[j]=sample-last;last=sample;
      const d=delta[j];
      width=Math.max(width,33-Math.clz32(d<0?~d:d));
    }
    data[pos++]=width;
    for(let j=0;j<n;j++){
      word|=(delta[j]&((1<<width)-1))<<bits;
      bits+=width;
      while(bits>=8){data[pos++]=word;word>>>=8;bits-=8}
    }
    if(bits)data[pos++]=word;
  }
  const packed='~'+data.subarray(0,pos).toString('base64');
  return packed.length<encoded.length?packed:encoded;
}

// Keep large media, terrain and WASM literals out of the JS compiler.
// Only move whole base64 strings in the minified bundle. The alphabet
// cannot close a script element and textContent returns the exact bytes.
function inlineGame(source,workers={},recordings=new Set(),web,score=new Map()){
  const data=[];
  function asset(value,original){
    if(web)return web.asset(value,original);
    const index=data.length;
    data.push('<script type="application/octet-stream" data-cake>'+value+'</script>');
    return '__cakeAssets['+index+']';
  }
  let prefix='';
  const wasm=/module_or_path:[\w$]+\.toByteArray\("(AGFzbQE[A-Za-z0-9+/]{4096,}={0,2})"\)\.buffer/;
  const literal=/(?<=[(:,=\[])"((?:data:image\/(?:jpeg|png|webp);base64,)?[A-Za-z0-9+/]{4096,}={0,2})"(?=[,;)}\]])/g;
  const code=source.replace(wasm,(_,value)=>{
    prefix+=base64Bytes+'\n'+physicsModule+'\n';
    const packed=deflateSync(Buffer.from(value,'base64'),{level:9});
    // wasm-bindgen accepts a promise. The hosted engine can initialize
    // its renderer and workers without waiting for physics to download.
    if(web)return 'module_or_path:'+web.binary('physics',packed)+'.then(physicsModule)';
    return 'module_or_path:physicsModule('+asset(packed.toString('base64'))+')';
  }).replace(literal,(_,value)=>asset(recordings.has(value)?packPCM(value,score.get(value)):value,value)).replace(/<\/script/gi,'<\\/script');
  // Store worker programs as inert raw text too. Avoid compiling them
  // as string literals on the main thread. Several valley workers can
  // share the same immutable Blob, with no repeated UTF-8 conversion.
  const accessors=[];
  for(const [key,text] of Object.entries(workers)){
    if(!code.includes('__cakeWorkers.'+key))continue;
    if(/<\/?script|<!--|[\r\0]/i.test(text))throw Error('Unsafe inline worker source: '+key);
    const item=asset(text);
    accessors.push('get '+key+'(){return typeof '+item+'==="string"?('+item+'=new Blob(['+item+'])):'+item+'}');
  }
  if(accessors.length)prefix+='const __cakeWorkers={'+accessors.join(',')+'};\n';
  if(web)return prefix+code;
  // Keep one ordinary script last. Detach the inert blocks as we take
  // their string references. Audio and images still decode on demand.
  return data.join('\n')+'\n<script>(run=>globalThis.__cakeDoor?__cakeDoor.then(run):run())(()=>((__cakeAssets)=>{\n'+prefix+code+
    '\n})(Array.from(document.querySelectorAll("script[data-cake]"),node=>{node.remove();return node.textContent})));</script>';
}

// Save the exact Float32 heights that the walking and cutting meshes
// share. Recompute at build time whenever the watershed changes.
function packTerrain(){
  const {landform,outerRim}=require('./src/watershed.js');
  const land=landform(),{ring}=outerRim(land);
  // Over a third of this grid is level sea. Mark those samples with
  // one bit so the workers needn't wait for a streaming decompressor.
  const n=land.h.length+land.cross.length+ring.length,sea=Math.fround(.055);
  const raw=Buffer.alloc(Math.ceil(n/8)+n*4);
  let i=0,k=Math.ceil(n/8);
  for(const grid of [land.h,land.cross,ring])for(const h of grid){
    if(h===sea)raw[i>>3]|=1<<(i&7);
    else {raw.writeFloatLE(h,k);k+=4}
    i++;
  }
  return raw.subarray(0,k).toString('base64');
}

// The title runs first and the engine follows it. These modules hold the
// save, the language and the menu, so both scripts must share one copy.
// Plain arithmetic (scalar, growth, watershed) is cheaper to repeat.
const shared=['keep','words','locale','launch-timing','interface','graphics','graphics-ui','portions','cutlery','ranks',
  'tasting','bite-log','flavors','save-check','neighbors','journey','menu-room','coop-link','wardrobe','menu',
  'loading-input','sound-mix','finish-times','leaderboard','front-door'];
const images={'.webp':'dataurl','.jpg':'dataurl','.png':'dataurl'};
function frontDoor(define){
  const code=esbuild.buildSync({
    stdin:{contents:shared.map((name,i)=>`import * as m${i} from './src/${name}.js';`).join('\n')+
      `\nglobalThis.__cakeShared={${shared.map((name,i)=>JSON.stringify(name)+':m'+i).join(',')}};`,resolveDir:__dirname,loader:'js'},
    define,bundle:true,write:false,minify:true,target:'es2022',legalComments:'none',charset:'utf8',format:'iife',loader:images
  }).outputFiles[0].text;
  if(/<!--|<script/i.test(code))throw Error('Unsafe title script');
  // On Patch the saved world arrives a moment later. The title and the
  // engine both wait for it there, and run straight through elsewhere.
  const boot=esbuild.buildSync({entryPoints:['src/keep-boot.js'],bundle:true,write:false,minify:true,
    target:'es2022',legalComments:'none',charset:'utf8',format:'iife'}).outputFiles[0].text;
  return ('globalThis.__cakeOpen=(()=>{'+code+'});\n'+boot).replace(/<\/script/gi,'<\\/script');
}
function build({cast=false,playtest=false,bake=false,folder}={}){
  const {music}=require('./src/party-music.js');
  const {scoreCuts}=require('./src/story.js');
  const score=new Map(music.map(plane=>[plane,scoreCuts]));
  const recordings=new Set([...Object.values(require('./src/story-takes.js').takes),
    ...music,...Object.values(require('./src/champ-audio.js').prize).flat(),require('./src/foley.js').encoded]);
  const web=folder&&require('./src/web-release.js').webRelease(folder,{
    capture:require('./src/prelit.js').default,
    opening:new Set([...Object.entries(require('./src/story-takes.js').takes)
      .filter(([key])=>!['outside','bike','street','almost'].includes(key)).map(([,take])=>take),
      ...music]),
    ending:new Set(Object.values(require('./src/champ-audio.js').prize).flat()),
    tracks:new Set(Object.values(require('./src/score-audio.js').scoreAudio))
  });
  const license = path.resolve(path.dirname(require.resolve('three')), '..', 'LICENSE');
  const rapierLicense=path.resolve(path.dirname(require.resolve('@dimforge/rapier3d-compat')), '..', 'LICENSE');
  // The main page decodes the landscape maps once and passes the worker
  // a bitmap. Don't embed those same multi-megabyte files a second time.
  const workers={},defines={};
  for(const name of ['scoop','valley','street','capture','checkpoint','tile']){
    workers[name]=esbuild.buildSync({
      entryPoints:['src/'+name+'-worker.js'],bundle:true,write:false,minify:true,target:'es2022',
      format:'iife',charset:'utf8',legalComments:'none',loader:name==='valley'?{'.webp':'empty'}:{}
    }).outputFiles[0].text;
    defines['__'+name.toUpperCase()+'_WORKER__']='__cakeWorkers.'+name;
  }
  const edition={__BAKE_LIGHT__:JSON.stringify(bake),__PLAYTEST__:JSON.stringify(playtest),__NEIGHBORS__:JSON.stringify(cast)};
  const door=frontDoor(edition);
  const built = esbuild.buildSync({
    define:{__CUTTER_REVISION__:JSON.stringify(require('node:crypto').createHash('sha256').update(workers.scoop).digest('hex')),
      __STREET_REVISION__:JSON.stringify(require('node:crypto').createHash('sha256').update(workers.scoop).update(workers.street)
        .update(workers.tile).update(fs.readFileSync(path.join(__dirname,'src/ground.js'))).digest('hex')),
      __VALLEY_RELIEF__:JSON.stringify(packTerrain()),...edition,...defines},
    entryPoints: ['src/main.js'], bundle: true, write: false, minify: true, target:'es2022',
    external:shared.map(name=>path.join(__dirname,'src',name+'.js')),
    legalComments:'none', charset:'utf8', format:'iife', loader:images
  });
  // The shared modules are already running. Hand them to the engine.
  const engine='((require)=>{\n'+built.outputFiles[0].text+
    '\n})(id=>globalThis.__cakeShared[id.slice(id.lastIndexOf("/")+1,-3)]);';
  const cover=fs.readFileSync('src/interface/earth.jpg');
  const html=fs.readFileSync('shell.html','utf8')
      .replace('@EDITION@', cast?'Neighbors':playtest?'Scale Test':'True Scale')
      .replace('@DOOR@', () => '<script>'+(web?web.menu(door):door)+'</script>\n<script type="application/octet-stream" data-shot="cover">'+
        (web?web.cover(cover):cover.toString('base64'))+'</script>'+
        (cast||playtest||bake?'':'\n<script type="application/octet-stream" data-shot="music">'+
          fs.readFileSync('src/interface/title/loop.mp3').toString('base64')+'</script>'))
      .replace('@FONT@', () => fs.readFileSync('src/interface/outfit.woff2').toString('base64'))
      .replace('@TITLEFONT@', () => fs.readFileSync('src/interface/sycamore.woff2').toString('base64'))
      .replace('@STYLE@', () => fs.readFileSync('pastry.css','utf8')+'\n'+fs.readFileSync(cast?'neighbors.css':'upgrades.css','utf8')+
        (cast?'':'\n'+fs.readFileSync('menu.css','utf8')))
      .replace('@LICENSE@', () => fs.readFileSync(license,'utf8')+'\nRapier physics\n'+fs.readFileSync(rapierLicense,'utf8')+
        '\nOutfit typeface\n'+fs.readFileSync('src/interface/outfit-OFL.txt','utf8'));
  const code=inlineGame(engine,workers,recordings,web,score);
  return web?web.finish(html,code):html.replace('<script>@CODE@</script>',()=>code);
}
module.exports={inlineGame,build,packTerrain,packPCM};

if(require.main===module){
  const folder=process.argv[2]==='--web'?path.resolve(process.argv[3]||'dist'):null;
  const outfile = folder?path.join(folder,'index.html'):process.argv[2] || 'The Earth Is Cake - True Scale.html';
  const html=build({folder,bake:process.argv.includes('--bake-light'),cast:process.argv.includes('--neighbors'),playtest:process.argv.includes('--playtest')});
  fs.writeFileSync(outfile,html);
  console.log('Built '+outfile+' ('+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB)');
}

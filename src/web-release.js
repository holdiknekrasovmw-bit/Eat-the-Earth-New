// Only the hosted build can fetch files next to index.html. The offline
// edition keeps the original self-contained script and media blocks.
import {writeFileSync,mkdirSync,readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {constrainedDevice} from './render-session.js';
import {deflateSync} from 'node:zlib';

// This function is included in the page head so transfer and inflation
// start alongside the menu and Patch save handshake.
function startFiles(constrained,files,preloads,variants){
  // Choose once, before downloading or decoding the terrain. A large
  // phone in landscape can have a viewport much wider than 740 pixels.
  const small=constrained(matchMedia('(pointer: coarse)').matches,navigator);
  const art=url=>small&&variants[url]||url;
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function read(url,size){
    for(let attempt=0;attempt<2;attempt++){
      try{
        const response=await fetch(url,{cache:attempt?'reload':'force-cache',
          priority:url===files.core?'high':'auto'});
        if(!response.ok)throw Error('Missing game data '+response.status);
        // The physics module and light maps are already compressed.
        // Pass their bytes directly to their respective decoders.
        if(size){
          const bytes=new Uint8Array(await response.arrayBuffer());
          if(bytes.byteLength!==size)throw Error('Incomplete game data');
          return bytes;
        }
        const stream=response.body.pipeThrough(new DecompressionStream('deflate'));
        return (await new Response(stream).text()).split('\0');
      }catch(error){
        if(attempt)throw error;
        await wait(350);
      }
    }
  }
  let retryButton;
  const retries=new Set();
  function failed(error,resume){
    console.warn('Game loading interrupted',error);
    if(resume)retries.add(resume);
    if(retryButton)return;
    const retry=retryButton=document.createElement('button');
    retry.id='gameFileRetry';
    retry.textContent=resume?'Download interrupted. Tap to retry.':'Couldn’t start the game. Tap to reload.';
    retry.style.cssText='position:fixed;z-index:2147483647;top:50%;left:50%;transform:translate(-50%,-50%);background:#fff3da;color:#402332;padding:1em 2em;border-radius:1em;border:none;font:600 20px Outfit,sans-serif;cursor:pointer';
    retry.onclick=()=>{
      retry.remove();
      retryButton=null;
      if(resume){
        for(const request of retries)request();
        retries.clear();
      }
      else location.reload();
    };
    document.body.appendChild(retry);
    retry.focus();
  }
  // Keep a queued Continue and the save handshake intact on a network
  // interruption. Retry the missing file, never auto-reload the iframe.
  function required(url,size){return recover(()=>read(url,size))}
  async function recover(request){
    for(;;){
      try{return await request()}
      catch(error){
        await new Promise(resolve=>{
          const prompt=()=>failed(error,resolve);
          if(document.body)prompt();
          else document.addEventListener('DOMContentLoaded',prompt,{once:true});
        });
      }
    }
  }
  function retryScript(node){
    function request(){
      const script=document.createElement('script');
      script.src=node.src;
      script.onerror=error=>{script.remove();failed(error,request)};
      document.body.appendChild(script);
    }
    setTimeout(request,350);
  }
  const pending={};
  globalThis.__cakeLibrary={
    failed,art,retryScript,required,recover,
    warm(scene){
      // Constrained devices can fetch the opening while the CPU builds
      // the world. Leave the initial connection to core and terrain first.
      const start=small&&scene==='opening'?globalThis.__cakePayload:Promise.resolve();
      return pending[scene]??=start.then(()=>read(files[scene])).then(values=>{this[scene]=values},()=>{
        // Optional scene audio can be retried without losing the game.
        delete pending[scene];
      });
    }
  };
  globalThis.__cakePayload=required(files.core);
  for(const url of preloads){
    const link=document.createElement('link');
    link.rel='preload';link.as='image';link.href=art(url);
    document.head.appendChild(link);
  }
}

export function webRelease(dir,{opening,ending,tracks,capture}){
  mkdirSync(join(dir,'assets'),{recursive:true});
  const preloads=new Set(),groups={core:[],opening:[],ending:[]},variants={};
  const compact=new URL('./terrain/compact/',import.meta.url);
  const alternatives=new Map(readdirSync(compact).map(file=>[file.split('-').at(-1),file]));
  const planes=new Map();
  if(capture){
    planes.set(capture.reflection,'reflection');
    planes.set(capture.paint,'paint');
    for(const [res,value] of Object.entries(capture.bounce))planes.set(value,'bounce'+res);
  }
  function emit(name,ext,bytes){
    const hash=createHash('sha256').update(bytes).digest('hex').slice(0,20);
    const url='assets/'+name+'-'+hash+'.'+ext;
    writeFileSync(join(dir,url),bytes);
    return url;
  }
  function binary(name,bytes){
    const url=emit(name,'bin',bytes);
    return 'globalThis.__cakeLibrary.required('+JSON.stringify(url)+','+bytes.length+')';
  }
  function image(value,world){
    const [type,raw]=value.split(',');
    const ext=type.slice(11,-7).replace('jpeg','jpg');
    const url=emit('art',ext,Buffer.from(raw,'base64'));
    if(world&&ext==='webp'){
      preloads.add(url);
      // The original fingerprint prevents stale artwork after a repaint.
      const alt=alternatives.get(url.slice('assets/art-'.length));
      if(alt){
        variants[url]=emit('small','webp',readFileSync(new URL(alt,compact)));
        return 'globalThis.__cakeLibrary.art('+JSON.stringify(url)+')';
      }
    }
    return JSON.stringify(url);
  }
  function asset(value,original){
    // The render backend and lighting resolution are known only after
    // device initialization. Start only the needed maps at that point.
    if(planes.has(original))return '(()=>'+binary(planes.get(original),Buffer.from(value,'base64'))+')';
    // Small cake thumbnails belong to the cookbook. Let the browser
    // request the actual entries when the player views them.
    if(original?.startsWith('data:image/')&&original.length>16000)return image(original,original.length>40000);
    if(tracks.has(original))return JSON.stringify(emit('music','mp3',Buffer.from(value,'base64')));
    const group=opening.has(original)?'opening':ending.has(original)?'ending':'core';
    if(value.includes('\0'))throw Error('Invalid asset separator');
    const i=groups[group].push(value)-1;
    if(group==='core')return '__cakeAssets['+i+']';
    // Evaluated when a film plays. No placeholders are decoded on resume.
    return '(()=>globalThis.__cakeLibrary.'+group+'['+i+'])';
  }
  function menu(source){
    return source.replace(/"(data:image\/(?:jpeg|webp|png);base64,[A-Za-z0-9+/=]{16000,})"/g,
      (_,value)=>image(value,false));
  }
  function finish(html,program){
    const files={};
    for(const [name,items] of Object.entries(groups)){
      files[name]=emit(name,'bin',deflateSync(items.join('\0'),{level:6}));
    }
    const main=emit('play','js','Promise.all([globalThis.__cakeDoor,globalThis.__cakePayload]).then(([,__cakeAssets])=>{\n'+
      program+'\n}).catch(globalThis.__cakeLibrary.failed);');
    const head='<link rel="preload" as="script" href="'+main+'">\n'+
      '<script>('+startFiles+')('+constrainedDevice+','+[files,[...preloads],variants].map(v=>JSON.stringify(v)).join(',')+')</script>';
    // Leave the charset and viewport first. Start transfers before the
    // parser works through the embedded fonts and menu stylesheet.
    return html.replace(/<style>|<\/head>/,tag=>head+'\n'+tag).replace('<script>@CODE@</script>',()=>
      '<script src="'+main+'" onerror="globalThis.__cakeLibrary.retryScript(this)"></script>');
  }
  return {asset,binary,menu,finish,cover:bytes=>emit('cover','jpg',bytes)};
}

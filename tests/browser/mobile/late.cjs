const {readFileSync}=require('node:fs'),{join}=require('node:path');
module.exports=async({p,ev,url,diag,log,ready,snap,until,tap,wait,assert,save,cdp,touch,props})=>{
 const count=3000,name='simulated-3000.json.gz';
 const {biteLog}=await import('../../../src/bite-log.js');
 const {gunzipSync}=require('node:zlib');
 const {version,here}=JSON.parse(gunzipSync(readFileSync(join(__dirname,name))).toString('utf8'));
 assert.equal(here.events.length,count);
 const store=new Map();
 biteLog({getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}).write(version,here);
 log('synthetic fixture',name,'events',count,'scale',here.size,'seconds',Math.round(here.seconds),'calories',here.cal,'stored code units',[...store.values()].reduce((n,s)=>n+s.length,0),'pages',store.size-1);
 const navs=[],results=[],peak=[];
 p.on('framenavigated',f=>{if(f===p.mainFrame())navs.push(f.url().split('?')[0])});
 await p.addInitScript(items=>{
   if(!sessionStorage.seeded){
     for(const [key,value] of items)localStorage.setItem(key,value);
     sessionStorage.seeded='1';
   }
   window.early={peak:0,times:[],warm:0};
   const mark=e=>{if(e.target.closest?.('#menuPlay'))early.start=performance.now()};
   window.addEventListener('click',mark,true);
   const send=Worker.prototype.postMessage;
   Worker.prototype.postMessage=function(job,...rest){
     const d=job?.data;
     if(d?.preload?.fields)for(const f of d.preload.fields)if(f.paint&&f.indices)
       early.warm+=f.indices.byteLength+Object.values(f.paint).reduce((n,m)=>n+m.byteLength,0);
     return send.call(this,job,...rest);
   };
   const start=performance.now();
   let n=0;
   function check(){
     const t=performance.now();
     if(n<t&&performance.memory){
       const heap=Math.round(performance.memory.usedJSHeapSize/1048576);
       early.peak=Math.max(early.peak,heap);
       early.times.push([Math.round(t),heap]);n=t+200;
     }
     if(!early.reached&&window.lane?.ready&&window.lane.nav.enabled)early.reached=t;
     if(t-start<120000)requestAnimationFrame(check);
   }
   check();
 },[...store]);
 const {width:w,height:h}=props.viewport;
 async function aim(){
   for(const [dx,dy] of [[0,25],[0,40],[0,90],[36,88],[-52,0],[36,-52]]){
     if(await ev('!!document.querySelector("canvas.near")'))return;
     log('repositioning aim',dx,dy);
     if(cdp){
       const x=Math.floor(w*.66),y=Math.floor(h*.47);
       await touch('Start',[[x,y,2]]);await touch('Move',[[x+dx,y+dy,2]]);await touch('End');
     }else await ev(({dx,dy})=>{
       const c=lane.renderer.domElement,x=innerWidth*.65,y=innerHeight*.45;
       for(const [type,h,v] of [['pointerdown',0,0],['pointermove',dx,dy],['pointerup',dx,dy]])
         c.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:77,clientX:x+h,clientY:y+v,button:0}));
     },{dx,dy});
     await wait(400);
   }
   await until('!!document.querySelector("canvas.near")',3500);
 }
 let timer;
 if(cdp)timer=setInterval(async()=>{try{
   const u=await cdp.send('Runtime.getHeapUsage');
   peak.push({wall:Date.now(),index:navs.length,MiB:Math.round((u.usedSize+u.backingStorageSize)/1048576),buffers:Math.round(u.backingStorageSize/1048576)});
 }catch{}},240);
 try{
 for(const index of [0,1]){
  if(!index)await p.goto(url,{waitUntil:'commit'});else await p.reload({waitUntil:'commit'});
  await p.locator('#menuPlay').waitFor();
  const label=await p.locator('#menuPlay').innerText();log('title',label);assert(label.toLowerCase().includes('continue'));
  await diag('menu'+index);
  await tap('#menuPlay');await ready();await until('!!window.early.reached');await diag('ready'+index);
  await wait(820);await snap('ready'+index);
  if(index){
    const freed=await ev('Number(sessionStorage.reclaimed)');
    log('geometry released on exit, MiB',freed);
    if(await ev('typeof ArrayBuffer.prototype.transfer==="function"'))assert(freed>100);
  }
  await ev(()=>{
    const buffers=new Map();
    // Count existing buffers released after the save on the first reload.
    lane.scene.traverse(o=>{
       const g=o.geometry;if(!g)return;
       for(const attr of [g.index,...Object.values(g.attributes)]){
         const b=(attr?.isInterleavedBufferAttribute?attr.data:attr)?.array?.buffer;
         if(b?.byteLength)buffers.set(b,b.byteLength);
       }
    });
    window.addEventListener('pagehide',event=>{
       let bytes=0;for(const [b,n] of buffers)if(!b.byteLength)bytes+=n;
       sessionStorage.reclaimed=String(Math.round(bytes/1048576));
    });
  });
  const loaded=await ev(()=>({count:lane.route.score.bites,cal:lane.route.score.cal,size:lane.route.here.size,seconds:lane.route.here.seconds,continueMs:Math.round(early.reached-early.start),canSave:lane.route.canSave,gpu:!!lane.info().gpu,timing:lane.timing?.first,near:!!document.querySelector('canvas.near'),peak:early.peak}));
  log('loaded',JSON.stringify(loaded));
  assert.equal(loaded.count,count+index);assert(loaded.canSave);
  assert.equal(loaded.cal,index?results[0].after.cal:here.cal);
  assert.equal(loaded.size,index?results[0].after.size:here.size);
  assert.equal(navs.length,index+1);
  await aim();
  const at=Date.now();await p.touchscreen.tap(Math.floor(w*.65),Math.floor(h*.48));
  await until('lane.route.score.bites==='+ (loaded.count+1) +'&&!lane.game.active',30000);
  log('scoop finished',Date.now()-at);
  await wait(1250);await diag('scoop'+index);await snap('scoop'+index);
  await until('JSON.parse(localStorage.getItem("earth-cake.scale.v1"))?.count==='+ (loaded.count+1),6000);
  const after=await ev(()=>({count:lane.route.score.bites,cal:lane.route.score.cal,size:lane.route.here.size,peak:early.peak,warm:early.warm,workers:performance.getEntriesByType('resource').length,stored:JSON.parse(localStorage.getItem('earth-cake.scale.v1')).count}));
  log('saved',JSON.stringify(after));assert(after.cal>loaded.cal);assert.equal(navs.length,index+1);
  const samples=peak.filter(x=>x.index===index+1);
  if(cdp)log('peak MiB (main heap and backing stores)',Math.max(0,...samples.map(v=>v.MiB)));
  results.push({index,loaded,after,samples,early:await ev('early')});
 }
 if(cdp){await cdp.send('HeapProfiler.collectGarbage');await wait(450);await diag('collected')}
 } finally{
   clearInterval(timer);
   await save('checks',{navCount:navs.length,results,peak});
 }
};

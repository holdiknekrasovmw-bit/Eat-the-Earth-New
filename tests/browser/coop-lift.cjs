// A real two-browser bite viewed from the other seat. Use the normal
// loopback transport and renderer. Frame control only changes the clock.
const {chromium}=require('playwright');
const {createRoomServer}=require('../../server.cjs');
const {resolve}=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const file=(what,ext='jpg')=>resolve(process.env.FRAME_DIR||__dirname,(process.env.RUN||'two_')+what+'.'+ext);
const recording=process.argv.includes('--record');
const fps=60,frames=493;
const width=+(process.env.W||(recording?1440:882)),height=+(process.env.H||(recording?900:552));
const start=Date.now(),log=(...v)=>console.log(((Date.now()-start)/1000).toFixed(2),...v);
const observer=process.env.CAMERA?JSON.parse(process.env.CAMERA):[3.348,1.429,13.442,2.183,1.126,11.932,43];
async function main(){
 const server=createRoomServer();
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port+'/?frames&menu&still&nosave&'+
   (recording?'shadow=2660&full':'lite&shadow=1540')+(process.env.LOCAL?'&localcut':'&threaded');
 const browser=await chromium.launch({headless:true,channel:'chrome',args:['--disable-background-networking',
  '--mute-audio','--disable-backgrounding-occluded-windows','--disable-background-timer-throttling','--enable-unsafe-swiftshader','--disable-renderer-backgrounding']});
 const errors=[];
 const open=async index=>{
   const p=await browser.newPage({viewport:{width,height}});
   p.setDefaultTimeout(140000);
   p.on('pageerror',e=>{errors.push(e.message);log('ERROR',index,e.stack.slice(0,310))});
   p.on('console',e=>{
     if(e.type()==='error'||/GPUValidationError|device was lost|Using local cutting|Could not load/i.test(e.text())){
       errors.push(e.text().slice(0,146));log(index,'error',errors.at(-1));
     }
   });
   if(index)windowMix=await require('./offline.cjs')(p,frames/fps+.06);
   await p.goto(url,{waitUntil:'domcontentloaded'});
   await p.waitForFunction('window.lane?.ready||window.failed');
   assert(await p.evaluate('lane?.ready && lane.menu.open'));
   log('ready',index,await p.evaluate('lane.info().gpu'));
   return p;
 };
 let windowMix;
 try{
   const [host,guest]=await Promise.all([open(0),open(1)]);
   for(const p of [host,guest])await p.click('#menuCoop');
   await host.click('#menuHost');
   await host.waitForFunction('!!lane.party');
   await guest.fill('#menuCode',await host.evaluate('lane.party.code'));
   await guest.click('#menuJoin');
   for(const p of [host,guest])await p.waitForFunction('lane.party?.count===2&&!lane.menu.open');
   const clip=recording?await require('./encoder.cjs')(guest,width,height,fps):null;
   for(const [i,page] of [host,guest].entries()){
     await page.evaluate(({pose,visitor})=>{
       const {game:g,nav,route,party,scene}=lane;
       lane.intro?.stop();
       if(visitor)nav.setPose(pose);else nav.view(1);
       nav.dismiss();
       window.parts=[];
       const present=party.present;
       party.present=()=>{
         present();
         const frame=scene.getObjectByName('Shared cut'),payload=scene.getObjectByName('Shared forkful');
         if(frame){
           const source=parts.at(-1);
           const next={frame:window.frame,score:g.score.bites,parcel:!!payload};
           if(payload)next.count=payload.children[0].children.length;
           if(!source||next.parcel!==source.parcel||next.score!==source.score)parts.push(next);
         }
       };
       const timers=new Set(),set=window.setTimeout,cancel=window.clearTimeout;
       window.setTimeout=(fn,delay,...args)=>{
         if(!(delay>=500))return set(fn,delay,...args);
         const timer={at:window.soundTime+delay/1000,run:()=>fn(...args)};
         timers.add(timer);return timer;
       };
       window.clearTimeout=id=>{if(!timers.delete(id))cancel(id)};
       const started=new WeakMap();
       window.advance=async([n,draw,take])=>{
         window.frame=n;window.soundTime=n/60;
         for(const timer of timers)if(timer.at<=window.soundTime){timers.delete(timer);timer.run()}
         if(take){
           window.stroke=g.take(.5,.5);
           if(!stroke)throw Error('Missed the car at '+n);
         }
         lane.step(1/60);
         while(g.active?.pending)await new Promise(r=>set(r,2));
         if(draw){
           lane.draw();
           await lane.renderer.backend.device?.queue?.onSubmittedWorkDone();
           if(scene.getObjectByName('Shared cut')||scene.getObjectByName('Shared forkful'))throw Error('Visual snapshot leaked into game');
           for(const a of document.getAnimations()){
             if(!started.has(a)){a.pause();started.set(a,n)}
             a.currentTime=Math.max(0,(n-started.get(a))*1000/60);
           }
         }
         return [route.score.bites,g.active?.aim?1:0,document.querySelector('.streetDialogue span')?.textContent];
       };
     },{pose:observer,visitor:i});
   }
   const wanted=new Map([[0,'before'],[46,'walk'],[51,'enter'],[56,'press'],[61,'cut'],[65,'edge'],[70,'lift'],[84,'turn'],[97,'taste'],[112,'mouth'],[139,'paid'],[195,'after'],[279,'line'],[321,'again'],[340,'next'],[360,'nextmouth'],[400,'settle'],[452,'final']]);
   const cues=[],timeline=[];
   let active=false;
   for(let i=-36;i<frames;i++){
     const take=i===34||i===290;
     const shoot=recording&&i>=0||wanted.has(i);
     const a=await host.evaluate(v=>advance(v),[i,false,take]);
     const g=await guest.evaluate(v=>advance(v),[i,shoot||i>=44&&i<122||i>313&&i<371,false]);
     if(g[2]&&g[2]!==cues.at(-1))cues.push(g[2]);
     if(a[1]&&!active){log('real pickup',i);active=true}
     if(!a[1])active=false;
     if(i<0||!shoot)continue;
     const image=await guest.screenshot({type:'jpeg',quality:97,timeout:45000});
     if(wanted.has(i)){
       fs.writeFileSync(file(wanted.get(i)),image);
       timeline.push([i,a[0],g[0],g[2]]);
     }
     if(clip)await clip.frame(image);
   }
   const parts=await guest.evaluate('parts');log('visuals',parts,'cues',cues,'timeline',JSON.stringify(timeline));
   const orders=await Promise.all([host,guest].map(p=>p.evaluate('lane.route.here.events')));
   assert.deepEqual(orders[0],orders[1]);
   assert.equal(orders[0].length,2);
   for(const event of orders[0])assert.equal(event.players,2);
   assert(parts.some(e=>e.parcel&&e.score===0&&e.count>0),'first release missing');
   assert(parts.some(e=>e.parcel&&e.score===1&&e.count>0),'repeat release missing');
   assert.deepEqual(cues,[],'Early car bites should have no scripted voice-over');
   const sound=file('room','wav');
   const result=await windowMix(sound);
   assert(result.peak>.035&&result.peak<1);
   if(clip)log('Film',await clip.finish(file('room','mp4'),sound));
   assert.deepEqual(errors,[]);
   log('VERIFIED',result.peak,orders[0].map(e=>[e.cal,e.vol]));
 }finally{await browser.close();server.closeRooms();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});

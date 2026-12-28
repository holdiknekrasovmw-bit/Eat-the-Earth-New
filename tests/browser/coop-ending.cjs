// Start at a real 99% save, go through the room menu, and play the last
// bites over HTTP. Both browser profiles and the server are disposable.
// GAME can name a private build. CHECKPOINT can name any late save.
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const {createRoomServer}=require('../../server.cjs');
const {biteLog,storageKey}=require('../../src/bite-log.js');
const base=resolve(__dirname,'../../../checks/earth');
const game=resolve(process.env.GAME||resolve(__dirname,'../../The Earth Is Cake - True Scale.html'));
const start=Date.now(),log=(...v)=>console.log(((Date.now()-start)/1e3).toFixed(1),...v);
const state=(name)=>JSON.parse(readFileSync(resolve(name),'utf8'));
const checkpoint=state(process.env.CHECKPOINT||resolve(base,'rootedFlow_save4003.json'));
const home=state(process.env.GUEST_SAVE||resolve(base,'rootedFlow_save25.json'));
const initial=checkpoint.here.events.length;
const snapshots=process.env.FRAME_DIR;
const tap=(p,id)=>p.locator('#'+id).click({timeout:18000});
const until=(p,f,timeout=120000)=>p.waitForFunction(f,null,{timeout,polling:100});
const summary=p=>p.evaluate(()=>{
  const {route:r,game:g,party,world:w,menu}=lane,{cal,size,volume,ratio,events}=r.here;
  return {n:events.length,cal,size,volume,ratio,active:!!g.active,party:party?.count,
    guest:r.guest,save:r.canSave,menu:menu.open,supported:w.orbit.supported,
    status:document.querySelector('#menuStatus').innerText,miss:document.querySelector('#miss').innerText,
    stored:JSON.parse(localStorage.getItem('earth-cake.scale.v1'))?.count};
});
const progress=p=>p.evaluate(()=>{
  const {events,size,volume,ratio,cal}=lane.route.here;
  return {n:events.length,size,volume,ratio,cal,last:events.at(-1)};
});
const draw=p=>p.evaluate(async()=>{
  lane.draw();
  await lane.renderer.backend.device?.queue?.onSubmittedWorkDone();
});
const snap=async(p,id)=>{
  if(!snapshots)return;
  await p.screenshot({path:resolve(snapshots,(process.env.RUN||'end_')+id+'.jpg'),quality:95,timeout:45000});
};
function seed(origin,{here,version}){
  const items=new Map();
  biteLog({getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)}).write(version,here);
  return {cookies:[],origins:[{origin,localStorage:[...items].map(([name,value])=>({name,value}))}]};
}
async function main(){
  assert(checkpoint.here.ratio>.88&&checkpoint.here.ratio<1);
  const server=createRoomServer({game}),errors=[],pages=[];
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  const patch=process.env.PATCH_TEST_ORIGIN;
  if(patch)assert(/^http:\/\/localhost:\d+$/.test(patch),'Use the local pch dev sandbox');
  const origin=patch||'http://127.0.0.1:'+server.address().port;
  const url=origin+'/?menu&ending&lite&threaded&shadow=1024&simplelight&'+(process.env.PARAMS||'');
  let browser;
  async function ready(p){
    await until(p,()=>window.lane?.ready&&lane.menu?.open||window.failed,300000);
    assert(await p.evaluate(()=>!window.failed&&window.stepping&&lane.route.canSave));
  }
  async function open(name,save){
    const context=await browser.newContext({storageState:seed(origin,save),viewport:{width:824,height:510},
      reducedMotion:'no-preference'});
    const p=await context.newPage();
    pages.push(p);p.setDefaultTimeout(120000);
    p.on('pageerror',e=>{errors.push(e.message);log(name,'error',e.stack?.slice(0,440))});
    p.on('console',m=>{
      const text=m.text();
      if(m.type()==='error'||/GPUValidationError|device was lost|Could not load|Showing the score without/.test(text)){
        errors.push(text.slice(0,240));log(name,text.slice(0,240));
      }else if(m.type()==='debug'&&!/Restoring Earth/.test(text))log(name,text.slice(0,96));
    });
    // As in last-stretch.cjs, intercept just the first gameplay frame.
    // The game's frames URL flag disables saves. Keep both actual save
    // paths and the independent ending animation loop active instead.
    await p.addInitScript(()=>{
      const frame=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=fn=>{
        if(!window.lane?.ready)return frame(fn);
        window.requestAnimationFrame=frame;window.stepping=true;return 0;
      };
    });
    await p.goto(url+(patch?'&test='+(name==='host'?7:8):''),{waitUntil:'domcontentloaded'});
    await ready(p);
    if(patch)assert(await p.evaluate(()=>window.patch?.has?.('rooms')),'Patch rooms unavailable');
    assert.equal((await summary(p)).n,save.here.events.length);
    log(name,'ready',await p.evaluate(()=>[lane.info().gpu,lane.route.score.bites,lane.route.here.ratio]));
    return p;
  }
  const step=(seconds)=>Promise.all(pages.map(p=>p.evaluate(t=>{
    while(t>1e-6){const dt=Math.min(t,1/36);lane.step(dt);t-=dt}
  },seconds)));
  async function join(p,code){
    await tap(p,'menuCoop');await p.fill('#menuCode',code);await tap(p,'menuJoin');
    await until(p,()=>!!lane.party||(!document.querySelector('#menuCode').disabled&&document.querySelector('#menuStatus').innerText));
  }
  async function bite(p,misses){
    // Keep looking down. The game automatically finds the next support
    // if a bite takes away the sliver we are standing on.
    await p.keyboard.down('ArrowDown');await step(.58);await p.keyboard.up('ArrowDown');
    if(misses){
      const key=['w','a','d','s'][misses%4];
      await p.keyboard.down(key);await step(.51);await p.keyboard.up(key);
    }
    await step(.29);
    const aimed=await p.evaluate(()=>{
      const {game:g,route:r}=lane,h=g.pick(.5,.5);
      if(!g.allowed(h))return false;
      const tool=h.exposed?'ember':'tide';
      if(r.extras.gear.current.id!==tool)r.extras.equip(tool);
      return true;
    });
    if(!aimed){await step(1.6);return false}
    await p.keyboard.press('e');
    await step(.1);
    if(!await p.evaluate(()=>!!lane.game.active))return false;
    for(let i=0;i<150;i++){
      await step(.16);
      if(!await p.evaluate(()=>!!lane.game.active))return true;
      await p.waitForTimeout(20);
    }
    throw Error('The shared fork did not finish its stroke');
  }
  try{
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--disable-background-networking',
      '--disable-backgrounding-occluded-windows','--disable-background-timer-throttling','--enable-unsafe-swiftshader','--disable-renderer-backgrounding']});
    const host=await open('host',checkpoint);
    // A tab which opened the host's earlier save must not be able to
    // erase the finished world. Keep this real storage reader in a
    // minimal same-origin page so it uses no third 3D renderer.
    const stale=await host.context().newPage();
    await stale.route(origin+'/old-tab',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
    await stale.goto(origin+'/old-tab');
    const logModule=require('esbuild').buildSync({entryPoints:[resolve(__dirname,'../../src/bite-log.js')],
      bundle:true,write:false,globalName:'saves',platform:'browser',format:'iife'}).outputFiles[0].text;
    await stale.addScriptTag({content:logModule});
    assert.equal(await stale.evaluate(()=>{
      window.writer=saves.biteLog(localStorage);window.old=writer.read();return old.here.events.length;
    }),initial);
    const guest=await open('guest',home);
    const own=await guest.evaluate(()=>localStorage.getItem('earth-cake.scale.v1'));
    await tap(host,'menuCoop');await tap(host,'menuHost');await until(host,()=>!!lane.party);
    const code=await host.evaluate(()=>lane.party.code);
    await join(guest,code);
    assert(await guest.evaluate(()=>lane.party?.guest&&lane.route.guest&&!lane.route.canSave));
    await Promise.all(pages.map(p=>until(p,()=>lane.party?.count===2)));
    await step(.4);
    const shared=async()=>{
      const [a,b]=await Promise.all(pages.map(progress));assert.deepEqual(a,b);return a;
    };
    const before=await shared();assert.equal(before.n,initial);
    log('joined',before.n,before.ratio);
    await Promise.all(pages.map(draw));
    await snap(guest,'playing');
    // Spend the visitor's own available points through the upgrade API.
    await guest.evaluate(()=>{
      const e=lane.route.extras;
      for(const id of ['wide','press','quick','switch','layers','stride'])while(e.available&&e.take(id)){}
    });
    let result=before,misses=0;
    for(let i=0;i<60&&misses<12&&result.ratio<1;i++){
      const prior=result;
      const completed=await bite(guest,misses);
      result=await shared();
      if(result.n===prior.n){misses++;log('miss',misses,await summary(guest));continue}
      misses=0;assert(completed);assert.equal(result.n,prior.n+1);
      assert.equal(result.last.players,2);assert(result.last.vol>0&&result.volume>prior.volume);
      assert.equal(result.last.cal,Math.max(1,Math.round(result.last.vol/3)));
      assert.equal(result.cal,prior.cal+result.last.cal);
      log('guest ate',result.n,result.ratio,result.last.key,result.last.stroke?.tool);
      await Promise.all(pages.map(draw));
    }
    assert.equal(result.ratio,1);assert(result.n>initial);
    const stats=p=>p.evaluate(()=>{
      const {here,book}=lane.route;
      return [here.seconds,here.townSeconds,here.events.length,[...book]];
    });
    const won=await stats(host);assert.deepEqual(await stats(guest),won);
    await Promise.all(pages.map(async(p,i)=>{
      assert(await p.evaluate(()=>lane.route.here.volume===lane.route.place.goal*1e6&&
        !lane.world.planet.visible&&!lane.cuts.ground.root.visible));
      await until(p,()=>document.querySelector('#ending:not([hidden]) canvas'));
      assert(await p.evaluate(()=>document.querySelector('#ending').classList.contains('playing')));
      await snap(p,i?'guest-cherry':'host-cherry');
      // One person skips while the other watches through the last line.
      // Skipping the host's scene must not dismiss the visitor's ending.
      if(p===host)await p.keyboard.press('Space');
      else{
        await p.bringToFront();
        const line=await p.waitForFunction(()=>{
          const text=document.querySelector('.cakeDialogue span')?.textContent;
          return /Room for dessert\?/i.test(text)?text:!document.querySelector('#ending.playing')&&'Skipped';
        },null,{timeout:240000,polling:100});
        assert.match(await line.jsonValue(),/Room for dessert\?/i);
        await snap(p,'guest-dessert');
      }
      await until(p,()=>!document.querySelector('#ending .receipt').inert);
      assert.equal(await p.locator('.cakeDialogue').count(),0);
      assert.equal(await p.locator('#ending h1').innerText(),'You ate the Earth.');
      assert.equal(await p.locator('#ending .lastLine').textContent(),'Universe Eating Champion');
      assert.equal(await p.locator('#endRoom').innerText(),i?'Leave room':'Close room');
      await snap(p,i?'guest-won':'host-won');
      assert(await p.evaluate(()=>!lane.game.take(.5,.5)&&!lane.game.reset()));
      await p.keyboard.press('z');await p.keyboard.press('Space');
    }));
    log('both endings and result controls');
    await step(2);
    assert.deepEqual(await shared(),result);
    for(const p of pages)assert.deepEqual(await stats(p),won);
    assert(await guest.evaluate(()=>lane.route.clear()===false));
    assert.equal(await guest.evaluate(()=>localStorage.getItem('earth-cake.scale.v1')),own);
    assert.equal((await summary(host)).stored,result.n);
    assert(await stale.evaluate(()=>{
      const previous=localStorage.getItem(saves.storageKey);
      writer.write(old.version,old.here,true);
      return writer.clear()===false&&localStorage.getItem(saves.storageKey)===previous;
    }));
    log('guest and stale tab protected');
    await stale.close();
    await tap(guest,'endRoom');
    await until(guest,()=>lane.menu.open&&!lane.route.guest&&!lane.party&&lane.route.canSave);
    await until(host,()=>lane.party?.count===1);
    assert.equal((await summary(guest)).n,home.here.events.length);
    assert.equal(await guest.evaluate(()=>localStorage.getItem('earth-cake.scale.v1')),own);
    await join(guest,code);
    assert(await guest.evaluate(()=>!lane.party&&!lane.route.guest&&lane.menu.open));
    assert.deepEqual(await progress(host),result);
    log('finished room rejected a new guest');
    await tap(host,'endRoom');await until(host,()=>lane.menu.open&&!lane.party);
    await guest.context().close();
    await host.reload({waitUntil:'domcontentloaded'});await ready(host);
    assert.deepEqual(await progress(host),result);
    assert.equal(await host.locator('#menuPlay').getAttribute('aria-label'),'See results');
    assert(await host.locator('#menuHost').isDisabled());
    await host.locator('#opening').waitFor({state:'hidden'});
    await snap(host,'completed-title');
    await tap(host,'menuPlay');
    await draw(host);
    await host.locator('#mainMenu').waitFor({state:'hidden'});
    await until(host,()=>!document.querySelector('#ending').hidden&&!document.querySelector('#ending .receipt').inert);
    assert.equal(await host.locator('#ending .lastLine').textContent(),'Universe Eating Champion');
    assert.equal(await host.locator('.cakeDialogue').count(),0);
    await snap(host,'restored');
    await tap(host,'replayEnding');
    await until(host,()=>document.querySelector('#ending.playing canvas'));
    await until(host,()=>document.querySelector('.cakeDialogue'));
    await host.keyboard.press('Escape');
    await until(host,()=>!document.querySelector('#ending.playing'));
    log('completed save replay and skip');
    assert.deepEqual(await progress(host),result);
    assert.deepEqual(await stats(host),won);
    assert.deepEqual(errors,[]);
    log('VERIFIED guest final bite, both endings, saved result, protected guest and stale tab');
  }catch(e){
    for(const [i,p] of pages.entries())if(!p.isClosed()){
      log(i,await summary(p).catch(()=>null));await snap(p,'failure'+i).catch(()=>{});
    }
    throw e;
  }finally{
    await browser?.close();
    server.closeRooms();server.closeAllConnections();server.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});

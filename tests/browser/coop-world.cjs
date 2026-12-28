// Exercise the actual two-player game. The relay only serves localhost.
// Each HTTP player gets an independent, disposable browser save.
// --patch=http://localhost:5173/ plays through Patch's rooms instead. Serve
// the built game as index.html with `pch dev <owner/slug> <folder>` first.
const {chromium}=require('playwright');
const {createRoomServer}=require('../../server.cjs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const patch=process.argv.find(a=>a.startsWith('--patch='))?.slice(8);
const network=!process.argv.includes('--file'),folder=resolve(process.env.FRAME_DIR||__dirname);
const drop=process.argv.includes('--drop');
assert(!drop||network,'--drop requires the HTTP room');
const stem=process.env.RUN||'party_';
const start=Date.now(),log=(...v)=>console.log(((Date.now()-start)/1e3).toFixed(1),...v);
const snap=async(p,id)=>{await p.screenshot({path:resolve(folder,stem+id+'.jpg'),quality:95,timeout:45000});log(id)};
const read=p=>p.evaluate(()=>{
  const {game,nav,camera,scene,route,party}=lane;
  return {n:route.score.bites,size:route.here.size,cal:route.score.cal,volume:route.here.volume,
    saves:route.canSave,guest:route.guest,players:party?.count,character:route.here.character,
    present:scene.getObjectByName('Co-op players')?.children.map(a=>a.name),eye:camera.position.toArray(),
    tip:game.pick(.5,.5)?.point?.toArray(),status:document.getElementById('menuStatus')?.innerText,
    active:!!game.active,room:party?.code};
});
const aim=(p,pose)=>p.evaluate(v=>{lane.intro?.stop();if(v)lane.nav.setPose(v);else lane.nav.view(1);lane.step(1/60);lane.nav.dismiss()},pose);
const same=async pages=>{
  const states=await Promise.all(pages.map(p=>p.evaluate(()=>{
    const {events,cal,size,volume,ratio}=lane.route.here;
    return JSON.parse(JSON.stringify({events,cal,size,volume,ratio}));
  })));
  for(const s of states.slice(1))assert.deepEqual(s,states[0]);
  return states[0];
};
const press=p=>p.keyboard.press('e');
async function main(){
 const server=network&&!patch?createRoomServer():null;
 if(server)await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url=patch||(network?'http://127.0.0.1:'+server.address().port+'/':
   pathToFileURL(resolve(__dirname,'../../The Earth Is Cake - True Scale.html')).href);
 log('Serving',url);
 const browser=await chromium.launch({headless:true,channel:'chrome',args:['--disable-background-networking',
  '--mute-audio','--disable-backgrounding-occluded-windows','--disable-background-timer-throttling',
  '--enable-unsafe-swiftshader','--disable-renderer-backgrounding']});
 const errors=[],pages=[];
 let interrupting=false;
 const opts={viewport:{width:Number(process.env.W||848),height:Number(process.env.H||530)}};
 const shared=await browser.newContext(opts);
 async function visit(code=''){
   const p=network?await browser.newPage(opts):await shared.newPage(),i=pages.length;
   pages.push(p);
   log('Opening browser',i);
   p.on('pageerror',e=>{errors.push(String(e));log(i,'ERROR',e.stack?.slice(0,530))});
   p.on('crash',()=>log(i,'tab crashed'));
   p.on('console',c=>{
     if(interrupting&&/Failed to load resource: net::ERR_(?:INCOMPLETE_CHUNKED_ENCODING|CONNECTION_(?:CLOSED|RESET)|EMPTY_RESPONSE)/.test(c.text()))return;
     if(['debug','info','warning'].includes(c.type()))log(i,c.type(),c.text().slice(0,145));
     if(c.type()==='error'||/GPUValidationError|device was lost|Could not load|Save failed/i.test(c.text())){errors.push(c.text());log(i,c.type(),c.text().slice(0,220))}
   });
   p.setDefaultTimeout(55000);
   await p.goto(url+'?menu&lite&threaded&shadow=1496&'+(process.env.PARAMS||'')+(patch?'&test='+pages.length:'')+(code?'&room='+code:''),{waitUntil:'domcontentloaded',timeout:120000});
   await p.waitForFunction('window.lane?.ready&&lane.menu.open||window.failed',null,{timeout:240000});
   assert(await p.evaluate('!window.failed'));
   log('ready',i,await p.evaluate('lane.info().gpu'));
   return p;
 }
 async function waitFor(p,condition,limit=35000){
   await p.waitForFunction(condition,null,{timeout:limit});
 }
 const click=(p,id)=>p.locator('#'+id).click();
 async function join(p,code,manual=false){
   if(manual){await click(p,'menuCoop');await p.fill('#menuCode',code)}
   await click(p,'menuJoin');
   await waitFor(p,'lane.party||(!document.getElementById("menuCode").disabled&&document.getElementById("menuStatus").innerText)');
   assert(await p.evaluate('!!lane.party'),(await read(p)).status);
   await waitFor(p,'lane.party.count>=2');
   log('joined',await read(p));
 }
 async function waitPaid(n){
   await Promise.all(pages.map(p=>waitFor(p,'lane.route.score.bites==='+n+'&&!lane.game.active',45000)));
   const state=await same(pages);
   log(n,'bites',state.size,state.cal,state.events.map(e=>[e.key,e.players,e.vol]));
   return state;
 }
 try{
   const host=await visit();
   await click(host,'menuCoop');await click(host,'menuHost');
   await waitFor(host,'!!lane.party');
   const code=await host.evaluate('lane.party.code');
   log('hosted');
   await host.evaluate('lane.intro.stop()');
   const guest=await visit(code);
   await join(guest,code);
   await waitFor(host,'lane.party.count===2');
   await waitFor(guest,'lane.scene.getObjectByName("Co-op players")?.children.length===1');
   await guest.waitForTimeout(560);
   await snap(guest,'guest');await snap(host,'host');
   assert((await read(host)).saves);assert(!(await read(guest)).saves);
   await press(host);
   const one=await waitPaid(1);
   assert.equal(one.events[0].players,2);
   await aim(guest);
   await snap(guest,'cut');
   await press(guest);
   const pair=await waitPaid(2);
   const cedar=[19.41,1.42,19.60,19.37,1.31,19.93,57];
   if(drop){
     // Remove both HTTP feeds while the next scoop is uncommitted.
     // Only the completed swallows should survive the return to title.
     await aim(host,cedar);await press(host);
     await waitFor(host,'!!lane.game.active');
     interrupting=true;server.closeAllConnections();
     log('Interrupted an active scoop');
   }else{
     // Two distinct pieces in flight, followed by one contested patch.
     await aim(guest,cedar);await aim(host);
     await Promise.all([press(host),press(guest)]);
     await waitPaid(4);
     const post=[4.074,1.47,-5.657,4.457,1.283,-6.047,60];
     await Promise.all(pages.map(p=>aim(p,post)));
     await Promise.all(pages.map(press));
     await waitPaid(5);
     await click(guest,'menu');await click(guest,'menuTitle');
     await waitFor(guest,'lane.menu.open&&!lane.route.guest&&!lane.party');
     await waitFor(host,'lane.party.count===1');
     assert.equal((await read(guest)).n,0);
     if(network)assert.equal(await guest.evaluate('localStorage.getItem("earth-cake.scale.v1")'),null);
     log('left safely');
     await join(guest,code,true);
     await waitPaid(5);
     await click(host,'menu');await click(host,'menuTitle');await click(host,'menuTitle');
   }
   await waitFor(guest,'lane.menu.open&&!lane.route.guest&&!lane.party');
   await waitFor(host,'lane.menu.open&&!lane.party');
   interrupting=false;
   if(drop){
     assert.equal((await read(guest)).n,0);
     assert.equal(await guest.evaluate('localStorage.getItem("earth-cake.scale.v1")'),null);
     assert.deepEqual(await same([host]),pair);
     for(const p of pages)assert.match((await read(p)).status,/connection/i);
   }
   log('room closed');
   await host.reload({waitUntil:'domcontentloaded',timeout:120000});
   await waitFor(host,'window.lane?.ready&&lane.menu.open',200000);
   const total=drop?2:5;
   assert.equal((await read(host)).n,total);
   if(drop)assert.deepEqual(await same([host]),pair);
   await click(host,'menuPlay');await host.waitForTimeout(470);
   await snap(host,'resumed');
   await aim(host,cedar);await press(host);
   await waitFor(host,'lane.route.score.bites==='+(total+1));
   assert(await host.evaluate('!lane.route.here.events.at(-1).players'));
   assert.deepEqual(errors,[]);
   log('VERIFIED',patch?'Patch':drop?'HTTP interruption':network?'HTTP':'FILE','shared play, score, growth, restore and solo resumption');
 }catch(e){
   for(const [i,p] of pages.entries()){
     log(i,await read(p).catch(()=>null));
     await snap(p,'failed'+i).catch(()=>{});
   }
   throw e;
 }finally{
   await browser.close();
   if(server){server.closeRooms();server.close()}
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});

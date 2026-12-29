// Reload before the host has accepted a single write, then take the
// original game through a graphics failure in a disposable unsaved run.
module.exports=async({p,url,ev,until,log,assert,snap,wait,bad})=>{
 const key='earth-cake.scale.v1';
 await p.addInitScript(()=>{
   if(window===parent)return;
   Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Blocked','SecurityError')}});
   window.patch={has:k=>k==='local_saves',localSaves:{
     async get(k){
       if(parent.offline)throw Object.assign(Error('offline'),{code:'storage_unavailable'});
       return structuredClone(parent.vault?.get(k)??null);
     },
     async set(k,v){
       if(!parent.accept)return new Promise(()=>{});
       parent.vault.set(k,structuredClone(v));
     },
     async delete(k){parent.vault.delete(k)}
   }};
 });
 const waitFor=expr=>until('(()=>{try{const c=frames[0];return '+expr+'}catch{return false}})()',45000);
 const button=id=>p.frameLocator('iframe').locator(id);
 async function reload(){
   await ev('document.querySelector("iframe").src="/?refresh="+Math.random()');
   await wait(260);
 }
 async function play(expected){
   const b=button('#menuPlay');
   await b.waitFor();
   log('title',await b.innerText());
   assert.match(await b.innerText(),expected?/Continue/:/Play/);
   await b.tap();
   await waitFor('c.lane?.ready&&!c.lane.menu.open');
   if(!expected){await wait(760);await p.touchscreen.tap(185,250)}
   await waitFor('c.lane.nav.enabled');await wait(620);
   assert.equal(await ev('frames[0].lane.route.score.bites'),expected);
 }
 const scoop=async n=>{
   await p.touchscreen.tap(172,295);
   await waitFor('c.lane.route.score.bites==='+n+'&&!c.lane.game.active');
 };
 await p.goto(new URL('/wrap',url).href,{waitUntil:'commit'});
 await ev('window.vault=new Map()');
 await play(0);await scoop(1);
 const earned=await ev('frames[0].lane.route.here.cal');
 assert.equal(await ev(k=>vault.has(k),key),false);
 await ev('window.accept=true');await reload();
 await button('#menuNew').tap();await button('#newCancel').tap();
 await play(1);assert.equal(await ev('frames[0].lane.route.here.cal'),earned);
 await scoop(2);
 await waitFor('JSON.parse(vault.get("earth-cake.scale.v1")?.text)?.count===2');
 const saved=await ev(k=>JSON.parse(vault.get(k).text).here.cal,key);
 log('recovered in-flight save, cancelled reset, credited next scoop',earned,saved);
 await snap('recovered');
 await ev('window.offline=true; sessionStorage.clear()');
 await reload();
 await button('#saveRetry button:last-child').tap();await play(0);
 assert.equal(await ev('frames[0].lane.route.canSave'),false);
 await scoop(1);
 await ev('window.offline=false;frames[0].lane.renderer.onDeviceLost({api:"WebGPU",reason:"unknown",message:"Test loss"})');
 const retry=p.frameLocator('iframe').getByText('Reload game with lighter graphics',{exact:true}).last();
 await retry.tap();
 await play(2);
 // Only the device-loss message we triggered above is expected.
 const simulated=bad.findIndex(line=>line.includes('WebGPU Device Lost')&&line.includes('Message: Test loss'));
 if(simulated>=0)bad.splice(simulated,1);
 assert.equal(await ev('frames[0].lane.route.here.cal'),saved);
 assert.equal(await ev(k=>JSON.parse(vault.get(k).text).count,key),2);
 log('recovered original after temporary game',saved);await snap('original');
};

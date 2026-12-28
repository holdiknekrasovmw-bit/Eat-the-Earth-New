const {readFileSync}=require('node:fs'),{join}=require('node:path'),{gunzipSync}=require('node:zlib');
module.exports=async({p,ev,url,log,ready,snap,until,tap,wait,assert,save,cdp,touch,props})=>{
 assert(cdp,'This test needs Chrome touch dispatch');
 const {biteLog}=await import('../../../src/bite-log.js');
 const {version,here}=JSON.parse(gunzipSync(readFileSync(join(__dirname,'simulated-4052.json.gz'))));
 const store=new Map();
 biteLog({getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}).write(version,here);
 await p.addInitScript(items=>{
   for(const [key,value] of items)localStorage.setItem(key,value);
   const log=window.endLog=[];
   for(const type of ['pointerdown','pointerup','pointercancel','touchend','click'])document.addEventListener(type,e=>{
     const row={at:Math.round(performance.now()),type,target:e.target.id||e.target.tagName,kind:e.pointerType,id:e.pointerId,detail:e.detail};
     log.push(row);requestAnimationFrame(()=>row.prevented=e.defaultPrevented);
   },true);
 },[...store]);
 await p.goto(url,{waitUntil:'commit'}); await p.locator('#menuPlay').waitFor();await tap('#menuPlay');await ready();
 await until('lane.nav.enabled');await wait(500);
 const state=()=>ev(()=>[lane.route.score.bites,lane.route.here.ratio,!!lane.game.active,!!document.querySelector("canvas.near"),document.querySelector("#ending").className]);
 const before=await state();log('Restored',before); assert.equal(before[0],here.events.length);
 const {width:w,height:h}=props.viewport,x=Math.round(.62*w),y=Math.round(.49*h);
 await snap('before');
 try{
   await touch('Start',[[x,y,1]]);
   await until('document.querySelector("#ending.playing")',20000);
   await touch('End');
   await wait(420);
   await snap('lift');
   const lifted=await state();log('Lifted',lifted);
   assert.equal(lifted[1],1);assert.match(lifted[4],/playing/,'Lifting the game finger skipped the ending');
   const events=await ev('window.endLog');
   assert(events.some(e=>e.type==='pointerdown'&&e.target==='CANVAS'&&e.kind==='touch'));
   assert(events.some(e=>e.type==='touchend'&&e.target==='CANVAS'&&e.prevented));
   assert(!events.some(e=>e.type==='click'&&e.target==='ending'));
   await until('document.querySelector("#ending .cherryShot canvas")',20000);
   await p.touchscreen.tap(x,y); await until('!document.querySelector("#ending.playing")',3000);
   await snap('score');
   await tap('#replayEnding');await until('document.querySelector("#ending.playing")',6000);
   await p.keyboard.press('Escape');await until('!document.querySelector("#ending.playing")',3000);
   // Synthetic activations from assistive technology have no preceding touch.
   await ev('document.querySelector("#replayEnding").click()');
   await until('document.querySelector("#ending.playing")',3000);
   await ev('document.querySelector("#ending").click()');
   await until('!document.querySelector("#ending.playing")',3000);
   assert.equal((await state())[0],lifted[0]);
 }finally{
   const events=await ev('window.endLog');log('Events',JSON.stringify(events));await save('events',events);
 }
};

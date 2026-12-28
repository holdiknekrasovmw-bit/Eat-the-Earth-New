module.exports=async ({p,ev,url,diag,log,ready,snap,until,tap,wait,assert,save,bad})=>{
 const delayed=!!process.env.DELAYED;
 await p.addInitScript(({delayed})=>{
   if(window===parent)return;
   if(!delayed)Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Storage disabled','SecurityError')}});
   const backing=parent.sessionStorage;
   window.patch={has:k=>k==='local_saves',localSaves:{
    async get(k){
      if(delayed && backing.late==='1' && k==='earth-cake.scale.v1'){
         await new Promise(y=>setTimeout(y,4300));parent.delivered=true;
         return {at:Date.now()+20000,text:null};
      }
      return JSON.parse(backing.getItem('game:'+k));
    },
    async set(k,v){backing.setItem('game:'+k,JSON.stringify(v))},
    async delete(k){backing.removeItem('game:'+k)}
   }};
 },{delayed});
 const w=new URL('/wrap',url).href;
 const waitFrame=(str)=>until('(()=>{try{const c=frames[0];return '+str+'}catch{return false}})()');
 const count=()=>ev('frames[0].lane.route.score.bites');
 const start=async(expected)=>{
  const b=p.frameLocator('iframe').locator('#menuPlay');
  await b.waitFor({timeout:20000});const label=await b.innerText();log('title',label);assert(label.toLowerCase().includes(expected));
  await b.tap();await waitFrame('c.lane?.ready');await wait(850);
  if(expected==='play')await p.touchscreen.tap(190,260);
  await waitFrame('c.lane?.nav.enabled');await wait(500);
 };
 await p.goto(w,{waitUntil:'commit'});await start('play');
 await p.touchscreen.tap(160,292);await waitFrame('c.lane.route.score.bites===1&&!c.lane.game.active');await wait(1500);await snap('saved');
 await until('JSON.parse(sessionStorage.getItem("game:earth-cake.scale.v1"))?.text?.includes("events")');
 log('host save bytes',await ev('sessionStorage["game:earth-cake.scale.v1"].length'));
 if(delayed)await ev('sessionStorage.late="1"');
 await p.reload({waitUntil:'commit'});await start('continue');assert.equal(await count(),1);
 await p.touchscreen.tap(190,302);await waitFrame('c.lane.route.score.bites===2&&!c.lane.game.active');await wait(900);
 if(delayed){
   await until('window.delivered');assert(await ev('localStorage["earth-cake.scale.v1"]?.includes("events")'));
   await ev('sessionStorage.late="0"');
 }
 await p.reload({waitUntil:'commit'});await start('continue');assert.equal(await count(),2);await snap('continued');
 log('restored',await count());await wait(1200);
};

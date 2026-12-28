module.exports=async({p,ev,url,diag,log,ready,snap,until,tap,wait,assert,save})=>{
 await p.goto(url,{waitUntil:'commit'});await p.locator('#menuPlay').waitFor();await diag('menu');
 await tap('#menuPlay');await wait(1000);await snap('loading');await ready();await diag('ready');await wait(700);await snap('film');
 await wait(1000);await diag('film');
 await p.touchscreen.tap(190,260);await until('lane.nav.enabled');await wait(1800);await diag('play');await snap('play');log('hit',await ev('lane.game.pick(.5,.5)?.bit?.tag.kind'));
 // The fourth tap can point beyond reach down a deep, narrow tunnel.
 // As a player would, drag toward fresh icing when the ring disappears.
 const aim=async()=>{
   for(const dx of [-32,-24,94]){
     if(await ev('!!document.querySelector("canvas.near")'))return;
     log('centred cut is out of reach, panning',dx);
     await ev(dx=>{
       const c=lane.renderer.domElement,x=innerWidth*.67,y=innerHeight*.45;
       for(const [type,offset] of [['pointerdown',0],['pointermove',dx],['pointerup',dx]])
         c.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:77,clientX:x+offset,clientY:y,button:0}));
     },dx);
     await wait(350);
   }
   await until('!!document.querySelector("canvas.near")',1000);
 };
 for(let i=1;i<=3;i++){
  await aim();
  await p.touchscreen.tap(210,330);
  await until('lane.route.score.bites==='+i+'&&!lane.game.active',15000);await wait(600);
 }
 await diag('three');await snap('eaten');
 await p.reload({waitUntil:'commit'});await p.locator('#menuPlay').waitFor();await diag('continue-menu');
 log('button',await p.locator('#menuPlay').innerText());
 await tap('#menuPlay');await ready();await until('lane.nav.enabled');await diag('restored');await wait(1000);await snap('return');
 assert.equal(await ev('lane.route.score.bites'),3);
 await aim();await p.touchscreen.tap(210,330);await until('lane.route.score.bites===4&&!lane.game.active',15000);await diag('four');
};

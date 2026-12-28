module.exports=async({p,ev,url,diag,log,ready,snap,until,tap,wait,assert,save,cdp,touch,props})=>{
 await p.goto(url,{waitUntil:'commit'});await p.locator('#menuPlay').waitFor();await tap('#menuPlay');await ready();await wait(800);
 const {width:w,height:h}=props.viewport;
 const R=[Math.round(w*.65),Math.round(h*.56),2],L=[Math.round(w*.25),Math.round(h*.56),1];
 await p.touchscreen.tap(...R.slice(0,2));await until('lane.nav.enabled');await wait(450);
 const opening=await ev('[lane.route.score.bites,!!lane.game.active]');log('after skip',opening);
 if(opening[1])await until('!lane.game.active');
 const stride=[L[0],L[1]-30,1];
 await touch('Start',[L]);await wait(50);await touch('Move',[stride]);await wait(300);
 log('walk',await ev('document.getElementById("stick").style.display'));
 await touch('Start',[stride,R]);await wait(70);await touch('End');await wait(1750);
 const count=await ev('lane.route.score.bites');log('after action',count,await ev('lane.game.pick(.5,.5)?.bit?.tag.kind'));await snap('scoop');
 assert.equal(count,opening[1]?2:1);assert.deepEqual(opening,[0,false]);
 const aligned=await ev(()=>{
   const box=id=>document.getElementById(id).getBoundingClientRect().toJSON();return ['stance','jump','shout','flavorReveal','menu'].map(box);
 });log('positions',aligned.map(b=>[b.x,b.y,b.width,b.height].map(Math.round)));
 function clear(a,b){return a.right<=b.left||a.left>=b.right||a.bottom<=b.top||a.top>=b.bottom}
 assert(aligned.slice(0,3).every(a=>clear(a,aligned[3])),'slice blocked');
 await until('!lane.game.active');await tap('#jump');assert(await ev('lane.world.orbit.jumping'));
 await wait(750);
 await tap('#stance');assert(await ev('lane.nav.kneeling'));
 await tap('#stance');assert(!await ev('lane.nav.kneeling'));
 const view=()=>ev('lane.camera.quaternion.toArray()');
 const was=await view();
 await touch('Start',[R]);await touch('Move',[[R[0]+37,R[1],2]]);await wait(300);await touch('Cancel');await wait(250);
 assert.notDeepEqual(await view(),was,'pan');assert.equal(await ev('lane.route.score.bites'),1);
 await tap('#menu');await snap('settings');await tap('#controls');await snap('controls');await tap('#backSettings');
 await p.setViewportSize({width:h,height:w});await wait(250);await tap('#resume');await wait(350);await snap('horizontal');assert.equal(await ev('lane.route.score.bites'),1);
 await p.setViewportSize(props.viewport);await wait(350);
 await tap('#undo');await until('lane.route.score.bites===0',4000);await wait(800);await p.touchscreen.tap(L[0],L[1]);await until('lane.route.score.bites===1',4000);await diag('end');
};

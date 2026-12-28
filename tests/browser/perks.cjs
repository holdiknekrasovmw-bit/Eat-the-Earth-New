// Verify the real HUD, keyboard and spend/refund buttons in the unsaved sandbox.
module.exports=async({page,ev,assert,load,snap,log,width,height})=>{
 await load(true);
 await page.keyboard.press('m');
 await ev(()=>{
   const {nav:n,world:w,lab}=lane;
   window.simulate=async seconds=>{
     for(let i=0;i<seconds-.001;i+=.04){
       lane.step(.04);
       if(lane.game.active?.pending)while(lane.game.active?.pending)await new Promise(r=>setTimeout(r,5));
     }
     return {n:lane.route.score.bites,s:lane.route.here.seconds,active:!!lane.game.active};
   };
   window.indicators=()=>({
     label:document.querySelector('#district').textContent,next:document.querySelector('#progress').textContent,
     scale:document.querySelector('#scale').textContent,bar:parseFloat(document.querySelector('#crumbs').style.width)
   });
   window.stageAt=size=>{
     lab.frame(Math.log(size)/Math.log(lab.cap));n.dismiss();lane.step(.02);
     return indicators();
   };
 });
 assert.equal((await ev('stageAt(1)')).next,'1.4×');
 const before=await ev('stageAt(47.99)'),after=await ev('stageAt(48.01)');
 assert(before.bar>99&&after.bar<1);
 assert.equal(before.next,'48×');assert.equal(after.next,'55×');
 await ev('stageAt(160);lane.lab.stop();simulate(.75)');
 await snap('hud');
 await page.keyboard.press('u');
 for(let i=0;i<8;i++)await page.locator('#wide-add').click();
 assert.equal(await page.locator('#wide-track .on').count(),8);
 assert(await page.locator('#wide-add').isDisabled());
 await page.locator('#wide-sub').click();await page.locator('#quick-add').click();
 assert.equal(await page.locator('#wide-track .on').count(),7);
 await snap('upgrades');
 await page.locator('#tab-forks').click();await snap('cabinet');
 await page.locator('#tab-upgrades').click();
 const old=await ev('lane.route.here.seconds');
 await ev('simulate(8)');
 assert.equal(await ev('lane.route.here.seconds'),old);
 await page.locator('#resumeBites').click();
 await ev('lane.world.orbit.look(0,Math.PI);simulate(.9)');
 await page.keyboard.down('w');
 await page.keyboard.down('e');
 const run=await ev('simulate(10.4)');log('HELD',run);
 await page.keyboard.up('e');await page.keyboard.up('w');
 const finished=await ev('simulate(4)'),stable=await ev('simulate(5)');log('RELEASED',finished,stable);
 assert(run.n>=3);assert.equal(finished.n,stable.n);assert(!stable.active);
 await page.keyboard.press('g');
 await snap('world');
 await page.locator('.splits summary').click();
 assert((await page.locator('.splits').innerText()).includes('Time in town'));
 await snap('clock');
 const text=await page.locator('.earthStats').innerText();log('STATS',text);
 assert(text.includes('Active time'));assert(stable.s>=10);
 await page.setViewportSize({width:384,height:792});await snap('smallWorld');await page.locator('.splits summary').click();
 await page.locator('#goBack').click();await snap('smallHud');
 await page.keyboard.press('u');await snap('smallSkills');
 await page.locator('#tab-forks').click();await snap('smallForks');
 await page.locator('#close').click();
 await page.setViewportSize({width,height});
 await ev('lane.world.orbit.look(0,-Math.PI);simulate(.9)');
 await page.keyboard.down('e');await ev('simulate(1)');
 await ev('lane.world.orbit.look(0,Math.PI);simulate(3)');
 assert.equal((await ev('simulate(3)')).n,finished.n,'a miss must stop the hold');
 await page.keyboard.up('e');
 await page.keyboard.down('e');
 await ev('simulate(.4)');
 await page.keyboard.press('g');await ev('simulate(3)');
 await page.locator('#goBack').click();await ev('simulate(3)');
 await page.keyboard.up('e');
 assert.equal((await ev('simulate(2)')).n,finished.n,'opening the world must release the fork');
};

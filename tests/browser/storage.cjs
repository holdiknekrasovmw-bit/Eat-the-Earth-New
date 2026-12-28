// Exercise real, automatic localStorage writes in a disposable browser.
module.exports=async({page,ev,assert,load,snap,log})=>{
  const key='earth-cake.scale.v1';
  await page.addInitScript(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(window.rejectGameSave&&k.startsWith('earth-cake.scale.v1'))throw new DOMException('Full','QuotaExceededError');
      return write.call(this,k,v);
    };
  });
  await load(false,true);
  assert(await ev('lane.route.canSave'));
  await page.keyboard.press('m');
  await page.keyboard.press('e');
  await page.waitForFunction('lane.route.score.bites===1&&!lane.game.active');
  await page.waitForFunction('document.querySelector("#gift.new")');
  assert.equal(await ev('lane.route.extras.available'),1);
  const initial=await ev(k=>localStorage.getItem(k),key);
  assert.equal(JSON.parse(initial).count,1);
  await page.keyboard.press('e');
  await page.waitForFunction('lane.game.active');
  assert(await page.locator('#gift').isVisible(),'a queued bite should leave the notice readable');
  await ev('window.rejectGameSave=true');
  await page.waitForFunction('!lane.route.canSave');
  await page.waitForFunction('document.querySelector("#notice.show")');
  assert(!await page.locator('#gift').isVisible());
  assert(await page.locator('#notice').evaluate(el=>{
    const b=el.getBoundingClientRect();
    return document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)?.closest('#notice')===el;
  }));
  await snap('warning',false);
  assert.equal(await ev(k=>localStorage.getItem(k),key),initial);
  await page.keyboard.press('g');
  assert((await page.locator('.saveLine').textContent()).includes('tab'));
  await snap('paused',false);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction('window.lane?.ready');
  const summary=await ev('({saved:lane.route.canSave,bites:lane.route.score.bites,points:lane.route.extras.available})');
  log('RECOVERED',summary);
  assert.deepEqual(summary,{saved:true,bites:1,points:1});
};

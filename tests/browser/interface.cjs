// Real inputs against the standalone build. No production saves or services.
module.exports=async({page,ev,wait,load,snap,log,assert,width,height,data} )=>{
  const press=k=>page.keyboard.press(k);
  const click=id=>page.locator('#'+id).click({timeout:5500});
  async function still(name,ms=245){
    await page.mouse.move(1,1);
    await snap(name,true,ms);
  }
  await load(false);
  const score=page.locator('#score');
  assert.equal(await score.getAttribute('title'),'Calories eaten');
  await still('entry');
  const step=seconds=>ev(async seconds=>{
    for(let i=0;i<Math.round(60*seconds);i++){
      while(lane.game.active?.pending)await new Promise(r=>setTimeout(r,3));
      lane.step(1/60);
    }
  },seconds);
  await press('h');await still('guide');
  await press('h');await still('ready');
  await page.keyboard.down('e');await step(1.04);
  await page.keyboard.down('ArrowLeft');await page.keyboard.down('ArrowUp');
  await step(.29);await page.keyboard.up('ArrowLeft');await page.keyboard.up('ArrowUp');
  await still('lift');await page.keyboard.up('e');await step(1.2);
  assert.equal(await ev('lane.route.score.bites'),1);
  assert.equal(await score.getAttribute('title'),'Last scoop · Red velvet');
  await still('earned',365);
  await press('u');
  if(data==='hud')return;
  await still('body');
  await click('wide-add');
  assert.equal(await ev('lane.route.extras.levels.wide'),1);
  await click('wide-sub');await click('press-pin');await still('spent');
  await click('tab-forks');await still('tools');
  await press('ArrowRight');assert.equal(await page.locator('#inspection h3').textContent(),'Butter knife');
  await press('ArrowRight');assert.equal(await page.locator('#inspection h3').textContent(),'Tablespoon');
  await press('Enter');assert.equal(await ev('lane.route.extras.gear.current.id'),'dessert');
  await page.locator('[data-tool="tide"]').hover();await snap('locked',false,230);
  await click('use-mint');await still('knife');
  await click('tab-book');await still('flavors');
  await click('tab-places');await still('world');
  await page.locator('.splits summary').click();await still('times');
  await click('tab-preferences');await still('menu');
  await click('toggleSound');assert.equal(await page.locator('#toggleSound').getAttribute('aria-pressed'),'false');
  await click('reset');await still('reset');await click('cancel');await click('resume');
  await still('return');
  await press('z');await step(.6);assert.equal(await ev('lane.route.score.bites'),0);
  assert.equal(await score.getAttribute('title'),'Calories eaten');
  await press('q');await step(.5);await still('change');
  await press('g');await click('goBack');await step(.5);
  assert(!await ev('lane.game.ui.open'));
  if(data==='desktop')return;
  await page.setViewportSize({width:390,height:844});await step(.2);
  await still('phone');
  for(const key of ['u','f','b','g']){
    await press(key);await still('phone'+key);await press('Escape');
  }
  await page.setViewportSize({width,height});
  log('Verified the HUD, menu routes, first purchase, refund, equip and undo.');
}

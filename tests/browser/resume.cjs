// Continue a real late run, check the timer and undo stack, then reset
// only this isolated browser profile and make sure a new game can save.
const {join}=require('node:path');
module.exports=async({page,ev,assert,load,wait,snap,log,read,dir,data})=>{
  const {here,version}=JSON.parse(read(join(dir,data+'.json'),'utf8'));
  await page.addInitScript(seed=>{
    if(location.protocol==='file:'&&!localStorage.getItem('earth-cake.scale.v1'))localStorage.setItem('earth-cake.scale.v1',seed);
  },JSON.stringify({here,version}));
  await load(false,true);
  await page.keyboard.press('m');
  await page.keyboard.press('g');await wait(540);
  await snap('world',false);
  const n=here.events.length;
  const info=await ev('({s:lane.route.here.seconds,n:lane.route.score.bites,can:lane.route.canSave,open:lane.game.ui.open,c:document.querySelector(".earthStats").textContent})');
  assert(info.can&&info.open&&info.s>=here.seconds&&info.s-here.seconds<3&&info.n===n);
  log('RESUME',info);
  await page.locator('#goBack').click();
  await page.keyboard.press('u');await wait(330);
  await snap('upgrades',false);
  await page.locator('#resumeBites').click();
  // A returning player may be looking at sky or an already empty spot.
  if(!await ev('lane.game.allowed(lane.game.pick(.5,.5))')){
    await page.keyboard.down('ArrowDown');
    try{await page.waitForFunction('lane.game.allowed(lane.game.pick(.5,.5))',null,{timeout:4000})}
    finally{await page.keyboard.up('ArrowDown')}
  }
  assert(await ev('lane.game.allowed(lane.game.pick(.5,.5))'));
  await page.keyboard.down('e');
  await page.waitForFunction('lane.route.score.bites>'+n,null,{timeout:30000});
  await page.keyboard.up('e');
  await page.waitForFunction('!lane.game.active');
  await page.keyboard.press('z');
  assert.equal(await ev('lane.route.score.bites'),n);
  assert.equal(await ev('lane.route.score.cal'),here.cal);
  const check=await ev('JSON.parse(localStorage.getItem("earth-cake.scale.v1"))');
  assert.equal(check.count,n);assert(check.pages.length>0);
  await page.locator('#menu').click();await page.locator('#reset').click();
  await page.locator('#fresh').click();
  await page.waitForFunction('!lane.route.score.bites&&lane.nav.height===1');
  assert(await ev('lane.route.canSave&&lane.route.extras.earned===0&&lane.cuts.ground.cells.size===0&&Object.keys(localStorage).every(s=>!s.includes(".cuts."))'));
  await page.keyboard.press('e');
  await page.waitForFunction('lane.route.score.bites===1&&!lane.game.active');
  const saved=await ev('JSON.parse(localStorage.getItem("earth-cake.scale.v1"))');
  assert.equal(saved.count,1);assert.equal(saved.pages.length,0);
  assert(saved.here.seconds<10&&saved.here.seconds>0);
  log('FRESH',saved.version,saved.count,saved.here.seconds);
};

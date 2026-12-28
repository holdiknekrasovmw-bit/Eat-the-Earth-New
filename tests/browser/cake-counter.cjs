// Two normal swallows with different flavors, then two undos. The carried
// bite must not replace the last slice on the plate until it has been eaten.
const {samples}=require('../../src/samples.js');
const {flavors}=require('../../src/recipes.js');
module.exports=async({page,load,ev,assert,snap,log})=>{
  const press=key=>page.keyboard.press(key);
  const run=frames=>ev(async frames=>{
    for(let i=0;i<frames;i++){
      while(lane.game.active?.pending)await new Promise(ok=>setTimeout(ok,4));
      lane.step(1/60);
    }
  },frames);
  async function check(n,key){
    const recipe=await ev(()=>lane.route.here.events.at(-1)?.key);
    assert.equal(recipe,key);
    assert.equal(await ev(()=>lane.route.score.bites),n);
    const img=page.locator('#lastCake');
    assert((await img.getAttribute('src'))===samples[key||'velvet'],'The slice on the plate matches the last swallow');
    assert(await img.evaluate(async i=>{await i.decode();return i.naturalWidth>0&&i.offsetWidth>0}));
    log('SLICE',n,recipe,await page.locator('#score').getAttribute('title'));
  }
  await load(false);
  await press('m');await check(0);
  const pop=page.locator('#flavorReveal');
  await press('e');await run(41);
  assert(await pop.isHidden(),'No discovery before the swallow');
  await run(109);
  assert(await pop.isVisible());
  assert.equal(await pop.locator('#flavorName').textContent(),flavors.velvet[0]);
  assert((await pop.locator('img').getAttribute('src'))===samples.velvet,'Discovery and plate use the same art');
  await check(1,'velvet');
  const hit=await ev(()=>{
    const {game,camera,nav,route}=lane;
    nav.setPose([-.3,.51,15,-.3,0,14.78,60]);camera.updateMatrixWorld(true);
    const surface=game.pick(.5,.5);
    return {recipe:surface&&route.extras.filling(surface),ready:game.allowed(surface)};
  });
  log('STREET',JSON.stringify(hit));
  assert(hit.ready&&hit.recipe==='cocoa');
  await press('e');await run(41);
  assert(await ev(()=>!!lane.game.active&&!lane.game.active.paid));
  await check(1,'velvet');await run(116);
  await check(2,'cocoa');
  await snap('chocolate',true,455);
  await press('z');await run(30);await check(1,'velvet');
  assert(await pop.isHidden(),'Undo clears the active and queued discoveries');
  await press('z');await run(30);await check(0);
};

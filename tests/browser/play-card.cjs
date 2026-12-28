// Follow the short play card using just keys and the visible on-screen controls.
const {shortcuts}=require('./tool-slots.cjs');
module.exports=async({page,ev,load,wait,log,assert,snap})=>{
  const click=id=>page.locator('#'+id).click({timeout:8000});
  const press=k=>page.keyboard.press(k);
  const until=s=>page.waitForFunction(s,null,{timeout:14000});
  await load(true,true);
  await click('allTools');
  await click('use-dessert');
  await click('resumeBites');
  await until('!lane.game.ui.open&&lane.route.extras.testing');
  await wait(600);
  const startAngle=await ev('lane.world.orbit.pitch');
  const results=[];
  for(const [id,vol,cal] of [['dessert',92,31],['ember',529,176]]){
    if(results.length){
      await press('z');
      await until('lane.route.score.bites===0');
      await press(shortcuts.ember);
      await until('lane.game.hand.fork.item.id==="ember"');
      await wait(430);
    }
    const before=await ev('({focus:document.activeElement?.tagName,selection:lane.route.extras.gear.current.id,angle:lane.world.orbit.pitch,locked:!!document.pointerLockElement})');
    log('START',before);
    assert.equal(startAngle,before.angle);assert.equal(before.selection,id);
    await press('e');
    await until('lane.route.score.bites===1&&!lane.game.active');
    const paid=await ev('({seed:lane.route.here.events[0].seed,n:lane.route.score.bites,vol:lane.route.here.events[0].vol,cal:lane.route.score.cal,canSave:lane.route.canSave})');
    log('SWALLOWED',JSON.stringify(paid));
    await snap(id,false,90);
    assert.equal(paid.n,1);
    assert.equal(paid.canSave,false);
    assert.equal(Math.round(paid.vol),vol);
    assert.equal(paid.cal,cal);
    results.push(paid);
  }
  assert.equal(results[0].seed,results[1].seed);
  assert(!await ev('localStorage.getItem("earth-cake.scale.v1")'));
};

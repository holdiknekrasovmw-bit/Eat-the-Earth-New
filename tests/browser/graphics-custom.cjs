// Apply one in-game setting at a time. Check the first cut, walking and
// turning with a real GPU and normal frame scheduling after each change.
module.exports=async({load,page,ev,log,assert,snap,width,height})=>{
  await load(false,true);
  await page.keyboard.press('m');
  await ev(()=>{
    const {renderer,game,route,camera}=lane;
    const warnings=window.frameErrors=[];
    renderer.backend.device.addEventListener('uncapturederror',e=>warnings.push(e.error.message.slice(0,150)));
    window.inspectWorld=()=>({open:game.ui.open,view:camera.position.toArray(),angle:camera.quaternion.toArray(),bites:route.score.bites,
      active:!!game.active,frames:renderer.info.frame,shadow:lane.lights.sun.shadow.mapSize.width,screen:lane.info().drawing,
      warnings:warnings.length,first:warnings[0]});
  });
  const report=()=>ev('inspectWorld()');
  const press=key=>page.keyboard.press(key);
  const click=selector=>page.locator(selector).click({timeout:4000});
  const wait=ms=>page.waitForTimeout(ms);
  const distance=(a,b)=>Math.hypot(...a.map((x,k)=>x-b[k]));
  let i=0;
  for(const key of ['Low','High','70','temporal','glow','ambient','100','Medium','temporal','ambient','glow']){
    if(i){await press('z');await wait(140);await ev('lane.nav.view(1)')}
    await press('Escape');await click('#graphics');
    await click('#graphicsPanel label:has(input['+(/^[a-z]/.test(key)?'name':'value')+'="'+key+'"])');
    await click('#graphicsApply');await click('#resume');
    await wait(120);
    const before=await report();
    assert(!before.open&&!before.bites);
    await snap('before'+i,false,0);
    await page.mouse.click(width/2,height/2);
    await page.waitForFunction('lane.route.score.bites===1&&!lane.game.active',null,{timeout:7000});
    const done=await report();
    await snap('after'+i,false,0);
    await page.keyboard.down('s');await page.keyboard.down('ArrowRight');await wait(325);
    await page.keyboard.up('s');await page.keyboard.up('ArrowRight');await wait(105);
    const moved=await report();
    await snap('moved'+i,false,0);
    const walk=distance(done.view,moved.view),turn=distance(done.angle,moved.angle);
    log(key,i,JSON.stringify({walk,turn,shadow:moved.shadow,drawing:moved.screen,errors:moved.warnings,first:moved.first}));
    assert(!done.active&&moved.frames>done.frames&&walk>.1&&turn>.05);
    assert.equal(moved.warnings,0,moved.first);
    i++;
  }
};

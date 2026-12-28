// Apply the real settings dialog during live play. Confirm both the
// simulation and the pixels on the world pass change after the first cut.
module.exports=async({load,page,ev,log,assert,snap,width,height,flags,data})=>{
  await load(false,true);
  await page.keyboard.press('m');
  await ev(()=>{
    window.frameErrors=[];
    lane.renderer.backend.device?.addEventListener('uncapturederror',e=>frameErrors.push(e.error.message.slice(0,180)));
    const {game:g,camera:c,route:r,world:{orbit:o},lights:l}=lane;
    window.reportBite=()=>({open:g.ui.open,view:c.position.toArray(),pitch:o.pitch,bites:r.score.bites,
      age:g.active?.age,chew:g.active?.chew,pending:!!g.active?.pending,nav:lane.nav.enabled,active:!!g.active,
      frames:lane.renderer.info.frame,shadow:l.sun.shadow.mapSize.width,screen:lane.info().drawing,
      warnings:frameErrors.length,first:frameErrors[0]});
  });
  const report=()=>ev('reportBite()');
  const press=key=>page.keyboard.press(key);
  const click=selector=>page.locator(selector).click({timeout:4000});
  const wait=ms=>page.waitForTimeout(ms);
  let i=0;
  for(const preset of (data&&data!=='_'?data:'Balanced,Performance,Quality').split(',')){
    if(i){await press('z');await wait(340);await ev('lane.nav.view(1)')}
    await press('Escape');await click('#graphics');
    await click('#graphicsPanel input[value="'+preset+'"] + span');
    await click('#graphicsApply');
    await click('#resume');
    await wait(265);log('APPLIED',preset,JSON.stringify(await report()));
    await snap('before'+i,false);
    await page.mouse.click(width/2,height/2);
    await wait(795);log('DURING',JSON.stringify(await report()));
    await snap('during'+i,false);
    await wait(1750);const done=await report();
    log('AFTER',JSON.stringify(done));await snap('after'+i,false);
    await page.keyboard.down('s');await page.keyboard.down('ArrowRight');await wait(460);
    await page.keyboard.up('s');await page.keyboard.up('ArrowRight');await wait(270);
    const moved=await report();
    log('MOVED',JSON.stringify(moved));await snap('moved'+i,false);
    assert.equal(done.bites,1);
    assert(!done.active&&moved.frames>done.frames&&Math.hypot(...done.view.map((x,i)=>moved.view[i]-x))>.1);
    i++;
  }
  assert.deepEqual(await ev('frameErrors.slice(0,3)'),[]);
};

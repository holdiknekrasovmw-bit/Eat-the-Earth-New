// Main-menu input isolation, invitation prefill and responsive hit boxes.
// Use data=save for a bite across reload, or data=host for a local room.
module.exports=async({page,ev,wait,assert,load,snap,log,width,height,data})=>{
  const save=data==='save';
  if(data==='reduced')await page.emulateMedia({reducedMotion:'reduce'});
  const click=id=>page.locator('#'+id).click({timeout:6000});
  const key=k=>page.keyboard.press(k);
  const visible=id=>page.locator('#'+id).isVisible();
  const field=page.locator('#menuCode');
  const shoot=async name=>{
    await page.mouse.move(2,2);await wait(285);await snap(name,!save);
  };
  await load(false,save,'&menu'+(data==='invite'?'&room=ab5cd9':''));
  await page.evaluate(()=>document.fonts.ready);
  assert(await ev('lane.menu.open&&!lane.nav.enabled&&document.getElementById("play").inert'));
  assert.equal(await ev('document.querySelector("#mainMenu img").naturalWidth'),3200);
  if(data==='invite'){
    assert(await visible('menuJoin'));
    assert.equal(await field.inputValue(),'AB5CD9');
    assert(!(await ev('!!lane.party')));
    await shoot('invite');
    await key('Escape');
  }
  const inspect=async()=>{
    const errors=await ev(()=>{
      const failures=[];
      for(const n of document.querySelectorAll('#mainMenu button,#mainMenu input,#menuStatus,#menuTitle,#roomInvite')){
        const b=n.getBoundingClientRect();
        if(!b.width||getComputedStyle(n).visibility==='hidden')continue;
        if(b.top<-.5||b.left<-.5||b.right>innerWidth+.5||b.bottom>innerHeight+.5)failures.push([n.id,'offscreen']);
        if(n.id!=='menuStatus'&&!n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))failures.push([n.id,'covered']);
        if(n.scrollWidth>n.clientWidth+2)failures.push([n.id,'too wide']);
      }
      return failures;
    });
    assert.deepEqual(errors,[]);
  };
  const initial=await ev('lane.world.orbit.remember()');
  await shoot('title');
  if(data==='host'){
    // Capture writes in this test document. Leave the system clipboard alone.
    await ev(()=>Object.defineProperty(navigator,'clipboard',{value:{
      writeText(text){window.copiedInvite=text;return Promise.resolve()}
    }}));
    await click('menuCoop');await click('menuHost');
    await page.waitForFunction(()=>!!lane.party||(!document.getElementById('menuHost').disabled),null,{timeout:15000});
    assert(await ev('!!lane.party'),await page.locator('#menuStatus').textContent());
    if(await ev('lane.intro.playing'))await key('Escape');
    await ev(()=>{for(let j=0;j<140;j++)lane.step(1/60)});
    const code=await ev('lane.party.code');
    assert.match(code,/^[A-Z0-9]{6}$/);
    assert.equal(await page.locator('#roomChip b').innerText(),code);
    await shoot('room');
    await click('roomChip');
    assert.equal(await ev('window.copiedInvite'),code);
    await click('menu');await inspect();
    assert(!(await visible('reset')));
    await click('menuTitle');
    assert(await ev('lane.menu.open&&!lane.party'));
    await shoot('returned');
    log('Local invite, copy, leave and return verified');
    return;
  }
  if(!save){
    await page.keyboard.down('w');await key('p');await key('f');
    await ev('lane.step(.5)');await page.keyboard.up('w');
    assert(await ev('lane.menu.open&&!lane.game.active&&!lane.game.ui.open&&lane.route.here.seconds===0'));
    assert.deepEqual(await ev('lane.world.orbit.remember()'),initial);
    await click('menuCoop');await shoot('coop');
    await field.fill('a6-b cd');assert(await page.locator('#menuJoin').isDisabled());
    await field.fill('a6-bcd8');assert.equal(await field.inputValue(),'A6BCD8');
    assert(await page.locator('#menuJoin').isEnabled());
    await ev('lane.menu.busy("Joining…")');
    assert(await page.locator('#menuHost').isDisabled());
    await ev('lane.menu.error("That room is full. Try a different code.")');
    assert(await page.locator('#menuHost').isEnabled());
    await key('Escape');
    for(const [w,h] of [[320,568],[390,844],[667,375],[834,1112],[960,540],[width,height]]){
      await page.setViewportSize({width:w,height:h});await wait(255);await inspect();
      if([390,667].includes(w))await shoot('home'+w);
      await click('menuCoop');await wait(260);await inspect();
      if([390,667].includes(w))await shoot('party'+w);
      await click('menuBack');
    }
    await page.locator('#menuCoop').focus();await key('ArrowUp');
    assert.equal(await ev('document.activeElement.id'),'menuPlay');
    await key('Enter');
  }else await click('menuPlay');
  assert(await ev('!lane.menu.open&&(lane.nav.enabled||lane.intro.playing)&&!lane.game.active'));
  if(data==='reduced')assert(await ev('lane.intro.playing&&!lane.nav.enabled'));
  if(save){
    await key('e');
    await page.waitForFunction(()=>lane.route.score.bites&&!lane.game.active,null,{timeout:30000});
    assert.equal(await ev('lane.route.score.bites'),1);
  }
  if(!save){
    await ev(()=>{for(let i=0;i<135;i++)lane.step(1/60)});
    if(await ev('lane.intro.playing'))await key('Escape');
    assert(await ev('lane.nav.enabled&&!lane.game.active&&!lane.game.ui.open'));
  }
  assert(!(await ev('lane.intro.playing')));
  await key('Escape');
  assert(await ev('lane.game.ui.open&&document.getElementById("dialog").open'));
  assert(await visible('resume'));
  await key('Escape');
  assert(!(await ev('lane.game.ui.open')));
  await key('f');
  assert(await ev('lane.game.ui.open'));
  await key('Escape');
  assert(!(await ev('lane.game.ui.open')));
  await click('menu');await wait(250);await inspect();await click('menuTitle');
  assert(await ev('lane.menu.open&&!lane.game.ui.open'));
  if(save){
    const before=await ev('[lane.route.absolute,lane.route.here.cal,lane.route.here.view]');
    await load(false,true,'&menu');
    assert.equal(await page.locator('#menuPlay b').innerText(),'Continue');
    assert((await page.locator('#menuSave').innerText()).includes('1 scoop'));
    assert.deepEqual(await ev('[lane.route.absolute,lane.route.here.cal,lane.route.here.view]'),before);
    await shoot('continue');
    const saved=()=>ev(()=>localStorage.getItem('earth-cake.scale.v1'));
    const original=await saved();
    await click('menuNew');
    assert.equal(await ev('document.activeElement.id'),'newCancel');
    await key('Escape');
    assert(!(await visible('newRun')));
    await click('menuNew');await click('newCancel');
    assert.equal(await saved(),original);
    await click('menuPlay');
    assert(await ev('!lane.intro.playing&&lane.route.score.bites===1'));
    await key('Escape');await click('menuTitle');
    await click('menuNew');await click('newStart');
    await page.waitForFunction(()=>!lane.menu.open&&lane.route.score.bites===0,null,{timeout:30000});
    assert.equal(JSON.parse(await saved()).count,0);
    assert(await ev('lane.nav.height===1&&lane.route.extras.earned===0&&lane.route.canSave'));
  }else{
    await ev('lane.route.here.ratio=1;lane.menu.show()');
    assert.equal(await page.locator('#menuPlay b').innerText(),'See results');
    await click('menuCoop');assert(await page.locator('#menuHost').isDisabled());
  }
  log('Title, pause and return verified',data);
};


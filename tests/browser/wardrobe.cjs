// Verify selection, actual first-person geometry and persistence via inputs.
module.exports=async({load,ev,page,wait,snap,assert,log,width,height,data})=>{
  const test=data==='preview';
  const session=await page.context().newCDPSession(page);
  const press=key=>page.keyboard.press(key);
  const click=id=>page.locator('#'+id).click({timeout:4000});
  const still=async label=>{
    await page.mouse.move(2,2);await wait(244);await snap(label);
  };
  async function stats(){
    return ev(()=>{
      const {options,game,world,route}=lane;
      const hand=options.hand.handle,feet=world.shoes.feet[0];
      return {id:route.here.character||'hal',skin:hand.getObjectByName('Right hand').material.color.getHex(),
        nail:hand.getObjectByName('Fingernails').material.color.getHex(),
        cuff:hand.getObjectByName('Rolled cuff').geometry.attributes.color.getX(1056),
        leg:feet.leg.geometry.uuid,shoe:feet.sole.geometry.uuid,
        tool:route.extras.gear.current.id,score:route.score.bites,size:route.absolute};
    });
  }
  async function layout(w,h){
    await page.setViewportSize({width:w,height:h});await wait(185);
    const issues=await ev(()=>{
      const errors=[];
      for(const b of document.querySelectorAll('#contents button,#close,.signature,.benchHeader h2')){
        const r=b.getBoundingClientRect();
        if(!r.width)continue;
        if(r.top<-.5||r.bottom>innerHeight+.5||r.left<-.5||r.right>innerWidth+.5)errors.push([b.id||b.textContent,r.toJSON()]);
        if(b.tagName==='BUTTON'&&!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))errors.push('obscured '+b.id);
      }
      for(const i of document.querySelectorAll('.standee img')){
        const b=i.getBoundingClientRect();
        if(!i.complete||i.naturalHeight!==1152||b.height<84)errors.push(['missing',i.naturalHeight,b.height]);
      }
      return errors;
    });
    assert.deepEqual(issues,[],w+'x'+h+' '+JSON.stringify(issues));
  }
  await load(test,!test);
  assert.equal(await ev("lane.route.canSave"),!test);
  if(test){
    await click('playHere');
  }
  const first=await stats();
  assert.equal(first.id,'hal');
  await click('menu');await still('controls');
  await click('character');
  await still('players');
  const c=await page.getByRole('radio').count();assert.equal(c,4);
  const palette={hal:0xe69c69,nia:0x995036,mack:0xf1aa78,dot:0xeaa26f};
  const results=[];
  for(const name of Object.keys(palette)){
    if(name!=='hal')await press('ArrowRight');
    const r=await stats();results.push(r);
    assert.equal(r.id,name);assert.equal(r.skin,palette[name]);
    assert.equal(await page.locator('#play-'+name).getAttribute('aria-checked'),'true');
    assert.equal(r.size,first.size);assert.equal(r.score,first.score);assert.equal(r.tool,first.tool);
  }
  for(const k of ['skin','nail','leg','shoe','cuff'])assert.equal(new Set(results.map(r=>r[k])).size,4,k);
  await press('Home');assert.deepEqual(await stats(),first);
  await click('play-nia');await click('resumeBites');
  await ev(()=>{for(let i=0;i<8;i++)lane.step(1/60)});
  await still('tennis');
  if(test){
    assert(!(await ev('lane.route.canSave')));
    assert(!await ev('localStorage.getItem("earth-cake.scale.v1")'));
    return;
  }
  await press('p');await click('play-mack');
  const sizes=[[width,height],[1180,820],[945,591],[768,1024],[640,480],[320,568],[375,667],[390,844],[428,926],[667,375],[812,375],[896,414],[1024,442]];
  for(const [w,h] of sizes){
    await layout(w,h);
    if([390,667].includes(w))await still('players'+w);
  }
  await press('Escape');await page.setViewportSize({width,height});
  await ev(()=>{for(let i=0;i<3;i++)lane.step(1/60)});
  await press('e');
  await page.waitForFunction(()=>lane.route.score.bites&& !lane.game.active,null,{timeout:12000});
  const eaten=await stats();assert.equal(eaten.score,1);assert.equal(eaten.id,'mack');
  await press('p');await click('play-dot');await click('tab-upgrades');
  await click('wide-add');await press('Escape');
  await load(false,true);
  const later=await stats();
  assert.equal(later.id,'dot');assert.equal(later.skin,palette.dot);
  assert.equal(later.score,1);assert.equal(later.size,eaten.size);
  assert.equal(await ev('lane.route.extras.levels.wide'),1);
  await session.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  const tap=async id=>{
    const r=await page.locator('#'+id).boundingBox();
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+.5*r.width,y:r.y+.5*r.height,id:1}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(180);
  };
  await page.setViewportSize({width:390,height:844});
  await tap('menu');await layout(390,844);await still('controls390');
  await tap('character');await tap('play-hal');await tap('resumeBites');
  const changed=await stats();
  assert.equal(changed.id,'hal');assert.equal(changed.score,1);
  log('Wardrobe verified in',sizes.length,'windows. Changing player retained bite, gear, size and rank across reload.');
};

// Observe the real sources, including the first press that unlocks Web Audio.
module.exports=async({load,page,ev,assert,log,wait})=>{
  await page.addInitScript(()=>{
    const node=AudioBufferSourceNode.prototype,start=node.start,stop=node.stop;
    const heard=window.heard={taps:[],loops:0,stops:0};
    node.start=function(...args){
      if(this.loop&&this.buffer?.duration>35){
        heard.loops++;
        heard.duration=this.buffer.duration;
      }
      if(this.buffer?.sampleRate===24000&&[1608,1944].includes(this.buffer.length))
        heard.taps.push(this.buffer.length===1608?'left':'right');
      return start.apply(this,args);
    };
    node.stop=function(...args){
      if(this.loop&&this.buffer?.duration>35)heard.stops++;
      return stop.apply(this,args);
    };
  });
  await load(false,false,'&menu');
  const key=k=>page.keyboard.press(k);
  const click=(id,button='left')=>page.locator('#'+id).click({button,timeout:5000});
  const count=()=>ev(()=>heard.taps.length);
  const loops=n=>page.waitForFunction(n=>heard.loops-heard.stops===n,n,{timeout:5000});
  log('Before first interaction',await ev(()=>[lane.route.mix.context?.state,heard.loops]));
  await click('menuCoop');await loops(1);
  assert(await ev(()=>lane.game.sound.context===lane.route.mix.context));
  assert(await ev(()=>heard.duration>35.8&&heard.duration<36.1));
  await click('menuCode');
  await key('m');
  assert.equal(await page.locator('#menuCode').inputValue(),'M');
  assert(!await ev(()=>lane.game.sound.muted));
  await click('menuBack','right');
  assert.deepEqual(await ev(()=>heard.taps),['left','left','right']);
  await page.locator('#menuBack').focus();await key('Enter');
  assert.equal(await count(),4);
  await click('menuGraphics');
  await page.locator('#graphicsPanel label:has([name="preset"][value="Balanced"])').click();
  await click('graphicsCancel');
  assert.equal(await count(),7,'one click per control, including label and radio');
  const session=await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled',{enabled:true});
  const contact=(type,x,y)=>session.send('Input.dispatchTouchEvent',{
    type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1,radiusX:3,radiusY:3,force:1}]
  });
  await contact('touchStart',460,250);await contact('touchMove',530,260);await contact('touchEnd');
  assert.equal(await count(),7);
  for(const id of ['menuCoop','menuBack']){
    const box=await page.locator('#'+id).boundingBox();
    await contact('touchStart',box.x+box.width/2,box.y+box.height/2);
    await contact('touchEnd');await wait(200);
  }
  assert.equal(await count(),9,'two touch taps and no synthetic duplicates');
  await session.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await click('menuSound');await loops(0);
  assert(await ev(()=>lane.game.sound.muted));
  const muted=await count();
  await click('menuPlay','right');
  assert.equal(await count(),muted);
  await key('m');await loops(1);
  await ev(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await loops(0);
  await ev(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await loops(1);
  await click('menuPlay');await loops(0);
  if(await ev(()=>lane.intro.playing))await key('Escape');
  const before=await count();
  const {width,height}=page.viewportSize();
  await page.mouse.move(width/2,height/2);
  await page.mouse.down({button:'right'});
  await page.mouse.move(width/2+30,height/2,{steps:5});
  await page.mouse.up({button:'right'});
  assert.equal(await count(),before+1);
  assert(!await ev(()=>lane.game.active));
  assert.equal(await ev(()=>heard.taps.at(-1)),'right');
  await page.mouse.click(width/2,height/2);
  assert.equal(await count(),before+2);
  await key('m');await key('Escape');
  await click('menuTitle');
  assert(await ev(()=>lane.menu.open&&lane.game.sound.muted));
  assert.equal(await page.locator('#menuSound').getAttribute('aria-label'),'Unmute (M)');
  await loops(0);
  await click('menuSound');await loops(1);
  await wait(300);
  log('Title and clicks',await ev(()=>heard));
  assert.equal(await ev(()=>heard.loops-heard.stops),1);
};

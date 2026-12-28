// Use the browser's actual touch hit-testing. Verify both a tap and a
// slide across the wheel, then scroll through the flavor clues.
const {ids:tools}=require('./tool-slots.cjs');
module.exports=async({page,ev,load,snap,assert,log,wait,width,height})=>{
  const session=await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await load(true);
  const send=(type,x,y)=>session.send('Input.dispatchTouchEvent',{
    type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1,radiusX:4,radiusY:4,force:1}]
  });
  const tap=async id=>{
    const [x,y,inside]=await ev(id=>{
      const b=document.getElementById(id),r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      return [Math.round(x),Math.round(y),b.contains(document.elementFromPoint(x,y))];
    },id);
    assert(inside,'Covered or offscreen: '+id);
    await send('touchStart',x,y);await send('touchEnd');await wait(140);
  };
  const swipe=async selector=>{
    const r=await page.locator(selector).boundingBox();
    const x=Math.round(r.x+r.width*.56),y0=r.y+r.height*.87;
    await send('touchStart',x,y0);
    for(let i=1;i<=14;i++)await send('touchMove',x,y0-r.height*(i/14)*.78);
    await send('touchEnd');await wait(490);
    return page.locator(selector).evaluate(q=>q.scrollTop);
  };
  const step=()=>ev(async()=>{
    for(let i=0;i<50;i++)lane.step(1/60);
    lane.draw();await lane.renderer.backend.device?.queue?.onSubmittedWorkDone();
  });
  assert(await ev('matchMedia("(pointer:coarse)").matches'));
  await tap('allTools');
  assert((await page.locator('.utensil').count())===15);
  await wait(250);
  for(const id of [...tools].reverse()){
    await tap('use-'+id);
    assert.equal(await page.locator('#use-'+id).getAttribute('aria-pressed'),'true');
  }
  const circle=await page.locator('.forkGrid').boundingBox();
  const shovel=await page.locator('#use-ember').boundingBox();
  const x=circle.x+circle.width/2,y=circle.y+circle.height/2;
  const dx=shovel.x+shovel.width/2-x,dy=shovel.y+shovel.height/2-y;
  await send('touchStart',x,y);
  for(let i=1;i<=12;i++)await send('touchMove',x+dx*i/12,y+dy*i/12);
  await send('touchEnd');await wait(365);
  assert.equal(await page.locator('.toolLayout').evaluate(q=>q.scrollTop),0);
  log('Selected all fifteen wedges and dragged from center to the steel shovel.');
  assert.equal(await page.locator('#use-ember').getAttribute('aria-pressed'),'true');
  await snap('equipped',false);
  await tap('tab-book');assert(await swipe('#pages')>200);
  await tap('tab-upgrades');
  for(const [bank,ids] of [['extraGroup',['switch','press','layers']],['baseGroup',['wide','quick','stride']]]){
    await tap(bank);
    for(const id of ids){
      await tap(id+'-pin');
      assert.equal(await ev(k=>lane.route.extras.levels[k],id),1);
      await tap(id+'-sub');
      assert.equal(await ev(k=>lane.route.extras.levels[k],id),0);
    }
    await tap((bank==='extraGroup'?'press':'wide')+'-add');
    await wait(575);
    await snap(bank==='extraGroup'?'secondary':'body',false);
  }
  log('Tapped each of the six pins, refunded each one, then used both sets of upgrade buttons.');
  await tap('tab-places');await tap('goBack');await step();
  assert.equal(await ev('lane.route.extras.gear.current.id'),'ember');
  await tap('stance');await step();
  assert(await ev('lane.nav.kneeling'));
  await tap('stance');await step();await snap('hud');
  await tap('menu');await tap('controls');await snap('help',false);
  assert(!(await page.locator('.keyList').innerText()).includes('W A S D'));
  await tap('backSettings');
  await page.setViewportSize({width:height,height:width});await wait(160);
  await tap('tab-upgrades');await snap('horizontal');
  await tap('resumeBites');await step();await snap('play');
  assert(!await ev('lane.game.ui.open'));
};

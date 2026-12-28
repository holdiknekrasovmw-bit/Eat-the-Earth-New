// Exercise the unmodified animation loop and real key events.
module.exports=async({load,ev,page,assert,snap,log,wait})=>{
  await load(true,true);
  await page.keyboard.press('m');
  await snap('panel',false);
  await page.locator('#walkEarth').click();
  await page.waitForFunction('lane.camera.bodySize>3300000');
  await wait(830);
  await ev(()=>{
    const {camera:c,scene,world:w,nav:n,route:r}=lane,o=w.orbit;
    const start=c.footing.up.clone(),prev=start.clone(),pitch=o.pitch,lens=c.fov;
    const a=window.watchWalk={frames:0,angle:0,drift:0,noFloor:0,changed:0,peak:0,lens:0,start:performance.now()};
    let last=a.start;
    window.endLoop=false;
    const measure=()=>{
      const now=performance.now();
      a.peak=Math.max(a.peak,now-last);a.frames++;a.ms=now-a.start;last=now;
      a.angle+=prev.angleTo(c.footing.up);prev.copy(c.footing.up);
      a.drift=Math.max(a.drift,Math.abs(o.pitch-pitch));
      a.lens=Math.max(a.lens,Math.abs(c.fov-lens));
      a.changed+=Number(c!==lane.camera||scene!==lane.scene||w!==lane.world);
      a.noFloor+=Number(!o.supported);
      a.here=w.coordinates(c.position);
      a.home=start.angleTo(c.footing.up);
      if(!window.endLoop)requestAnimationFrame(measure);
    };
    measure();
  });
  await page.keyboard.down('w');
  for(const [name,angle] of [['range',.21],['crossing',.76],['half',Math.PI],['back',Math.PI*2-.011]]){
    await page.waitForFunction(angle=>watchWalk.angle>=angle,angle);
    if(name==='back')await page.keyboard.up('w');
    log(name,JSON.stringify(await ev('watchWalk')));
    await snap(name,false);
  }
  const summary=await ev('window.endLoop=true;watchWalk');
  assert(summary.changed===0&&summary.noFloor===0&&summary.drift<.0001&&summary.home<.1);
  await page.keyboard.down('ArrowDown');
  await page.waitForFunction('lane.world.orbit.pitch< -1.56');
  await page.keyboard.up('ArrowDown');
  await wait(340);await snap('shoes',false);
  await page.keyboard.press('e');
  await page.waitForFunction('lane.route.score.bites===1&&!lane.game.active');
  await wait(620);
  log('Tick',summary.frames*1000/summary.ms,await ev('({supported:lane.world.orbit.supported,falling:lane.world.orbit.falling,preview:!lane.route.canSave,bites:lane.route.score.bites})'));
  await snap('inside',false);
  await page.keyboard.press('z');
  await page.waitForFunction('lane.route.score.bites===0');
};

// node tests/browser/runner.cjs unstuck _ 960 'still&lite&threaded&shadow=1280'
// Run in the runner's temporary profile with a normal save and then at 3.86×.
module.exports=async({page,ev,assert,load,log})=>{
  await load(false,true);
  await page.keyboard.press('e');
  await page.waitForFunction('lane.route.score.bites===1&&!lane.game.active');
  const progress=()=>ev(()=>{
    const {route,camera}=lane,{size,picks,cal,events}=route.here;
    return {size,picks,cal,events:events.map(e=>e.key),tool:route.extras.gear.current.id,pitch:camera.footing.pitch};
  });
  const position=()=>ev('lane.camera.position.toArray()');
  for(const [width,height,kind] of [[960,578,'tree'],[390,844,'car']]){
    await page.setViewportSize({width,height});
    await ev(kind=>{
      const {map,nav,world}=lane;
      const b=map.blocks.find(v=>!v.off&&v.surface?.kind===kind);
      const x=b.length===3?b[0]:(b[0]+b[2])*.5,z=b.length===3?b[1]:(b[1]+b[3])*.5;
      nav.setPose([x,map.floor(x,z)+world.orbit.eye(map.bodySize),z,x,0,z-4,65]);
    },kind);
    const before=await progress(),[x,,z]=await position();
    await page.keyboard.press('Escape');
    await page.locator('#unstuck').click({timeout:5500});
    const [X,,Z]=await position();
    assert(Math.hypot(X-x,Z-z)>.5);
    assert(!await ev('lane.game.ui.open'));
    assert.deepEqual(await progress(),before);
    await ev('lane.nav.recall()');
    const [u,,v]=await position();
    assert(Math.hypot(X-u,Z-v)<.001);
  }
  await page.keyboard.press('z');
  await page.waitForFunction('lane.route.score.bites===0');

  await load(false,false,'&size=3.86');
  const count=await ev(()=>{
    const {map,nav,world,camera}=lane;
    let count=0;
    for(const b of map.blocks){
      if(b.off)continue;
      const x=b.length===3?b[0]:(b[0]+b[2])*.5,z=b.length===3?b[1]:(b[1]+b[3])*.5;
      const eye=world.orbit.eye(map.bodySize);
      nav.setPose([x,map.floor(x,z)+eye,z,x,0,z-4,65]);
      const ok=nav.unstuck(),{x:X,z:Z}=camera.position;
      const y=map.floor(X,Z);
      if(!ok||Math.hypot(x-X,z-Z)<1||map.obstacles.rayHeight(X,Z,y+.06,y+eye*1.1)!=null){
        throw Error('Blocked landing from '+b.surface?.kind+' at '+[x,z]);
      }
      count++;
    }
    return count;
  });
  assert(count>0);
  log('Verified Unstuck from',count,'town obstacles');
};

// Switch to the steel spatula and interrupt the changeover with a bite.
// Run the real hand and serving pipeline, including the reach worker.
module.exports=async({load,page,ev,snap,assert,log})=>{
  await load(false,false,'&preview&size=6.09');
  const setup=await ev(()=>{
    const {route,game,nav,camera,world}=lane;
    if(!route.extras.testGear()||!route.extras.equip('dessert'))throw Error('No test gear');
    game.ui.stats();
    nav.step=()=>{};
    const a=-.376,alt=15*(world.geo.land.altitude(-10.432,3.508)-1.08);
    const at=(x,y,z)=>[-10.432*15+x*Math.cos(a)-z*Math.sin(a),alt+y,3.508*15+z*Math.cos(a)+x*Math.sin(a)];
    window.aim=(lateral)=>{
      nav.setPose([...at(4.09,1.54,lateral),...at(2.56,.91,lateral),58]);
      return game.allowed(game.pick(.5,.5));
    };
    window.advance=async frames=>{
      while(frames--){
        lane.step(1/60);
        const deadline=performance.now()+7000;
        while(game.active?.pending){
          if(performance.now()>deadline)throw Error('Stalled hand');
          await new Promise(r=>setTimeout(r,2));
        }
      }
      lane.draw();
      return {id:game.hand.fork.item.id,bites:route.score.bites,active:!!game.active,
        food:game.hand.hasFood,wrist:game.hand.joints.wrist.toArray()};
    };
    if(!aim(0))throw Error('Out of reach');
    return advance(30);
  });
  assert.equal(setup.id,'dessert');
  const step=n=>ev(n=>advance(n),n);
  for(const [i,held] of [false,false,true].entries()){
    const name=['immediate','normal','held'][i];
    assert(await ev(x=>aim(x),[0,.6,-.6][i]));
    await page.keyboard.press('1');await step(27);
    await page.keyboard.press('7');
    const before=await step(i===0?3:25);
    assert(await ev(h=>lane.game.take(.5,.5,h),held));
    const after=await step(1);
    assert.equal(after.id,'scoop');
    const change=Math.hypot(...after.wrist.map((x,j)=>x-before.wrist[j]));
    log(name,'first frame',change);
    if(i===0)assert(change<.003,'Spatula snapped');
    for(let n=0;n<32;n++){
      const hand=await step(5);
      if(n===4||n===7)await snap(name+n,false);
      if(!hand.active)break;
    }
    const end=await step(10);
    assert.equal(end.bites,i+1);
    assert(!end.active&&!end.food);
  }
};

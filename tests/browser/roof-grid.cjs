// A local shadow refresh by itself must leave the sunlit slate and the
// shadows from its dormer and neighboring trees in exactly the same place.
// Keep the clocks, geometry and projection still to isolate the shadow map.
module.exports=async({load,page,ev,assert,log})=>{
  await load(false,false,'&preview&size=4.6');
  await page.addStyleTag({content:'#play,#guide,#dialog{display:none!important}'});
  await ev(async()=>{
    const {nav,camera,game,cuts,pipeline,lights,renderer}=lane;
    const house=cuts.tags.find(t=>t.name==='House 224');
    const place=(y,z)=>camera.position.clone().set(-2.5,house.eave+y,z).applyMatrix4(house.frame).toArray();
    nav.setPose([...place(1.5,1.05),...place(.45,-.56),62]);
    const hit=game.pick(.5,.5);
    if(hit.bit?.tag!==house||!hit.surface.material.name.includes('roof'))throw Error('Missed roof');
    const render=pipeline.render;
    pipeline.render=(_,revision)=>render(true,revision);
    window.paintRoof=async stamp=>{
      if(stamp&&!lights.moving.local.stamp(hit.point,.4))throw Error('Local shadow update unavailable');
      lane.draw();
      await renderer.backend.device.queue.onSubmittedWorkDone();
    };
    lights.sun.shadow.needsUpdate=true;
    for(let i=0;i<6;i++)await paintRoof(false);
  });
  const pixels=async stamp=>{
    await ev(s=>paintRoof(s),stamp);
    return page.screenshot({type:'png'});
  };
  const before=await pixels(false),stable=await pixels(false),after=await pixels(true);
  assert(stable.equals(before),'Roof changed without a shadow update');
  assert(after.equals(stable),'An unchanged roof flickered during a local shadow update');
  log('House 224 unchanged after local shadow refresh');
};

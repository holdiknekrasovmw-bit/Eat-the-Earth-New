// Aim at the same white lid at 8.95× from the river-mouth report.
module.exports=async({load,ev,log,assert,snap})=>{
  await load(false,false,'&preview&size=8.95');
  const setup=await ev(()=>{
    const {route,game,nav,camera}=lane;
    if(!route.extras.testGear()||!route.extras.equip('melon'))throw Error('Missing melon baller');
    game.ui.stats();nav.step=()=>{};
    for(let i=0;i<45;i++)lane.step(1/60);
    const at=(x,y,z)=>{
      const c=Math.cos(.067),s=Math.sin(.067),u=(2.23+c*x-s*z)*15,v=(41.68+s*x+c*z)*15;
      return [u,(y-1.08)*15-(u*u+v*v)/12742000,v];
    };
    window.jettyPose=(eye,target)=>nav.setPose([...at(...eye),...at(...target),57]);
    window.jettyInfo=()=>{
      const h=game.pick(.5,.5);
      if(!h)return null;
      return {allowed:!!game.allowed(h),exposed:h.exposed,range:h.point.distanceTo(camera.position),count:route.score.bites};
    };
    jettyPose([-.13,1.13,.63],[.76,.316,-.042]);
    return [camera.bodySize,route.extras.gear.current.id];
  });
  log('Gear',setup);
  await snap('Overview');
  let prev=await ev(()=>{
    jettyPose([.355,.726,-.057],[.333,.426,-.088]);
    return jettyInfo();
  });
  log('Cooler',prev);
  assert(prev?.allowed&&!prev.exposed);
  await snap('Lid');
  for(let i=1;i<=2;i++){
    const next=await ev(async()=>{
      if(!lane.game.take(.5,.5))throw Error('Missed ice chest');
      const deadline=performance.now()+8000;
      for(let t=0;t<200&&lane.game.active;t++){
        lane.step(1/60);
        while(lane.game.active?.pending){
          if(performance.now()>deadline)throw Error('Ice chest stalled');
          await new Promise(r=>setTimeout(r,4));
        }
      }
      lane.draw();
      return jettyInfo();
    });
    log('Scoop',i,next);
    assert(next?.exposed&&next.count===prev.count+1&&next.range>prev.range&&next.range-prev.range<1.1);
    await snap('Cut'+i);
    prev=next;
  }
};

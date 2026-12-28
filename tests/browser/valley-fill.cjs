// Exercise the actual countryside detail batches and repeated worker cuts.
// The turquoise pickup has several overlapping faces at the grille. The
// centre of a hay roll has no original triangles in reach by bite four.
module.exports=async({load,ev,log,assert,snap})=>{
  await load(false,false,'&preview&size=6.09');
  const targets=await ev(()=>{
    const {route,game,nav,camera,world,cuts}=lane;
    if(!route.extras.testGear()||!route.extras.equip('tongs'))throw Error('Missing tongs');
    game.ui.stats();
    nav.step=()=>{};
    const v=(...p)=>camera.position.clone().set(...p);
    const u=-10.432,w=3.508,a=-.376;
    const base=v(15*u,15*(world.geo.land.altitude(u,w)-1.08),15*w);
    const at=(x,y,z)=>base.clone().add(v(x*Math.cos(a)-z*Math.sin(a),y,z*Math.cos(a)+x*Math.sin(a)));
    const pose=(eye,target)=>nav.setPose([...eye.toArray(),...target.toArray(),58]);
    const info=()=>{
      const h=game.pick(.5,.5);
      if(!h)return null;
      return {exposed:h.exposed,name:h.surface.name,range:h.point.distanceTo(camera.position),allowed:!!game.allowed(h)};
    };
    window.aimCar=()=>{
      pose(at(4.01,1.57,.62),at(2.53,.89,.28));
      return info();
    };
    window.aimRoll=()=>{
      for(const {o} of cuts.ground.shells){
        if(o.name!=='Matcha turf')continue;
        const {position,uv}=o.geometry.attributes;
        for(let i=0;i+22<position.count;i++){
          const center=j=>Math.abs(uv.getX(j)-.802)<.00001&&Math.abs(uv.getY(j)-.188)<.00001;
          if(!center(i)||!center(i+22))continue;
          const first=v(0,0,0).fromBufferAttribute(position,i),last=v(0,0,0).fromBufferAttribute(position,i+22);
          const axis=first.clone().sub(last);
          if(axis.length()<4)continue;
          const eye=first.clone().addScaledVector(axis.normalize(),1.29);
          pose(eye,first);
          const target=info();
          if(target?.allowed&&Math.abs(target.range-1.29)<.03)return target;
        }
      }
      throw Error('No clear hay roll');
    };
    window.biteThrough=async()=>{
      if(!game.take(.5,.5))throw Error('Missed bite');
      const deadline=performance.now()+7000;
      for(let t=0;t<200&&game.active;t++){
        lane.step(1/60);
        while(game.active?.pending){
          if(performance.now()>deadline)throw Error('Stalled countryside cut');
          await new Promise(r=>setTimeout(r,3));
        }
      }
      lane.draw();
      return {...info(),bites:route.score.bites,active:!!game.active};
    };
    return [camera.bodySize,route.extras.gear.current.id];
  });
  log('Setup',targets);
  let count=0;
  for(const [name,n] of [['Car',2],['Roll',5]]){
    let prev=await ev('aim'+name+'()');
    log(name,prev);
    assert(prev?.allowed&&!prev.exposed);
    await snap(name+'Before');
    for(let i=1;i<=n;i++){
      const next=await ev('biteThrough()');
      log(name,i,JSON.stringify(next));
      await snap(name+i);
      assert.equal(next.bites,++count);
      assert(!next.active&&next.exposed&&next.range>prev.range&&next.range-prev.range<.55,'Hollow '+name+' bite '+i);
      prev=next;
    }
  }
};

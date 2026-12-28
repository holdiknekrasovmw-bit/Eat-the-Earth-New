// node tests/browser/runner.cjs giant-layers giant_ 1224 'skipmenu&threaded&quality=Quality' '' 700
// Take three pieces from the maple grove, then dig on both sides of
// one trunk. A false lining under the leaves used to catch the last hit.
module.exports=async({load,ev,log,assert,snap})=>{
  await load(false,false,'&skipmenu&preview&size=28.72');
  const swings=await ev(async()=>{
    const {route,nav,camera,game,cuts}=lane;
    if(route.canSave||!route.extras.testGear()||!route.extras.equip('ember'))throw Error('Expected a shovel in preview');
    game.ui.stats();
    nav.step=()=>{};
    const tree=cuts.tags.find(t=>t.kind==='tree'&&Math.abs(t.frame.elements[12]+47.235)<.01&&Math.abs(t.frame.elements[14]-15.5)<.01);
    const base=camera.position.clone().setFromMatrixPosition(tree.frame);
    const at=(x,y,z)=>[base.x+x,base.y+y,base.z+z];
    const swings=[];
    for(const aim of [[0,1,0],[0,.08,1.8],[0,0,-1.9],[2,.02,0],[-2,0,0]]){
      nav.setPose([...at(9,9,3),...at(...aim),61]);
      const hit=game.pick(.5,.5);
      const y=hit.point.y-base.y;
      if(!game.take(.5,.5))throw Error('Missed the grove');
      const start=performance.now();
      for(let f=0;game.active&&f<290;f++){
        lane.step(1/60);
        while(game.active?.pending){
          if(performance.now()-start>8000)throw Error('Worker stalled');
          await new Promise(r=>setTimeout(r,4));
        }
      }
      if(game.active)throw Error('Unfinished swing');
      const patch=[...cuts.ground.cells].at(-1)?.patch;
      const p=patch?.children.find(m=>m.tile)?.geometry.attributes.position;
      let stray=0;
      for(let i=0;i<(p?.count||0);i++){
        const height=p.getY(i)-base.y,radius=Math.hypot(p.getX(i)-base.x,p.getZ(i)-base.z);
        if(height>.16&&height<1.75&&radius>1.05)stray++;
      }
      swings.push({n:route.score.bites,y,vertices:p?.count,stray});
    }
    nav.setPose([...at(8.7,5,5),...at(0,.94,0),61]);
    return swings;
  });
  log('Maple cuts',swings);
  await snap('Maple');
  assert.equal(swings.at(-1).n,5);
  for(const s of swings.slice(-2)){
    assert(s.vertices>100);
    assert.equal(s.stray,0);
    assert(Math.abs(s.y)<.12,'the shovel must hit the ground under the crown');
  }
};

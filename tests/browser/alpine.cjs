// Actual watershed, looking up the valley, across the glacial peaks,
// out to the far regional range and down at snow within reach of the ladle.
module.exports=async({load,ev,log,snap,assert})=>{
  await load(false,false,'&preview&size=15.5');
  await ev(()=>{
    const {route,game,nav}=lane;
    if(route.canSave)throw Error('Use a disposable preview');
    if(!route.extras.testGear()||!route.extras.equip('tide'))throw Error('Missing ladle');
    game.ui.stats();nav.step=()=>{};
    for(let j=0;j<45;j++)lane.step(1/60);
    window.summitInfo=()=>{
      const p=game.pick(.5,.5,3500);
      return p&&{face:p.surface.earthLayer,point:p.point.toArray(),allowed:!!game.allowed(p),exposed:p.exposed};
    };
  });
  const views={
    Valley:[200,390,-520,555,335,-995,54],
    Ridge:[-830,840,-470,-386,525,-1250,53],
    Range:[325,1070,-3400,735,1100,-4870,53],
    Shelf:[532,394,-953,531,380,-960,57]
  };
  for(const [name,pose] of Object.entries(views)){
    const hit=await ev(pose=>{lane.nav.setPose(pose);return summitInfo()},pose);
    log(name,hit);
    assert(hit&&!hit.exposed);
    assert.equal(hit.face,name==='Range'?'globe':'terrain');
    await snap(name);
  }
  const result=await ev(async()=>{
    const before=summitInfo(),{game}=lane;
    if(!game.take(.5,.5))throw Error('Snow out of reach');
    const deadline=performance.now()+12000;
    for(let i=0;i<240&&game.active;i++){
      lane.step(1/60);
      while(game.active?.pending){
        if(performance.now()>deadline)throw Error('Snow cut stalled');
        await new Promise(r=>setTimeout(r,5));
      }
    }
    return {before,after:summitInfo(),count:lane.route.score.bites};
  });
  log('Snow cut',result);
  assert(result.count===1&&result.after?.exposed);
  await snap('Cake');
  const undo=await ev(()=>{lane.game.undo();return summitInfo()});
  assert.deepEqual(undo.point,result.before.point);
};

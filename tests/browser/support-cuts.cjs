// Real crosshair targeting and worker cuts. The last column should be
// holding the tank, but the service pipe and ladder cannot keep it up.
module.exports=async({load,ev,log,assert,snap})=>{
  await load(false,false,'&preview&size=9.45');
  await ev(()=>{
    const {game,nav,route,cuts,camera}=lane;
    if(route.canSave||!route.extras.testGear()||!route.extras.equip('melon'))throw Error('Need test gear');
    game.ui.stats();nav.step=()=>{};
    const tower=cuts.tags.find(tag=>tag.kind==='tower');
    const v=(x,y,z)=>camera.position.clone().set(x,y,z);
    const at=p=>p.applyMatrix4(tower.frame).toArray();
    window.viewTower=()=>nav.setPose([...at(v(8,14,43)),...at(v(1,14,0)),54]);
    window.tank=()=>{
      for(const rig of tower.rigs||[])for(const p of rig.group)if(p.bounds.max.y>25){
        return {height:v(0,25,0).applyMatrix4(rig.root.matrixWorld).y,fixed:rig.fixed,bites:route.score.bites};
      }
      throw Error('Missing tank');
    };
    window.cutLeg=async i=>{
      // The northern tree canopy surrounds the fourth column at eye level.
      const a=i*Math.PI/3+.11,y=i===3?12.4:3.19+.12*i;
      const point=r=>at(v(Math.sin(a)*r,y,Math.cos(a)*r));
      nav.setPose([...point(3.25),...point(5.8),56]);
      const h=game.pick(.5,.5);
      if(h?.bit?.tag!==tower||!game.take(.5,.5))throw Error('Missed leg '+i+' '+h?.surface.name);
      const until=performance.now()+10000;
      for(let j=0;j<220&&game.active;j++){
        lane.step(1/60);
        while(game.active?.pending){
          if(performance.now()>until)throw Error('Stalled at support '+i);
          await new Promise(r=>setTimeout(r,4));
        }
      }
      if(game.active)throw Error('Stuck scoop');
      return tank();
    };
    viewTower();
  });
  await snap('Standing');
  for(let i=0;i<6;i++){
    const state=await ev(i=>cutLeg(i),i);
    log('Support',i,state);
    assert.equal(state.bites,i+1);
    assert.equal(state.fixed,i<5);
  }
  await ev(()=>{viewTower();for(let j=0;j<45;j++)lane.step(1/60)});
  await snap('Tipping');
  const final=await ev(()=>{for(let j=0;j<270;j++)lane.step(1/60);return tank()});
  log('Fallen',final);
  await snap('Fallen');
  assert(final.height<15);
  const reset=await ev(()=>{lane.game.undo();lane.step(1/60);return tank()});
  log('Restored',reset);
  assert(reset.fixed&&reset.height>20&&reset.bites===5);
};

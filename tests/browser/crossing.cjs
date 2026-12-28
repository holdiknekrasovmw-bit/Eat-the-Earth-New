// Walk off the street and beyond the regional map while the size slider
// moves. Test the actual surface under the shoes, even on the shared edges.
module.exports=async({ev,page,snap,load,log,assert})=>{
  await load(true);
  await page.keyboard.press('m');
  await ev(()=>{
    lane.nav.dismiss();
    const {world:w,camera:c,lab:l,game:g,scene}=lane,o=w.orbit;
    const from=c.footing.up.clone(),prev=from.clone(),fov=c.fov;
    const dt=1/30,seconds=93,start=120,finish=300000;
    const state=window.distanceReport={meters:0,steps:0,missing:0,lost:0,probes:0,maxArcError:0,high:0,low:0,highest:0};
    l.frame(Math.log(start)/Math.log(l.cap));
    const threshold=[100,800,1620,2600,4800,12000,50000,127000,225000,365000,510000,680000];
    window.advanceUntilMark=()=>{
      while(state.steps<seconds/dt){
        const s=start*(finish/start)**(++state.steps*dt/seconds);
        l.frame(Math.log(s)/Math.log(l.cap));o.look(0,o.pitch+.81);
        const r=o.ground;
        lane.step(dt);
        const n=c.footing.up;
        if(w!==lane.world||w.planet!==window.sphere||c!==lane.camera||scene!==lane.scene||fov!==c.fov)throw Error('View changed');
        const arc=2*Math.asin(n.distanceTo(prev)*.5);
        state.maxArcError=Math.max(state.maxArcError,Math.abs(arc*r-o.walked));
        state.meters+=arc*w.radius;
        if(!o.supported)state.lost++;
        if(state.meters>165){
          const support=g.pick.support(n,w.radius);
          state.probes++;
          if(!(support>0))state.missing++;
          else{
            state.high=Math.max(state.high,support-w.radius);
            state.low=Math.min(state.low,support-w.radius);
          }
        }
        state.highest=Math.max(state.highest,o.height);
        prev.copy(n);
        if(state.meters>=threshold[0])return [threshold.shift(),s,state.meters,o.ground-w.radius];
      }
      return null;
    };
    window.sphere=w.planet;
  });
  await page.keyboard.down('w');
  for(;;){
    const mark=await ev('advanceUntilMark()');
    if(!mark)break;
    log('REACHED',JSON.stringify(mark));
    await snap('meters'+mark[0]);
  }
  await page.keyboard.up('w');
  const report=await ev('distanceReport');
  log('CROSSING',JSON.stringify(report));
  assert(report.meters>680000&&report.highest>100000);
  assert(report.probes>2600&&report.missing===0&&report.lost===0);
  assert(report.maxArcError<.001);
  assert(report.high>100&&report.low>-1000);
};

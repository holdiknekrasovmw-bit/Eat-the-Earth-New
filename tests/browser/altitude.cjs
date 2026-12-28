// Look toward the horizon from the street, the hills and both hemispheres.
// These are ordinary first-person views in the no-save build.
module.exports=async c=>{
  const {load,ev,log,assert,snap,page,logJSON,data,flags}=c;
  await load(true);
  await page.keyboard.press('m');
  await ev(()=>{
    const {camera,game:g,world:w,route:r,lab:l,nav:n}=lane,o=w.orbit;
    l.stop();n.dismiss();
    const origin=o.remember(),lens=camera.fov;
    window.setHeight=async({size,pitch,where,tool='dessert',turn=0,pose})=>{
      if(g.active)g.stop();
      while(r.score.bites)g.undo();
      n.dismiss();l.frame(0);n.view(1);o.recall(origin);
      l.frame(Math.log(size||l.cap)/Math.log(l.cap));l.stop();
      if(where)o.locate(...where);
      if(pose)n.setPose(pose);
      const b=r.extras;
      if(!b.testing)b.testGear();
      if(!b.equip(tool))throw Error('No tool '+tool);
      g.ui.stats();
      o.look(turn,pitch==null?0:o.pitch-pitch);
      for(let i=0;i<18;i++)lane.step(1/30);
      const at=camera.position.clone(),q=camera.quaternion.clone(),a=g.pick(.5,.5);
      lane.draw();
      await lane.renderer.backend.device?.queue?.onSubmittedWorkDone();
      const post=g.pick(.5,.5);
      return {size:camera.bodySize,height:o.height,pitch:o.pitch,
        z:o.height+o.ground-w.radius,coords:w.coordinates(at),
        stable:at.equals(camera.position)&&q.equals(camera.quaternion)&&
         (!a&&!post||a&&post&&a.point.distanceTo(post.point)<1e-5*camera.bodySize),
        standing:o.supported,hit:a?.cell?.key||a?.bit?.tag?.kind,allowed:g.allowed(a),
        same:lens===camera.fov,ratio:r.here.ratio};
    };
  });
  const views={
    Street:[1],Yards:[12,-.32],
    Falls:[85,.07,null,'honey',.1,[112,50,-204,112.37092046941298,50,-204.92866463557652,65]],
    Valley:[1200,-.26,null,'scoop'],Above:[2800,-.27,null,'scoop'],
    Coast:[11000,-.22,null,'scoop'],High:[37000,-.27,null,'scoop'],
    Thin:[90000,-.31,null,'scoop'],Stratosphere:[160000,-.29,null,'scoop'],
    Blue:[450000,-.38,null,'tide'],Pacific:[1150000,-.64,[-146,34,.49,-.9],'tide'],
    Horizon:[2170000,-.52,[-120,30,-.5,-.9],'ember'],Overhead:[2170000,-1.54,[-120,30,-.5,-.9],'ember'],
    Peak:[0,null,null,'tide'],South:[0,-.61,[150,-53,1.6,-.8],'tide'],
    Night:[0,.85,[140,-43,.04,-.73],'ember'],Return:[1]
  };
  const result={};
  for(const k of data?data.split(','):Object.keys(views)){
    const [size,pitch,where,tool,turn,pose]=views[k];
    const row=await ev(v=>setHeight(v),{size,pitch,where,tool,turn,pose});
    log('ALTITUDE',k,JSON.stringify(row));
    result[k]=row;
    assert(row.stable&&row.ratio===0&&row.standing);
    await snap(k,false,50);
  }
  logJSON('levels',result);
  if(result.Street&&result.Return)assert.deepEqual(result.Street,result.Return);
};

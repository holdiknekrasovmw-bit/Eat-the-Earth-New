// Keep the sight on one point. Compare pressure applied on the way in
// with pressure applied after the steel has entered the surface.
module.exports=async({load,page,ev,data,flags,log,logJSON,assert})=>{
  await load(true);
  await page.keyboard.press('m');
  await ev(()=>{
    const {world:w,route:r,game:g,lab:l,nav:n,camera:c,renderer}=lane;
    const canvas=renderer.domElement,start=w.orbit.remember();
    const h=g.hand;
    n.dismiss();l.stop();
    window.steer=async({id,early,late,touch,dt,wall,draw})=>{
      n.unlock();
      while(r.score.bites)g.undo();
      await g.reset();w.orbit.recall(start);n.dismiss();l.frame(0);l.stop();
      if(wall)n.setPose([19.41,1.42,19.60,19.37,1.31,19.93,57]);
      if(!r.extras.testGear()||!r.extras.equip(id))throw Error('equip '+id);
      g.ui.stats();
      for(let i=0;i<44;i++)lane.step(1/60);
      const q=c.quaternion.clone(),pt=g.pick(.5,.5).point.clone();
      const pointer=(name,x,y)=>canvas.dispatchEvent(new PointerEvent('pointer'+name,{
        pointerId:17,pointerType:touch?'touch':'mouse',isPrimary:true,button:0,buttons:name==='up'?0:1,
        clientX:innerWidth*.60+x,clientY:innerHeight*.5+y,bubbles:true,cancelable:true
      }));
      const waitForWorker=async()=>{
        const end=performance.now()+20000;
        while(g.active?.pending){
          if(performance.now()>end)throw Error('Cut worker timed out');
          await new Promise(ok=>setTimeout(ok,3));
        }
      };
      const sx=early*56,sy=-early*30,x=sx+late*49,y=sy+late*35;
      let b,tilted=false,rocked=false,lifted=false,turned=false,torn=false;
      let peak=0,reach=0,grip=4,dent=0,drift=0,view=0,rotation,lean,aim;
      pointer('down',0,0);
      for(let f=0;f<360&&(!b||g.active);f++){
        lane.step(dt);
        await waitForWorker();
        if(!g.active)continue;
        b=g.active;
        if(!tilted&&b.firm&&!b.touched){
          pointer('move',sx,sy);tilted=true;
        }
        if(b.touched&&!b.aim&&!rocked){
          pointer('move',x,y);rocked=true;
          aim={twist:b.twist,pull:b.pullBias,rockX:b.rockX,rockY:b.rockY};
        }
        if(!turned)drift=Math.max(drift,c.quaternion.angleTo(q));
        if(b.aim&&!lifted){lifted=true;rotation=h.handle.quaternion.toArray()}
        const age=b.age-b.sliceTime;
        if(lifted&&age>.125&&!turned){
          lean=h.handle.quaternion.toArray();
          pointer('move',x+93,y-21);
          view=c.quaternion.angleTo(q);turned=true;
          pointer('up',x+93,y-21);
        }
        if(h.hasFood)grip=Math.min(grip,b.aim.locked.filter(Boolean).length);
        if(b.torn)torn=true;
        peak=Math.max(peak,b.reaction.force);
        dent=Math.max(dent,b.reaction.dent);
        reach=Math.max(reach,h.joints.shoulder.distanceTo(h.joints.wrist));
        if(draw&&b.age<.68){
          lane.draw();await renderer.backend.device?.queue?.onSubmittedWorkDone();
        }
      }
      if(!turned)pointer('up',x,y);
      return {id,early,late,touch,tilted,rocked,lifted,turned,torn,rotation,lean,aim,grip,reach,peak,dent,drift,view,
        miss:b?.point.distanceTo(pt),paid:b?.paid,slip:b?.slip,done:!g.active,vol:r.here.events.at(-1)?.vol,
        n:r.score.bites,cal:r.score.cal};
    };
  });
  const results=[],failures=[];
  const angle=(a,b)=>a&&b?2*Math.acos(Math.min(1,Math.abs(a.reduce((s,v,i)=>s+v*b[i],0))))*180/Math.PI:0;
  const ids=data?data.split(','):require('./tool-slots.cjs').ids;
  for(const id of ids){
    const entries=[];
    for(const [early,late] of [[-1,0],[1,0],[0,-1],[0,1]]){
      const o=await ev(o=>steer(o),{id,early,late,touch:flags.includes('touch'),
        dt:flags.includes('slowFrames')?.05:1/60,wall:flags.includes('wall'),draw:flags.includes('render')});
      entries.push(o);results.push(o);
      if(!(o.tilted&&o.rocked&&o.lifted&&o.turned&&o.torn&&o.grip>0&&o.paid&&o.done&&o.n===1&&
           o.peak>0&&o.dent>0&&o.slip>.028&&o.reach<.424001&&o.drift<.0001&&o.view>.09&&o.miss<1e-6&&
           o.cal===Math.round(o.vol/3)))failures.push([id,early,late,'control']);
      if(!(Math.abs(o.aim?.twist-early*56/86)<1e-4&&Math.abs(o.aim?.rockX-late*49/62)<1e-4))
        failures.push([id,early,late,'steering']);
    }
    const [a,b,c,d]=entries;
    const approach=angle(a.rotation,b.rotation),pry=angle(c.lean,d.lean);
    log('WRIST',id,'degrees',+approach.toFixed(2),+pry.toFixed(2),'cm3',...entries.map(e=>+e.vol?.toFixed(2)));
    // Early steering changes the piece. The rocking stroke levers the
    // original cut loose without taking a second piece with it.
    if(!(approach>1&&pry>1&&Math.abs(c.vol-d.vol)<.001&&Math.abs(a.vol-b.vol)>.01))
      failures.push([id,'leverage']);
    logJSON('leverage',results);
  }
  assert.deepEqual(failures,[]);
};

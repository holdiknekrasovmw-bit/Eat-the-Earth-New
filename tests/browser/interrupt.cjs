// Interrupt the live interaction at increasingly late phases. Ray hits,
// material index data and scoring must survive every preview and Undo.
module.exports=async({load,ev,page,log,assert,logJSON})=>{
  await load(true);
  await page.keyboard.press('m');
  await ev(()=>{
    const {game:g,route:r,world:w,nav:n,lab:l,camera:c}=lane;
    const h=g.hand;
    n.dismiss();l.stop();
    const pose=w.orbit.remember();
    const step=async()=>{
      lane.step(1/60);
      while(g.active?.pending)await new Promise(resolve=>setTimeout(resolve,3));
    };
    const draw=async()=>{
      const p=c.position.clone(),q=c.quaternion.clone();
      lane.draw();
      await lane.renderer.backend.device?.queue?.onSubmittedWorkDone();
      if(!c.position.equals(p)||!c.quaternion.equals(q))throw Error('Camera changed during draw');
    };
    const valid=(cond,name)=>{if(!cond)throw Error(name)};
    const same=(before,after)=>before&&after&&before.point.distanceTo(after.point)<.0006;
    const records=[];
    window.interrupt=async({id,phase,wall,index})=>{
      await g.reset();n.dismiss();
      w.orbit.recall(pose);l.frame(0);l.stop();
      if(wall)n.setPose([19.41,1.42,19.60,19.37,1.31,19.93,57]);
      r.extras.testGear();r.extras.equip(id);g.ui.stats();
      for(let i=0;i<48;i++)await step();
      await draw();
      const before=g.pick(.5,.5);
      const saved=before.surface.geometry.index.array.slice();
      const original=before.surface.geometry.index.array;
      const unchanged=()=>saved.length===original.length&&saved.every((v,i)=>v===original[i]);
      const initial=JSON.stringify([r.here.volume,r.here.cal,r.here.size,r.here.picks]);
      valid(g.take(.5,.5),'unreachable');
      const b=g.active;
      let steps=0,checks=0;
      const reached=()=>({
        reach:b.age>=.164,press:b.reaction.dent>.003,split:b.aim,
        peel:b.reaction.broken,carry:b.age>.83,mouth:b.firstContact,
        withdraw:b.slip>.007,paid:b.paid
      })[phase];
      while(g.active&&steps++<240){
        await step();
        if(b.touched&&!b.aim&&b.reaction.dent){
          await draw();checks++;
          valid(unchanged(),'dirty indices');
          valid(same(before,g.pick(.5,.5)),'unstable aim');
          valid(!before.surface.children.some(o=>o.name==='Icing under pressure'),'stray preview');
        }
        if(reached())break;
      }
      valid(reached()&&b===g.active,'phase '+phase+' '+id);
      valid(!b.paid===(phase!=='paid'),'early payment');
      if(b.aim)valid(b.aim.locked.some(Boolean),'no real contact');
      if(b.paid)valid(b.taken&&b.slip>.028&&b.firstContact&&b.torn&&!h.hasFood&&r.score.bites===1,'invalid payment');
      else valid(r.score.bites===0&&r.score.cal===0,'premature award');
      await draw();
      const faces=b.pressedFaces||0;
      if(checks)valid(faces>0,'missing preview '+phase+' '+id);
      window.afterUndo=async()=>{
        for(let i=0;i<45;i++)await step();
        await draw();
        valid(!g.active&&!h.hasFood&&!h.lift.visible&&!h.lift.children.length,'visible leftover');
        valid(unchanged(),'index restore');
        valid(same(before,g.pick(.5,.5)),'hit restore '+phase+' '+id);
        valid(!before.surface.children.some(o=>o.name==='Icing under pressure'),'leaked mask');
        valid(r.score.bites===0&&r.score.cal===0&&initial===JSON.stringify([r.here.volume,r.here.cal,r.here.size,r.here.picks]),'progress restore');
        valid(h.eyeShift.value.length()<.0001,'eye shift');
        return {id,phase,wall,checks,faces,steps};
      };
    };
  });
  const rows=[],phases=['reach','press','split','peel','carry','mouth','withdraw','paid'];
  for(const [i,phase] of phases.entries()){
    const id=['dessert','plum','cherry','dessert','tongs','mint','ember','dessert'][i];
    await ev(x=>interrupt(x),{id,phase,wall:i%3===1,index:i});
    await page.keyboard.press('z');
    const result=await ev(()=>afterUndo());
    log('UNDO',result.id,result.phase,result.faces,result.checks);
    rows.push(result);
  }
  assert.equal(rows.length,phases.length);logJSON('undo',rows);
  // Deliberately remove the food after a valid pickup. A broken handoff
  // must restore the surface and return control without scoring a bite.
  await ev(()=>interrupt({phase:'carry',id:'dessert',wall:false}));
  const blocked=await ev(()=>{
    const {game,route}=lane,bit=game.active;
    game.hand.consume();
    for(let i=0;game.active&&i<120;i++)lane.step(1/60);
    return [!!game.active,!!bit.abandoned,route.score.bites,route.score.cal];
  });
  assert.deepEqual(blocked,[false,true,0,0]);
  await ev(()=>afterUndo());
  log('DISLODGED',blocked);
}

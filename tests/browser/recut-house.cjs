// Use the real painter, worker, contact physics, animation, GPU and Undo.
// The accelerated setup uses the same cutter but runs between measured swings.
module.exports=async({load,ev,log,logJSON,snap,assert,data})=>{
  await load(false,false,'&preview&size=1.1');
  const [chain='0+24+60',tools='scoop+pizza+ember',density='.105']=data&&data!=='_'?data.split(','):[];
  await ev(spacing=>{
    const {game,route,nav,camera,cuts}=lane,gear=route.extras;
    if(route.canSave||!gear.testGear())throw Error('Expected disposable preview');
    const house=cuts.tags.find(t=>t.name==='House 224');
    nav.step=()=>{};
    window.equipHouse=id=>{
      const body={dessert:1.1,plum:4.6,scoop:8.2,pizza:14,ember:28.72}[id];
      route.here.size=body;nav.grow(body,true);gear.recalc();
      if(gear.gear.current.id!==id&&!gear.equip(id))throw Error('Not equipped '+id);
      game.ui.stats();
      for(let j=0;j<40;j++)lane.step(1/60);
    };
    window.aimHouse=(i=-1)=>{
      const s=camera.bodySize,k=i<0?0:i;
      const x=-2.5+((k%11)-5)*spacing,z=-.56-Math.floor(k/11)*spacing;
      const at=(a,y,b)=>camera.position.clone().set(a,house.eave+y,b).applyMatrix4(house.frame);
      const anchor=at(i<0?-2.5:x,.45,i<0?-.77:z),d=camera.position.clone().set(0,.405,.25).transformDirection(house.frame);
      nav.setPose([...anchor.clone().addScaledVector(d,4).toArray(),...anchor.toArray(),62]);
      let h=game.pick(.5,.5);
      if(!h||h.bit?.tag!==house)throw Error('Missed house at '+i+' '+h?.surface.name);
      const p=h.point;
      nav.setPose([...p.clone().addScaledVector(d,.464*s).toArray(),...p.toArray(),62]);
      h=game.pick(.5,.5);
      if(!game.allowed(h)||h.bit?.tag!==house)throw Error('Missed roof '+i+' '+h?.surface.name);
      const objects=h.bit.root?.children||[];
      return {name:house.name,point:h.point.toArray(),slot:h.bit.slot,mesh:objects.length,tris:objects.reduce((n,m)=>n+(m.geometry.index?.count||0)/3,0),cuts:h.bit.cuts?.length||0};
    };
    window.primeHouse=async(n,limit)=>{
      equipHouse('dessert');
      for(let i=n;i<limit;i++){
        aimHouse(i);
        if(!game.take(.5,.5))throw Error('Missed starter cut '+i);
        const until=performance.now()+16000;
        for(let j=0;game.active&&j<260;j++){
          lane.step(1/60);
          while(game.active?.pending){
            if(performance.now()>until)throw Error('Pending '+i);
            await new Promise(resolve=>setTimeout(resolve,2));
          }
        }
        if(game.active||route.score.bites!==i+1)throw Error('No starter cut '+i+' '+route.score.bites);
      }
    };
    window.measureHouse=async()=>{
      const frames=[],frame=()=>new Promise(requestAnimationFrame);
      for(let i=0;i<15;i++){await frame();lane.step(1/60);lane.draw()}
      const start=performance.now();
      if(!game.take(.5,.5))throw Error('Could not start');
      const take=performance.now()-start,b=game.active;
      let last=start;
      for(let j=0;j<480;j++){
        await frame();
        const t=performance.now(),gap=t-last;
        last=t;
        lane.step(Math.min(gap/1000,.065));
        const u=performance.now();
        lane.draw();
        frames.push({at:t-start,gap,step:u-t,draw:performance.now()-u,pending:!!b.pending,held:!!game.hand.hasFood,paid:!!b.paid});
        if(!game.active)break;
      }
      if(!b.paid||game.active)throw Error('Cut failed');
      const peak=k=>+Math.max(...frames.map(f=>f[k])).toFixed(1);
      return {frames,take:+take.toFixed(1),cell:!!b.cell,ready:Math.round(frames.find(f=>!f.pending)?.at),held:Math.round(frames.find(f=>f.held)?.at),cal:route.here.events.at(-1).cal,
        step:peak('step'),draw:peak('draw'),gap:peak('gap'),p95:+frames.map(f=>f.gap).sort((a,b)=>a-b)[Math.floor(frames.length*.95)].toFixed(1)};
    };
  },+density);
  const rows=[];
  let n=0;
  for(const count of chain.split('+').map(Number)){
    for(;n<count;){
      const end=Math.min(count,n+20);
      await ev(([i,k])=>primeHouse(i,k),[n,end]);
      n=end;log('PRIMED',n);
    }
    if(n)logJSON('save'+n,await ev(()=>({version:4,here:lane.route.here})));
    for(const tool of tools.split('+')){
      const target=await ev(id=>{equipHouse(id);return aimHouse()},tool);
      log('AIM',JSON.stringify(target));
      if(n&&tool===tools.split('+')[0])await snap('Before'+n);
      const {frames,...summary}=await ev(()=>measureHouse());
      log('HOUSE',n,tool,JSON.stringify(summary));
      rows.push({n,tool,target,summary,frames});logJSON('house',rows);
      if(n)await snap('After'+n+tool);
      const result=await ev(()=>{lane.game.undo();lane.step(1/60);return lane.route.score.bites});
      assert.equal(result,count);
    }
  }
};

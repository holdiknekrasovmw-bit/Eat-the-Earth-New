// Grow after cutting the starter car. Time real frame callbacks at the
// same point on intact and previously carved paint, then check Undo.
module.exports=async({load,ev,assert,log,logJSON,data,snap})=>{
  await load(false,false,'&preview&size=1.1');
  const [n='24',area='wide',repeats='1',order]=data&&data!=='_'?data.split(','):[];
  const high=area==='roof';
  await ev(high=>{
    const {game:g,nav,route:r,cuts,camera:c}=lane;
    if(r.canSave||!r.extras.testGear())throw Error('Need a disposable preview');
    const car=cuts.tags.find(q=>q.plate==='EJX 624');
    if(!car)throw Error('Missing hatchback');
    nav.step=()=>{};
    window.equipCar=(id,size)=>{
      r.here.size=size;nav.grow(size,true);r.extras.recalc();
      if(r.extras.gear.current.id!==id&&!r.extras.equip(id))throw Error('Missing '+id);
      g.ui.stats();
      for(let i=0;i<50;i++)lane.step(1/60);
    };
    window.aimCar=(i=-1)=>{
      const big=i<0;
      const mx=[...car.rigs||[]][0]?.root.matrixWorld||car.frame;
      const x=big?.025:i%7*.105-.315;
      const z=(high?-.21:1.55)-(big?.04:Math.floor(i/7)*.101);
      const y=high?1.68:.79;
      const at=(x,y,z)=>c.position.clone().set(x,y,z).applyMatrix4(mx).toArray();
      nav.setPose([...at(x,y+(big?5.8:.45),z+(big?1.99:.155)),...at(x,y,z),56]);
      const h=g.pick(.5,.5);
      if(h?.bit?.tag!==car||!g.allowed(h))throw Error('Car out of reach '+i+' '+JSON.stringify([c.bodySize,c.position,h?.point,h?.surface.name]));
      const part=h.bit;
      return {point:h.point.toArray(),tris:part.root?.children.reduce((n,m)=>n+m.geometry.index.count/3,0),cuts:part.cuts.length};
    };
    window.primeCar=async i=>{
      aimCar(i);
      const timeout=performance.now()+12000;
      if(!g.take(.5,.5))throw Error('Missed small cut '+i);
      for(let f=0;g.active&&f<250;f++){
        lane.step(1/60);
        while(g.active?.pending){
          if(performance.now()>timeout)throw Error('Worker stalled at '+i);
          await new Promise(r=>setTimeout(r,3));
        }
      }
      if(g.active||r.score.bites!==i+1)throw Error('Small cut did not finish '+i);
    };
    window.sampleCar=async()=>{
      const frames=[],frame=()=>new Promise(requestAnimationFrame);
      for(let i=0;i<14;i++){await frame();lane.step(1/60);lane.draw()}
      const start=performance.now();
      if(!g.take(.5,.5))throw Error('Missed pizza cut');
      const b=g.active,take=performance.now()-start;
      const cell=!!b.cell;
      let previous=start;
      for(let i=0;i<300;i++){
        await frame();
        const t=performance.now(),gap=t-previous;
        previous=t;
        lane.step(Math.min(gap/1000,.065));
        const s=performance.now();
        lane.draw();
        const d=performance.now();
        frames.push({at:t-start,gap,step:s-t,draw:d-s,pending:!!b.pending,held:g.hand.hasFood,paid:b.paid});
        if(!g.active)break;
      }
      if(g.active||!b.paid)throw Error('Pizza cut did not finish');
      return {frames,take,cell,count:r.score.bites,cal:r.here.events.at(-1).cal,closed:!!b.bit.closed,prefit:!!b.prefit};
    };
  },high);
  const results=[];
  for(const cuts of order==='first'?[+n]:[0,+n]){
    if(cuts){
      await ev(()=>equipCar('dessert',1.1));
      for(let i=0;i<cuts;i++)await ev(i=>primeCar(i),i);
    }
    for(let run=0;run<+repeats;run++){
      const target=await ev(wide=>{
        equipCar('pizza',14);
        const extras=lane.route.extras;
        if(wide)for(let i=0;i<4;i++)extras.take('wide');
        return aimCar();
      },area==='wide');
      log('TARGET',area,JSON.stringify(target));
      if(cuts&&!run)await snap('Before');
      const sample=await ev(()=>sampleCar());
      if(area==='wide')assert(sample.cell);
      assert.equal(sample.count,cuts+1);assert(sample.cal>0);
      const {frames,take,cell,cal,closed}=sample;
      const peak=key=>Math.max(...frames.map(f=>f[key]));
      const step=frames.map(f=>f.step).sort((a,b)=>a-b);
      const round=n=>Math.round(n*10)/10;
      const summary={cuts,run,cell,cal,closed,prefit:sample.prefit,take:round(take),ready:Math.round(frames.find(f=>!f.pending)?.at),
        steps:frames.length,maxStep:round(peak('step')),p95Step:round(step[Math.floor(step.length*.95)]),
        maxDraw:round(peak('draw')),maxGap:round(peak('gap'))};
      log('PIZZA',JSON.stringify(summary));
      results.push({target,summary,frames});logJSON('car',results);
      if(cuts&&!run)await snap('After');
      const restored=await ev(wide=>{
        lane.game.undo();lane.step(1/60);
        if(wide)for(let i=0;i<4;i++)lane.route.extras.refund('wide');
        return lane.route.score.bites;
      },area==='wide');
      assert.equal(restored,cuts);
    }
  }
};

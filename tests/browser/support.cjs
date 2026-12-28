// Intersect the actual deformed cake vertices with the topmost metal
// triangles after a scoop settles. This also exercises the moving wrist.
module.exports=async({ev,assert,load,snap,log,logJSON,flags,data,page})=>{
  await load(true);
  await page.keyboard.press('m');
  await ev(()=>{
    const {game:g,route:r,nav:n,lab:l,world:w}=lane;
    l.stop();n.dismiss();
    const start=w.orbit.remember(),h=g.hand,f=h.fork;
    const step=async seconds=>{
      for(let i=0;i<Math.round(seconds*60);i++){
        lane.step(1/60);
        while(g.active?.pending)await new Promise(f=>setTimeout(f,2));
      }
    };
    window.begin=async({size,id,hold})=>{
      if(g.active)await step(2.4);
      while(r.score.bites)g.undo();
      await g.reset();n.dismiss();w.orbit.recall(start);
      l.frame(Math.log(size)/Math.log(l.cap));l.stop();
      const b=r.extras;
      if(!b.testGear()||!b.equip(id))throw Error('no tool');
      g.ui.stats();
      await step(.75);
      if(!g.take(.5,.5,hold))throw Error('missed');
      await step(hold?1.08:.927);
    };
    window.measureBottom=async(turn)=>{
      if(turn){
        w.orbit.look(.37,.082);await step(.067);
      }
      const b=g.active;
      if(!b?.cradle)return {missing:true};
      h.handle.updateWorldMatrix(true,true);
      const inverse=f.matrixWorld.clone().invert(),p=f.position.clone();
      let worst=-Infinity,deep=0,contact=0,n=0,edge;
      for(const mesh of b.bit.root.children){
        const m=inverse.clone().multiply(mesh.matrixWorld);
        const pos=mesh.geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          p.fromBufferAttribute(pos,i).applyMatrix4(m);
          const steel=h.metal(p.x,p.y);
          if(!steel)continue;
          const overlap=(steel.height-p.z)*.443;
          n++;
          if(overlap>worst){worst=overlap;edge=[p.x,p.y,p.z,steel.height].map(v=>+v.toFixed(2))}
          if(overlap>2)deep++;
          if(Math.abs(overlap)<2)contact++;
        }
      }
      return {n,deep,worst:+worst.toFixed(2),contact,edge,age:b.age,rest:b.cradle.offset.toArray()};
    };
  });
  const raw=[],ids=['mint','cherry','honey','scoop','tide','ember'];
  for(const size of (data?data.split(',').map(Number):[1,61,1300,1020000]))for(const id of ids){
    const hold=!flags.includes('tap');
    await ev(opt=>begin(opt),{size,id,hold});
    const rest=await ev('measureBottom(false)');
    if(size===1||flags.includes('detail')&&['tide','ember'].includes(id))await snap(id+size);
    const turn=await ev('measureBottom(true)');
    log('SEAT',size,id,rest.worst,rest.deep,rest.contact,rest.n,turn.worst,turn.deep,JSON.stringify(rest.edge));
    raw.push({id,size,rest,turn});
  }
  logJSON('support',raw);
  for(const {size,id,rest,turn} of raw)for(const p of [rest,turn]){
    const state=size+'× '+id+' '+JSON.stringify(p);
    assert(!p.missing&&p.n>0,state);
    assert(p.deep===0&&p.contact>0&&Math.abs(p.worst)<2,state);
  }
};

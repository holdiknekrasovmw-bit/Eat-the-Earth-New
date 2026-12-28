module.exports=async({page,ev,assert,load,log,file,logJSON})=>{
  const finish=await require('./offline.cjs')(page,7.1);
  await load(true);
  const takes=await ev(async()=>{
    const {game:g,world:w,route:r,nav:n,lab:l}=lane;
    l.stop();n.dismiss();g.sound.wake();
    // testGear toggles. Unlock the set once for the entire comparison.
    if(!r.extras.testing)r.extras.testGear();
    const out=[];
    for(const [id,t] of [['dessert',.20],['cherry',2.56],['ember',4.85]]){
      while(r.score.bites)g.undo();
      n.view(1);
      window.soundTime=t-.18;
      r.extras.equip(id);
      for(let i=0;i<31;i++)lane.step(1/60);
      window.soundTime=t;
      if(!g.take(.5,.5))throw Error('missed');
      const b=g.active,row={id,start:t};
      if(b.perks.tool!==id)throw Error('wrong tool for '+id);
      let nFrames=0;
      while(g.active&&nFrames++<160){
        window.soundTime=t+(nFrames-1)/60;
        lane.step(1/60);
        while(g.active?.pending)await new Promise(f=>setTimeout(f,3));
        for(const key of ['touched','pierced','aim','torn','firstContact','atMouth','paid'])if(b[key]&&!row[key])row[key]=window.soundTime;
      }
      out.push(row);
    }
    return out;
  });
  const result=await finish(file('bites','wav'));
  logJSON('audio',{...result,takes});
  log('PEAK',result.peak,'RMS',Math.max(...result.bins));
  for(const row of takes){
    for(const key of ['touched','pierced','aim','torn','firstContact','atMouth']){
      const i=Math.floor(row[key]*20);
      const volume=Math.max(...result.bins.slice(i,i+2));
      log('SOUND',row.id,key,+row[key].toFixed(3),volume);
      assert(volume>.0004);
    }
    assert(row.paid>row.atMouth&&row.atMouth>=row.firstContact);
  }
  assert(result.peak>.05&&result.peak<.99);
}

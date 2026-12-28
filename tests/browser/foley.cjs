// Render the real, paid strokes through the Web Audio graph. Recording
// follows the simulation clock even while geometry is in a worker.
const {ids}=require('./tool-slots.cjs');
module.exports=async({page,ev,assert,load,log,file,logJSON})=>{
  const finish=await require('./offline.cjs')(page,53);
  await load(true);
  const takes=await ev(async tools=>{
    const {game:g,lab,nav,route:r}=lane,audio=g.sound;
    lab.stop();nav.dismiss();audio.wake();
    if(!r.extras.testing)r.extras.testGear();
    const rows=[];
    for(const [t,name] of [[.22,'lift'],[1.03,'bite'],[1.84,'settle']]){
      window.soundTime=t;audio.intro(name);
    }
    for(const key of ['touch','pierce','cut','tear','chew','withdraw','swallow']){
      const fire=audio[key];
      audio[key]=(...args)=>{
        rows.at(-1).events.push([key,window.soundTime]);
        fire(...args);
      };
    }
    // Preserve the same tap and hold cases when keyboard order changes.
    const held=new Set(['mint','honey','tongs','tide','melon','icecream','golden','mute']);
    for(const [index,mode] of [...tools,'cancel','mute','resume'].entries()){
      const id=tools[index]||'dessert',start=2.57+2.8*index;
      const events=[];rows.push({id,start,mode,events});
      window.soundTime=start-.32;
      if(mode==='mute'||mode==='resume')audio.toggle();
      if(r.score.bites)g.undo();
      nav.view(1);r.extras.equip(id);
      for(let i=0;i<31;i++)lane.step(1/60);
      window.soundTime=start;
      if(!g.take(.5,.5,held.has(mode)))throw Error('missed '+id);
      const b=g.active;
      if(b.perks.tool!==id)throw Error('wrong tool for '+id);
      for(let j=0;j<156&&g.active;j++){
        window.soundTime=start+j/60;
        lane.step(1/60);
        while(g.active?.pending)await new Promise(done=>setTimeout(done,3));
        if(mode==='cancel'&&b.firstContact){g.stop();break}
      }
      rows.at(-1).paid=b.paid;
    }
    return rows;
  },['dessert',...ids]);
  const result=await finish(file('foley','wav'));
  logJSON('foley',{...result,takes});
  const bins=(from,to)=>result.bins.slice(Math.floor(from*20),Math.ceil(to*20));
  const level=(from,to)=>Math.max(...bins(from,to));
  assert(result.peak>.05&&result.peak<.99);
  for(const t of [.22,1.03,1.84])assert(level(t,t+.1)>.0004);
  for(const {mode,id,start,events,paid} of takes){
    const names=events.map(([key])=>key);
    const complete=['touch','pierce','cut','tear','chew','withdraw','swallow'];
    log(mode,paid,names.join(' '));
    assert.equal(paid,mode!=='cancel');
    assert.deepEqual(names,paid?complete:complete.slice(0,5));
    if(mode==='mute')assert.equal(level(start,start+2.36),0);
    else for(const [key,t] of events)assert(level(t,t+.16)>.0004,id+' silent '+key);
    if(!paid)assert.equal(level(events.at(-1)[1]+.31,start+2.3),0);
  }
  // The same forkful at the same contact point should vary in texture.
  const first=take=>bins(take.start+.34,take.start+1.83);
  assert.equal(first(takes[0]).length,first(takes[1]).length);
  assert.notDeepEqual(first(takes[0]),first(takes[1]));
  log('Peak',result.peak);
};

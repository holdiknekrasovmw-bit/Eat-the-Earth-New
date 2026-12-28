// One unbroken stroke into the filling exposed by the first forkful.
// The hand and street share the same optical zoom for drawing only. Run
// the normal solver at 120 Hz, showing every step once at 30 frames/s.
module.exports=async({load,ev,page,assert,log,flags,width,height,file,write,logJSON})=>{
  const record=flags.includes('record');
  await load(true);
  await page.keyboard.press('m');
  await page.addStyleTag({content:'#play,#dialog,#guide{display:none!important}'});
  const clip=record?await require('./encoder.cjs')(page,width,height,30):null;
  const info=await ev(async()=>{
    const {game:g,world:w,nav:n,camera:c,renderer,lab:l,route:r}=lane;
    n.dismiss();l.stop();l.frame(0);l.stop();
    const step=async()=>{
      lane.step(1/120);
      while(g.active?.pending)await new Promise(resolve=>setTimeout(resolve,3));
    };
    for(let i=0;i<72;i++)await step();
    if(!g.take(.5,.5))throw Error('opening forkful');
    for(let i=0;i<285;i++)await step();
    lane.draw();
    const h=g.pick(.5,.5);
    if(!h?.exposed||!g.take(.5,.5))throw Error('missing filling');
    const b=g.active;
    window.captureCut=async({i,draw})=>{
      await step();
      const t=i/120,phase=Math.min(1,Math.max(0,(t-.434)/.57));
      const k=phase**3*(10+phase*(-15+6*phase)),z=1+2.63*(1-k);
      if(draw){
        const cameras=[c,g.hand.camera];
        for(const m of cameras){
          const w=innerWidth*z,h=innerHeight*z;
          const across=.5+.022+.032*Math.sin(phase*Math.PI);
          m.setViewOffset(w,h,(w-innerWidth)*across,(h-innerHeight)*.493,innerWidth,innerHeight);
        }
        try{lane.draw();await renderer.backend.device?.queue?.onSubmittedWorkDone()}
        finally{for(const m of cameras)m.clearViewOffset()}
      }
      return {i,t,z,held:g.hand.hasFood,contact:!!b.touched,flex:b.reaction.tipFlex,depth:b.depth,
        dent:b.reaction.dent,rebound:b.rimTravel,tear:b.reaction.torn,homes:b.aim?.locked,
        taken:b.taken,slip:b.slip,paid:b.paid,bites:r.score.bites};
    };
    return {hit:h.point.toArray(),key:b.reaction.id,exposed:h.exposed,first:r.score.cal};
  });
  log('HIT',info);
  const labels=new Map([[0,'Opening'],[32,'Approach'],[41,'Yield'],[49,'Press'],[55,'Split'],[63,'Peel'],
    [72,'Lift'],[86,'Turn'],[113,'Reveal'],[144,'Offer'],[174,'Pull'],[226,'Return']]);
  const rows=[];
  for(let i=0;i<240;i++){
    const label=labels.get(i);
    const state=await ev(q=>captureCut(q),{i,draw:record||!!label});
    rows.push(state);
    if(label||record){
      const frame=await page.screenshot({type:'jpeg',quality:97,timeout:60000});
      if(label)write(file(label),frame);
      if(record)await clip.frame(frame);
    }
  }
  logJSON('press',rows);
  const max=k=>Math.max(...rows.map(s=>s[k]||0));
  log('TRACE',max('dent'),max('flex'),max('rebound'),max('tear'));
  assert(rows.at(-1).bites===2&&!rows.at(-1).held&&max('dent')>.002&&max('flex')>0&&max('rebound')>0);
  assert(rows.some(s=>s.held&&s.homes.some(Boolean)));
  assert(rows.every(s=>!s.paid||s.taken&&s.slip>.028));
  if(record)log('CLOSE',await clip.finish(file('slow','mp4')));
};

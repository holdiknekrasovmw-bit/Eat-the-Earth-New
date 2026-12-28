// Use the normal requestAnimationFrame loop, input listeners and Web Audio.
// Observe timing and actual contact without pausing to wait for the worker.
module.exports=async({load,page,ev,width,height,log,assert,logJSON,wait})=>{
  await load(false,true);
  await page.mouse.move(Math.floor(width*.5),Math.floor(height*.5));
  await ev(()=>{
    const {game:g,route:r}=lane;
    window.sampleStroke=()=>{
      const rows=[];
      window.liveRows=rows;
      const start=performance.now();
      let prev=start,started=false;
      const sample=()=>{
        const b=g.active,now=performance.now();
        if(b){
          const j=b.reaction;
          rows.push({ms:now-start,dt:now-prev,t:b.age,chew:b.chew,pressure:j.force,dist:b.depth,
            dent:j.dent,tines:j.tipFlex,flex:j.bend,rim:b.rimTravel||0,pressed:b.pressedFaces||0,
            rimFaces:b.rimFaces||0,preparedFaces:b.preparedFaces||0,
            firm:b.firm,touch:!!b.touched,pierced:!!b.pierced,ripped:!!b.torn,
            carrying:g.hand.hasFood,mouth:!!b.firstContact,eaten:!!b.taken,slip:b.slip,paid:!!b.paid,
            points:r.score.cal,pending:!!b.pending});
          started=true;
        }
        prev=now;
        if((b||!started)&&now-start<18000)requestAnimationFrame(sample);
        else window.liveDone=now-start;
      };
      window.liveDone=0;
      requestAnimationFrame(sample);
    };
  });
  const result=[];
  for(const [i,style] of ['click','hold','click again'].entries()){
    if(i){
      await page.keyboard.press('z');
      await page.waitForFunction('!lane.route.score.bites&&!lane.game.active');
      await wait(460);
    }
    await ev(()=>sampleStroke());
    if(style==='hold'){
      await page.mouse.down();
      await page.waitForFunction('lane.game.active?.aim');
      await wait(400);await page.mouse.up();
    }else await page.mouse.click(Math.floor(width*.5),Math.floor(height*.5));
    await page.waitForFunction('liveDone>0',null,{timeout:24000});
    const take=await ev(()=>({rows:liveRows,time:liveDone,cal:lane.route.score.cal,vol:lane.route.here.volume,
      n:lane.route.score.bites,empty:!lane.game.hand.hasFood,audio:lane.game.sound.context?.state}));
    const {rows}=take,peak=k=>Math.max(...rows.map(r=>r[k]||0));
    const stages=['touch','pierced','carrying','ripped','mouth','paid'].map(k=>rows.find(r=>r[k])?.ms);
    const d=rows.map(q=>q.dt).sort((a,b)=>a-b);
    const metrics={style,frames:d.length,duration:Math.round(take.time),p50:Math.round(d[Math.floor(d.length*.5)]),p95:Math.round(d[Math.floor(d.length*.95)]),
      stages:stages.map(Math.round),cal:take.cal,audio:take.audio,dent:Math.round(1e4*peak('dent'))/10,
      preparedFaces:peak('preparedFaces'),rimFaces:peak('rimFaces'),
      rim:Math.round(1e4*peak('rim'))/10,tines:Math.round(1e5*peak('tines'))/100};
    log('CADENCE',JSON.stringify(metrics));
    result.push({style,...take});logJSON('cadence',result);
    assert.equal(take.n,1);
    assert(take.empty&&take.cal===Math.round(take.vol/3));
    assert(stages.every((t,i)=>t!=null&&(!i||t>=stages[i-1])));
    assert(rows.some(q=>q.firm)===(style==='hold'));
    assert(rows.every(q=>!q.points||q.paid&&q.eaten&&q.slip>.028&&!q.carrying));
    assert(peak('dent')>.003&&peak('pressed')>0&&peak('tines')>0&&peak('rim')>0);
  }
  assert(Math.abs(result[0].vol-result[2].vol)<.0001);
  assert(result[1].vol>result[0].vol);
};

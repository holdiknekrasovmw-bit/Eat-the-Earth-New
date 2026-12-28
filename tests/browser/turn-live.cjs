// The real animation loop, native mouse events and browser storage. The
// optional preview case also covers browsers without pointer lock.
module.exports=async({page,load,ev,width,height,log,assert,wait,snap,data})=>{
  const preview=data.includes('preview'),held=data.includes('hold');
  if(preview)await page.addInitScript(()=>{
    Object.defineProperty(HTMLCanvasElement.prototype,'requestPointerLock',{value:undefined});
  });
  await load(false,true);
  await page.keyboard.press('m');
  await page.mouse.move(width*.5,height*.5);
  await ev(()=>{
    const {game:g,route:r,camera:c}=lane;
    const q=c.quaternion.clone(),last=q.clone();
    const m=window.turnLog={carried:0,turn:0,delay:0,endDrift:0,elapsed:0,fork:false,arrived:false};
    let start=performance.now(),ready=0;
    const tick=()=>{
      const b=g.active,angle=q.angleTo(c.quaternion);
      if(b?.aim&&!b.paid&&g.hand.hasFood){
        ready||=performance.now();m.carried++;
        m.turn=Math.max(m.turn,angle);
        if(b.looked&&!m.fork){
          m.delay=performance.now()-ready;
          m.fork=true;
        }
        if(b.atMouth)m.arrived=true;
        last.copy(c.quaternion);
      }
      if(r.score.bites){
        m.endDrift=Math.max(m.endDrift,c.quaternion.angleTo(last));
        if(!b){m.elapsed=performance.now()-start;return}
      }
      if(performance.now()-start<30000)requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  if(held)await page.mouse.down();
  else await page.mouse.click(width*.5,height*.5);
  const until=js=>page.waitForFunction(js,null,{timeout:16000});
  await until('turnLog.carried>0');
  await page.mouse.move(width*.78,height*.41,{steps:5});
  if(held)await page.mouse.up();
  await until('turnLog.elapsed>0');
  const live=await ev(()=>{
    const {route:r,game:g,nav:n}=lane;
    const stored=JSON.parse(localStorage.getItem('earth-cake.scale.v1'));
    return {...turnLog,locked:!!document.pointerLockElement,focused:n.focused,
      stored:stored.count,n:r.score.bites,vol:r.here.events[0].vol,cal:r.score.cal,pts:r.extras.available,
      empty:!g.hand.hasFood};
  });
  log('LIVE',JSON.stringify(live));
  assert(live.empty&&live.fork&&live.arrived&&live.focused&&live.turn>.24);
  assert(live.endDrift<.004,'Camera drifted after the first bite');
  if(preview)assert(!live.locked);
  assert.equal(live.stored,1);assert.equal(live.pts,1);
  assert.equal(live.n,1);assert.equal(live.cal,Math.round(live.vol/3));
  await page.keyboard.press('u');
  await until('lane.game.ui.open&&!document.pointerLockElement&&!lane.nav.focused');
  const click=id=>page.locator('#'+id).click({timeout:3200});
  await click('wide-pin');await wait(450);
  assert.equal(await ev('lane.route.extras.levels.wide'),1);
  await snap('jaw',false);
  await click('wide-sub');if(await page.locator('#extraGroup').isVisible())await click('extraGroup');await click('press-pin');
  await click('resumeBites');
  await until('!lane.game.ui.open');
  await page.reload({waitUntil:'domcontentloaded'});
  await until('window.lane?.ready');
  const result=await ev('({cal:lane.route.score.cal,n:lane.route.score.bites,picks:lane.route.here.picks,free:lane.route.extras.available})');
  assert.deepEqual(result,{cal:live.cal,n:1,picks:['press'],free:0});
  log('LOADED',JSON.stringify(result));
};

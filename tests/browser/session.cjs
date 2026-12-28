// Resume a played checkpoint with several owned tools. Run the animation
// loop through a new saved page, undo in that page, and play on.
const {join}=require('node:path');
module.exports=async({page,ev,assert,load,wait,snap,log,read,dir,data})=>{
  const {here,version}=JSON.parse(read(join(dir,data+'.json'),'utf8'));
  const key='earth-cake.scale.v1';
  await page.addInitScript(({seed,key})=>{
    if(location.protocol==='file:'&&!sessionStorage.getItem('seeded')){
      localStorage.setItem(key,seed);
      sessionStorage.setItem('seeded','yes');
    }
    window.snapshot=()=>{
      const {route:r,game:g,world:w,camera:c}=lane,v=r.here;
      const save=JSON.parse(localStorage.getItem(key));
      return {bites:r.score.bites,stored:save.count,pages:save.pages.length,
        tool:r.extras.gear.current.id,selected:r.here.fork,town:v.townSeconds,
        free:r.extras.available,perks:v.picks.join(),height:v.size,time:v.seconds,cal:v.cal,
        savedTime:save.here.seconds,can:r.canSave,running:!!g.active,down:w.orbit.pitch,
        eye:c.position.toArray(),under:w.orbit.ground,pending:!!g.active?.pending};
    };
  },{seed:JSON.stringify({version,here}),key});
  await load(false,true);
  const status=()=>ev('snapshot()');
  const first=await status();
  log('START',first);
  assert(first.bites===here.events.length&&first.can&&first.down<-1.45);
  await page.keyboard.press('m');
  await page.keyboard.press('u');
  const [sub,add]=await ev(()=>{
    const b=lane.route.extras,ids=Object.keys(b.levels);
    const spend=ids.find(id=>b.levels[id]<b.ceiling);
    const refund=ids.reverse().find(id=>id!==spend&&b.levels[id]);
    return [refund,spend];
  });
  assert(sub&&add);
  for(const [id,operation] of [[sub,'sub'],[add,'add']]){
    const side=['wide','quick','stride'].includes(id)?'baseGroup':'extraGroup';
    if(await page.locator('#'+side).isVisible())await page.locator('#'+side).click();
    await page.locator('#'+id+'-'+operation).click();
  }
  await page.locator('#tab-forks').click();
  assert.equal(await page.locator('#tryTools').count(),0);
  const wanted=first.tool==='plum'?'honey':'plum';
  await page.locator('#use-'+wanted).click();
  await page.locator('#resumeBites').click();
  const spending=await status();
  assert(spending.perks!==first.perks&&spending.free===first.free);
  assert(spending.tool===wanted&&spending.selected===wanted);
  const finalCount=192*(first.pages+1)+44;
  await page.keyboard.down('w');
  let last=first,stalls=0,strokes=0;
  for(let t=0;last.bites<finalCount&&t<720;t++){
    if(!last.running){
      await page.keyboard.up('e');await page.keyboard.down('e');strokes++;
    }
    await wait(1000);
    const next=await status();
    assert(next.can&&next.bites===next.stored&&next.time>=last.time);
    if(next.bites!==last.bites&&next.bites%12===0){
      log('WALK',next.bites,next.pages,next.height,next.time,strokes);
      if(next.bites===first.bites+12)await snap('walking',false);
    }
    stalls=next.bites===last.bites?stalls+1:0;
    if(stalls===9)await snap('stuck',false);
    assert(stalls<24,'Hold stalled');
    last=next;
  }
  await page.keyboard.up('e');await page.keyboard.up('w');
  await page.waitForFunction('!lane.game.active');
  const crossed=await status();log('SAVED',crossed);
  assert(crossed.bites>=finalCount&&crossed.pages>first.pages);
  assert(crossed.time>first.time+1.3*(crossed.bites-first.bites));
  assert(crossed.height>first.height&&crossed.cal>first.cal);
  const looks=await ev('lane.route.here.events.slice(-6).map(e=>e.cal)');
  for(let i=0;i<6;i++)await page.keyboard.press('z');
  const reverted=await status();log('UNDO',reverted);
  assert(reverted.bites===crossed.bites-6&&reverted.bites===reverted.stored);
  // Large bites put calories beyond the last exactly representable integer.
  const rounding=Number.EPSILON*crossed.cal*(looks.length+1);
  assert(Math.abs(reverted.cal+looks.reduce((a,b)=>a+b,0)-crossed.cal)<=rounding);
  assert(reverted.time>=crossed.time&&reverted.pages===crossed.pages);
  await page.keyboard.press('e');
  await page.waitForFunction('!lane.game.active');
  const after=await status();
  assert(after.bites===reverted.bites+1&&after.stored===after.bites);
  await page.keyboard.press('g');await wait(480);await snap('time',false);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction('window.lane?.ready');
  const loaded=await status();log('BACK',loaded);
  assert(loaded.can&&loaded.bites===after.bites&&loaded.stored===loaded.bites);
  assert(loaded.height===after.height&&loaded.cal===after.cal);
  assert(loaded.perks===spending.perks&&loaded.time>=after.savedTime);
  assert(loaded.town>=after.town&&loaded.tool===wanted&&loaded.selected===wanted);
  await snap('loaded',false,730);
};

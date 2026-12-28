// One quick tap for each utensil. Keep the same headlight, seed, size
// and aim, without a rank between samples. Check the drop timing at 60 Hz.
const {ids,shortcuts}=require('./tool-slots.cjs');
module.exports=async({page,ev,load,log,snap,assert,logJSON})=>{
  await load(true);
  await page.locator('#allTools').click();
  await page.locator('#resumeBites').click();
  const step=frames=>ev(async frames=>{
    const {game:g,route:r}=lane;
    for(let i=0;i<frames;i++){
      while(g.active?.pending)await new Promise(resolve=>setTimeout(resolve,3));
      lane.step(1/60);
    }
    const event=r.here.events[0],h=g.hand;
    return {id:h.fork.item.id,held:g.active?.held,age:g.active?.age,active:!!g.active,
      drip:h.scene.getObjectByName('Ladle drizzle')?.visible,
      n:r.score.bites,vol:event?.vol,cal:event?.cal,seed:event?.seed};
  },frames);
  await ev(()=>lane.nav.dismiss());
  const portions=[];
  for(const id of ids){
    await page.keyboard.press(shortcuts[id]);
    const before=await step(90);
    assert.equal(before.id,id);assert(!before.n&&!before.drip);
    assert(await ev('lane.game.take(.5,.5,false)'));
    const lift=await step(50);
    assert.equal(lift.id,id);
    assert.equal(lift.drip,id==='tide',id+' pour');
    if(['scoop','melon','tide','pizza','ember','icecream'].includes(id))await snap(id+'Lift');
    const load=await step(12);
    assert(load.active);
    if(id==='tide')await snap(id+'Drop');
    const paid=await step(150);
    assert.equal(paid.n,1);assert(!paid.active&&!paid.drip);
    assert.equal(paid.cal,Math.round(paid.vol/3));
    if(portions.length)assert.equal(paid.seed,portions[0].seed);
    log('PAID',id,paid.vol,paid.cal);
    portions.push(paid);
    await page.keyboard.press('z');await step(30);
  }
  assert.equal(new Set(portions.map(e=>e.vol)).size,ids.length);
  logJSON('portions',portions);
};


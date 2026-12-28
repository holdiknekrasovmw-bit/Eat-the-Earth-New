// Seed just the running score. Finish a real serving on the starter car,
// then undo it. Never change a player's saved game.
module.exports=async({ev,load,log,assert,snap,page})=>{
  await load(false,false,'&skipmenu');
  const milestones=[['cherry',25e3],['honey',125e3],['plum',2e6],['tongs',6e6],
    ['scoop',20e6],['melon',52e6],['tide',140e6],['pizza',450e6],['ember',2.5e9],
    ['icecream',23e9],['whisk',400e9],['star',4e12],['golden',150e12]];
  await ev(()=>{
    const {route,nav}=lane;
    if(route.canSave||route.guest||route.extras.testing||route.score.bites)throw Error('Expected a disposable new game');
    nav.dismiss();
    route.extras.equip('dessert');
  });
  for(const [index,[id,goal]] of milestones.entries()){
    const result=await ev(async([id,goal])=>{
      const {game,route}=lane,{here,extras,score}=route,{gear}=extras;
      const label=()=>document.getElementById('toolStatus').textContent;
      here.cal=goal-1;
      extras.recalc();game.ui.stats();
      if(gear.next?.id!==id||extras.equip(id))throw Error('Wrong lock at '+here.cal);
      const start=performance.now();
      if(!game.take(.5,.5))throw Error('Missed the car');
      for(let i=0;i<360;i++){
        lane.step(1/60);
        while(game.active?.pending){
          if(performance.now()-start>8000)throw Error('Timed out during cut');
          await new Promise(r=>setTimeout(r,5));
        }
      }
      if(game.active||score.bites!==1||score.cal!==goal-1+here.events[0].cal)throw Error('Bad credit');
      return {id,cal:score.cal,added:here.events[0].cal,tool:gear.current.id,
        latest:gear.latest?.id,next:gear.next?.id??null,status:label()};
    },[id,goal]);
    log('Crossing',JSON.stringify(result));
    assert.equal(result.latest,id);
    assert.equal(result.tool,'dessert');
    assert.equal(result.next,milestones[index+1]?.[0]??null);
    if(id==='icecream'){
      assert.equal(result.status,'Whisk · 400B calories');
      await page.keyboard.press('f');
      await page.mouse.move(1,1);
      await page.locator('[data-tool="whisk"]').focus({timeout:4000});
      await snap('Whisk',false,450);
      assert.match(await page.locator('#inspection').innerText(),/23B \/ 400B/);
      await page.keyboard.press('f');
    }
    const undo=await ev(()=>{
      lane.game.undo();lane.step(1/60);
      const {extras,score}=lane.route;
      return [extras.gear.next?.id,score.cal,score.bites];
    });
    assert.deepEqual(undo,[id,goal-1,0]);
  }
};

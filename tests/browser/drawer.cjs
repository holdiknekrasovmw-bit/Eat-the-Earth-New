// Full UI and geometry check in the separate no-save build.
const {ids:items}=require('./tool-slots.cjs');
module.exports=async({page,ev,assert,load,snap,log,width,height})=>{
  await load(true);
  const press=k=>page.keyboard.press(k),click=id=>page.locator('#'+id).click();
  await press('m');await click('playHere');
  await ev(()=>{
    const {game:g,route:r,world:w,nav:n}=lane;
    window.waitBite=async(seconds)=>{
      for(let i=0;i<seconds-.0001;i+=1/60){
        if(g.active?.pending)while(g.active?.pending)await new Promise(f=>setTimeout(f,4));
        lane.step(1/60);
      }
      const b=g.active,hand=g.hand,f=hand.fork;
      return {name:f.name,span:f.rails[0][8].distanceTo(f.rails[3][8]),length:f.rails[0][0].distanceTo(f.rails[0][12]),pinned:b?.aim?.locked?.filter(Boolean).length,
        n:r.score.bites,s:r.here.size,trial:r.extras.testing,cal:r.score.cal,available:r.extras.available,active:!!b,
        item:r.extras.gear.current.id,vol:r.here.events.at(-1)?.vol,depth:b?.stroke?.plunge||1,
        tempo:b?.perks?.tempo,width:b?.perks?.width,actual:b?.bit?.volume};
    };
    window.fitScreen=()=>{
      const c=document.querySelector('#contents');
      const buttons=[...document.querySelectorAll('#play > button, .row, #height')].filter(e=>e.offsetWidth&&getComputedStyle(e).visibility==='visible'&&getComputedStyle(e).opacity!=='0');
      const boxes=buttons.map(b=>({id:b.id||b.className,r:b.getBoundingClientRect()})),overlap=[];
      if(!g.ui.open)for(const [i,{id,r:a}] of boxes.entries())for(const {id:j,r:b} of boxes.slice(i+1)){
        if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)overlap.push([id,j]);
      }
      return {overflow:c.scrollWidth-c.clientWidth,y:c.scrollHeight-c.clientHeight,overlap};
    };
    n.dismiss();
  });
  const state=(s=.05)=>ev('waitBite('+s+')'),layout=()=>ev('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(fitScreen()))))');
  await state(.55);await snap('start');await press('u');await snap('before');
  assert.equal(await page.locator('#wide-add').isDisabled(),true);
  await click('tab-forks');await snap('goals');
  assert.equal(await page.locator('.utensil.pending').count(),12);
  assert.deepEqual(await ev(()=>[...document.querySelectorAll('.utensil:not(.pending)')].map(row=>row.dataset.tool)),['dessert','mint']);
  await click('tryTools');assert.equal(await page.locator('.utensil.pending').count(),0);
  await click('use-honey');await state();await snap('unlocked');
  assert.equal((await state()).available,48);
  await click('tab-upgrades');
  for(const id of ['wide','quick','stride'])await click(id+'-add');
  assert.equal(await page.locator('#tab-parts').count(),0);
  for(const id of ['press','switch','layers'])await click(id+'-add');
  await state();await snap('skills');
  for(const [w,h] of [[320,660],[375,812],[438,738],[530,820],[710,425],[1024,640],[1104,690],[1368,765]]){
    await page.setViewportSize({width:w,height:h});
    const skills=await layout();await click('tab-forks');
    const drawer=await layout();
    if(w===375||w===1104)await snap(w+'gear');
    await click('resumeBites');await state(.1);
    const hud=await layout();if(w===375)await snap('phone');
    log('FIT',w,skills,drawer,hud);
    assert(!hud.overlap.length);assert(skills.overflow<=1&&drawer.overflow<=1);
    if(w>=1104)assert(drawer.y<4&&skills.y<4);
    await press('u');
  }
  await page.setViewportSize({width,height});
  await click('tab-forks');
  const names=new Set(),results=[];
  for(const [i,item] of items.entries()){
    await click('use-'+item);await click('resumeBites');const before=await state(.38);
    assert.equal(before.item,item);names.add(before.name);
    await snap(item);assert(await ev('lane.game.take(.5,.5,true)'));
    const piercing=await state(.77);
    assert(piercing.pinned>0,'No actual tool contact at '+item);
    await snap(item+'Bite');await press('q');
    assert.equal((await state()).item,item,'An equipped tool moved during a bite');
    const after=await state(3.2);
    assert.equal(after.n,1);assert.equal(after.item,items[(i+1)%items.length]);
    assert(after.vol>0&&after.cal===Math.round(after.vol/3));
    results.push([item,before.span,before.length,piercing.depth,piercing.width,piercing.tempo,after.vol]);
    await press('z');await state(.3);await press('u');await click('tab-forks');
  }
  assert.equal(names.size,items.length);
  assert(results[2][5]>results[0][5]*1.27);
  assert(results[3][4]>results[0][4]*1.17);
  assert(results[4][3]>results[0][3]*1.69);
  log('BITE MEASUREMENTS',JSON.stringify(results));
  await click('tryTools');await click('resumeBites');
  const ended=await state(.3);
  assert(!ended.trial&&ended.n===0&&ended.item==='dessert'&&ended.available===0);
  assert(!await ev('lane.route.canSave||localStorage.getItem("earth-cake.scale.v1")'));
  await snap('normal');
};

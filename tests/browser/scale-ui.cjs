// Exercise the actual slider, keyboard, world panel and full-height walk.
module.exports=async({page,ev,load,assert,log,snap,width,height})=>{
  await load(true);
  const issues=[];
  await page.keyboard.press('m');
  const seek=async k=>{
    const input=page.locator('#testRange');
    await input.fill(String(k));
    return ev(()=>{
      for(let i=0;i<23;i++)lane.step(1/30);
      const read=id=>document.getElementById(id).textContent;
      return {height:lane.nav.eyeHeight,size:read('testSize'),eyes:read('testEye'),hud:read('scale'),safe:!lane.route.canSave};
    });
  };
  const first=await seek(0);
  await snap('entry');
  assert(first.height<2&&first.safe&&first.eyes.includes(' m'));
  await page.locator('#watch').click();
  await ev('lane.step(.05);lane.step(.05)');
  assert(await ev('lane.camera.bodySize>1'));
  await page.locator('#watch').click();
  for(const k of [3840,7630,9750,10000]){
    const s=await seek(k);log('SLIDER',k,JSON.stringify(s));
    assert.equal(s.size,s.hud);
    if(k===10000)assert.equal(s.eyes,'Eye height 596 km');
  }
  for(const [w,h] of [[width,height],[1024,768],[971,780],[768,900],[664,350],[421,740],[390,844],[375,740],[360,690],[320,640]]){
    await page.setViewportSize({width:w,height:h});
    for(const id of ['lab','book','longLabels']){
      if(id==='longLabels'){
        // Stress the longest real labels together in the isolated test.
        await seek(9890);
        await ev(()=>{
          document.getElementById('cal').textContent='99.9Qa';
          document.getElementById('count').textContent='20/20';
        });
      }
      if(id==='book')await page.keyboard.press('g');
      const problems=await ev(id=>{
        const selectors=id==='book'?['.growthTile strong','.eyeLevel','.planetSpan','#goBack']:
            ['#testSize','#testEye','#testRange','#playHere','#watch','#allTools','#walkEarth','#height','#atlas','#choose','#utensils','#score','#cookbook','#menu','#undo','#sound'];
        const errors=[],shown=[];
        for(const selector of selectors){
          const el=document.querySelector(selector);if(!el)continue;
          const b=el.getBoundingClientRect();if(!b.width||!b.height)continue;
          if(b.right>innerWidth+.5||b.left<-.5||el.scrollWidth>el.clientWidth+1)errors.push([selector,b.left,b.right,el.scrollWidth,el.clientWidth]);
          for(const [q,a] of shown)if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)errors.push([q,selector,'overlap']);
          shown.push([selector,b]);
        }
        return errors;
      },id);
      if(problems.length)issues.push([w,id,problems]);
      if(id==='book'){
        assert((await page.locator('.planetSpan').textContent()).includes('12,742 km'));
        assert((await page.locator('.eyeLevel').textContent()).includes('596 km'));
      }
      if(id==='longLabels'||[width,664,390,320].includes(w))await snap(id+w,true,180);
      if(id==='book')await page.locator('#goBack').click();
      if(id==='longLabels'){
        await seek(10000);
        await ev('lane.game.ui.stats()');
      }
    }
  }
  await page.setViewportSize({width,height});
  await page.locator('#walkEarth').click();
  assert(await ev('lane.camera.bodySize>3300000&&document.querySelector("#sizeLab").hidden'));
  await page.keyboard.press('f');
  await page.locator('#tryTools').click();
  await page.locator('#use-ember').click();
  await page.mouse.move(1,1);
  await snap('planettools',true,260);
  assert.equal(await page.locator('.utensil.selected').getAttribute('data-tool'),'ember');
  assert.equal(await page.locator('#inspection h3').innerText(),'Steel shovel');
  assert.equal(await page.locator('#inspection .toolLength').textContent({timeout:3000}),'1,245 km');
  await page.locator('#resumeBites').click();
  assert(!await ev('lane.route.canSave'));
  log('ISSUES',JSON.stringify(issues));
  assert.deepEqual(issues,[]);
};

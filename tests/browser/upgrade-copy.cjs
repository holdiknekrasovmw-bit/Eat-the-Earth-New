// Start on the street with no save. Spend the first point, then refund
// and reuse it to compare the effects on the same scoop.
module.exports=async({page,ev,load,snap,assert,log,width,height,data})=>{
  const click=id=>page.locator('#'+id).click({timeout:4000});
  const text=id=>page.locator('#'+id).textContent();
  await load();
  assert.equal(await text('district'),'First scoop');
  await page.keyboard.press('e');
  await ev(async()=>{
    for(let j=0;j<155;j++){
      lane.step(1/60);
      while(lane.game.active?.pending)await new Promise(resolve=>setTimeout(resolve,5));
    }
  });
  assert.equal(await ev('lane.route.extras.available'),1);
  await page.keyboard.press('u');
  const cards=await page.locator('.skill').allTextContents();
  assert.equal(cards.length,6);
  assert.doesNotMatch(cards.join(' '),/\bbit(?:es?|ing)\b/i);
  assert.match(await text('press-hint'),/thicker/);
  assert.match(await text('layers-hint'),/exposed/);
  for(const [id,stat] of Object.entries({wide:'9% width',quick:'12% speed',stride:'27% speed',switch:'6% width',layers:'18% depth',press:'15% depth'})){
    await click(id+'-add');
    assert.equal(await text(id+'-gain'),'+'+stat);
    if(id==='press'){
      assert.match(await text('press-hint'),/Hold for \+18% depth/);
      await page.mouse.move(1,1);
      await snap('upgrades',false,360);
    }
    await click(id+'-sub');
    assert.doesNotMatch(await text('press-hint'),/18%/);
    assert.equal(await ev('lane.route.extras.available'),1);
  }
  await click('tab-places');
  assert.match(await page.locator('#contents').innerText(),/Widest piece/);
  await click('tab-preferences');
  await click('controls');
  assert.match(await page.locator('#contents').innerText(),/Cancel or undo a scoop/);
  await click('backSettings');
  await click('tab-upgrades');
  if(data!=='languages')return;
  await click('press-add');
  const issues=[];
  for(const [w,h] of [[320,568],[320,610],[390,844],[568,320],[600,350],[667,375],[768,1024],[1024,640],[width,height]]){
    await page.setViewportSize({width:w,height:h});
    const results=await ev(()=>{
      const {languages,installLanguage}=globalThis.__cakeShared.locale;
      const failures=[];
      for(const lang in languages){
        installLanguage(new URLSearchParams({lang}));
        const hint=document.getElementById('press-hint').textContent;
        if(!hint.includes('18') || (lang!=='en' && hint.includes('Hold for')))failures.push([lang,hint]);
        const first=document.getElementById('baseGroup');
        for(const side of first.offsetWidth?[first,document.getElementById('extraGroup')]:[null]){
          side?.click();
          for(const el of document.querySelectorAll('.skill')){
            if(!el.offsetWidth)continue;
            const parts=el.querySelectorAll('.skillFace,h3,strong,p,.skillFoot');
            const over=[...parts].filter(e=>e.scrollWidth>e.clientWidth+1);
            const face=parts[0].getBoundingClientRect(),foot=parts[4].getBoundingClientRect();
            const span=Math.max(foot.bottom,parts[3].getBoundingClientRect().bottom)-Math.min(face.top,foot.top);
            if(over.length||span>el.offsetHeight+1)
              failures.push([lang,el.dataset.skill,over.map(e=>e.tagName),Math.round(span-el.offsetHeight)]);
          }
        }
      }
      installLanguage(new URLSearchParams('lang=en'));
      return failures;
    });
    log(w,h,JSON.stringify(results));
    if(results.length)issues.push([w,h,results]);
  }
  assert.deepEqual(issues,[]);
};

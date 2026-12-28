// Test the same upgrade panel with the real and isolated save rules.
// Check that each leader still terminates at its pin and associated card,
// including a narrow phone, short landscape, keyboard and reduced motion.
module.exports=async({page,ev,assert,load,snap,log,width,height,wait})=>{
  const click=id=>page.locator('#'+id).click({timeout:3400}),key=k=>page.keyboard.press(k);
  const count=id=>ev(id=>lane.route.extras.levels[id],id);
  const contents=()=>page.locator('#contents').innerText();
  const visible=async id=>assert(await page.locator('#'+id).isVisible(),id);
  const settle=async(ms=440)=>{await page.mouse.move(0,0);await wait(ms)};
  await load(false);await key('m');
  assert.equal(await page.locator('#progress').textContent(),'+1 point');
  await key('u');
  assert.equal(await page.locator('#tryTools').count(),0);
  assert.equal(await page.locator('#resumeBites').innerText(),'Keep eating');
  assert.equal(await page.locator('.skill').count(),6);
  await visible('wide-pin');
  assert(await page.locator('#wide-pin').isDisabled());
  assert((await contents()).includes('First scoop'));
  assert.doesNotMatch(await contents(),/\bbites?\b/i);
  await click('resumeBites');await key('e');
  await ev(async()=>{
    for(let j=0;j<155;j++){
      lane.step(1/60);
      while(lane.game.active?.pending)await new Promise(resolve=>setTimeout(resolve,5));
    }
  });
  assert.equal(await ev('lane.route.extras.available'),1);
  assert.equal(await page.locator('#progress').textContent(),'1.4×');
  await snap('first');
  await key('u');await click('wide-pin');assert.equal(await count('wide'),1);
  assert.equal(await page.locator('#wide-gain').textContent(),'+9% width');
  assert.equal(await page.locator('#wide-tier').textContent(),'Next +12%');
  assert(await page.locator('#stride-add').isDisabled());
  await click('wide-sub');await page.locator('#quick-pin').focus();await key('Enter');
  assert.equal(await count('quick'),1);assert.equal(await page.locator('#tab-parts').count(),0);
  assert(await page.locator('#layers-pin').isDisabled());
  await click('tab-upgrades');await click('quick-sub');assert.equal(await page.locator('#tab-parts').count(),0);
  await click('layers-pin');assert.equal(await count('layers'),1);
  await key('f');await visible('tab-forks');assert((await contents()).includes('Tools'));
  await key('b');assert((await contents()).includes('Flavor book'));
  await key('g');await click('forkList');await visible('use-dessert');
  await click('resumeBites');await key('z');
  assert.equal(await count('layers'),0);assert.equal(await ev('lane.route.extras.available'),0);
  assert(!await ev('!!document.querySelector(".sweetGrid,#tab-album,.bonbon,.spark")'));
  await load(true);await key('m');
  await ev(()=>{
    const {nav:n,lab:l}=lane;n.dismiss();
    l.frame(Math.log(180)/Math.log(l.cap));l.stop();
    for(let j=0;j<30;j++)lane.step(1/30);
    lane.draw();
    window.sizes=()=>{
      const $=s=>document.querySelector(s),c=$('#contents');
      const fail=[],space=c.scrollWidth-c.clientWidth,vertical=c.scrollHeight-c.clientHeight;
      if(space>1)fail.push(['paper',space]);
      const measured=['#left','.skillFace','.skillFoot','.skill h3','.tierNumber','.skill p','.skillValues','.sugarTabs button','.benchFoot button'];
      for(const e of document.querySelectorAll(measured.join(','))){
        const delta=e.scrollWidth-e.clientWidth;
        if(delta>1&&e.offsetWidth>0)fail.push([e.className||e.id||e.innerText,delta]);
      }
      const panel=$('#scheme');
      const svg=$('.blueprint').getBoundingClientRect();
      const scale=Math.min(svg.width/$('.blueprint').viewBox.baseVal.width,svg.height/440);
      for(const card of document.querySelectorAll('[data-skill]')){
        const id=card.dataset.skill,button=$('#'+id+'-pin'),wire=$('#'+id+'-wire');
        if(!card.offsetWidth){if(button.offsetWidth)fail.push(['hidden skill',id]);continue}
        const start=wire.getPointAtLength(0),end=wire.getPointAtLength(wire.getTotalLength());
        const line=wire.getScreenCTM(),b=button.getBoundingClientRect(),q=card.getBoundingClientRect();
        const p=start.matrixTransform(line),u=end.matrixTransform(line);
        const err=Math.hypot(p.x-b.x-.5*b.width,p.y-b.y-.5*b.height);
        const left=q.x<svg.x;
        if((left?-1:1)*(p.x-(svg.x+svg.width/2))<=0)fail.push(['line crosses figure',id]);
        const part=panel.querySelector('[data-region="'+id+'"] .area');
        if(!part.isPointInFill(p.matrixTransform(part.getScreenCTM().inverse())))fail.push(['pin off region',id]);
        if(err>1||Math.abs(u.y-q.y-.5*q.height)>1.2||Math.abs(u.x-(left?q.right:q.x))>6)fail.push([id,err,u.x-q.x,u.y-q.y-.5*q.height]);
        if(left?b.x<q.right:b.right>q.x)fail.push(['pin behind card',id]);
        const top=document.elementFromPoint(p.x,p.y);
        if(top.closest('button')!==button)fail.push(['pin covered',id,top.tagName,top.id]);
      }
      const info={screen:innerWidth+'×'+innerHeight,fail,space,vertical,diagramHeight:Math.round(440*scale)};
      return info;
    };
  });
  await key('u');await settle();
  const ranks=async(id,n)=>{
    for(let j=0;j<n;j++)await click(id+'-pin');
    assert.equal(await count(id),n);
    assert.equal(await page.locator('#'+id+'-track .on').count(),n);
  };
  await ranks('wide',5);await ranks('quick',3);await ranks('stride',4);
  assert.equal(await page.locator('#tab-parts').count(),0);await ranks('press',4);await ranks('switch',3);await ranks('layers',3);
  await click('tab-upgrades');await settle();await snap('body');
  const testIds=['wide','quick','stride','press','layers','switch'];
  const numbers=()=>ev(()=>[...document.querySelectorAll('[data-skill]')].map(s=>s.innerText));
  const signature=await numbers();
  for(const id of testIds){
    const n=await count(id);
    await click(id+'-pin');assert.equal(await count(id),n+1);
    await click(id+'-sub');assert.equal(await count(id),n);
  }
  const drawing=await page.locator('.blueprint').getAttribute('aria-label');
  assert(/palate/i.test(drawing)&&/wrist/i.test(drawing));
  await click('tab-forks');await click('tryTools');
  const ids=['mint','honey','tide','ember','tongs','scoop','dessert','cherry','plum','melon','pizza','icecream','whisk','star','golden'];
  const seen=new Set();
  for(const id of ids){
    await click('use-'+id);await click('tab-upgrades');await settle(35);
    assert.equal(await page.locator('.blueprint').getAttribute('aria-label'),drawing);
    seen.add(await ev('lane.route.extras.gear.current.name'));
    await click('tab-forks');
  }
  assert.equal(seen.size,ids.length);
  await click('use-plum');await click('tab-upgrades');
  for(const id of testIds){
    const n=await count(id);
    for(let j=n;j<8;j++)await click(id+'-add');
    assert.equal(await count(id),8);
  }
  await settle();await snap('full');
  assert.match(await page.locator('#press-hint').textContent(),/Hold for \+72% depth/);
  await click('tab-forks');await click('use-honey');
  await click('tab-upgrades');assert.equal(await page.locator('.skill .on').count(),48);
  await click('tryTools');assert.deepEqual(await numbers(),signature);
  assert.equal(await count('wide'),5);
  await settle(120);
  // Click the actual leg, away from the round button on the other leg.
  const hit=await ev(()=>{
    const svg=document.querySelector('.blueprint'),pt=svg.createSVGPoint();pt.x=103;pt.y=303;
    const w=pt.matrixTransform(svg.getScreenCTM());
    return [w.x,w.y,document.elementFromPoint(w.x,w.y).closest('[data-region]')?.dataset.region];
  });
  assert.equal(hit[2],'stride');
  await page.mouse.click(hit[0],hit[1]);assert.equal(await count('stride'),5);await click('stride-sub');
  const issues=[];
  for(const [w,h] of [[320,610],[360,655],[375,812],[390,844],[430,932],[440,780],[490,730],[560,735],[630,860],[768,1024],[600,350],[667,375],[740,360],[810,520],[1024,640],[1054,701],[1120,735],[width,height]]){
    await page.setViewportSize({width:w,height:h});
    for(const pane of w<=700||h<=540?['baseGroup','extraGroup']:['upgrades']){
      await click(pane==='upgrades'?'tab-upgrades':pane);await settle(90);
      const sizes=await ev('sizes()');
      log(pane,JSON.stringify(sizes));
      if(sizes.fail.length||sizes.vertical>1)issues.push([pane,sizes]);
      if([320,390,667,1024].includes(w))await snap(pane+w);
    }
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await click('tab-upgrades');await click('wide-add');
  assert.equal(await count('wide'),6);assert.equal(await ev('document.querySelector("#wide-gain").getAnimations().length'),0);
  await click('tryTools');await click('wide-add');await click('wide-add');
  assert(await page.locator('#wide-add').isDisabled());
  assert.equal(await page.locator('#wide-tier').innerText(),'Max rank');
  await click('tryTools');assert.equal(await count('wide'),6);
  await click('resumeBites');
  assert.equal(await ev('lane.route.here.events.length'),0);
  assert(!await ev('lane.route.canSave'));
  log('ISSUES',JSON.stringify(issues));
  assert.deepEqual(issues,[]);
};

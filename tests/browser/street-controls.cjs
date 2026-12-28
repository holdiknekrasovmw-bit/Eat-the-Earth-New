const {ids,shortcuts}=require('./tool-slots.cjs');
module.exports=async({ev,page,assert,width,height,snap,wait,log,data})=>{
  const key=k=>page.keyboard.press(k);
  const button=id=>page.locator('#'+id).click({timeout:4300});
  const states=()=>ev('({...lane.state})');
  const paint=()=>ev(async()=>{
    lane.draw();await lane.renderer.backend.device?.queue?.onSubmittedWorkDone()
  });
  const tick=dt=>ev(dt=>lane.step(dt),dt);
  const onScreen=async(w,h)=>{
    await page.setViewportSize({width:w,height:h});await wait(120);
    const errors=await ev(()=>{
      const issues=[];
      const rects=[];
      for(const n of document.querySelectorAll('#streetMenu button')){
        const r=n.getBoundingClientRect();
        if(!r.width)continue;
        if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)issues.push(n.id+' out of frame');
        if(!n.contains(document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5)))issues.push(n.id+' covered');
        for(const [id,o] of rects)if(Math.min(o.right,r.right)-Math.max(o.left,r.left)>2&&Math.min(o.bottom,r.bottom)-Math.max(o.top,r.top)>2)issues.push(id+' overlaps '+n.id);
        rects.push([n.id,r]);
      }
      return issues;
    });
    assert.deepEqual(errors,[],w+'x'+h+' '+errors.join(', '));
  };
  assert.equal(await ev('localStorage.length'),0);
  await onScreen(width,height);
  const old=await states();
  if(data==='live'){
    assert(old.time>=0);await wait(330);
    assert((await states()).time>old.time);
    await button('show-2');await button('closeUp');await wait(932);
    assert((await states()).zoom>.8);
    await button('poseBite');
    await page.waitForFunction('lane.state.motion==="idle"',null,{timeout:22000});
    assert.equal(await ev('localStorage.length'),0);
    return;
  }
  await snap('players');
  // Pick the center of Nia's torso directly on the 3D canvas.
  const [x,y]=await ev(()=>{
    const p=lane.cast[1].chest.position.clone();
    p.y+=138;lane.cast[1].body.localToWorld(p);
    p.project(lane.camera);
    return [(p.x+1)*innerWidth*.5,(1-p.y)*innerHeight*.5];
  });
  await page.mouse.click(x,y);assert.equal((await states()).selected,1);
  await paint();
  await page.mouse.move(width*.48,height*.52);await page.mouse.down();
  await page.mouse.move(width*.69,height*.52,{steps:11});await page.mouse.up();
  assert((await states()).yaw>1);assert.equal((await states()).selected,1);
  await button('faceMe');assert.equal((await states()).yaw,0);
  await button('closeUp');assert.equal((await states()).zoom,1);
  await key('ArrowRight');assert.equal((await states()).selected,2);
  await button('poseBite');await tick(.46);await snap('lift');
  assert.equal(await ev('lane.cast[2].tool.bite.visible'),true);
  await tick(1.14);await snap('mouth');
  await tick(.30);await paint();assert(!await ev('lane.cast[2].tool.bite.visible'));await tick(1.35);
  assert.equal((await states()).motion,'idle');
  await key('Escape');assert.equal((await states()).zoom,0);
  await key('Escape');assert.equal((await states()).selected,-1);
  await key(shortcuts.ember);assert.equal((await states()).tool,10);
  assert.equal(await page.locator('#showTool span').textContent(),'Steel shovel');await snap('shovels');
  await key('q');assert.equal((await states()).tool,11);
  await button('previousTool');assert.equal((await states()).tool,10);
  await button('nextTool');assert.equal((await states()).tool,11);
  for(const [i,id] of ids.entries()){
    await key(shortcuts[id]);assert.equal((await states()).tool,i);await paint();
    assert(await ev(id=>lane.cast.every(actor=>actor.tool.fork.item.id===id),id),'Wrong tool in hand for '+id);
  }
  await key('1');await key('h');assert(await ev('document.getElementById("streetMenu").hidden'));
  await key('w');await tick(.85);await snap('march');
  assert((await states()).motion==='walk');
  await tick(3);await paint();assert((await states()).motion==='idle');
  await key('Space');await tick(.71);await snap('forkful');
  assert((await states()).motion==='bite');
  await tick(3.37);await key('h');await button('show-0');
  // A bite can begin between two steps. Dragging and replay keys
  // preserve both clocks, including when switching back to the group.
  await key('w');await tick(.63);await key('Space');await tick(.56);
  await key('w');await key('Space');await key('d');
  const combined=await states();
  assert(combined.walking&&combined.eating&&combined.yaw>.17,JSON.stringify(combined));
  assert(Math.abs(combined.age-1.19)<1e-7);
  assert(Math.abs(combined.chewAge-.56)<1e-7);
  await tick(.684);await snap('midstep');
  await key('r');assert((await states()).walking);
  await tick(3.5);assert.equal((await states()).motion,'idle');
  await button('show-0');await key('Tab');
  assert.equal(await ev('document.activeElement.id'),'show-1');
  await key('Space');assert.equal((await states()).selected,1);
  assert(!(await states()).eating);
  await button('show-0');
  await key('s');assert((await states()).muted);await button('toggleFoley');
  assert(!(await states()).muted);
  await button('poseSample');await tick(.96);await snap('contact');
  assert((await states()).sample);
  await tick(.407);await snap('velvet');
  assert(await ev('lane.counter.mounts.get(0).parcel.visible'));
  await tick(1.795);await snap('ate');
  assert(!await ev('lane.counter.mounts.get(0).parcel.visible'));
  await tick(2.03);
  assert(!(await states()).eating);
  // Repeat the cut at half speed with a custom view. A new utensil
  // must not replace the tool, forkful or cavity during the carry.
  await key('d');await key('ArrowUp');
  const view=await states();
  await key('Shift+m');await tick(2.64);await paint();
  const slow=await states();
  assert(slow.half&&slow.yaw===view.yaw&&slow.zoom===view.zoom);
  assert(Math.abs(slow.chewAge-1.32)<.001);
  await ev(()=>window.originalCut=lane.counter.mounts.get(0).portion);
  await key('3');await tick(.27);await paint();
  assert((await states()).tool===2&&(await states()).held===0);
  assert(await ev('originalCut===lane.counter.mounts.get(0).portion && lane.counter.mounts.get(0).parcel.visible'));
  await tick(7.2);await paint();
  assert(!(await states()).half&&(await states()).held===2);
  assert(await ev('originalCut===lane.counter.mounts.get(0).portion'));
  await key('m');assert((await states()).eating);
  await tick(.2);await paint();
  assert(await ev('originalCut!==lane.counter.mounts.get(0).portion && lane.counter.mounts.get(0).item==="cherry"'));
  await key('ArrowLeft');assert.equal((await states()).selected,-1);
  await button('show-0');
  const session=await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await key('7');
  for(const [w,h] of [[1280,800],[1024,768],[920,560],[845,512],[760,540],[720,560],[768,1024],[744,1024],[390,844],[320,568],[375,667],[414,896],[568,320],[667,375],[812,375],[896,414]]){
    await onScreen(w,h);
    if([390,320,667,768].includes(w))await snap('street'+w);
  }
  await onScreen(390,844);
  const send=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1,force:1}]});
  const r=await page.locator('#show-3').boundingBox();
  await send('touchStart',r.x+r.width*.5,r.y+r.height*.5);await send('touchEnd');await wait(145);
  assert.equal((await states()).selected,3);
  await send('touchStart',150,324);await send('touchMove',254,345);await send('touchEnd');await wait(80);
  assert((await states()).yaw>1);
  assert.equal(await ev('localStorage.length'),0);
  log('Checked the 3D picker, gait, transfer, all tools, touch controls and 17 layouts.');
};

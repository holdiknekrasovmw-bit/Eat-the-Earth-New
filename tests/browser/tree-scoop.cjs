// node tests/browser/runner.cjs tree-scoop maple_ 1224 'skipmenu&threaded&quality=Quality' '' 700
module.exports=async({load,ev,log,assert,snap,page})=>{
  await load(false,false,'&skipmenu&preview&size=46');
  const before=await ev(()=>{
    const {route,nav,camera,game,cuts}=lane;
    if(route.canSave||!route.extras.testGear()||!route.extras.equip('icecream'))throw Error('Expected an unsaved preview');
    game.ui.stats();
    nav.step=()=>{};
    const tree=cuts.tags.find(t=>t.kind==='tree'&&Math.abs(t.frame.elements[12]+47.235)<.01&&Math.abs(t.frame.elements[14]-15.5)<.01);
    const base=camera.position.clone().setFromMatrixPosition(tree.frame);
    const at=(x,y,z)=>[base.x+x,base.y+y,base.z+z];
    const show=()=>nav.setPose([...at(2.5,16,1),...at(0,5,0),61]);
    const count=()=>tree.regions.reduce((n,{mesh,start,end})=>n+(mesh.visible?mesh.geometry.index.array.subarray(start,end).some(i=>i!==0):0),0);
    window.mapleTest={at,show,count,tree};
    show();
    return count();
  });
  await snap('Before');
  const result=await ev(async()=>{
    const {route,nav,game}=lane;
    const {at,show,count,tree}=window.mapleTest;
    nav.setPose([...at(5,1.22,0),...at(0,.35,0),61]);
    const hit=game.pick(.5,.5);
    if(!game.take(.5,.5))throw Error('Missed the grove');
    const start=performance.now();
    for(let f=0;f<320;f++){
      lane.step(1/60);
      while(game.active?.pending){
        if(performance.now()-start>8000)throw Error('Worker stalled');
        await new Promise(r=>setTimeout(r,4));
      }
    }
    if(game.active)throw Error('Unfinished scoop');
    show();
    return {point:hit.point.toArray(),left:count(),id:tree.treeId,n:route.score.bites};
  });
  log('Maple',before,result);
  await snap('After');
  const goals=await ev(()=>{
    const {route,game}=lane,{extras}=route;
    extras.testGear();
    return [23e9,400e9-1,400e9,4e12-1,4e12,150e12-1,150e12].map(cal=>{
      route.here.cal=route.here.events[0].cal=cal;
      extras.recalc();
      extras.gear.reviewed();
      if(!extras.equip('icecream'))throw Error('Scoop not available');
      game.ui.stats();
      return [extras.gear.current.id,extras.gear.next?.id||null,document.getElementById('toolStatus').textContent];
    });
  });
  log('Tool milestones',goals);
  await ev(()=>{
    const {route,game}=lane;
    route.here.cal=route.here.events[0].cal=23e9;
    route.extras.recalc();
    route.extras.gear.reviewed();
    game.ui.stats();
  });
  await page.keyboard.press('f');
  await page.mouse.move(1,1);
  await page.locator('[data-tool="whisk"]').focus({timeout:3000});
  await snap('Whisk',false,340);
  assert.match(await page.locator('#inspection').innerText(),/Reach 400B calories/);
  await page.keyboard.press('f');
  const restored=await ev(()=>{
    lane.game.undo();lane.step(1/60);
    window.mapleTest.show();
    return window.mapleTest.count();
  });
  assert(before>0);
  assert.equal(result.n,1);
  assert.equal(result.left,0);
  assert.equal(restored,before);
  assert.deepEqual(goals.map(g=>g[1]),['whisk','whisk','star','star','golden','golden',null]);
  assert.match(goals[0][2],/Whisk · 400B calories/);
  assert.match(goals[2][2],/Star cookie cutter · 4T calories/);
  assert.match(goals[4][2],/Golden fork · 150T calories/);
};

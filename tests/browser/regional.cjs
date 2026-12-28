// Check shared calorie goals on desktop and phone layouts.
module.exports=async({page,load,ev,snap,assert,wait,log,width,height})=>{
  await load(false,false,'&skipmenu');
  const actual=await ev(()=>{
    const {route}=lane;
    return {total:route.extras.gear.total,valid:route.canSave,next:route.extras.gear.next.id};
  });
  assert.deepEqual(actual,{total:0,valid:false,next:'cherry'});
  await snap('street');
  await page.keyboard.press('f');
  await page.mouse.move(1,1);
  const sizes=[[width,height],[1000,665],[896,414],[667,375],[568,320],[561,541],[640,590],[768,1024],[700,712],[390,844],[360,640],[320,568]];
  const issues=[];
  for(const [w,h] of sizes){
    await page.setViewportSize({width:w,height:h});
    await wait(128);
    for(const [tool,goal] of [
      ['cherry','25K'],['tongs','6M'],['scoop','20M'],['melon','52M'],['whisk','400B'],['star','4T'],['golden','150T']
    ]){
      await page.locator('[data-tool="'+tool+'"]').focus({timeout:2500});
      await wait(45);
      const check=await ev(()=>{
        const row=document.querySelector('.toolUnlock');
        const d=b=>b.getBoundingClientRect();
        const box=d(document.querySelector('#inspection .toolData'));
        const foot=d(document.querySelector('#resumeBites'));
        const meter=d(row.querySelector('.meter'));
        const grid=d(document.querySelector('.forkGrid'));
        const clip=row.scrollWidth>row.clientWidth+4;
        return {label:row.firstElementChild.textContent,progress:row.querySelector('small').textContent,
          clipped:clip||meter.right>innerWidth||meter.bottom>foot.top+2||
            (box.top<grid.bottom-1&&box.left<grid.right-1&&box.right>grid.left+1),
          bottom:meter.bottom,foot:foot.top,clip};
      });
      assert.equal(check.label,'Reach '+goal+' calories');
      assert.equal(check.progress,'0 / '+goal);
      if([width,390,320,568].includes(w)&&['cherry','whisk','star'].includes(tool))await snap(tool+w,false,245);
      if(check.clipped)issues.push([tool,w,h,check]);
    }
  }
  log('Calorie goal layout issues',issues);
  assert.deepEqual(issues,[]);
};

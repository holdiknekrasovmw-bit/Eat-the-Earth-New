module.exports=async({page,ev,log,snap,load,assert,wait,flags})=>{
  // Emulate the pointer capabilities that select the two hint layouts.
  const touch=flags.includes('touch');
  if(touch)await (await page.context().newCDPSession(page)).send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await load(false);
  const sizes=touch?[[928,418],[390,844],[320,640],[736,364]]:[[1280,800],[1105,735],[984,610],[769,670],[672,480],[520,684],[360,600]];
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    await ev(()=>{lane.nav.hint(true)});
    await wait(510);
    const info=await ev(()=>{
      const g=document.querySelector('#guide'),r=g.getBoundingClientRect(),a=[...g.children].filter(q=>q.getBoundingClientRect().width);
      const inside=a.every(q=>{const o=q.getBoundingClientRect();return o.x>=0&&o.right<=innerWidth&&o.top>=0&&o.bottom<=innerHeight});
      const overlaps=[...document.querySelectorAll('#play button')].filter(q=>{
        const o=q.getBoundingClientRect();
        return o.width&&o.height&&getComputedStyle(q).visibility==='visible'&&+getComputedStyle(q).opacity>0&&o.bottom>r.top&&o.top<r.bottom&&o.left<r.right&&o.right>r.left;
      }).map(q=>q.id);
      return {width:innerWidth,coarse:matchMedia('(pointer:coarse)').matches,labels:a.length,first:a[0]?.innerText,inside,
        w:Math.round(r.width),h:Math.round(r.height),overlaps};
    });
    log('GUIDE',JSON.stringify(info));
    if(flags.includes('shots'))await snap('hint'+width);
    assert(info.inside&&info.coarse===touch&&info.labels===(touch?4:9));
    assert.match(info.first,/scoop/);
    assert.deepEqual(info.overlaps,[]);
    await page.locator('#menu').click();
    await page.locator('#controls').click();
    await wait(230);
    const help=await ev(()=>{
      const a=document.getElementById('contents');
      return {text:a.textContent.includes('Take a thicker piece'),inside:a.scrollWidth<=a.clientWidth+1};
    });
    log('HELP',JSON.stringify(help));
    if(flags.includes('shots')&&[390,1280,672].includes(width))await snap('help'+width,false,80);
    assert(help.text&&help.inside);
    await page.locator('#close').click();
  }
};

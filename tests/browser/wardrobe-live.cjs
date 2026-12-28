module.exports=async({page,data,ev,assert,log,load,wait,snap,width,height})=>{
  const press=k=>page.keyboard.press(k);
  const poseReady=()=>page.waitForSelector('.neighbors.acting canvas.liveCharacters',{state:'visible',timeout:30000});
  const click=id=>page.locator('#'+id).click({timeout:6000});
  const saves=()=>ev(()=>[lane.route.score.bites,lane.route.absolute,lane.route.extras.gear.current.id,lane.route.here.seconds]);
  await load(false,data==='live');
  const before=await saves();
  await press('p');
  await poseReady();
  const original=await ev(()=>document.querySelector('.liveCharacters').dataset.engine);
  log('Character rendering',original);
  await wait(600);await snap('taste');
  // Verify the composited pixels, since a fully transparent WebGPU
  // frame can still have nonzero draw calls and a visible DOM canvas.
  async function visibleActors(){
    const boxes=await ev(()=>{
      document.querySelector('.liveCharacters').style.background='#00ff00';
      return Array.from(document.querySelectorAll('.standee'),e=>{
        const r=e.getBoundingClientRect(),w=Math.min(r.width,r.height*.58);
        return [r.x+(r.width-w)*.5,r.y,w,r.height];
      });
    });
    const png=await page.screenshot({type:'png'});
    await ev(()=>document.querySelector('.liveCharacters').style.background='');
    const amounts=await ev(async({src,boxes})=>{
      const image=new Image();image.src=src;await image.decode();
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
      canvas.width=72;canvas.height=126;
      return boxes.map(rect=>{
        ctx.drawImage(image,...rect,0,0,72,126);
        const pixels=ctx.getImageData(0,0,72,126).data;
        let visible=0;
        for(let i=0;i<pixels.length;i+=4){
          if(pixels[i]>24||pixels[i+1]<220||pixels[i+2]>24)visible++;
        }
        return Math.round(visible*100/(72*126));
      });
    },{boxes,src:'data:image/png;base64,'+png.toString('base64')});
    log('Visible %',amounts);
    assert(amounts.every(p=>p>10&&p<85),'Blank or obscured character '+amounts);
  }
  if(data==='live'){
    await wait(2900);
    await snap('line');
    await press('ArrowRight');
    await wait(760);await snap('appraise');
    await wait(2040);
    await click('play-mack');
    await wait(852);await snap('sniff');
    await click('play-dot');await wait(2555);await snap('adjust');
    await click('play-dot');await wait(3115);
  }
  for(const [w,h] of [[width,height],[845,390],[390,844],[320,568],[667,375],[768,1024]]){
    await page.setViewportSize({width:w,height:h});
    await wait(320);await snap('players'+w);
    const fits=await ev(()=>{
      const panel=document.querySelector('.neighbors'),art=panel.querySelector('canvas.liveCharacters');
      const computed=getComputedStyle(art);
      return art.width>0&&art.height>0&&computed.visibility==='visible'&&computed.pointerEvents==='none'&&
        document.querySelectorAll('.liveCharacters').length===1&&getComputedStyle(document.querySelector('.standee img')).visibility==='hidden'&&
        Array.from(panel.querySelectorAll('button')).every(b=>{
          const box=b.getBoundingClientRect();
          return b.contains(document.elementFromPoint(box.x+box.width*.5,box.y+box.height*.5));
        });
    });
    assert(fits,'Live characters must leave buttons accessible at '+w+' by '+h);
    await visibleActors();
  }
  assert.deepEqual(await saves(),before);
  await click('tab-upgrades');
  assert(!await ev('document.querySelector(".liveCharacters")'));
  await press('Escape');
  await page.setViewportSize({width,height});
  await press('p');await poseReady();await click('play-nia');
  assert.equal(await ev('lane.route.here.character'),'nia');
  await press('Escape');await wait(290);
  await snap('again');
  assert(!await ev('document.querySelector(".liveCharacters")'));
  await page.emulateMedia({reducedMotion:'reduce'});
  await press('p');await wait(565);await snap('still');
  assert(!await ev('document.querySelector(".liveCharacters")'));
  assert.equal(await ev('getComputedStyle(document.querySelector(".standee img")).visibility'),'visible');
  await click('play-dot');await press('Escape');
  assert.equal(await ev('lane.route.here.character'),'dot');
  assert.deepEqual(await saves(),before);
  log('Preview, selection, resizing, replay, return to play and reduced motion passed.');
};

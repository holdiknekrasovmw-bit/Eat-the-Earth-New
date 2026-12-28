module.exports=async({page,load,ev,snap,wait,assert,log})=>{
  await load(false,true,'&menu');
  const state=()=>ev(()=>{
    const orb=document.querySelector('.titleOrb');
    const box=selector=>document.querySelector(selector).getBoundingClientRect();
    const {width,left,right,top,bottom}=box('.titleOrb');
    const portrait=innerHeight>=innerWidth;
    return {open:lane.menu.open,live:orb.classList.contains('turning'),
      resolution:orb.querySelector('canvas').width,poster:orb.querySelector('img').naturalWidth,
      clear:left>0&&right<innerWidth&&width>100&&top>0&&bottom<innerHeight&&
        (portrait?top>box('#mainMenu h1').bottom&&bottom<box('.titleChoices').top:left>box('#mainMenu h1').right)};
  });
  const live=()=>page.waitForSelector('.titleOrb.turning',{timeout:9000});
  await live();
  let check=await state();log('Earth',check);
  assert(check.clear&&check.live&&check.open&&check.resolution>100&&check.poster>=1200);
  await snap('title',false);
  // Read composited pixels inside the globe. A WebGL canvas can discard
  // its drawing buffer between frames. Freeze CSS drift for this check.
  const clip=await ev(()=>{
    const orb=document.querySelector('.titleOrb');
    for(const a of orb.getAnimations({subtree:true}))a.pause();
    const {x,y,width:w}=orb.getBoundingClientRect();
    return {x:Math.round(x+w*.24),y:Math.round(y+w*.24),width:Math.floor(w*.5),height:Math.floor(w*.5)};
  });
  const sample=()=>page.screenshot({clip});
  const f=await sample();await wait(1450);const g=await sample();
  assert(!f.equals(g),'Globe did not rotate');
  await page.emulateMedia({reducedMotion:'reduce'});
  await wait(220);
  const still=await state();
  assert(!still.live&&still.resolution===1&&still.poster===check.poster);
  await snap('still',false);
  await page.setViewportSize({width:390,height:844});
  await wait(385);assert((await state()).clear);
  await page.emulateMedia({reducedMotion:'no-preference'});await live();
  await snap('portrait',false);
  await page.locator('#menuPlay').click();
  await wait(430);
  const game=await state();
  assert(!game.open&&!game.live&&game.resolution===1);
  log('Verified live globe, reduced motion, title layout and GPU release');
};

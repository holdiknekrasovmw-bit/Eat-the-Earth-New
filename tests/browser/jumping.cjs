// Exercise actual keyboard events, a threaded cut and recovery in one game.
module.exports=async({load,ev,page,log,assert,snap})=>{
  await load(false);
  const kb=page.keyboard;
  await kb.press('m');
  await ev(()=>{
    const {nav:n,world:{orbit:o},game:g,camera:c,route:r}=lane;
    n.view(1);n.dismiss();
    window.advanceJump=async(count,until)=>{
      const deadline=performance.now()+16000;
      for(let i=0;i<count;i++){
        if(until==='grip'&&g.active?.aim)break;
        while(g.active?.pending){
          if(performance.now()>deadline)throw Error('stalled cutter');
          await new Promise(resolve=>setTimeout(resolve,3));
        }
        lane.step(1/60);
      }
      return {x:c.position.x,y:c.position.y,z:c.position.z,bites:r.score.bites,cal:r.score.cal,
        jumping:o.jumping,supported:o.supported,active:!!g.active,loaded:!!g.active?.aim,
        latched:!!g.active?.aim?.latched,chew:g.active?.chew,paid:g.active?.paid};
    };
  });
  const step=(count,until)=>ev(args=>advanceJump(...args),[count,until]);
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const start=await step(30);
  await kb.press('Space');
  const peak=await step(19);
  assert(peak.jumping&&!peak.active&&peak.y-start.y>.55,JSON.stringify(peak));
  await kb.press('Space');
  const landed=await step(23);
  assert(!landed.jumping&&landed.supported&&!landed.bites&&Math.abs(landed.y-start.y)<.001);
  await kb.down('d');
  await kb.press('e');
  const cutting=await step(10);
  const grip=await step(65,'grip');
  log('cut',cutting,grip);
  assert(cutting.active&&!cutting.loaded&&dist(start,cutting)>.025);
  assert(grip.loaded&&!grip.paid,'moving cut failed');
  await kb.press('Space');
  const lifted=await step(16);
  assert(lifted.jumping&&lifted.latched&&dist(grip,lifted)>.27,JSON.stringify(lifted));
  const eating=await step(25);
  const swallowed=await step(36);
  await kb.up('d');
  const end=await step(90);
  log('lifted, eating, swallowed',lifted,eating,swallowed,end);
  assert(dist(lifted,eating)>.2&&dist(eating,swallowed)>.2);
  assert(!end.jumping&&!end.active&&end.bites===1&&end.cal>0);
  assert.match(await page.locator('#total').textContent(),/^\+.+ calories$/);
  await kb.press('Escape');
  await page.locator('#unstuck').waitFor({timeout:3000});
  await kb.press('e');
  await kb.down('w');
  const paused=await step(20);
  await kb.up('w');
  assert(!paused.active&&!paused.jumping&&dist(end,paused)<.001);
  await snap('paused');
  await page.locator('#unstuck').click({timeout:3500});
  const moved=await step(20);
  assert(moved.supported&&moved.cal===end.cal&&moved.bites===1&&dist(end,moved)>.5,JSON.stringify(moved));
  await kb.press('Space');
  assert((await step(9)).jumping,'Space after Unstuck failed');
  await step(45);
  await kb.press('z');
  assert.equal((await step(50)).bites,0);
};

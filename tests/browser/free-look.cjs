// One real click, one stroke and one credit, even after an about-face.
// Exercise the exact event listeners for captured mouse, uncaptured browser
// previews, touch, keyboard and holding the fork down through the lift.
module.exports=async({page,ev,assert,load,log,snap,width,height})=>{
  await load(false);
  await page.keyboard.press('m');
  await ev(()=>{
    const {route:r,game:g,nav:n,camera:c,renderer}=lane;
    const canvas=renderer.domElement;
    const q=c.quaternion.clone(),carry=c.quaternion.clone();
    let anchor,step=0;
    const facing=()=>c.quaternion.angleTo(q);
    window.lookTest={
      reset:async()=>{
        n.unlock();
        if(g.active)throw Error('unsettled fork');
        while(r.score.bites)g.undo();
        n.view(1);n.dismiss();
        await lookTest.advance(45);q.copy(c.quaternion);
        if(!g.allowed(g.pick(.5,.5)))throw Error('no starting target');
        return lookTest.read();
      },
      async advance(frames,until){
        for(let i=0;i<frames;i++){
          if(until==='lift'&&g.active?.aim)break;
          if(until==='mouth'&&g.active?.chew>.09)break;
          if(until==='done'&&!g.active)break;
          if(g.active?.pending)await new Promise((ok,fail)=>{
            const deadline=performance.now()+16000;
            function check(){
              if(!g.active?.pending)return ok();
              if(performance.now()>deadline)return fail(Error('cut worker timed out'));
              setTimeout(check,2);
            }check();
          });
          lane.step(1/60);step++;
        }
        return lookTest.read();
      },
      read(){
        const b=g.active,e=r.here.events.at(-1);
        return {step,turn:facing(),after:c.quaternion.angleTo(carry),active:!!b,
          locked:document.pointerLockElement===canvas,looking:n.focused,loaded:!!b?.aim&&g.hand.hasFood,
          grip:b?.aim?.locked?.filter(Boolean).length,steered:!!b?.steered,looked:!!b?.looked,
          latched:!!b?.aim?.latched,chew:b?.chew,paid:b?.paid,
          original:anchor&&b?.point?.distanceTo(anchor),n:r.score.bites,points:r.extras.earned,
          cal:r.score.cal,vol:e?.vol,seed:e?.seed,old:'sweet' in (e||{}),place:lane.world.orbit.pitch};
      },
      mark(){carry.copy(c.quaternion);anchor=g.active?.point.clone()},
      pointer(type,dx=0,dy=0,touch=false,id=9,btn=0){
        canvas.dispatchEvent(new PointerEvent('pointer'+type,{pointerId:id,pointerType:touch?'touch':'mouse',
          clientX:innerWidth*.6+dx,clientY:innerHeight*.5+dy,button:btn,buttons:type==='up'?0:1,
          isPrimary:true,bubbles:true,cancelable:true}));
      }
    };
  });
  const point=(...a)=>ev(a=>lookTest.pointer(...a),a),read=()=>ev('lookTest.read()');
  const travel=(n,to='')=>ev(([n,to])=>lookTest.advance(n,to),[n,to]);
  const reset=()=>ev('lookTest.reset()'),mark=()=>ev('lookTest.mark()');
  const lift=async()=>{
    const b=await travel(80,'lift');
    assert(b.active&&b.loaded&&b.grip>0&&!b.paid,'No cake on the tines '+JSON.stringify(b));
    assert(b.turn<.0001,'cut drifted');await mark();
    return b;
  };
  const checkTurn=async(min)=>{
    const b=await read();
    assert(b.loaded&&b.latched&&b.looked&&b.after>min&&b.original===0,JSON.stringify(b));
    await mark();return b.after;
  };
  async function finish(name,rotation){
    const b=await travel(260);
    log(name,'rotation',+(rotation*180/Math.PI).toFixed(2),'degrees',JSON.stringify(b));
    assert(b.after<.002,'The camera drifted back to the original bite');
    assert(!b.active&&!b.loaded&&!b.old);
    assert.equal(b.n,1);assert.equal(b.points,1);
    assert.equal(b.cal,Math.round(b.vol/3));return b;
  }
  await reset();
  await point('down');await point('up');
  await point('move',160);await travel(9);
  assert((await read()).turn<.00001);
  await lift();await point('move',162);
  const tiny=await checkTurn(.002);
  const first=await finish('small turn',tiny);
  assert(first.turn>.002);
  await reset();
  await point('down');await point('up');
  await lift();await point('move',-.19*width,-19);
  const a=await checkTurn(.38);
  await travel(15);await snap('carrying');
  const moving=await travel(55,'mouth');
  assert(moving.chew>.09&&moving.loaded);
  await point('move',-.54*width,7);
  const b=await checkTurn(.75);
  await snap('swallowing');
  const second=await finish('mouse tap',a+b);
  assert.equal(second.seed,first.seed);assert.equal(second.vol,first.vol);
  await reset();
  await point('down');await travel(10);await point('move',45,16);
  const cut=await lift();assert(cut.steered);
  await point('move',52,16);
  const small=await checkTurn(.009);
  assert(small<.033,'Drag used motion from before the cut');
  await point('move',-590,42);
  const held=await checkTurn(.8);
  await travel(28);await point('up',-590,42);
  await finish('held mouse',held);
  await reset();
  await point('down',0,0,true);await point('up',0,0,true);
  await lift();
  await point('down',0,0,true,10);await point('move',-300,-36,true,10);
  const touch=await checkTurn(.5);
  await travel(18);await point('up',-300,-36,true,10);
  await finish('tap and pan',touch);
  await reset();
  await point('down',0,0,true);await travel(14);await lift();
  await point('move',-235,-9,true);
  const drag=await checkTurn(.37);
  await point('up',-235,-9,true);
  await finish('long touch',drag);
  await reset();
  await page.keyboard.down('e');await page.keyboard.down('ArrowRight');
  await lift();
  await travel(38);await page.keyboard.up('ArrowRight');await page.keyboard.up('e');
  const keys=await checkTurn(.54);
  await finish('keyboard',keys);
  await reset();
  await page.mouse.move(.5*width,.5*height);await page.mouse.down();
  await page.waitForFunction('lane.nav.focused');
  const captured=(await read()).locked;
  await lift();
  await page.mouse.move(.75*width,.47*height,{steps:5});
  const actual=await checkTurn(.22);await page.mouse.up();
  await finish(captured?'captured mouse':'native preview',actual);
  await reset();
  await page.keyboard.press('e');await lift();
  await point('down',0,0,false,14,2);await point('move',-860,117,false,14,2);
  const far=await checkTurn(1.5);
  await point('up',-860,117,false,14,2);
  await finish('right button',far);
  await reset();
  const clean=await read();assert.equal(clean.n,0);assert.equal(clean.points,0);
};

// Pair a stationary bite with a rapid turn in the same frame after contact.
// The automated hand goes all the way from the car to the final scale.
module.exports=async({load,ev,log,page,assert,snap,data})=>{
  await load(true);
  await page.keyboard.press('m');
  await ev(()=>{
    const {game:g,lab:l,route:r,nav:n,world:w,camera:c,renderer}=lane;
    const start=w.orbit.remember(),screen=renderer.domElement,dt=1/60;
    const key=(code,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
    const pointer=(type,x=0,y=0)=>screen.dispatchEvent(new PointerEvent('pointer'+type,{button:2,pointerId:29,pointerType:'mouse',clientX:innerWidth*.74+x,clientY:innerHeight*.75+y,bubbles:true}));
    async function frame(){
      if(g.active?.pending)while(g.active?.pending)await new Promise(f=>setTimeout(f,3));
      lane.step(dt);
    }
    window.loadedAt=async({size,turn,sky=false})=>{
      while(r.score.bites)g.undo();
      await g.reset();n.dismiss();w.orbit.recall(start);l.frame(Math.log(size)/Math.log(l.cap));l.stop();
      const a=r.extras;
      if(!a.testGear())throw Error('No gear');
      if(!a.equip('cherry'))throw Error('No fork');
      for(let j=0;j<8;j++)a.take('quick');
      g.ui.stats();
      for(let t=0;t<40;t++)await frame();
      // A frame at the new size refreshes the same projection, clipping
      // planes and terrain detail that a player sees after moving the slider.
      lane.draw();
      const aim=g.pick(.5,.5);
      const capture=[];
      if(!g.allowed(aim))throw Error('Out of reach '+size);
      if(sky)key('KeyE',true);
      else {key('KeyE',true);key('KeyE',false)}
      let frames=0;
      while(!g.active?.aim&&frames++<51){
        await frame();
        const b=g.active;
        if(!b){capture.push(['miss',document.querySelector('#miss').textContent]);break}
        capture.push([b.age.toFixed(3),b.sliceTime,Number(!!b.pending),b.depth,b.bit?.tag?.kind]);
      }
      if(!g.active?.aim||!g.hand.hasFood)throw Error('Missing forkful '+size+' '+JSON.stringify(capture));
      const b=g.active,initial=c.quaternion.clone(),original=b.point.clone();
      const locks=b.aim.locked.filter(Boolean).length;
      if(turn){
        pointer('down');
        const dx=-innerWidth*.68,dy=sky?-innerHeight*.69:-innerHeight*.17;
        for(let k=1;k<=9;k++){
          pointer('move',dx*k/9,dy*k/9);await frame();frames++;
          if(!g.hand.hasFood||g.active!==b||b.point.distanceTo(original)>1e-6)throw Error('Moving bite broke grip '+size);
        }
        pointer('up',dx,dy);
      }else for(let k=0;k<9;k++){await frame();frames++}
      const angle=initial.angleTo(c.quaternion),pitch=w.orbit.pitch;
      return {angle,locks,pitch,frames,paid:!!b.paid,free:!!b.looked,latched:b.aim.latched,active:!!g.active,aim:original.toArray()};
    };
    window.finishCarry=async(held=false)=>{
      let frames=0;
      while(g.active&&frames++<190)await frame();
      if(held)key('KeyE',false);
      for(let t=0;t<32;t++)await frame();
      const e=r.here.events.at(-1);
      return {frames,n:r.score.bites,seed:e?.seed,key:e?.key,vol:e?.vol,cal:e?.cal,size:r.absolute,pitch:w.orbit.pitch};
    };
  });
  for(const s of data==='sky'?[]:[1,6,180,1300,50000,850000,2200000,await ev('lane.lab.cap')]){
    const results=[];
    for(const turn of [false,true]){
      const first=await ev(cfg=>loadedAt(cfg),{size:s,turn});
      assert(first.locks&&first.active&&!first.paid);
      if(turn){
        assert(first.free&&first.latched&&first.angle>1.12,'Bad turn '+JSON.stringify(first));
        if(s===1||s===180||s===50000||s>=3300000)await snap('turn'+Math.round(s));
      }else assert(first.angle<.00001);
      const end=await ev('finishCarry()');
      assert.equal(end.n,1);assert(end.vol>0&&end.cal===Math.round(end.vol/3));
      // With no input the player grows while keeping the hole in sight.
      // A manual turn takes precedence over this automatic focus.
      if(turn)assert(Math.abs(end.pitch-first.pitch)<.0002,'Player pitch changed during swallow at '+s);
      results.push({first,end});
    }
    const [{first:a,end:x},{first:b,end:y}]=results;
    log('MATCH',s,x.key,x.cal,+(b.angle*180/Math.PI).toFixed(1),x.frames,y.frames);
    assert.deepEqual(a.aim,b.aim);
    for(const k of ['n','seed','vol','cal','key','size','frames'])assert.equal(x[k],y[k],k+' vs turn at '+s);
  }
  const sky=await ev('loadedAt({size:1,turn:true,sky:true})');
  assert(sky.pitch>0);
  const miss=await ev('finishCarry(true)');
  assert.equal(miss.n,1,'The next automatic bite should miss open sky and stop');
  log('HOLD',JSON.stringify(miss));
};

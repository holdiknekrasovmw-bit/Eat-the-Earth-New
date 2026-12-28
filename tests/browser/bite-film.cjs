// Six unretimed gameplay takes from the save-free build. Seek between
// takes only. Inside each shot the normal press, grip and jaw solve run
// at 60 Hz. Capture every step, including the real game sound.
module.exports=async({load,page,ev,flags,log,write,file,width,height,assert,logJSON})=>{
  const fps=60,record=flags.includes('record');
  const shots=[
    {name:'Headlight',id:'dessert',frames:162,starts:[15,80],hold:[80],look:[103,143,-254,-151]},
    {name:'Cedar',id:'dessert',frames:86,starts:[12],pose:[19.41,1.42,19.60,19.37,1.31,19.93,57]},
    {name:'Mailbox',id:'cherry',frames:77,starts:[12],pose:[4.074,1.47,-5.657,4.457,1.283,-6.047,60],look:[36,71,110,-71]},
    {name:'Hydrant',id:'plum',frames:90,starts:[11],hold:[11],pose:[-4.55,1.039,2.958,-4.89,.808,2.58,61],look:[44,85,-135,-87]},
    {name:'River',id:'ember',size:1300,frames:96,starts:[12],hold:[12],look:[46,88,-99,-126]},
    {name:'Earth',id:'tide',size:1020000,frames:119,starts:[17],hold:[17],look:[46,103,-73,-103]}
  ];
  // Shot marks were storyboarded in thirtieths of a second.
  for(const s of shots){
    s.frames*=2;s.starts=s.starts.map(t=>2*t);
    if(s.hold)s.hold=s.hold.map(t=>2*t);
    if(s.look){s.look[0]*=2;s.look[1]*=2}
  }
  const length=shots.reduce((s,q)=>s+q.frames,0)/fps;
  const finishSound=await require('./offline.cjs')(page,length);
  await load(true);
  await page.addStyleTag({content:'#play,#guide,#dialog{display:none!important}'});
  const film=record?await require('./encoder.cjs')(page,width,height,fps):null;
  await ev(()=>{
    const {game:g,route:r,world:w,nav:n,lab:l,renderer}=lane;
    n.dismiss();l.stop();g.sound.wake();
    const start=w.orbit.remember(),canvas=renderer.domElement;
    let shot,initial;
    // Check the actual rendering pose. A temporary camera offset can be
    // restored before draw() returns and still move the cake on screen.
    const eye=lane.camera.position.clone(),gaze=lane.camera.quaternion.clone();
    const contact=lane.options.hand.impression;
    lane.options.hand.impression=function(bite){
      if(bite&&(!eye.equals(lane.camera.position)||!gaze.equals(lane.camera.quaternion))){
        throw Error(shot.name+' moved the world camera while biting');
      }
      return contact.call(this,bite);
    };
    const pointer=(type,x,y)=>canvas.dispatchEvent(new PointerEvent('pointer'+type,{
      clientX:innerWidth*.52+x,clientY:innerHeight*.72+y,button:2,buttons:type==='up'?0:2,
      pointerId:37,pointerType:'mouse',bubbles:true}));
    const ease=u=>u<0?0:u>1?1:u*u*(3-2*u);
    window.filmSetup=async opt=>{
      shot=opt;window.soundTime=shot.begin/60;
      await g.reset();n.dismiss();w.orbit.recall(start);
      l.frame(Math.log(shot.size||1)/Math.log(l.cap));l.stop();
      if(shot.pose)n.setPose(shot.pose);
      if(!r.extras.testGear()||!r.extras.equip(shot.id))throw Error('Tool unavailable');
      g.ui.stats();
      for(let k=0;k<44;k++)lane.step(1/60);
      lane.draw();await renderer.backend.device?.queue?.onSubmittedWorkDone();
      initial=lane.camera.quaternion.clone();
      const h=g.pick(.5,.5);
      if(!g.allowed(h))throw Error(shot.name+' out of reach');
      return [h.bit?.tag?.kind||h.cell?.key,h.point.toArray(),h.exposed];
    };
    let b;
    window.filmStep=async({i,draw})=>{
      const t=(shot.begin+i)/60;
      window.soundTime=t;
      if(!i)b=null;
      if(shot.starts.includes(i)){
        if(g.active||!g.take(.5,.5,shot.hold?.includes(i)))throw Error(shot.name+' missed');
        b=g.active;
      }
      if(shot.look){
        const [from,to,x,y]=shot.look;
        if(i===from){
          if(!g.active?.aim)throw Error('view locked');
          pointer('down',0,0);
        }else if(i>from&&i<=to){
          const u=ease((i-from)/(to-from));pointer('move',x*u,y*u);
          if(i===to)pointer('up',x,y);
        }
      }
      lane.step(1/60);
      while(g.active?.pending)await new Promise(resolve=>setTimeout(resolve,3));
      if(draw){
        eye.copy(lane.camera.position);gaze.copy(lane.camera.quaternion);
        lane.draw();await renderer.backend.device?.queue?.onSubmittedWorkDone();
      }
      return {t,angle:lane.camera.quaternion.angleTo(initial),active:!!g.active,held:g.hand.hasFood,
        touched:!!b?.touched,pierced:!!b?.pierced,broken:!!b?.torn,mouth:!!b?.firstContact,paid:!!b?.paid,
        n:r.score.bites,cal:r.score.cal,vol:r.here.events.at(-1)?.vol,slot:r.extras.gear.current.id};
    };
  });
  let begin=0;
  const audioEvents=[];
  for(const shot of shots){
    const aim=await ev(x=>filmSetup(x),{...shot,begin});log('SHOT',shot.name,aim);
    const labels=new Map([[2,'AtRest'],[shot.frames-2,'After']]);
    for(const [j,k] of shot.starts.entries()){
      const suffix=j?'Again':'',s=shot.id==='cherry'?1/1.28:1;
      for(const [t,n] of [[11,'Press'],[15,'Break'],[18,'Peel'],[22,'Lift'],[27,'Hold'],[34,'Approach'],[42,'Bite'],[52,'Return']]){
        const extra=t>=34&&shot.hold?.includes(k)?14:0;
        labels.set(k+2*(Math.round(t*s)+extra),n+suffix);
      }
    }
    let state,events;
    for(let i=0;i<shot.frames;i++){
      if(shot.starts.includes(i)){events={name:shot.name};audioEvents.push(events)}
      const label=labels.get(i);
      state=await ev(opt=>filmStep(opt),{i,draw:!!label||record});
      if(events)for(const key of ['touched','pierced','held','broken','mouth','paid']){
        if(state[key]&&!events[key])events[key]=state.t;
      }
      if(record||label){
        const frame=await page.screenshot({type:'jpeg',quality:97,timeout:60000});
        if(label)write(file(shot.name+label),frame);
        if(record)await film.frame(frame);
      }
    }
    log('END',shot.name,JSON.stringify(state));
    assert(!state.active&&!state.held&&state.paid&&state.n===shot.starts.length);
    if(shot.look)assert(state.angle>.12);
    begin+=shot.frames;
  }
  const sound=file('sound','wav');
  const mix=await finishSound(sound);
  assert(mix.peak<.999&&mix.peak>.05);
  for(const e of audioEvents){
    assert(e.touched<e.held&&e.held<e.broken&&e.broken<e.mouth&&e.mouth<e.paid);
    for(const key of ['touched','broken','mouth']){
      const i=Math.floor(e[key]*20);
      assert(Math.max(...mix.bins.slice(i,i+3))>.001);
    }
  }
  logJSON('sync',{length,mix,audioEvents});
  log('SYNC',JSON.stringify(audioEvents));
  if(record)log('MOVIE',await film.finish(file('physical','mp4'),sound));
};

// Exercise the real title, unscored opening and the first live input.
// Default runs in frame mode and never loads or changes a player's save.
module.exports=async({page,load,ev,snap,assert,file,write,flags,data,width,height,log})=>{
  const still=new URLSearchParams(flags).has('still'),reduced=data==='reduced';
  const skip=data==='skip',record=flags.includes('record');
  if(reduced)await page.emulateMedia({reducedMotion:'reduce'});
  const fps=60,start=66,length=42.8,bite=start+length*fps+24,frames=Math.round((length+5.2)*fps);
  const mix=await require('./offline.cjs')(page,frames/fps);
  await load(false,false,'&menu');
  const clip=record?await require('./encoder.cjs')(page,width,height,fps):null;
  const ready=await ev(({fps,bite})=>{
    const {intro,menu,route,game,world,camera,options}=lane;
    window.captions=[];window.cues=[];
    const play=game.sound.intro;
    game.sound.intro=cue=>{cues.push(cue);play(cue)};
    const handle=options.hand.handle;
    const pose=()=>[...camera.position.toArray(),...camera.quaternion.toArray(),camera.fov,
      ...handle.position.toArray(),...handle.quaternion.toArray(),options.hand.camera.fov,...world.orbit.remember()];
    const home=JSON.stringify(world.orbit.remember());
    // Drive the short-lived calorie and upgrade notices from game time.
    // Rendering a video can take longer than their presentation time.
    const animations=new Map(),timers=new Set();
    const later=window.setTimeout,cancel=window.clearTimeout;
    window.setTimeout=(fn,delay,...args)=>{
      if(!(delay>=500))return later(fn,delay,...args);
      const timer={at:window.soundTime+delay/1000,run:()=>fn(...args)};
      timers.add(timer);return timer;
    };
    window.clearTimeout=id=>{if(!timers.delete(id))cancel(id)};
    window.drawTitle=async({frame,draw})=>{
      window.soundTime=frame/fps;
      for(const timer of timers)if(timer.at<=window.soundTime){
        timers.delete(timer);timer.run();
      }
      lane.step(1/fps);
      const words=document.querySelector('.cakeDialogue span')?.textContent;
      const street=document.querySelector('.streetDialogue span')?.textContent;
      if(street&&/my car/i.test(street)){
        if(street!=='Hey. That’s my car.')throw Error('Unexpected car dialogue');
        if(frame<bite||!window.stroke?.torn)throw Error('Car reaction before removal');
        if(!events.car)events.car=frame/fps;
      }
      if(words&&words!==captions.at(-1))captions.push(words);
      if(intro.playing&&lane.nav.enabled)throw Error('Unpaused in cutscene');
      while(game.active?.pending)await new Promise(resolve=>setTimeout(resolve,3));
      if(frame>=bite){
        const b=window.stroke;
        for(const [key,value] of Object.entries({touched:b.touched,held:game.hand.hasFood,
          torn:b.torn,mouth:b.firstContact,paid:b.paid})){
          if(value&&!events[key])events[key]=frame/fps;
        }
      }
      if(draw){
        const before=JSON.stringify(pose());
        if(intro.playing&&frame<66+42){
          intro.pose();
          if(game.hand.scene.getObjectByName('First taste')?.visible)throw Error('Menu fork visible after Play');
          if(!(lane.pipeline.params.filmLens.value.x>0))throw Error('Opening matte missing');
          intro.restore();
        }
        lane.draw();
        if(lane.pipeline.params.filmLens.value.x)throw Error('Matte leaked out of film');
        if(before!==JSON.stringify(pose()))throw Error('Intro displaced gameplay pose at '+frame);
      }
      // Step real CSS transitions at the same clock as the fork.
      for(const a of document.getAnimations()){
        if(!animations.has(a)){a.pause();animations.set(a,frame)}
        a.currentTime=1000*(frame-animations.get(a))/fps;
      }
      if(draw)await lane.renderer.backend.device?.queue?.onSubmittedWorkDone();
      if(frame<bite){
        if(route.score.bites||route.here.seconds||game.active||game.hand.hasFood)
          throw Error('Opening changed play state at '+frame);
        if(home!==JSON.stringify(world.orbit.remember()))throw Error('Opening moved the player');
      }
      return [intro.active,intro.playing,menu.open];
    };
    return !route.canSave&&menu.open&&intro.active&&!intro.playing&&!document.getElementById('mainMenu').inert;
  },{fps,bite});
  assert(ready,'Fresh game should open on title');
  const hero=await ev('lane.game.hand.scene.getObjectByName("First taste")?.children.length');
  assert(hero>=3,'Missing title fork');
  if(still||skip||reduced){
    await snap(still?'still':reduced?'reduced':'interrupt');
    await page.locator('#menuPlay').click();
    assert.equal(await ev('lane.intro.playing'),!still);
    if(skip){
      await ev('lane.step(.03)');
      await page.keyboard.press('e');
      assert(await ev('!!lane.game.active'),'First input must start a real cut');
    }else if(!still){
      // Reduced motion keeps the dialogue and action, removing camera moves.
      const spans=await ev(()=>{
        const snapshot=t=>{
          lane.step(t-lane.intro.time);
          lane.intro.pose();
          const {position,quaternion,fov}=lane.camera;
          const transform=[...position.toArray(),...quaternion.toArray(),fov];
          lane.intro.restore();
          return transform;
        };
        return [snapshot(.42),snapshot(2.12),snapshot(2.7),snapshot(3.84),snapshot(4.64),snapshot(5.65),snapshot(5.77),snapshot(9.14),
          snapshot(9.45),snapshot(11.83),snapshot(12.19),snapshot(13.19),snapshot(13.48),snapshot(15.31),
          snapshot(15.74),snapshot(19.08),snapshot(19.28),snapshot(21.61),snapshot(21.94),snapshot(23.38),
          snapshot(23.69),snapshot(26.96),snapshot(27.17),snapshot(28.64),snapshot(28.89),snapshot(30.15),
          snapshot(30.36),snapshot(31.62),snapshot(31.89),snapshot(33.77),snapshot(34.11),snapshot(35.45),snapshot(35.72),snapshot(38.54)];
      });
      assert.deepEqual(spans[0],spans[1]);
      assert.notDeepEqual(spans[1],spans[2]);
      for(let i=2;i<spans.length;i+=2)assert.deepEqual(spans[i],spans[i+1]);
      await snap('earth');
      await page.keyboard.press('Escape');
      assert(await ev('!lane.game.active&&lane.route.score.bites===0'));
    }
    assert(await ev('!lane.intro.active&&!lane.menu.open&&!document.body.classList.contains("cakeIntro")'));
    assert(await ev('lane.nav.enabled&&!document.querySelector(".cakeDialogue")'));
    assert.deepEqual(await ev('cues'),[]);
    return;
  }
  const samples={0:'title',72:'fade',86:'partyFade',108:'banner'};
  for(const [label,t] of Object.entries({
    wide:.57,toast:.93,party:1.46,guests:2.38,friend:2.825,prompt:3.78,
    dig:4.95,forkUp:5.31,lean:5.79,cake:6.64,piece:7.36,light:8.09,shine:8.275,still:8.46,sugar:8.99,hover:9.31,
    notice:9.55,loose:10.16,detached:10.6,floats:10.86,high:11.12,listen:11.63,pan:12.11,spin:12.43,reaction:12.83,beam:13.289,
    up:13.472,reach:13.98,rise:14.14,strain:14.71,street:15.15,arrival:15.875,drop:16.17,desk:16.67,tumble:16.86,catch:17.065,hop:17.16,
    surprise:17.53,crew:18.15,right:18.56,
    project:19.45,world:20.27,cutaway:21.54,question:22.74,answer:23.88,job:25.93,
    full:27.87,threat:29.95,fork:31.21,birthday:32.78,flash:34.02,
    descend:34.34,landing:34.5,steady:35.18,look:35.81,turn:36.23,stare:36.93,
    heldGaze:37.86,lastWord:38.16,glance:38.99,turning:39.689,car:40.47,lane:40.98,walk:41.748,hood:42.563,play:43.032,
    press:43.524,break:43.649,scoop:43.953,lift:44.151,approach:44.333,
    eat:44.639,return:44.898,after:45.59,quiet:46.71
  }))samples[Math.round(start+t*fps)-1]=label;
  const play=await page.locator('#menuPlay').boundingBox();
  for(let frame=0;frame<frames;frame++){
    if(frame===start-24)await page.mouse.move(play.x+play.width*.54,play.y+play.height*.5);
    if(frame===start-7)await page.mouse.down();
    if(frame===start)await page.mouse.up();
    if(frame===bite){
      assert(await ev(`!document.body.classList.contains('cakeIntro')&&
        !lane.game.hand.scene.getObjectByName('First taste')&&
        lane.game.allowed(lane.game.pick(.5,.5))`));
      await ev(v=>{window.soundTime=v},frame/fps);
      await page.keyboard.press('e');
      const kind=await ev(()=>{
        window.stroke=lane.game.active;
        window.events={};
        return stroke?.bit?.tag?.kind;
      });
      assert.equal(kind,'car','First live bite');
      log('First target',kind);
    }
    const name=samples[frame];
    const [live,playing,menu]=await ev(v=>drawTitle(v),{frame,draw:record||!!name});
    assert.equal(menu,frame<start);
    assert.equal(playing,live&&!menu);
    if(frame<start+length*fps-1)assert(live);
    if(frame>=start+length*fps+1)assert(!live);
    if(!record&&!name)continue;
    const image=await page.screenshot({quality:97,type:'jpeg',timeout:30000});
    if(name)write(file(name),image);
    if(clip)await clip.frame(image);
    if(name)log('FRAME',frame,name);
  }
  assert.deepEqual(await ev('cues'),['settle']);
  const dialogue=await ev('captions');
  const script=[/happy birthday/i,/aw, you guys/i,/can we dig in/i,/save me a piece/i,/wait, wait/i,/^Right[.]$/i,
    /planet into cake/i,/change it back/i,/your job/i,/get full/i,/finish the Earth or we’ll have to eat you/i,
    /happy birthday/i,/^What the hell just happened[?]$/];
  assert.equal(dialogue.length,script.length);
  for(const [i,text] of dialogue.entries())assert.match(text,script[i]);
  assert(await ev('lane.nav.enabled&&!document.querySelector(".cakeDialogue")'));
  const sound=file('intro','wav');
  const audio=await mix(sound);
  assert(audio.peak>.01&&audio.peak<1,'Intro foley');
  for(const t of [1.72,3.52,5.06,7.34,8.23,9.93,11.13,13.88,15.04,16.21,17.48,18.25,20.08,22.31,25.42,27.49,29.03,30.54,32.71,34.47,35.43,36.34,37.07,37.69,39.82,41.27]){
    const i=Math.floor((start/fps+t)*20);
    assert(Math.max(...audio.bins.slice(i,i+6))>.001,'Silent scene at '+t);
  }
  const silence=Math.round((start/fps+31.55)*20);
  assert(Math.max(...audio.bins.slice(silence,silence+5))<.001,'Hold the pause before Happy birthday');
  const {touched,held,torn,mouth,paid}=await ev('events');
  const reaction=await ev('events.car');
  assert(reaction>torn&&reaction<torn+.41,'Only react to a real piece leaving the car');
  assert(!await ev('document.querySelector(".streetDialogue")'),'Caption clears after first cut');
  assert(touched<held&&held<torn&&torn<mouth&&mouth<paid,'Contact → lift → bite');
  for(const t of [touched,torn,mouth]){
    const i=Math.floor(t*20);
    assert(Math.max(...audio.bins.slice(i,i+3))>.001,'Silent bite at '+t);
  }
  assert(await ev(`!lane.game.active&&!lane.game.hand.hasFood&&lane.route.score.bites===1&&lane.route.score.cal>0`));
  log('First bite',await ev('events'),await ev('lane.route.score.cal'),'cal');
  if(clip)log('Opening',await clip.finish(file('intro','mp4'),sound));
};

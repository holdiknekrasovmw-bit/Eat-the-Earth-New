// The final swallow has already been credited. Drive the real ending
// camera and sound with a single clock, without advancing play time.
const {resolve}=require('node:path');
const {partyMark}=require('../../src/menu-room.js');
const {keys}=require('../../src/flavors.js');
const {calories,duration}=require('../../src/journey.js');
const runtime=50,hold=3,receipt=49.5;
const stages={
  stars:.52,cherry:1.04,plate:3.43,spotlight:4.92,reveal:5.86,stadium:8.22,crowd:9.83,
  left:11.1,burp:12.33,reaction:13.72,right:15.36,flag:16.4,rival:17.62,
  host:19.48,history:21.1,championship:22.86,finished:24.7,landing:25.35,
  trophy:26.7,lift:28.5,champion:30.4,celebration:32.6,exit:34,
  waiter:36.4,dessert:38.55,pause:40.18,cover:41.72,sun:43.72,heat:46.68,
  smash:47.4,logo:48.62,fade:receipt+.25,results:runtime
};
function proofFrames(times){
  if(times===null)return Object.entries(stages);
  const frames=times.split(',').map(item=>{
    const name=item.trim();
    if(Object.hasOwn(stages,name))return [name,stages[name]];
    const t=Number(name);
    if(!name||!(t>=0&&t<=runtime))throw Error('Unknown ending stage or second: '+name);
    return ['t'+t,t];
  });
  // The scene disposes the dialogue when results appear. Seek in order.
  return frames.sort((a,b)=>a[1]-b[1]);
}

module.exports=async({page,ev,assert,load,snap,log,read,write,file,dir,data,width,height,wait,flags})=>{
  const params=new URLSearchParams(flags),record=params.has('record'),proof=params.has('proof');
  assert(!(proof&&record),'Choose proof or record');
  const frames=proofFrames(proof?params.get('times'):null);
  const fps=Number(params.get('fps')||30),seconds=runtime+hold;
  if(record)assert(Number.isInteger(fps)&&fps>0,'Use a positive whole number of frames per second');
  const mix=record?await require('./offline.cjs')(page,seconds):null;
  let saved;
  if(data){
    saved=JSON.parse(read(resolve(dir,data.endsWith('.json')?data:data+'.json'),'utf8')).here;
    assert.equal(saved?.ratio,1,'Supply a completed journey checkpoint');
  }
  await load(false,false,'&skipmenu&ending');
  if(record||proof)await page.addStyleTag({content:'#play .utilities{visibility:hidden}'});
  if(record)await ev(()=>lane.game.sound.wake());
  await ev(async checkpoint=>{
    const {route:r,nav,game}=lane;
    if(!checkpoint)checkpoint={events:[{key:'velvet',seed:123,vol:r.place.goal*1e6,cal:734}],
      ratio:1,cal:734,size:3374989,volume:r.place.goal*1e6,seconds:7632};
    Object.assign(r.here,checkpoint);
    r.book.clear();
    for(const {key} of r.here.events)r.book.set(key,(r.book.get(key)||0)+1);
    r.extras.recalc();nav.grow(r.size(),true);
    await game.restore();nav.recall();
    lane.step(.012);lane.draw();
  },saved);
  async function ready(){
    await page.waitForFunction(()=>{
      const screen=document.getElementById('ending');
      return typeof screen?.paintEnding==='function'||screen?.classList.contains('plainResult');
    });
    assert(!await page.locator('#ending.plainResult').count(),'Ending renderer failed');
  }
  await ready();
  const state=()=>ev(()=>{
    const {here,book,canSave}=lane.route;
    const {events,ratio,seconds,townSeconds,cal,size,volume,picks,priorRun}=here;
    return {bites:events.length,ratio,seconds,townSeconds,cal,size,volume,picks,priorRun,book:[...book],canSave};
  });
  const before=await state();
  assert.equal(before.canSave,false);
  assert.equal(before.ratio,1);
  if(saved){
    assert.equal(before.bites,saved.events.length);
    assert.equal(before.cal,saved.cal);
    assert.equal(before.seconds,saved.seconds??0);
  }
  const paint=t=>ev(async t=>{
    window.soundTime=t;
    const screen=document.getElementById('ending');
    await screen.paintEnding(t);
    if(screen.classList.contains('plainResult'))throw Error('Ending renderer failed at '+t);
    await lane.renderer.backend.device?.queue?.onSubmittedWorkDone();
    return document.querySelector('.cakeDialogue span')?.textContent?.trim()||'';
  },t);
  if(proof){
    for(const [name,t] of frames){
      await paint(t);
      await snap(name,false,16);
    }
    assert.deepEqual(await state(),before);
    return;
  }

  async function results(){
    assert(await ev(()=>{
      const screen=document.getElementById('ending'),card=screen.querySelector('.receipt');
      return !screen.hidden&&!screen.classList.contains('playing')&&!card.inert&&+getComputedStyle(card).opacity>.99;
    }),'Expected an active score card');
    assert.equal((await page.locator('#ending .lastLine').textContent()).trim(),'Universe Eating Champion');
    assert.equal(await page.locator('.cakeDialogue').count(),0);
    const tally=await page.locator('#tally').textContent();
    assert(tally.includes(before.bites.toLocaleString('en-US')+' scoop')&&tally.includes(calories(before.cal)+' calories'),tally);
    if(before.seconds&&!before.priorRun)assert(tally.includes(duration(before.seconds)),tally);
    assert.deepEqual(await state(),before);
  }
  const dialogue=[];
  const check=async(name,t,words)=>{
    if(t>=18.2&&t<27&&words&&words!==dialogue.at(-1))dialogue.push(words);
    if(name==='dessert')assert.match(words,/Room for dessert\?/i);
    if(name==='pause')assert.doesNotMatch(words,/Room for dessert/i);
    if(name==='logo'||name==='fade')assert(await ev(()=>document.querySelector('#ending.playing .receipt')?.inert),
      'Early score controls at '+t);
  };
  if(record){
    const movie=await require('./encoder.cjs')(page,width,height,fps);
    const names=new Map(frames.map(([name,t])=>[Math.round(t*fps),name]));
    const end=runtime*fps;
    for(let n=0;n<=end;n++){
      const t=n/fps,name=names.get(n),words=await paint(t);
      await check(name,t,words);
      const shot=await page.screenshot({type:'jpeg',quality:98,timeout:42000});
      if(name){write(file(name),shot);log(name,n)}
      // Frame 1500 at 30 fps is the first of exactly 90 result frames.
      await movie.frame(shot,n===end?hold*fps:1);
    }
    const wav=file('foley','wav');
    const {peak,bins}=await mix(wav);
    const result=await movie.finish(file('ending','mp4'),wav);
    log('Ending',result,'audio peak',peak);
    assert.equal(result.frames,seconds*fps);
    assert.equal(result.seconds,seconds);
    assert(peak>.04&&peak<.999,'Invalid final audio peak '+peak);
    for(const [name,start,end] of [
      ['gulp',1.1,1.55],['lights',2.7,3.4],['stadium',5.2,10.2],['burp',12,13.4],['flag',16.15,16.9],
      ['host',18.2,23.7],['announcement',24,26],['trophy',26.7,34.6],['cloche',37.2,37.9],
      ['waiter',37.95,39.5],['sun',41,47],['logo',47.25,49.5]
    ]){
      const sound=bins.slice(Math.ceil(start*20),Math.floor(end*20));
      assert(sound.filter(level=>level>.001).length>=3,'Missing audio during '+name);
    }
  }else{
    for(const [name,t] of frames){
      const words=await paint(t);
      await snap(name,false,16);
      await check(name,t,words);
    }
  }
  const announcement=dialogue.join(' ').replace(/\s+/g,' ');
  assert.match(announcement,/For the first time in the history of the Universe Eating Championship/i);
  assert.match(announcement,/Somebody finished the Earth!/i);
  await results();
  if(record)return;

  // Watching again is local. It must not append a second winning bite.
  await page.locator('#replayEnding').click();
  await ready();
  assert.match(await paint(stages.host),/Universe Eating Championship/i);
  await page.locator('#ending.playing').click({position:{x:30,y:80}});
  await results();
  await page.locator('#afterEarth').click();
  assert.equal(await page.locator('#mapDrawing.cleanPlate').count(),1);
  await page.locator('#goBack').click();
  await page.locator('#afterFlavors').click();
  assert.equal(await page.locator('#pages article').count(),keys.length);
  await page.locator('#close').click();
  // Reserve the space needed by the host action without opening a room.
  await ev(mark=>{
    const button=document.createElement('button');
    button.id='testRoom';button.innerHTML=mark+'Close room';
    document.querySelector('#ending .finalActions').append(button);
  },partyMark);
  for(const [w,h] of [[320,606],[390,844],[667,375],[980,600],[width,height]]){
    await page.setViewportSize({width:w,height:h});await wait(164);
    await snap('card'+w,true,54);
    const layout=await ev(()=>{
      const ids=['afterEarth','afterFlavors','replayEnding','testRoom'];
      return ids.every(id=>{
        const el=document.getElementById(id);
        const {x,y,width:w,height:h}=el.getBoundingClientRect();
        return w>0&&h>0&&x>=0&&y>=0&&x+w<=innerWidth&&y+h<=innerHeight&&el.contains(document.elementFromPoint(x+w/2,y+h/2));
      });
    });
    assert(layout,'Result control clipped at '+w+'×'+h);
  }
  await ev(()=>{document.getElementById('testRoom').remove();lane.route.here.ratio=.99;lane.game.ui.stats()});
  assert(await page.locator('#ending').isHidden());
  await ev(()=>{lane.route.here.ratio=1;lane.game.ui.stats()});
  await ready();
  assert.match(await paint(stages.dessert),/Room for dessert\?/i);
  await page.keyboard.press('Space');
  await results();
  await page.emulateMedia({reducedMotion:'reduce'});
  await ev(()=>{
    const {route,game}=lane;
    route.here.ratio=.99;game.ui.stats();route.here.ratio=1;game.ui.stats();
  });
  await ready();
  await results();
  log('Unchanged result',before.bites,'bites',before.cal,'cal',before.seconds,'seconds');
};

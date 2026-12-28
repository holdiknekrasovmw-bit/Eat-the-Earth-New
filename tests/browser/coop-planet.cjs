// Real concurrent strokes, with one render step shared by all tabs.
// Lab scale changes are test setup only. Everything from contact to
// the shared cut and the permanent volume uses the actual game.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const start=Date.now(),log=(...args)=>console.log(((Date.now()-start)/1000).toFixed(1),...args);
const stem=process.env.RUN||'globe_',folder=resolve(process.env.FRAME_DIR||__dirname);
async function test(){
  const errors=[],pages=[];
  const url=pathToFileURL(resolve(__dirname,'../../The Earth Is Cake - True Scale.html')).href+
    '?frames&menu&lite&threaded&shadow=1024&still&'+(process.env.PARAMS||'');
  const browser=await chromium.launch({headless:true,channel:'chrome',args:['--disable-background-networking',
    '--mute-audio','--disable-backgrounding-occluded-windows','--disable-background-timer-throttling',
    '--enable-unsafe-swiftshader','--disable-renderer-backgrounding']});
  const context=await browser.newContext({viewport:{width:768,height:480},reducedMotion:'reduce'});
  const count=Number(process.env.N||4);
  async function open(i){
    const p=await context.newPage();
    pages.push(p);p.setDefaultTimeout(180000);
    p.on('pageerror',e=>{log(i,'ERROR',e.stack?.slice(0,420));errors.push(e.message)});
    p.on('console',m=>{
      if(m.type()==='error'||/GPUValidationError|device was lost|Could not load/.test(m.text())){errors.push(m.text());log(i,m.text().slice(0,190))}
    });
    await p.goto(url,{waitUntil:'domcontentloaded'});
    await p.waitForFunction('window.lane?.ready||window.failed');
    const ready=await p.evaluate(()=>!window.failed&&!lane.route.canSave&&lane.menu.open);
    assert(ready);
    log(i,'ready',await p.evaluate('lane.info().gpu'));
    return p;
  }
  const all=(fn,extra=null)=>Promise.all(pages.map((p,i)=>p.evaluate(fn,[i,extra])));
  const snap=async(p,name)=>{
    await p.evaluate(async()=>{lane.draw();await lane.renderer.backend.device?.queue?.onSubmittedWorkDone()});
    await p.screenshot({quality:96,path:resolve(folder,stem+name+'.jpg')});
  };
  const status=()=>all(()=>{
    const {game:g,route:r,party}=lane;
    const a=g.active,h=g.pick(.5,.5);
    return {n:r.score.bites,size:r.size(),cal:r.score.cal,roster:party?.count,
      peers:lane.scene.getObjectByName('Co-op players')?.children.length,
      active:a&&[a.age,a.pending,a.reserved,a.submitted,a.paid,!!a.aim,a.atMouth],
      hit:h?.cell?.key,allowed:g.allowed(h),miss:document.getElementById('miss').textContent,
      state:document.querySelector('#menuStatus').textContent};
  });
  const step=seconds=>all(([,seconds])=>{
    for(let t=0;t<seconds-1e-5;t+=1/48)lane.step(1/48);
  },seconds);
  async function waitForAll(expected){
    let info;
    for(let i=0;i<80;i++){
      await step(.1875);
      info=await status();
      if(info.every(s=>s.n===expected&&!s.active))break;
      if(i%8===0)log('in flight',info.map(s=>[s.n,s.active,s.miss]));
      if(i>4&&info.every(s=>!s.active))break;
      await pages[0].waitForTimeout(20);
    }
    const results=await all(()=>{
      const {events,cal,size,volume,ratio}=lane.route.here;
      return JSON.parse(JSON.stringify({events,cal,size,volume,ratio,patches:lane.cuts.ground.cells.size}));
    });
    const [r]=results;
    for(const result of results.slice(1))assert.deepEqual(result,r);
    log('World',r.events.length,r.size,r.cal,r.ratio,r.patches);
    assert.equal(r.events.length,expected);
    assert.equal(r.events.at(-1).players,pages.length);
    assert.equal(r.patches,expected);
    await step(.25);
  }
  async function eatTogether(scale,expected){
    const aimed=await all(([i,s])=>{
      const {nav:n,world:w,game:g,route:r}=lane;
      // Different sides of the same road, then different geographic
      // bearings. No player is placed in somebody else's reservation.
      if(s===1){
        const x=i-1.5;
        for(let j=0;j<6;j++){
          const z=21.74-j*.315;
          n.setPose([x,.432,z,x+.08,0,z-.13,63]);
          if(g.pick(.5,.5)?.cell)break;
        }
      }else{
        r.here.size=s;n.grow(s,true);n.view(1);
        if(s<100000)w.orbit.locate(-121.555-.025*i,36.0444+.019*i,.4,-1.33);
        else w.orbit.locate(-130+78*i,22+6*i,.34,-1.12);
      }
      lane.step(0);
      const h=g.pick(.5,.5);
      return {at:h?.point.toArray(),flavor:h?.cell?.key,allowed:g.allowed(h),scale:n.height};
    },scale);
    log('aim',aimed);
    assert(aimed.every(a=>a.allowed&&a.flavor));
    const started=await all(()=>lane.game.take(.5,.5));
    log('started',started);
    assert(started.every(Boolean));
    await waitForAll(expected);
    await snap(pages[0],'surface'+scale);
  }
  try{
    const h=await open(0);
    await h.evaluate(()=>{document.querySelector('#menuCoop').click();document.querySelector('#menuHost').click()});
    await h.waitForFunction('!!lane.party');
    const code=await h.evaluate('lane.party.code');
    for(let i=1;i<count;i++)await open(i);
    await Promise.all(pages.slice(1).map(p=>p.evaluate(code=>{
      document.querySelector('#menuCoop').click();
      const entry=document.querySelector('#menuCode');
      entry.value=code;entry.dispatchEvent(new Event('input'));document.querySelector('#menuJoin').click();
    },code)));
    await Promise.all(pages.map(p=>p.waitForFunction(n=>lane.party?.count===n,count,{timeout:70000})));
    const looks=await all(()=>lane.route.here.character||'hal');
    log('shared room',looks);
    assert.equal(new Set(looks).size,count);
    await step(.11);await h.waitForTimeout(220);await step(.18);
    log('initial',await status());
    await snap(pages[1],'arrival');
    await eatTogether(1,count);
    await eatTogether(1100,2*count);
    await eatTogether(1020000,3*count);
    if(count>2){
      const drop=pages.pop();
      await drop.close();
      await Promise.all(pages.map(p=>p.waitForFunction(n=>lane.party?.count===n,pages.length,{timeout:22000})));
      await eatTogether(1260000,4*count-1);
    }
    assert.deepEqual(errors,[]);
    assert((await all(()=>localStorage.length===0)).every(Boolean));
    log('VERIFIED simultaneous spherical cuts, membership and exact patches');
  }catch(e){
    log('failure',await status().catch(()=>null));
    throw e;
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});

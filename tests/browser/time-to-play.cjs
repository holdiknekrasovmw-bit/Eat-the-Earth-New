// Open a local build with an isolated temporary Chrome profile. Time from
// file navigation through control and the first submitted GPU work.
const {chromium}=require('playwright');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

async function measure(){
  const [save,turn]=process.argv.slice(2);
  const file=process.env.BUILD||'The Earth Is Cake - True Scale.html';
  const store=new Map();
  let expected=0;
  if(save&&save!=='-'){
    const {biteLog}=await import('../../src/bite-log.js');
    const {version,here}=JSON.parse(readFileSync(save,'utf8'));
    expected=here.events.length;
    biteLog({getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}).write(version,here);
  }
  const browser=await chromium.launch({channel:'chrome',headless:true,
    args:['--mute-audio','--disable-background-networking','--disable-sync','--no-first-run','--enable-gpu']});
  try{
    const page=await browser.newPage({viewport:{width:1736,height:885},deviceScaleFactor:2});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(({items,instant,early})=>{
      for(const [key,value] of items)localStorage.setItem(key,value);
      window.launchTest=new Promise(resolve=>{
        let queued;
        function wait(){
          const game=window.lane;
          if(early&&!queued&&!game?.ready&&document.body?.classList.contains('atTitle')){
            const play=document.getElementById('menuPlay'),menu=document.getElementById('mainMenu');
            const pressed=performance.now();
            play.click();
            queued={pressed,locked:play.disabled&&menu.getAttribute('aria-busy')==='true',
              cursors:[getComputedStyle(menu).cursor,getComputedStyle(play).cursor]};
          }
          if(!game?.ready)return requestAnimationFrame(wait);
          const {renderer,nav,camera,route}=game;
          if(queued)queued.worldMs=game.timing.world-queued.pressed;
          const result={menuMs:queued?.pressed??performance.now(),queued,bites:route.score.bites,cal:route.score.cal,
            webgpu:game.info().gpu,buffer:game.info().drawing};
          if(!queued)document.getElementById('menuPlay').click();
          if(game.intro.playing)window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}));
          requestAnimationFrame(async()=>{
            result.control=nav.enabled;
            await renderer.backend.device?.queue?.onSubmittedWorkDone();
            result.playMs=performance.now();
            const {x,y,z}=camera.position,start=Math.atan2(-x,z)-.4;
            let last=result.playMs;
            const gaps=[];
            function sample(){
              const now=performance.now(),i=gaps.length;
              gaps.push(now-last);last=now;
              if(i===130){
                if(queued)queued.reportedMs=game.timing.first;
                gaps.sort((a,b)=>a-b);
                resolve({...result,medianMs:gaps[65],p95Ms:gaps[124],worstMs:gaps[130],
                  over25:gaps.filter(x=>x>25).length});
                return;
              }
              const yaw=start+1.57*Math.min(1,i/98);
              const pitch=-Math.PI/2+1.484*(instant?1:Math.min(1,i/65));
              const forward=15*Math.cos(pitch);
              nav.setPose([x,y,z,x+forward*Math.sin(yaw),y+15*Math.sin(pitch),z-forward*Math.cos(yaw),54]);
              requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
          });
        }
        requestAnimationFrame(wait);
      }).then(result=>window.launchTiming=result);
    },{items:[...store],instant:turn==='instant',early:turn==='early'});
    await page.goto(pathToFileURL(resolve(file)).href,{waitUntil:'commit'});
    const result=await (await page.waitForFunction(()=>window.launchTiming,null,{timeout:120000})).jsonValue();
    assert.deepEqual(errors,[]);
    assert.equal(result.bites,expected,'Wrong save loaded');
    assert(result.control,'Controls still locked');
    if(turn==='early'){
      assert(result.queued?.locked,'Continue was not queued before world readiness');
      assert(result.queued.cursors.every(c=>c==='auto'||c==='default'),'Loading changed the cursor');
      // Only Continue starts the restore clock. Play opens the birthday film.
      if(expected)assert(result.queued.reportedMs>=result.queued.worldMs,'Continue timing lost the queued wait');
    }
    console.log(JSON.stringify(result,null,2));
  }finally{await browser.close()}
}
measure().catch(error=>{console.error(error);process.exitCode=1});

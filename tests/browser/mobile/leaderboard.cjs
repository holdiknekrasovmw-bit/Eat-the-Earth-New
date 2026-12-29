// Local only. Run against a built copy with the driver's isolated, muted
// mobile context. Neither the finish nor a sign-in contacts Patch.
const {readFileSync}=require('node:fs'),{join}=require('node:path'),{gunzipSync}=require('node:zlib');
module.exports=async({p,ev,url,log,ready,snap,until,tap,wait,assert,cdp,touch,props})=>{
  assert.equal(new URL(url).hostname,'127.0.0.1');
  const {biteLog}=await import('../../../src/bite-log.js');
  const {version,here}=JSON.parse(gunzipSync(readFileSync(join(__dirname,'simulated-4052.json.gz'))));
  const store=new Map();
  biteLog({getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}).write(version,here);
  await p.addInitScript(items=>{
    for(const [k,v] of items)localStorage.setItem(k,v);
    const me={id:'abc',name:'CakeTester'};
    window.calls=[];
    window.patch={
      has:()=>false,
      getPlayer:async()=>me,
      async score(stat,time){calls.push({stat,time});return time},
      async leaderboard(stat){
        if(window.fault)throw Error('offline');
        if(stat==='earth-solo'){
          const entries=calls.map(({time})=>({rank:1,player:me,value:time}));
          return {entries,total:entries.length};
        }
        const names=['SweetTooth','Dewdrop','Zebra','CakeTester','Taro','Berry','Shortcake','Eclair','Peach','Lemon','Buttercream','Honey','Crumb','Cherry','Sugar','Milo','Mango','Melon','<img src=x>'];
        return {total:names.length,entries:names.map((name,i)=>({rank:i+1,value:4268.45+i*86.4,
          player:i===3?me:{id:String(i),name}}))};
      }
    };
  },[...store]);
  const selected=(mode)=>until('document.querySelector(\'#timeBoard [aria-pressed=true]\')?.dataset.mode==="'+mode+'"');
  await p.goto(url,{waitUntil:'commit'});
  await p.locator('#menuTimes').waitFor();
  await snap('title');
  await tap('#menuTimes');await selected('solo');await snap('empty');
  await tap('[data-mode="coop"]');await selected('coop');
  await until('document.querySelectorAll(".timeRow").length===19');
  assert.equal(await ev('document.querySelector("#timesRank").textContent'),'#4');
  assert.equal(await ev('document.querySelectorAll(".timeRow img").length'),0);
  await snap('board');
  await p.setViewportSize({width:844,height:390});await wait(310);await snap('wide');
  await p.setViewportSize(props.viewport);await wait(300);
  await ev('window.fault=true');await tap('#timesRefresh');await snap('error-handled');
  await ev('window.fault=false');await tap('#timesRefresh');
  await until('document.querySelectorAll(".timeRow").length===19');
  await p.keyboard.press('Escape');await until('!document.querySelector("#timeBoard")');
  assert(await p.locator('#menuPlay').isVisible());
  if(!cdp)return;
  await tap('#menuPlay');await ready();await until('lane.nav.enabled');await wait(450);
  await tap('#menu');await tap('#pauseTimes');await selected('solo');
  await tap('#timesClose');await until('document.querySelector("#dialog").open');
  await snap('pause');await tap('#resume');await wait(500);
  assert.deepEqual(await ev('window.calls'),[]);
  const {width:w,height:h}=props.viewport;
  await touch('Start',[[Math.round(.62*w),Math.round(.49*h),1]]);
  await until('document.querySelector("#ending.playing")',20000);
  await touch('End');await wait(500);
  await until('calls.length===1',5000);
  const time=await ev('Math.round(lane.route.here.seconds*100)/100');
  assert.deepEqual(await ev('window.calls'),[{stat:'earth-solo',time}]);
  assert(time>=here.seconds);
  await p.keyboard.press('Escape');await until('!document.querySelector("#ending.playing")');
  await wait(500);await snap('finish');await tap('#afterTimes');await selected('solo');
  await until('document.querySelector("#timesRank").textContent==="#1"');
  await snap('result');
  await tap('#timesClose');await tap('#replayEnding');await wait(250);
  await p.keyboard.press('Escape');await wait(500);
  assert.equal(await ev('window.calls.length'),1);
  log('Finished',time);
};

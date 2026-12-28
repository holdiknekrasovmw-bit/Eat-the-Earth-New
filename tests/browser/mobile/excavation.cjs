// Resume a synthetic 30-minute save after digging a shaft and walking
// away. Break only the shared draw path after the loading frames.
const {readFileSync}=require('node:fs'),{join}=require('node:path'),{gunzipSync}=require('node:zlib');
module.exports=async({p,ev,url,diag,ready,snap,until,tap,wait,assert,bad})=>{
  const {biteLog}=await import('../../../src/bite-log.js');
  const {version,here}=JSON.parse(gunzipSync(readFileSync(join(__dirname,'simulated-3000.json.gz'))));
  here.events.length=823;
  here.volume=here.events.reduce((s,e)=>s+e.vol,0);
  here.cal=here.events.reduce((s,e)=>s+e.cal,0);
  assert.equal(here.cal,10103579);
  here.size=here.events.at(-1).stroke.body;
  here.picks.length=7;here.fork='honey';here.seconds=1800;here.townSeconds=1700;here.ratio=0;
  const radius=6371016.2,x=340/(2*radius);
  here.view=[x,0,0,Math.sqrt(1-x*x),-1.45,0,0,0,0,1,radius,5.84,65];
  let depth=0;
  for(const e of here.events.slice(-160,-10)){
    if(!e.cell)continue;
    e.cell={x:0,y:-depth,z:30,key:'cocoa'};depth+=.4;
    e.key='cocoa';e.up=[0,1,0];e.stroke.links=[];e.stroke.closed=false;
  }
  const store=new Map();
  biteLog({getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}).write(version,here);
  const fault=process.env.GPU_FAULT==='draw';
  await p.addInitScript(({items,fault})=>{
    if(sessionStorage.seeded)return;
    for(const [key,value] of items)localStorage.setItem(key,value);
    sessionStorage.seeded='1';
    if(!fault)return;
    const watch=setInterval(()=>{
      const main=window.lane?.pipeline?.main;
      if(!main?.still)return;
      clearInterval(watch);
      const finish=main.still.finishRenderList;
      main.still.finishRenderList=function(...args){
        if(lane.ready&&lane.nav.enabled&&lane.cuts.ground.root.children.length>100)
          throw Error('Simulated excavation draw failure');
        return finish.apply(this,args);
      };
    },10);
  },{items:[...store],fault});
  const resume=async()=>{
    await p.locator('#menuPlay').waitFor();
    await tap('#menuPlay');await ready();
    await until('lane.nav.enabled&&!lane.menu.open||window.failed');
    await wait(900);assert(!await ev('window.failed'));
    assert(await ev('lane.info().gpu'));
    assert(await ev('lane.route.here.events.some(e=>e.cell?.y<-50)'));
  };
  await p.goto(url,{waitUntil:'commit'});await resume();
  await diag('continued');
  assert.equal(await ev('lane.route.score.cal'),here.cal);
  assert.equal(await ev('lane.route.score.bites'),here.events.length);
  assert.equal(await ev('!!lane.pipeline.main.directGeometry'),fault);
  if(fault){
    const expected=bad.filter(s=>s.includes('Simulated excavation draw failure'));
    assert.equal(expected.length,2);
    bad.splice(0,bad.length,...bad.filter(s=>!expected.includes(s)));
  }
  await snap('world');
  await until('!!document.querySelector("canvas.near")',15000);
  await p.keyboard.press('e');
  await until('lane.route.score.bites===824&&!lane.game.active',15000);
  const increased=await ev('lane.route.score.cal');
  assert(increased>here.cal);
  await ev('lane.route.save(true)');
  await p.reload({waitUntil:'commit'});await resume();
  assert.equal(await ev('lane.route.score.bites'),824);
  assert.equal(await ev('lane.route.score.cal'),increased);
  assert(!await ev('lane.pipeline.main.directGeometry'));
  await diag('reloaded');await snap('saved');
};

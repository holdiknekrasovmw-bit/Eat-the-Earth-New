// Restore a finished world from the same storage pages that a browser uses.
// The completion screen, world summary, flavors and upgrades must agree.
const {join}=require('node:path');
const {biteLog}=require('../../src/bite-log.js');
const {keys}=require('../../src/recipes.js');
module.exports=async({page,ev,assert,load,wait,snap,log,read,dir,data,width,height})=>{
  const {here,version}=JSON.parse(read(join(dir,data+'.json'),'utf8'));
  const n=here.events.length,score=here.cal,flavors=new Set(here.events.map(e=>e.key)).size;
  assert.equal(here.ratio,1);
  const items=new Map();
  biteLog({getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)}).write(version,here);
  await page.addInitScript(pairs=>{
    if(location.protocol==='file:')for(const [key,value] of pairs)localStorage.setItem(key,value);
  },[...items]);
  await load(false,true);
  const click=id=>page.locator('#'+id).click({timeout:5500});
  const capture=async name=>{await page.mouse.move(0,0);await wait(485);await snap(name,false)};
  const text=()=>page.locator('body').innerText();
  const display=await ev(()=>({ready:lane.route.canSave,cal:lane.route.score.cal,n:lane.route.score.bites,
      done:lane.route.here.ratio,pts:lane.route.extras.earned,free:lane.route.extras.available,
      old:lane.route.here.events.some(e=>'sweet' in e),active:lane.route.here.seconds}));
  log('RESTORE',JSON.stringify(display));
  assert.deepEqual(display,{ready:true,cal:score,n,done:1,pts:48,free:0,old:false,active:here.seconds});
  assert((await text()).includes(flavors+'/'+keys.length+' flavors'));
  assert(!/secret|found my car|collectibles|finds/i.test(await text()));
  await capture('end');
  await click('afterEarth');await capture('place');
  assert.equal(await page.locator('#mapDrawing.cleanPlate').count(),1);
  assert((await page.locator('.planetSpan').innerText()).includes('Earth was'));
  await page.locator('.splits summary').click();await capture('records');
  const records=await page.locator('.splits').innerText();
  assert(records.includes('Time in town')&&records.includes('snowy summit'));
  assert(!(await text()).includes('Next point'));
  const results=async()=>assert.equal(await page.locator('#resumeBites').innerText(),'See results');
  await click('forkList');await capture('forks');await results();
  assert(!(await text()).includes('while you eat'));
  assert.equal(await page.locator('.utensil button').count(),await ev('document.querySelector("#tab-forks b").innerText.split("/").map(Number)[0]'));
  await click('tab-upgrades');await capture('body');await results();
  assert((await text()).includes('All upgrades complete'));
  assert((await text()).includes('All 48 points earned'));
  assert.equal(await page.locator('.skill .on').count(),48);
  assert.equal(await page.locator('#tab-parts').count(),0);
  await click('resumeBites');await click('afterFlavors');await capture('book');
  assert((await text()).includes('Flavor book'));
  assert.equal(await page.locator('#pages article').count(),keys.length);
  assert(!/secret|found my car|collectibles|finds/i.test(await text()));
  await click('close');
  await click('menu');
  assert.equal(await page.locator('#resume').innerText(),'See results');
  await click('resume');
  for(const [w,h] of [[320,606],[390,844],[667,375],[980,600],[width,height]]){
    await page.setViewportSize({width:w,height:h});await wait(230);
    if(w<900)await snap('screen'+w,false);
    const data=await ev(()=>{
      const rect=id=>document.getElementById(id).getBoundingClientRect(),inside=id=>{
        const r=rect(id),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        return !!t?.closest('#'+id)&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;
      };
      return {a:inside('afterEarth'),b:inside('afterFlavors'),time:lane.route.here.seconds,head:rect('ending').top};
    });
    log('REVIEW',w,h,JSON.stringify(data));
    assert(data.a&&data.b&&data.time===here.seconds);
  }
};

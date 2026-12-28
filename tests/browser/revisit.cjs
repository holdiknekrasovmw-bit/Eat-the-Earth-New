// Load a late save in an isolated profile. Compare the original camera and
// five rays through the reconstructed scene, then try the next real bite.
const {join}=require('node:path');
const {B}=require('../../src/earth-space.js');
module.exports=async({page,ev,wait,assert,load,snap,log,read,dir,data})=>{
 const [source,...stops]=data.split(',');
 assert(stops.length);
 for(const id of stops){
   const checkpoint=JSON.parse(read(join(dir,source+'save'+id+'.json'),'utf8'));
   const {here,version}=checkpoint;
   // A checkpoint can land mid-stride. A save keeps the standing eye
   // height, without the temporary walking bob. Measure that offset from
   // the original checkpoint before loading, then probe the same rays.
   const [x,y,z]=checkpoint.pose;
   const bob=Math.hypot(x,y+B,z)-here.view[10]-here.view[11];
   assert(Math.abs(bob)<=Math.max(.105,.0121*here.view[11]));
   await page.addInitScript(({id,seed,bob})=>{
     if(location.protocol!=='file:'||new URLSearchParams(location.search).get('testSave')!==id)return;
     if(sessionStorage.getItem('loaded')!==id){
       localStorage.clear();
       localStorage.setItem('earth-cake.scale.v1',seed);
       sessionStorage.setItem('loaded',id);
     }
     function before(){
       if(!window.lane?.ready)return requestAnimationFrame(before);
       const {camera:c,game:g,world:w,route:r,cuts:k}=lane;
       const rest=c.position.clone();
       c.position.addScaledVector(c.footing.up,bob);
       const pose=c.position.toArray(),hits=[.29,.39,.5,.61,.71].map(x=>g.pick(x,.5)?.point?.toArray()??null);
       c.position.copy(rest);c.updateMatrixWorld(true);
       window.firstLoad={pose,hits,p:w.orbit.pitch,under:w.orbit.ground,eye:w.orbit.height,
         speed:r.extras.speed,canSave:r.canSave,perks:r.here.picks,height:c.bodySize,cal:r.score.cal,
         eaten:r.here.ratio,kept:k.ground.cells.size,bites:r.score.bites,seconds:r.here.seconds};
     }
     requestAnimationFrame(before);
   },{id,bob,seed:JSON.stringify({here,version})});
   const loading=load(false,true,'&testSave='+id);
   if(here.events.length>=250&&here.ratio<1){
     await page.waitForFunction(id=>new URLSearchParams(location.search).get('testSave')===id&&
       (document.querySelector('#opening.restoring')||window.lane?.ready||window.failed),id);
     if(await page.locator('#returning').isVisible()){
       await snap(id+'returning',false,100);
     }
   }
   await loading;
   await page.waitForFunction('window.firstLoad');
   const restored=await ev('firstLoad');
   const distance=(a,b)=>a&&b?Math.hypot(...a.map((x,i)=>x-b[i]))/restored.height:Number(!!a!==!!b);
   const eye=distance(restored.pose,checkpoint.pose);
   const rays=restored.hits.map((x,i)=>distance(x,checkpoint.hits[i]));
   log('RELOAD',id,JSON.stringify(restored));log('DIFFERENCE',id,eye,rays);
   await snap(id,false,150);
   assert(restored.canSave&&restored.bites===here.events.length);
   assert(Math.abs(restored.under-here.view[10])<.001);
   assert(Math.abs(restored.eye-here.view[11])<.001);
   assert(Math.abs(restored.p-here.view[4])<1e-6);
   assert.deepEqual(restored.perks,version<3?here.picks.flatMap(id=>[id,id]):here.picks);
   assert(Math.abs(restored.height-here.size)<.00001&&Math.abs(restored.cal/here.cal-1)<1e-10);
   assert(eye<.0001);
   assert(rays.every(d=>d<.001),'The saved cut must line up with the restored view');
   if(here.seconds!==undefined)assert(Math.abs(restored.seconds-here.seconds)<1);
   await page.keyboard.press('g');
   await page.locator('.splits summary').click();
   const record=await page.locator('.splits').innerText();
   log('RECORDS',id,JSON.stringify(record));
   assert(record.includes('Time in town')&&record.includes('First snowy summit'));
   if(here.townSeconds===undefined)assert(record.includes('since update'));
   else assert.equal(await ev('lane.route.here.townSeconds'),here.townSeconds);
   await snap(id+'stats',false,300);
   await page.locator('#goBack').click();
   if(here.ratio===1){
     assert(restored.hits.every(p=>p===null));
     assert(await page.locator('#ending').isVisible());
     assert(!await ev('lane.game.active'));
   }
   if(restored.eaten<1&&await ev('lane.game.allowed(lane.game.pick(.5,.5))')){
     await page.keyboard.press('e');
     await page.waitForFunction('!lane.game.active',null,{timeout:50000});
     await wait(520);
     const more=await ev(()=>{
       const raw=JSON.parse(localStorage.getItem('earth-cake.scale.v1'));
       return [lane.route.score.bites,lane.route.here.ratio,raw.count??raw.here.events.length,
         raw.pages?.length||0,raw.here.seconds,lane.route.here.size,lane.route.score.cal,lane.route.here.picks];
     });
     log('CONTINUED',id,more);assert(more[0]===restored.bites+1&&more[0]===more[2]);
     if(more[0]>232)assert(more[3]>0);
     assert(more[4]>=restored.seconds);
     await page.reload({waitUntil:'domcontentloaded'});
     await page.waitForFunction('window.firstLoad');
     const resumed=await ev('firstLoad');
     log('RESUMED',id,JSON.stringify(resumed));
     assert(resumed.canSave&&resumed.bites===more[0]);
     assert(resumed.seconds>=more[4]&&resumed.cal===more[6]);
     assert(Math.abs(resumed.height-more[5])<1e-5);
     assert.deepEqual(resumed.perks,more[7]);
     await snap(id+'continued',false,100);
   }
   await page.goto('about:blank');await wait(300);
 }
};

// Direct selection, queued mid-stroke switches, real cut and real grip.
// The normal game first, then the no-save playtest for the full set.
const {ids:tools,shortcuts}=require('./tool-slots.cjs');
module.exports=async({ev,load,page,log,logJSON,snap,assert,flags})=>{
 const press=key=>page.keyboard.press(key);
 const attach=()=>ev(()=>{
   const {route:r,game:g}=lane;
   lane.nav.dismiss();
   window.tickFor=async(seconds=.4)=>{
     const dt=1/60;
     for(let t=0;t<seconds-.001;t+=dt){
       if(g.active?.pending)while(g.active?.pending)await new Promise(resolve=>setTimeout(resolve,3));
       lane.step(dt);
     }
     const h=g.hand,b=g.active,f=h.fork;
     return {tool:f.item.id,name:f.name,id:r.extras.gear.current.id,visible:f.children.filter(m=>m.visible).length,
       settled:b?.cradle?.offset.toArray(),locked:b?.aim?.locked,power:b?.perks,dep:b?.depth,time:b?.age,n:r.score.bites,cal:r.score.cal,
       current:b?.stroke.tool||'dessert',target:b?.point.toArray(),paid:b?.paid,hasFood:h.hasFood,
       vol:r.here.events.at(-1)?.vol,active:!!b,gesture:b?.aim?.pressQ.toArray(),real:!r.extras.testing,
       score:r.here.events.at(-1)?.recipe?.stroke.tool||r.here.events.at(-1)?.stroke?.tool||'dessert'};
   };
 });
 const step=s=>ev('tickFor('+s+')');
 if(!flags.includes('onlySet')){
   await load(false,true);await press('m');await attach();
   assert.equal((await step(.5)).id,'dessert');
   await press('2');assert.equal((await step(.4)).tool,'mint');
   await press('3');assert.equal((await step(.4)).tool,'mint');
   assert.match(await page.locator('#gift').textContent(),/locked/i);
   await press('Shift+q');assert.equal((await step(.4)).tool,'dessert');
   await press('q');assert.equal((await step(.4)).tool,'mint');
   await press('f');await snap('goals',true,430);
   assert.equal(await page.locator('[data-tool]').count(),tools.length);
   assert.equal(await page.locator('.pending[data-tool]').count(),tools.length-2);
   const locked=[['cherry','Tablespoon','25K'],['honey','Cake server','125K'],['plum','Carving fork','2M'],
     ['tongs','Serving tongs','6M'],['scoop','Steel spatula','20M'],['melon','Melon baller','52M'],
     ['tide','Ladle','140M'],['pizza','Pizza cutter','450M'],['ember','Steel shovel','2.5B'],
     ['icecream','Ice cream scoop','23B'],['whisk','Whisk','400B'],['star','Star cookie cutter','4T'],['golden','Golden fork','150T']];
   for(const [id,name,goal] of locked){
     await press(shortcuts[id]);
     const hint=await page.locator('#toolNote').textContent();
     assert(hint.includes(name),id+' lock message');
     assert.equal(await page.locator('#inspection h3').textContent(),name);
     const progress=await page.locator('#inspection .toolUnlock small').allTextContents();
     assert.deepEqual(progress,['0 / '+goal]);
     assert(hint.endsWith('Reach '+goal+' calories'),id+' calorie target');
     assert.equal(await page.locator('#use-mint').getAttribute('aria-pressed'),'true');
   }
   await press('1');assert.equal(await page.locator('#use-dessert').getAttribute('aria-pressed'),'true');
   await press('q');assert.equal(await page.locator('#use-mint').getAttribute('aria-pressed'),'true');
   await press('Escape');await step(.5);
   assert(await ev('lane.game.take(.5,.5)'));await step(.75);
   await press('1');assert.equal((await step(.1)).tool,'mint');
   const paid=await step(2);assert(await ev("lane.route.canSave"));
   assert.equal(paid.tool,'dessert');assert.equal(paid.score,'mint');assert(paid.vol>0);
   await press('2');await step(.3);
   assert.equal(await ev(`JSON.parse(localStorage.getItem("earth-cake.scale.v1")).here.fork`),"mint");
   await load(false,true);await attach();
   const loaded=await step(.6);log('RESUME',loaded);
   assert.equal(loaded.n,1);assert.equal(loaded.tool,'mint');assert.equal(loaded.cal,paid.cal);assert.equal(loaded.vol,paid.vol);
 }
 await load(true);await press('m');await attach();await step(.56);await snap('preview',true,380);
 await page.locator('#allTools').click();
 assert(await ev('lane.route.extras.testing&&!lane.route.canSave&&lane.route.extras.available===48'));
 const wheel=await ev(()=>[...document.querySelectorAll('.utensil')].map(row=>[
   row.dataset.tool,row.querySelector('.equipSlot').getAttribute('aria-keyshortcuts'),row.querySelector('.slotNo').textContent
 ]));
 assert.deepEqual(wheel,tools.map(id=>[id,shortcuts[id],shortcuts[id].replace('Shift+','⇧')]));
 await snap('all',true,520);
 await page.locator('#resumeBites').click();await step(.3);
 const pitch=await ev('lane.world.orbit.pitch');
 const result=[];
 for(let [i,id] of tools.entries()){
   assert.equal(await ev('lane.world.orbit.pitch'),pitch,'undo moved the next tool off target');
   await press(shortcuts[id]);const before=await step(1.6);
   assert.equal(before.tool,id);assert.equal(before.n,0);
   await snap(id);
   assert(await ev('lane.game.take(.5,.5,true)'));
   const touch=await step(.5);log('TOUCH',id,touch.locked,touch.dep,touch.time,touch.settled);
   assert(touch.locked?.some(Boolean),id+' missed the actual metal');
   assert.equal(touch.current,id);
   if(flags.includes('detail'))await snap(id+'Contact');
   if(['mint','cherry','scoop','honey','tide','ember'].includes(id))assert(touch.settled,id+' dropped its load');
   const carry=await step(.63);assert(carry.hasFood);
   await snap(id+'Bite');
   await press('q');const pass=await step(.35);
   assert.equal(pass.tool,id);assert(pass.hasFood);
   const done=await step(1.61);
   assert(done.n===1&&done.vol>0&&done.cal===Math.round(done.vol/3)&&!done.active&&!done.hasFood);
   assert.equal(done.score,id);assert.equal(done.tool,tools[(i+1)%tools.length]);
   result.push({id,locks:touch.locked,gesture:touch.gesture,pos:touch.target,vol:done.vol,cal:done.cal});
   if(flags.includes('detail'))await snap(id+'Cut');
   await press('z');await step(.43); 
 }
 assert.equal(new Set(result.map(r=>r.vol)).size,tools.length);
 assert.equal(new Set(result.map(r=>r.pos.join(','))).size,1);
 assert.equal(new Set(result.map(r=>r.gesture.join(''))).size,tools.length);
 // A switch and click on the same frame must use the requested slot.
 await press('5');assert(await ev('lane.game.take(.5,.5,true)'));
 const urgent=await step(.78);assert(urgent.locked?.some(Boolean));
 assert.equal(urgent.tool,'plum');assert.equal(urgent.current,'plum');
 await step(2);await press('z');await step(.3);
 logJSON('results',result);log('CUTS',result.map(r=>[r.id,Math.round(r.vol),r.cal]));
 assert(!await ev('lane.route.canSave'));
};

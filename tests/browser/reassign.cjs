// Reassign earned points only through the diagram. A second load checks
// both the original cuts and the visible measurements after a refund.
const {join}=require('node:path');
const {samples}=require('../../src/samples.js');
module.exports=async({page,ev,assert,load,wait,snap,log,read,dir,data,width,height})=>{
  const {here,version}=JSON.parse(read(join(dir,data+'.json'),'utf8'));
  const storage='earth-cake.scale.v1';
  await page.addInitScript(({seed,storage})=>{
    if(location.protocol==='file:'&&!localStorage.getItem(storage))localStorage.setItem(storage,seed);
  },{seed:JSON.stringify({here,version}),storage});
  const key=k=>page.keyboard.press(k),click=id=>page.locator('#'+id).click({timeout:5000});
  const still=async()=>{await page.mouse.move(0,0);await wait(465)};
  const readout=()=>ev(()=>{
    const r=lane.route,a=r.extras;
    return {save:r.canSave,n:r.here.events.length,cal:r.score.cal,pts:a.earned,free:a.available,
      levels:{...a.levels},fork:a.gear.current.id,pages:JSON.parse(localStorage.getItem('earth-cake.scale.v1')).pages?.length||0};
  });
  async function drawing(){
    await still();
    const rows=await ev(()=>[...document.querySelectorAll('.measure')].map(m=>{
      const part=m.closest('[data-region]'),id=part.dataset.region,style=getComputedStyle(m);
      const transform=m.querySelector('.travel')||m;
      const box=transform.getBoundingClientRect(),g=document.getElementById(id+'-gain').textContent;
      return {id,active:+style.opacity>0,bonus:parseInt(g,10),factor:parseFloat(style.getPropertyValue('--factor')),
        local:id==='stride'?box.height:box.width,anchored:getComputedStyle(part).transform==='none'};
    }));
    assert.equal(rows.length,6);
    for(const row of rows){
      assert.equal(row.active,row.bonus>0,row.id);
      assert(Math.abs(1+row.bonus/100-row.factor)<1e-7);
      assert(row.local>4&&row.anchored,JSON.stringify(row));
    }
    return ['wide','quick','stride'].map(id=>rows.find(r=>r.id===id).local);
  }
  const point=async(x,y,id)=>{
    const hit=await ev(([x,y])=>{
      const svg=document.querySelector('.blueprint'),v=svg.createSVGPoint();v.x=x;v.y=y;
      const p=v.matrixTransform(svg.getScreenCTM()),t=document.elementFromPoint(p.x,p.y);
      return [p.x,p.y,t.closest('[data-region]')?.dataset.region||t.closest('button')?.id];
    },[x,y]);
    assert([id,id+'-pin'].includes(hit[2]),JSON.stringify(hit));
    await page.mouse.click(hit[0],hit[1]);
  };
  const boot=load(false,true);
  await page.waitForFunction('document.getElementById("returning")?.querySelector(".cutlery")');
  await snap('restoring',false);
  await boot;
  await key('m');
  const initial=await readout();
  const slice=await page.locator('#lastCake').getAttribute('src');
  assert(slice&&slice===samples[here.events.at(-1).key],'Restore the last flavor on the calorie counter');
  log('START',JSON.stringify(initial));
  assert(initial.save&&initial.n===here.events.length&&initial.cal===here.cal);
  assert(initial.pts>=11&&initial.levels.wide>0&&initial.levels.quick>0&&initial.levels.press>=2);
  if(await ev('lane.world.orbit.pitch<-.6')){
    await page.keyboard.down('ArrowUp');
    await page.waitForFunction('lane.world.orbit.pitch>=-.42',null,{timeout:6000});
    await page.keyboard.up('ArrowUp');
  }
  await key('u');await still();
  assert.equal(await page.locator('#tryTools').count(),0);
  for(let i=0;i<2;i++)await click('press-sub');
  await click('tab-upgrades');
  await click('wide-sub');await click('quick-sub');
  const a=await readout();
  assert.equal(a.free,initial.free+4);
  const before=await drawing();
  // Change two pins and the leg on the opposite side of the diagram.
  const parts=[[133,61,'wide'],[207,185,'quick'],[103,303,'stride']];
  for(const [x,y,id] of parts)await point(x,y,id);
  const after=await drawing();
  log('MEASURE',before,after);
  for(let i=0;i<3;i++)assert(after[i]>before[i]+.1);
  await click('wide-sub');await click('quick-sub');await click('stride-sub');
  assert.deepEqual(await drawing(),before);
  await point(103,303,'stride');await click('stride-pin');
  const expected=await readout();
  assert.equal(expected.free,initial.free+2);
  assert.equal(expected.levels.stride,initial.levels.stride+2);
  assert.equal(expected.cal,initial.cal);
  assert(expected.pages>0);
  const measurement=await drawing();
  await snap('town',false);
  await page.setViewportSize({width:390,height:844});
  await drawing();await snap('mobile',false);
  await page.setViewportSize({width,height});
  await click('tab-forks');await still();await snap('tools',false);
  await click('tab-book');await still();await snap('flavors',false);
  const known=await page.locator('#pages article.tasted').count();
  assert.equal(known,await ev('lane.route.book.size'));
  assert.equal(await page.locator('#pages .specimen img').count(),Object.keys(samples).length);
  assert(await ev('[...document.querySelectorAll(".specimen img")].every(img=>img.complete&&img.naturalWidth)'));
  await click('tab-places');await still();await snap('world',false);
  assert((await page.locator('.saveLine').innerText()).includes('Saved in this browser'));
  assert((await page.locator('.earthCoords').innerText()).includes('°'));
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction('window.lane?.ready');
  await key('u');
  assert.deepEqual(await readout(),expected);
  assert.deepEqual(await drawing(),measurement);
  log('SAVED',JSON.stringify(expected));
  await click('resumeBites');
};

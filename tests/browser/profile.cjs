// Check a real saved run in an isolated profile. Keep rendering and
// walking cost separate from synchronous startup and GPU compilation.
const {join}=require('node:path');
module.exports=async({page,ev,assert,load,wait,snap,log,read,dir,data})=>{
  const {here,version}=JSON.parse(read(join(dir,data+'.json'),'utf8'));
  await page.addInitScript(seed=>{
    if(location.protocol==='file:')localStorage.setItem('earth-cake.scale.v1',seed);
  },JSON.stringify({here,version}));
  await load(false,true);
  await page.keyboard.press('m');
  assert.equal(await ev('lane.route.score.bites'),here.events.length);
  for(const pose of ['down','across']){
    if(pose==='across')await ev('lane.world.orbit.look(0,lane.world.orbit.pitch+.32)');
    await wait(500);
    const metrics=await ev(async()=>{
      const {camera:c,game:g,cuts:k,world:w,route:r}=lane;
      const frames=[];
      for(let i=0;i<34;i++)frames.push(await new Promise(requestAnimationFrame));
      const pick=performance.now();
      for(let j=0;j<100;j++)g.pick(j/100,.61);
      const step=performance.now();
      const up=c.footing.up;
      for(let i=0;i<100;i++)g.pick.support(up,w.radius);
      const finish=performance.now();
      const info=lane.info(),root=k.ground.root;
      let count=0,meshes=0,tris=0;
      for(const p of root.children)if(p.visible){count++;for(const o of p.children){meshes++;tris+=o.geometry.index.count/3}}
      const rates=frames.slice(1).map((t,j)=>t-frames[j]).sort((a,b)=>a-b);
      return {pose:c.position.toArray(),pitch:w.orbit.pitch,bites:r.score.bites,size:r.here.size,render:info.render,visible:info.visible,
        elements:info.elements,tris,patches:root.children.length,count,meshes,fpsMedian:Math.round(1000/rates[16]),
        p90:Math.round(rates[29]),pick:(step-pick)/100,foot:(finish-step)/100};
    });
    log('PROFILE',pose,JSON.stringify(metrics));
    await snap(pose,false);
  }
};

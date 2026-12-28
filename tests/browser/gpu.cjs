// Measure each fragment-stage texture count during a full-quality bite.
module.exports=async({page,load,snap,log,ev,assert,data,logJSON})=>{
  await page.addInitScript(()=>{
    const modules=[],layouts=new WeakMap();
    window.metrics={modules,totals:[],issues:[]};
    if(!window.GPUDevice)return;
    const p=GPUDevice.prototype;
    const layout=p.createBindGroupLayout,pipeline=p.createPipelineLayout;
    p.createBindGroupLayout=function(opts){
      const result=layout.call(this,opts);
      layouts.set(result,opts.entries.filter(e=>(e.visibility&2)&&e.texture).map(e=>[e.binding,e.texture.viewDimension||'2d',e.texture.sampleType||'float']));
      return result;
    };
    p.createPipelineLayout=function(opts){
      const sampled=opts.bindGroupLayouts.map(b=>layouts.get(b)||[]);
      const count=sampled.flat().length;
      const {metrics}=window;
      if(count>=(metrics.peak||0)){
        metrics.peak=count;metrics.peakDetails=sampled;
      }
      if(count>16)metrics.issues.push(sampled);
      if(!metrics.totals.includes(count))metrics.totals.push(count);
      return pipeline.call(this,opts);
    };
    const create=p.createShaderModule;
    p.createShaderModule=function(opts){
      const slots=opts.code.match(/[^\n]*:\s*texture_[^\n]*/g)||[];
      if(slots.length>10)modules.push([opts.label,slots.length,slots.map(s=>s.trim())]);
      return create.call(this,opts);
    };
  });
  await load(true);
  await ev(s=>{
    const {nav:n,lab:l}=lane;n.dismiss();
    l.frame(s?Math.log(s)/Math.log(l.cap):1);l.stop();
    for(let t=0;t<24;t++)lane.step(1/30);
  }, Number(data));
  await page.keyboard.press('m');
  await snap('start');
  await page.keyboard.press('e');
  await ev('lane.step(.05)');
  await page.waitForFunction('!lane.game.active?.pending');
  for(const [i,count] of [9,4,5,6,8,18,42].entries()){
    await ev(count=>{for(let i=0;i<count;i++)lane.step(1/30)},count);
    await snap('scoop'+i);
  }
  const report=await ev('window.metrics');
  logJSON('textures',report);log('TEXTURES',report.peak,JSON.stringify(report.peakDetails));
  log('SHADERS',JSON.stringify(report.modules.map(([name,count,items])=>[name,count,items.filter(x=>x.includes('3d')).length])));
  assert.equal(await ev('lane.route.score.bites'),1);
  assert.equal(report.issues.length,0);
};

// A ready flag, a triangle count and even a successful scoop can all be
// positive while the player sees nothing but sky. Check the picture too.
module.exports=async({p,ev,url,ready,snap,until,tap,wait,assert,bad,log})=>{
  const fault=process.env.GPU_FAULT||'';
  assert(['','silent','reject'].includes(fault));
  await p.addInitScript(fault=>{
    const gpu=GPUDevice.prototype,make=gpu.createShaderModule,compile=gpu.createRenderPipelineAsync;
    const volume=new WeakSet();
    window.affected=0;
    gpu.createShaderModule=function(descriptor){
      let {code}=descriptor;
      const world=code.includes('texture_3d')&&code.includes('@fragment');
      if(world&&fault==='silent'){
        affected++;
        code=code.replace(/(@fragment[^{]*\{)/,'$1 if (true) { discard; }');
      }
      const module=make.call(this,{...descriptor,code});
      if(world)volume.add(module);
      return module;
    };
    gpu.createRenderPipelineAsync=function(descriptor){
      if(fault==='reject'&&volume.has(descriptor.fragment?.module)&&descriptor.depthStencil?.depthWriteEnabled){
        affected++;
        return Promise.reject(new Error('simulated world shader failure'));
      }
      return compile.call(this,descriptor);
    };
  },fault);
  for(let before=0;before<=1;before++){
    await p.goto(url,{waitUntil:'domcontentloaded'});
    await tap('#menuPlay');
    await ready();
    await until('!lane.menu.open');
    if(await ev('lane.intro.playing'))await p.keyboard.press('Escape');
    await until('lane.nav.enabled&&!lane.intro.playing');
    assert.equal(await ev('lane.route.score.bites'),before);
    assert.equal(await ev('lane.info().gpu'),true);
    if(fault){
      await until('!lane.lights.indirect.light.parent',10000);
      assert(await ev('affected')>0);
    }
    await wait(600);
    assert.equal(await ev('!!lane.lights.indirect.light.parent'),!fault);
    assert.equal(await ev('!!lane.pipeline.main.directGeometry'),false);
    const jpg=await snap(before?'restored':'street');
    const red=await ev(async bytes=>{
      const img=new Image();img.src='data:image/jpeg;base64,'+bytes;await img.decode();
      const c=document.createElement('canvas').getContext('2d');
      c.drawImage(img,0,0,100,100);
      const pixels=c.getImageData(0,0,100,100).data;
      let car=0;
      for(let i=0;i<pixels.length;i+=4)
        if(pixels[i]>125&&pixels[i]>pixels[i+1]*2&&pixels[i]>pixels[i+2]*1.7)car++;
      return car/10000;
    },jpg.toString('base64'));
    log('Red car fraction',red);
    assert(red>.1,'The red car should be in front of the camera');
    await p.keyboard.press('e');
    await until('!lane.game.active&&lane.route.score.bites==='+String(before+1),10000);
    if(!before)await ev('lane.route.save(true)');
  }
  if(fault==='reject'){
    assert(bad.some(s=>s.includes('simulated world shader failure')));
    for(let i=bad.length-1;i>=0;i--)if(bad[i].includes('simulated world shader failure'))bad.splice(i,1);
  }
};

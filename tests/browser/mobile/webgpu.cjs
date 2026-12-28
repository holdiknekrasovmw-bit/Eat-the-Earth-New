// Start through the real menu in an isolated touch browser. Optionally give
// both the main GPU and the worker GPUs a fresh but visually equivalent
// fragment program so the OS shader cache cannot hide a first-visit stall.
module.exports=async({p,ev,url,diag,log,ready,snap,until,tap,wait,assert,save})=>{
  const seed=Number(process.env.COLD_SHADER||0),fault=process.env.GPU_FAULT||'';
  assert(Number.isInteger(seed)&&seed>=0&&seed<100000);
  await p.addInitScript(({seed,fault})=>{
    const check=window.checkLaunch={changed:0,workers:0,started:0,stalled:0,progress:[],press:0};
    const observe=()=>{
      const percent=parseInt(document.querySelector('#mainMenu.preparing .launchMeter')?.dataset.percent,10);
      if(Number.isFinite(percent)&&percent!==check.progress.at(-1)?.[0])check.progress.push([percent,Math.round(performance.now())]);
    };
    new MutationObserver(observe).observe(document,{subtree:true,attributes:true,attributeFilter:['data-percent','class']});
    addEventListener('click',e=>{if(e.target.closest?.('#menuPlay'))check.press=performance.now()},true);
    if(!window.GPUDevice)return;
    const never=()=>new Promise(()=>{});
    if(!sessionStorage.attempted){
      sessionStorage.attempted='1';
      if(fault==='pipeline'||fault==='opening'){
        const compile=GPUDevice.prototype.createRenderPipelineAsync;
        GPUDevice.prototype.createRenderPipelineAsync=function(d){
          if(fault==='pipeline'||check.progress.at(-1)?.[0]>=54&&check.stalled<3){
            check.stalled++;return never();
          }
          return compile.call(this,d);
        };
      }
      if(fault==='init')GPU.prototype.requestAdapter=never;
      if(fault==='fence')GPUQueue.prototype.onSubmittedWorkDone=never;
    }
    function variant(src){
      const field=src.includes('output.color =')?'color':src.includes('output.m0 =')?'m0':'';
      if(!seed||!field||!src.includes('return output;')||!src.includes(field==='m0'?'m0 : vec4<f32>':'color: vec4<f32>'))return src;
      const offset=(seed*.00000001317).toFixed(12);
      return src.replace('return output;', 'output.'+field+' += vec4<f32>('+offset+'); return output;');
    }
    const proto=GPUDevice.prototype,mod=proto.createShaderModule,send=Worker.prototype.postMessage;
    if(seed)proto.createShaderModule=function(d){
      const code=variant(d.code);
      if(code!==d.code)check.changed++;
      return mod.call(this,{...d,code});
    };
    Worker.prototype.postMessage=function(data,...args){
      if(data?.limits&&data.features){
        check.workers++;
        if(fault==='worker')throw new Error('Simulated Worker failure');
      }
      if(data?.recipe?.fragment?.module){
        check.started++;
        const recipe=data.recipe;
        data={...data,recipe:{...recipe,fragment:{...recipe.fragment,module:variant(recipe.fragment.module)}}};
      }
      return send.call(this,data,...args);
    };
  },{seed,fault});
  const nav=[];
  p.on('framenavigated',f=>{if(f===p.mainFrame())nav.push(f.url())});
  const menu=async()=>{
    await p.locator('#menuPlay').waitFor();
    await tap('#menuPlay');
  };
  await p.goto(url,{waitUntil:'commit'});await menu();
  if(fault==='init'){
    await p.locator('#menuRetry').waitFor({timeout:30000});
    assert.equal(nav.length,1);
    assert(!await ev('window.lane?.ready'));
    await snap('retry');
    await Promise.all([p.waitForEvent('framenavigated',f=>f===p.mainFrame()),p.locator('#menuRetry').tap()]);
    await menu();
  }
  await wait(750);await snap('loading');await ready();await diag('ready');
  const state=await ev(()=>({...checkLaunch,phases:lane.timing.phases,nav:Math.round(performance.now()),
    fromTap:Math.round(performance.now()-checkLaunch.press),webgpu:lane.info().gpu}));
  await save('shader',state);
  log('measured',JSON.stringify({...state,progress:state.progress.length,phases:undefined}));
  assert(state.webgpu);assert(state.press>0);
  if(seed)assert(state.changed>10);
  if(fault==='worker')assert(state.workers);
  assert(state.progress.length>5);
  assert(state.progress.every(([v],i,a)=>!i||v>=a[i-1][0]));
  if(fault==='opening'||fault==='pipeline'){
    assert(state.stalled>0);
    assert.equal(nav.length,1,'The original Play request should finish without reloading');
  }
  if(fault==='init'){
    assert(!await ev('lane.intro.playing'));
  }else{
    assert(await ev('lane.intro.playing'));await snap('film');
    await p.touchscreen.tap(190,260);
  }
  await until('lane.nav.enabled');await wait(110);
  await snap('skip');await diag('play');assert.equal(await ev('lane.route.score.bites'),0);
  await p.touchscreen.tap(210,330);await wait(450);await snap('cut');
  await until('lane.route.score.bites===1&&!lane.game.active',15000);
  await diag('scored');await snap('first');
  await wait(750);await p.reload({waitUntil:'commit'});await menu();
  await ready();await until('lane.nav.enabled');await diag('continue');
  assert.equal(await ev('lane.route.score.bites'),1);assert(await ev('lane.info().gpu'));await snap('resumed');
  await p.touchscreen.tap(210,330);await until('lane.route.score.bites===2&&!lane.game.active',15000);
  await diag('again');assert.equal(nav.length,fault==='init'?3:2);
};

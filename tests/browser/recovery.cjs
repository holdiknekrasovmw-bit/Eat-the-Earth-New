// Let the game reach the car in its real animation loop. Drop one
// worker request, interrupt one unpaid cut and check the retry and save.
module.exports=async({page,load,ev,assert,errors,log})=>{
  await page.addInitScript(()=>{
    const post=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(msg,...args){
      if(window.dropCut&&msg?.job&&msg.data?.stroke){
        window.dropCut=false;
        return;
      }
      return post.call(this,msg,...args);
    };
  });
  await load(false,true);
  const until=js=>page.waitForFunction(js,null,{timeout:24000});
  const unchanged=async()=>{
    const state=await ev(()=>{
      const {route:r,game:g}=lane;
      return [r.score.bites,g.hand.hasFood,!!g.active,g.prep.enabled,g.prep.pending,g.pick(.5,.5)?.bit?.tag.kind];
    });
    log('After cancellation',state);
    assert.deepEqual(state,[0,false,false,true,0,'car']);
  };
  assert(await ev(()=>{window.dropCut=true;return lane.game.take(.5,.5)}));
  await until('!window.dropCut && !lane.game.active');
  await unchanged();
  assert(await ev(()=>{
    const g=lane.game,original=g.tick;
    g.tick=(...args)=>{
      original(...args);
      if(g.active?.aim&&!g.active.paid){
        g.tick=original;
        window.didInterrupt=true;
        throw Error('test unpaid interruption');
      }
    };
    return g.take(.5,.5);
  }));
  await until('window.didInterrupt && !lane.game.active');
  await unchanged();
  assert.match(errors[0]||'',/Interrupted game frame.*test unpaid interruption/);
  errors.shift();
  assert(await ev(()=>lane.game.take(.5,.5)));
  await until('lane.route.score.bites===1 && !lane.game.active');
  const count=()=>ev(()=>JSON.parse(localStorage.getItem('earth-cake.scale.v1')).count);
  assert.equal(await count(),1);
  await ev(()=>{lane.game.tick=()=>{throw Error('test persistent failure')}});
  await page.getByRole('button',{name:'Reload game'}).waitFor({timeout:5000});
  assert.equal(errors.length,2);
  for(const e of errors)assert.match(e,/Interrupted game frame.*test persistent failure/);
  errors.splice(0,2);
  assert.equal(await count(),1);
  await page.getByRole('button',{name:'Reload game'}).click();
  await until('window.lane?.ready && lane.route.score.bites===1 && !lane.game.active');
  assert.equal(await count(),1);
  assert(await ev(()=>lane.options.limited&&lane.options.maxPixels===700000));
};

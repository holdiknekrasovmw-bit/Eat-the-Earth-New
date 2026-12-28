// Real-time 4.6× roof bite after changing the preset. Also check pixels:
// simulation can continue under a frozen world pass on a GPU error.
module.exports=async({load,page,ev,log,assert,snap,width,height,wait})=>{
  await load(false,true,'&preview&size=4.6');
  const kb=page.keyboard;
  await kb.press('m');
  await ev(()=>{
    const {route:r,nav:n,camera:c,game:g,cuts}=lane;
    window.gpuErrors=[];
    lane.renderer.backend.device?.addEventListener('uncapturederror',e=>{
      if(gpuErrors.length<3)gpuErrors.push(e.error.message.slice(0,160));
    });
    if(!r.extras.testGear()||!r.extras.equip('plum'))throw Error('Missing carving fork');
    g.ui.stats();
    const houses=cuts.tags.filter(t=>t.kind==='house'&&t.eave).sort((a,b)=>(b.style===6)-(a.style===6));
    window.roofPose=()=>{
      for(const t of houses)for(const x of [-6.98,-4.06,-.58,.86,-2.5]){
        const place=(y,z)=>c.position.clone().set(x,t.eave+y,z).applyMatrix4(t.frame).toArray();
        n.setPose([...place(.85,.72),...place(.17,-.13),62]);
        const h=g.pick(.5,.5);
        if(g.allowed(h)&&h.bit?.tag===t&&h.surface.material.name.includes('roof'))
          return [t.name,t.style,x,h.surface.material.name,c.bodySize,r.extras.gear.current.id];
      }
      throw Error('No roof on '+houses.length+' houses');
    };
    window.roofState=()=>({view:c.position.toArray(),q:c.quaternion.toArray(),bites:r.score.bites,active:!!g.active,
      gpuErrors,frames:lane.renderer.info.frame,exposed:g.pick(.5,.5)?.exposed});
  });
  const click=s=>page.locator(s).click({timeout:5000});
  const sample=async()=> (await page.screenshot({clip:{x:Math.floor(width/2)-72,y:Math.floor(height/2)-72,width:144,height:144}})).toString('base64');
  const delta=(a,b)=>ev(async frames=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=144;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const [l,r]=await Promise.all(frames.map(async raw=>{
      const blob=new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],{type:'image/png'});
      const bitmap=await createImageBitmap(blob);
      ctx.drawImage(bitmap,0,0);bitmap.close();
      return ctx.getImageData(0,0,144,144).data;
    }));
    return l.reduce((n,ch,i)=>n+Math.abs(ch-r[i]),0)/l.length;
  },[a,b]);
  for(const preset of ['Balanced','Performance','Quality']){
    const target=await ev('roofPose()');
    log('TARGET',target);
    await kb.press('Escape');await click('#graphics');
    await click('input[name=preset][value='+preset+'] + span');
    await click('#graphicsApply');await click('#resume');
    await wait(335);
    const before=await sample();await snap(preset+'Roof',false);
    await page.mouse.click(width/2,height/2);
    await page.waitForFunction('lane.route.score.bites===1&&!lane.game.active',null,{timeout:7000});
    const cut=await ev('roofState()'),after=await sample();
    await snap(preset+'Cut',false);
    await kb.down('s');await kb.down('ArrowRight');await wait(385);
    await kb.up('ArrowRight');await kb.up('s');await wait(130);
    const moved=await ev('roofState()'),turn=await sample();
    const changes=[await delta(before,after),await delta(after,turn)];
    log('RESULT',preset,JSON.stringify({target,cut,moved,changes}));
    assert.deepEqual(moved.gpuErrors,[]);
    assert(moved.frames>cut.frames&&!moved.active&&moved.bites===1);
    assert(Math.hypot(...cut.view.map((x,i)=>x-moved.view[i]))>.1);
    assert(Math.hypot(...cut.q.map((x,i)=>x-moved.q[i]))>.06);
    assert(changes.every(v=>v>2),'Stale center pixels '+changes);
    await kb.press('z');
    await page.waitForFunction('lane.route.score.bites===0',null,{timeout:3000});
  }
};

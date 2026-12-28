// Hold the eye still at the sunlit rear slope. The band above the fork is
// outside the cut, flying slice, steel and cast shadows. In the original
// bug the slice left the world depth buffer in a single frame, brightening
// this entire band. Capture real composited pixels, not just shader state.
module.exports=async({load,page,ev,log,assert,file,write,logJSON,width,height,data})=>{
  await load(false,false,'&preview&size=4.6');
  await page.addStyleTag({content:'#play,#guide,#dialog{display:none!important}'});
  const roof=await ev(async()=>{
    const {route,nav,camera,game,cuts,renderer}=lane;
    if(!route.extras.testGear()||!route.extras.equip('plum'))throw Error('Missing carving fork');
    game.ui.stats();
    const house=cuts.tags.find(t=>t.kind==='house'&&t.name==='House 119');
    const place=(y,z)=>camera.position.clone().set(-6.98,house.eave+y,house.back+z).applyMatrix4(house.frame).toArray();
    nav.setPose([...place(1.87,.27),...place(.98,1.08),62]);
    const hit=game.pick(.5,.5);
    if(!game.allowed(hit)||hit.bit?.tag!==house||!hit.surface.material.name.includes('roof'))throw Error('Missed roof');
    // Freeze footing and growth only. Run the normal game, cuts, hand
    // animation, occlusion and the lighting of the surroundings.
    nav.step=()=>{};
    let bite;
    const eye=camera.position.clone(),look=camera.quaternion.clone();
    window.roofFrame=async i=>{
      if(i===0){
        if(!game.take(.5,.5))throw Error('Bite did not start');
        bite=game.active;
      }
      lane.step(1/60);
      const deadline=performance.now()+7000;
      while(game.active?.pending){
        if(performance.now()>deadline)throw Error('Roof worker stalled');
        await new Promise(resolve=>setTimeout(resolve,3));
      }
      lane.draw();
      await renderer.backend.device?.queue?.onSubmittedWorkDone();
      if(!camera.position.equals(eye)||!camera.quaternion.equals(look))throw Error('Roof moved');
      return {i,contact:game.hand.contactBlend.value,torn:!!bite?.torn,active:!!game.active,bites:route.score.bites};
    };
    for(let i=-18;i<-2;i++)await roofFrame(i);
    return [house.name,hit.surface.material.name,camera.bodySize,route.extras.gear.current.id];
  });
  log('Roof',roof);
  const band={x:Math.round(width/2-.055*height),y:0,width:Math.round(.25*height),height:Math.round(.15*height)};
  const record=data.startsWith('record'),timeline=[];
  for(let i=-2;i<180;i++){
    const state=await ev(i=>roofFrame(i),i);
    // Follow every frame from before contact through lift, then check
    // that the first settled frame matches the starting brightness.
    if(record||i<=55||!state.active){
      const png=await page.screenshot({type:'png',clip:record?undefined:band});
      if(record)write(file('roof'+i,'png'),png);
      state.light=await ev(async({raw,x,y,width,height})=>{
        const image=await createImageBitmap(new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],{type:'image/png'}));
        const canvas=new OffscreenCanvas(width,height),ctx=canvas.getContext('2d');
        ctx.drawImage(image,-x,-y);image.close();
        const pixels=ctx.getImageData(0,0,width,height).data;
        let l=0;
        for(let j=0;j<pixels.length;j+=4)l+=pixels[j]+2*pixels[j+1]+pixels[j+2];
        return l/pixels.length;
      },{raw:png.toString('base64'),...band,x:record?band.x:0});
    }
    const prev=timeline.at(-1);
    if(prev?.light!==undefined&&state.light!==undefined)state.delta=state.light-prev.light;
    timeline.push(state);
    if(i>0&&!state.active)break;
  }
  logJSON('timeline',timeline);
  const peak=timeline.reduce((a,b)=>Math.abs(b.delta??0)>Math.abs(a.delta??0)?b:a);
  const end=timeline.at(-1);
  log('Largest brightness step on untouched roof',peak);
  assert(timeline.some(f=>f.contact>.95)&&timeline.some(f=>f.torn));
  assert(!end.active&&end.bites===1);
  assert(Math.abs(end.light-timeline[0].light)<1,'Roof remained relit after pickup');
  // Allow normal gradual shading. The old Quality path stepped by >4/255.
  assert(Math.abs(peak.delta)<1,'Roof lighting popped on frame '+peak.i+' by '+peak.delta.toFixed(2)+'/255');
};

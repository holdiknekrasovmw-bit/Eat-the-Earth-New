// Continuous view through the playable camera. Speed up growth with the
// no-save slider, then let the regular movement and eating code take over.
module.exports=async({load,page,ev,log,assert,flags,width,height,write,file,wait})=>{
  await load(true);
  const record=flags.includes('record'),fps=30,frames=480;
  await page.keyboard.press('m');
  await page.addStyleTag({content:'#play,#guide,#dialog{display:none!important}'});
  await ev(()=>{
    const {world:w,game:g,camera:c,nav:n,lab:l,route:r}=lane,o=w.orbit;
    n.dismiss();l.frame(Math.log(85)/Math.log(l.cap));l.stop();
    n.setPose([112,50,-204,112.37092046941298,50,-204.92866463557652,65]);
    o.look(.1,o.pitch-.07);
    if(!r.extras.testing)r.extras.testGear();
    r.extras.equip('tide');g.ui.stats();
    const key=(code,on)=>document.body.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
    for(let i=0;i<60;i++)lane.step(1/60);
    const normal=c.footing.up.clone(),start=c.fov;
    let heading=0,prev=c.bodySize;
    window.shot=async({size,tilt,yaw,walk,bite,render})=>{
      if(size)l.frame(Math.log(size)/Math.log(l.cap));
      if(walk)key('KeyW',walk===1);
      if(tilt!=null){o.look(yaw-heading,o.pitch-tilt);heading=yaw}
      if(bite){
        const p=g.pick(.5,.5);
        if(!p||!g.allowed(p)||!g.take(.5,.5,false))throw Error('Unreachable serving at '+o.pitch);
      }
      for(let i=0;i<2;i++){
        lane.step(1/60);
        while(g.active?.pending)await new Promise(resolve=>setTimeout(resolve,5));
      }
      if(c!==lane.camera||w!==lane.world||c.fov!==start||c.bodySize<prev-1e-6||
        !Number.isFinite(o.height+o.pitch+o.ground))throw Error('Camera discontinuity');
      prev=c.bodySize;
      if(!render)return;
      lane.draw();await lane.renderer.backend.device?.queue?.onSubmittedWorkDone();
      const p=g.pick(.5,.5);
      return {size:c.bodySize,h:o.height,walk:normal.angleTo(c.footing.up),pos:w.coordinates(c.position),
        hits:r.score.bites,allowed:g.allowed(p),key:p?.cell?.key,floor:o.ground,
        active:!!g.active,standing:o.supported,storage:localStorage.length};
    };
  });
  const movie=record?await require('./encoder.cjs')(page,width,height,fps):null;
  const ease=(a,b,t)=>{const k=Math.max(0,Math.min(1,(t-a)/(b-a)));return k*k*(3-2*k)};
  const ramp=t=>{const a=.114;return t<a?.5*t*t/a/(1-a):t>1-a?1-.5*(1-t)**2/a/(1-a):(t-a*.5)/(1-a)};
  const marks=new Map([[0,'Falls'],[1.6,'Peak'],[2.5,'Summit'],[3.6,'Valley'],[4.8,'River'],[5.7,'Shore'],
    [6.6,'Beach'],[7.6,'Sky'],[8.6,'Layers'],[9.6,'Planet'],[11,'Overlook'],[12.2,'Stride'],[13.05,'Reach'],
    [13.4,'Dip'],[13.66,'Scoop'],[13.90,'Cake'],[14.2,'Lift'],[14.6,'Bite'],[15.1,'Rim'],[15.96,'Return']]
    .map(([t,name])=>[Math.round(t*fps),name]));
  let last;
  for(let i=0;i<frames;i++){
    const name=marks.get(i),render=!!(movie||name||i===frames-1);
    const t=i/fps,climb=11*fps;
    const size=i<=climb?85*(1250000/85)**ramp(i/climb):0;
    const tilt=.07-.36*ease(.72,3.3,t)+.058*ease(4,6.3,t)-.251*ease(6.45,10.98,t)-.294*ease(11.55,13.05,t)+.219*ease(14.55,15.93,t);
    const yaw=1.275*ease(2.12,10.9,t)+.136*ease(14.67,15.98,t);
    const walk=i===climb+1?1:i===Math.round(12.72*fps)?2:0;
    const bite=i===Math.round(13.10*fps);
    const row=await ev(p=>shot(p),{size,tilt,yaw,walk,bite,render});
    if(!render)continue;
    last=row;
    if(!movie)await wait(60);
    const frame=await page.screenshot({type:'jpeg',quality:97,timeout:60000});
    if(name){write(file(name),frame);log(name,JSON.stringify(row))}
    if(movie)await movie.frame(frame);
  }
  assert(last.hits===1&&!last.active&&last.walk>.01&&!last.storage&&last.standing);
  if(movie)log('VIDEO',await movie.finish(file('air','mp4')));
};

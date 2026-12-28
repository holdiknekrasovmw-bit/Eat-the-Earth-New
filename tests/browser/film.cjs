// A continuous walk from the street to the ocean. Hide menu controls for capture.
module.exports=async({page,ev,wait,assert,load,log,write,file,width,height,flags,dir})=>{
  await load(true);
  const record=flags.includes('record'),fps=30;
  await page.addStyleTag({content:'#play>*:not(#height):not(#reticle){display:none!important} #height{top:25px!important;left:25px!important;scale:1.12;transform-origin:0 0} #height:after{content:attr(data-eye);font-size:15px;font-weight:850;border-left:2px solid #b7622d77;padding-left:9px;margin-left:4px;font-variant-numeric:tabular-nums} #guide{display:none!important} * {transition:none!important}'});
  await ev(()=>{
  const {world:w,scene,camera:c,game:g,route:r,nav:n,lab:l}=lane, o=w.orbit;
  n.dismiss();
  const up=c.footing.up.clone(),origin=o.ground,lens=c.fov;
  const data={peakPitchDelta:0,peakGrowth:0,minRise:1,maxDrift:0,peakError:0,frames:0,bites:0};
  let size=c.bodySize,pitch=o.pitch,eye=o.height;
  const key=(code,held)=>document.body.dispatchEvent(new KeyboardEvent(held?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
  key("KeyM",true);key("KeyM",false);
  window.sequence=async ([t,dt,render,walk,tilt,bite])=>{
    if(t>=0)l.frame(t);
    if(walk===1){l.stop();key('KeyW',true)}
    if(walk===2)key('KeyW',false);
    if(tilt!==null)o.look(0,o.pitch-tilt);
    if(bite){
      const h=g.pick(.5,.5);
      data.key=h?.cell?.key;data.allowed=g.allowed(h);
      key('KeyE',true);key('KeyE',false);
      if(!g.active)throw Error('Bite out of reach');
    }
    lane.step(dt);
    while(g.active?.pending)await new Promise(r=>setTimeout(r,5));
    const h=o.height;
    const f=h<9.95?.1:h<999.5?1:h<99950?100:1000;
    const level=Math.round(h/f)*f/(f>1?1000:1);
    document.getElementById('height').dataset.eye='Eye height '+level.toLocaleString('en-US',{maximumFractionDigits:1})+(f>1?' km':' m');
    if(c!==lane.camera||scene!==lane.scene||w!==lane.world||w.planet!==lane.world.planet||
        c.bodySize<size-.00001||!Number.isFinite(h+o.ground+o.pitch))throw Error('World changed');
    data.frames++;
    if(t>=0){
      data.maxDrift=Math.max(data.maxDrift,up.angleTo(c.footing.up));
      data.peakError=Math.max(data.peakError,Math.abs(o.ground-origin));
      data.minRise=Math.min(data.minRise,h/eye-1);
    }
    data.peakPitchDelta=Math.max(data.peakPitchDelta,Math.abs(pitch-o.pitch));
    data.peakGrowth=Math.max(data.peakGrowth,c.bodySize/size-1);
    size=c.bodySize;pitch=o.pitch;eye=h;
    data.walk=up.angleTo(c.footing.up);data.h=h;data.pos=w.coordinates(c.position);
    data.s=c.bodySize;data.bites=r.score.bites;data.lens=c.fov-lens;
    data.eaten=r.here.ratio;data.supported=o.supported;data.standing=o.ground;
    if(render){lane.draw();await lane.renderer.backend.device?.queue?.onSubmittedWorkDone()}
  };
  window.report=data;
});
  const movie=record||flags.includes('samples')?await require('./encoder.cjs')(page,width,height,fps):null;
  const ramp=x=>{const a=.092;return x<a?.5*x*x/a/(1-a):x>1-a?1-.5*(1-x)**2/a/(1-a):(x-a*.5)/(1-a)};
  const smooth=(a,b,t)=>{const q=Math.max(0,Math.min(1,(t-a)/(b-a)));return q*q*(3-2*q)};
  const rise=Math.round(23.2*fps),cap=await ev('lane.lab.cap');
  const marks=[1,3,10,36,120,410,1250,2600,5200,11500,25000,50000,115000,220000,460000,1000000,1800000,2750000];
  const post=new Map([[0,'Ridge'],[1.3,'Tilt'],[2,'At home'],[3.27,'Above town'],[4.15,'Peaks'],[4.82,'Plains'],[5.8,'Coast'],[6.56,'Step'],[6.86,'Striding'],[7.19,'Shallows'],[7.68,'Reef'],[8.44,'Ocean'],[9.3,'Shore'],[10,'Approach'],[10.48,'Contact'],[10.69,'Lift'],[10.93,'Forkful'],[11.14,'Filling'],[11.35,'Discovery'],[12.2,'Bite'],[12.95,'Rim'],[13.78,'Look down'],[14.37,'After']].map(([t,name])=>[Math.round(fps*t),name]));
  async function capture(index,name){
    if(!name&&!record)return;
    if(!record)await wait(60);
    const frame=await page.screenshot({type:'jpeg',quality:96,timeout:60000});
    if(name){write(file(name),frame);log(name,await ev('JSON.stringify([report.frames,report.pos,report.s,report.h,report.standing,report.walk,report.bites])'))}
    if(movie){
      await movie.frame(frame,index===0?Math.round(.61*fps)+1:1);
      if(index%90===0)log('Frame',index,await ev('report.s'));
    }
  }
  for(let i=0;i<rise;i++){
    const t=ramp(i/rise),still=cap**t>=marks[0]-1e-4?'Size '+marks.shift():null;
    await ev(p=>sequence(p),[t,1/fps,!!(record||still),0,null,false]);
    await capture(i,still);
  }
  for(let i=0;i<Math.round(14.95*fps);i++){
    const t=i/fps,first=Math.round(3.47*fps);
    const walk=i===first?1:i===first+Math.round(6.12*fps)?2:0;
    const bite=i===Math.round(10.07*fps),still=post.get(i);
    const turn=smooth(.51,1.63,t)-smooth(2.28,3.39,t)+smooth(5.32,6.46,t)-smooth(7.27,8.42,t)+smooth(12.81,14.27,t);
    const a=-.663,tilt=i<=1||t>10.06&&t<12.81?null:a+(-Math.PI/2-a)*turn;
    await ev(p=>sequence(p),[i===0?1:-1,1/fps,!!(record||still),walk,tilt,bite]);
    await capture(i+rise,still);
    if(i===0)log('CLIMB',JSON.stringify(await ev('report')));
  }
  const data=await ev('report');
  log('DONE',JSON.stringify(data));
  if(movie)log('VIDEO',await movie.finish(file('walk','mp4')));
  assert(data.bites===1&&data.eaten>0&&data.supported&&data.s>cap);
  assert(data.walk>.89&&data.maxDrift<.000005&&data.peakError<.01);
};

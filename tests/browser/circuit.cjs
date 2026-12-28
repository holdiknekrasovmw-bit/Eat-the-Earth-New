// The same walk as "live" with frame-by-frame capture and downward glances.
module.exports=async({page,ev,assert,load,log,write,file,width,height,flags,data})=>{
 const fps=30,record=flags.includes('record');
 await load(true);
 await page.locator('#walkEarth').click();
 await page.keyboard.press('m');
 await page.addStyleTag({content:'#play>*:not(#height):not(#reticle){display:none!important} #height{top:24px!important;left:24px!important;scale:1.08;transform-origin:0 0} #height svg,#height b{display:none} #height{padding-left:14px} #height:after{content:attr(data-travel);font-variant-numeric:tabular-nums;font-size:16px;font-weight:850} #guide{display:none!important} * {transition:none!important}'});
 await ev(()=>{
   const {camera:c,world:w,scene,nav,route}=lane,o=w.orbit;
   nav.dismiss();
   const start=c.footing.up.clone(),prev=start.clone(),lens=c.fov,initial=c.bodySize;
   const stats=window.trail={angle:0,ms:0,lo:1e9,hi:0,frames:0};
   window.walkFrame=async([tilt,dt,draw])=>{
     o.look(0,o.pitch-tilt);
     lane.step(dt);
     if(!o.supported||w!==lane.world||c!==lane.camera||scene!==lane.scene||lens!==c.fov||initial!==c.bodySize||route.canSave)throw Error('Lost contact or perspective');
     stats.angle+=prev.angleTo(c.footing.up);stats.error=start.angleTo(c.footing.up)*w.radius;
     prev.copy(c.footing.up);
     stats.ms+=dt*1000;stats.here=w.coordinates(c.position);stats.frames++;
     stats.lo=Math.min(stats.lo,o.ground);stats.hi=Math.max(stats.hi,o.ground);
     if(draw){
       const km=r=>Math.round(r/1000).toLocaleString('en-US');
       const [lon,lat]=stats.here;
       const coordinate=(q,pos,neg)=>Math.abs(q).toFixed(1)+'°'+(q>=0?pos:neg);
       document.getElementById('height').dataset.travel=km(stats.angle*w.radius)+' / '+km(2*Math.PI*w.radius)+' km  ·  '+coordinate(lat,'N','S')+'  '+coordinate(lon,'E','W');
       lane.draw();await lane.renderer.backend.device?.queue?.onSubmittedWorkDone()
     }
   };
   o.look(0,o.pitch+Math.PI/2);
   for(let i=0;i<40;i++)lane.step(1/30);
 });
 const movie=record?await require('./encoder.cjs')(page,width,height,fps):null;
 const smooth=(a,b,t)=>{const q=Math.max(0,Math.min(1,(t-a)/(b-a)));return q*q*(3-2*q)};
 const marks=new Map([[0,'Town'],[1.85,'Heading out'],[2.4,'Mountain'],[4,'Prairie'],[5.06,'Gulf'],[5.7,'Shores'],[6.42,'Shoes'],[10,'Atlantic'],[14,'Land'],[18,'Ocean'],[21.51,'Halfway'],[26,'Crossing'],[31,'Steps'],[35,'Sky'],[40,'Approach'],[41.9,'Home']].map(([t,name])=>[Math.round(t*fps),name]));
 // Let go slightly early so the decelerating last step ends on the lane.
 const depart=2.1,release=depart+Number(data||38.62961290);
 const dt=1/fps;
 for(let i=0;i<Math.round(42.45*fps);i++){
    const t=i/fps,name=marks.get(i);
    if(i===Math.round(depart*fps))await page.keyboard.down('w');
    const turn=1-smooth(.58,1.95,t)+smooth(4.13,5.62,t)-smooth(6.3,7.72,t)+.83*(smooth(14.9,16.66,t)-smooth(17.4,19.1,t))+smooth(29.39,30.92,t)-smooth(31.61,33.16,t)+smooth(39.2,40.82,t);
    const tilt=-.663+(-Math.PI/2+.663)*turn;
    let step=dt;
    if(t<release&&t+dt>=release){
      await ev(x=>walkFrame(x),[tilt,release-t,false]);step-=release-t;
      await page.keyboard.up('w');
    }
    const draw=!!name||record;
    await ev(x=>walkFrame(x),[tilt,step,draw]);
    if(draw){
      const frame=await page.screenshot({type:'jpeg',quality:96,timeout:60000});
      if(name){
        write(file(name),frame);
        log(name,await ev('JSON.stringify([trail.here,trail.angle,trail.error])'));
      }
      if(movie)await movie.frame(frame);
    }
 }
 const result=await ev('trail');
 log('CIRCUIT',JSON.stringify(result));
 if(movie)log('VIDEO',await movie.finish(file('circuit','mp4')));
 assert(Math.abs(result.angle-Math.PI*2)<.002&&result.error<20);
};

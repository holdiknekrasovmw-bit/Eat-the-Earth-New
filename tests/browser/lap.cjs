// Walk a complete great circle through the actual terrain. No repositioning,
// scripted headings, changed radius, or navigation shortcuts after spawning.
module.exports=async({load,ev,page,log,snap,assert})=>{
 await load(true);
 await page.locator('#walkEarth').click();
 await page.keyboard.press('m');
 await ev(()=>{
   const {world:w,camera:c,game:g,scene,route:r,nav:n}=lane,o=w.orbit;
   n.dismiss();
   const origin=c.footing.up.clone(),start=c.footing.frame.clone(),normal=c.footing.right.clone();
   const p=o.pitch,point=c.position.clone(),lens=c.fov,size=c.bodySize,world=w.planet;
   let seconds=0,angular=0,maxError=0,delta=0,fallen=0,lowest=1e7,highest=0,stationary=0,steps=0;
   window.hike=goal=>{
     for(let step=0;angular<goal&&step<1150;step++){
       const from=c.footing.up.clone(),dt=1/45,before=o.ground;
       lane.step(dt);seconds+=dt;steps++;
       if(world!==w.planet||w!==lane.world||scene!==lane.scene||c!==lane.camera||size!==c.bodySize||
          p!==o.pitch||c.fov!==lens||!o.supported||r.canSave)throw Error('Changed world, gaze, or lost support');
       if(!o.walked)stationary++;
       const a=from.angleTo(c.footing.up);
       if(!Number.isFinite(a)||a>.01)throw Error('Unexpected step');
       angular+=a;delta=Math.max(delta,Math.abs(o.ground-before));
       const radial=c.position.clone().sub(w.center);
       maxError=Math.max(maxError,Math.abs(normal.dot(c.footing.up)),c.footing.up.angleTo(radial.normalize()));
       if(o.falling)fallen++;
       lowest=Math.min(lowest,o.ground);highest=Math.max(highest,o.ground);
     }
     const samples=[.02,.18,.5,.82,.98].map(x=>!!g.pick(x,.932,w.radius*2));
     return {seconds,steps,angular,coords:w.coordinates(c.position),degreesHome:origin.angleTo(c.footing.up)*180/Math.PI,
       offset:c.position.distanceTo(point),turn:start.angleTo(c.footing.frame),maxError,delta,fallen,lowest,highest,stationary,samples};
   };
 });
 const origin=await ev('hike(0)');
 log('ORIGIN',JSON.stringify(origin));await snap('origin');
 await page.keyboard.down('w');
 let result;
 for(let i=1;i<=24;i++){
   result=await ev(f=>hike(f*Math.PI*2/24),i);
   log('WALK',i,JSON.stringify(result));
   assert(result.samples.every(Boolean));
   assert(Math.abs(i*Math.PI/12-result.angular)<.01);
   if([1,2,4,6,8,10,12,15,18,21,23,24].includes(i))await snap('leg'+i);
 }
 await page.keyboard.up('w');
 assert(result.degreesHome<.28&&result.turn<.005&&result.maxError<.00001);
 assert(result.highest>result.lowest+100&&result.seconds>36&&result.seconds<43);
 await page.keyboard.down('ArrowDown');
 const down=await ev(()=>{
   for(let i=0;i<45;i++)lane.step(1/45);
   const {world:w,camera:c,game:g}=lane;
   return {body:w.shoes.body.visible,feet:w.shoes.feet.map(f=>f.node.visible),gaze:w.orbit.pitch,
        pos:w.coordinates(c.position),reachable:g.allowed(g.pick(.5,.5))};
 });
 await page.keyboard.up('ArrowDown');
 assert(down.body&&down.feet.every(Boolean)&&down.reachable);
 log('BACK',JSON.stringify(down));await snap('returned');
};

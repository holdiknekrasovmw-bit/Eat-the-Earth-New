// One viewpoint at every scale, with the normal size slider.
module.exports=async({page,ev,assert,load,snap,log,data,flags})=>{
 await load(true);await page.keyboard.press('m');
 // The crosshair is wider than the street at high altitude.
 if(flags.includes('clearAim'))await page.addStyleTag({content:'#reticle{visibility:hidden!important}'});
 const largest=await ev('lane.lab.cap');
 const sizes=data?data.split(',').map(Number):[1,12,80,410,1250,2600,5200,11500,25000,50000,115000,220000,460000,1000000,1800000,largest];
 await ev(()=>{
   window.eye=lane.camera;window.ground=lane.world.planet;window.scene=lane.scene;
   window.initialUp=lane.camera.footing.up.clone();lane.nav.dismiss()
 });
 for(const s of sizes){
   const at=await ev(s=>{
     lane.lab.frame(Math.log(s)/Math.log(lane.lab.cap));
     for(let t=0;t<12;t++)lane.step(.05);
     const {game:g,camera:c,world:w}=lane,o=w.orbit,h=g.pick(.5,.5);
     const halfFov=Math.tan(c.fov*Math.PI/360),screenWidth=o.height*2*halfFov*c.aspect;
     const pixels=innerWidth*120/screenWidth;
     return {same:c===window.eye&&w.planet===window.ground&&lane.scene===window.scene,
       s:c.bodySize,rad:w.radius,pitch:o.pitch,eye:o.height,pixels,visible:lane.info().visible,
       allowed:g.allowed(h),hit:h?.cell?.key,at:h?.point.toArray(),shoe:o.supported,actual:lane.route.here.size};
   },s);
   log('SCALE',Math.round(s),JSON.stringify(at));
   assert(at.same&&at.shoe&&at.allowed&&at.rad===6371000);
   if(s===largest)assert(at.pixels<.5);
   await snap('view'+Math.round(s));
   if(s>=1250){
     const projection=await ev(()=>{
       lane.world.orbit.look(0,Math.PI);
       for(let t=0;t<12;t++)lane.step(.05);
       const {camera:c,map,world:w}=lane,{halfX:x,halfZ:z}=map;
       // Project the real road exits into display pixels using the current
       // lens and orientation, including any rotation of the block.
       function point(a,b){
         const p=c.position.clone().set(a,0,b).project(c);
         return [(.5+.5*p.x)*innerWidth,(.5-.5*p.y)*innerHeight];
       }
       const span=(x,z)=>{
         const a=point(x,z),b=point(-x,-z);
         return Math.hypot(a[0]-b[0],a[1]-b[1]);
       };
       return {x:2*x,z:2*z,width:span(x,0),length:span(0,z),diagonal:span(x,z),
         eye:w.orbit.height,drift:window.initialUp.distanceTo(c.footing.up)*w.radius};
     });
     log('DISTRICT',Math.round(s),JSON.stringify(projection));
     assert.equal(projection.x,120);assert.equal(projection.z,180);
     assert(projection.drift<.001);
     assert(Math.abs(projection.length/projection.width-1.5)<.0001);
     if(s>=largest-.00001)assert(projection.diagonal<1);
     await snap('down'+Math.round(s));
   }
 }
};

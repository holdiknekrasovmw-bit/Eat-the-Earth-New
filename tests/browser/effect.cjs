// Matched strokes on a fresh copy of the same cake. The gear sandbox is
// the only way of getting late upgrades on the starting car.
module.exports=async({ev,assert,load,log,logJSON,page})=>{
 await load(true);
 await page.keyboard.press('m');
 await ev(()=>{
   const {game:g,route:r,nav:n,lab:l,world:w}=lane;
   n.dismiss();const origin=w.orbit.remember();
   window.compareBite=async({scale=1,fork='dessert',ranks={},hold=false,walk=false,second=false,turn=false})=>{
     while(r.score.bites)g.undo();
     await g.reset();n.dismiss();w.orbit.recall(origin);
     l.frame(Math.log(scale)/Math.log(l.cap));l.stop();
     const b=r.extras;
     if(!b.testGear())throw Error('Gear test not available');
     function equip(){
       if(!b.equip(fork))throw Error('Fork not available');
       for(const [id,count] of Object.entries(ranks))for(let i=0;i<count;i++)if(!b.take(id))throw Error('Missed upgrade');
       g.ui.stats();
     }
     if(!second)equip();
     const dt=1/60;
     for(let j=0;j<44;j++)lane.step(dt);
     if(walk){
       const step=down=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:'KeyW',bubbles:true}));
       const start=lane.camera.position.clone();
       step(true);
       for(let i=0;i<120;i++)lane.step(dt);
       step(false);
       return {walk:start.distanceTo(lane.camera.position),speed:b.speed};
     }
     if(second){
       if(!g.take(.5,.5,false))throw Error('First bite out of reach');
       for(let i=0;i<190;i++){
         lane.step(dt);
         while(g.active?.pending)await new Promise(done=>setTimeout(done,2));
       }
       if(g.active||r.score.bites!==1)throw Error('First bite failed');
       equip();
       if(turn){
         w.orbit.look(0,2);
         for(let i=0;i<60;i++)lane.step(dt);
       }
     }
     const hit=g.pick(.5,.5),point=hit.point.toArray(),effect=b.stroke(hit).effect,prev=b.previous;
     if(!g.take(.5,.5,hold))throw Error('Bite out of reach');
     let steps=0;
     while(g.active&&steps++<360){
       lane.step(dt);
       while(g.active?.pending)await new Promise(done=>setTimeout(done,2));
     }
     const event=r.here.events.at(-1),stroke=event.stroke||event.recipe.stroke;
     return {point,effect,prev,key:event.key,seed:event.seed,vol:event.vol,cal:event.cal,scale:stroke.biteScale,depth:stroke.plunge||1,steps,n:r.score.bites};
   };
 });
 const compare=async trials=>{
   let base;
   const list={};
   for(const [key,caseData] of Object.entries(trials)){
     const result=await ev(opt=>compareBite(opt),caseData);
     if(!base)base=result;
     if(result.walk!=null){assert(result.walk>0);log(key,'WALK',result.walk,result.speed)}
     else{
       assert(result.steps<360&&result.n===(caseData.second?2:1)&&result.vol>0);
       assert.deepEqual(result.point,base.point);
       assert.equal(result.seed,base.seed);
       log(key,'BITE',result.vol,result.cal,result.steps,result.vol/base.vol,result.prev,result.key,result.effect);
     }
     list[key]=result;
   }
   return list;
 };
 const car=await compare({start:{},jaw:{ranks:{wide:1}},arm:{ranks:{press:1}},both:{ranks:{wide:1,press:1}},
   mint:{fork:'mint'},honey:{fork:'honey'},wide:{ranks:{wide:8}},max:{fork:'honey',ranks:{wide:8,press:8}}});
 assert(Math.abs(car.mint.scale/car.start.scale-1.33)<1e-7);
 assert(car.mint.vol<car.start.vol&&car.honey.vol>car.start.vol);
 assert(car.jaw.vol>car.start.vol&&car.arm.vol>car.start.vol&&car.both.vol>car.jaw.vol);
 // A full jaw multiplies width by 1.36. Arm multiplies depth by 1.60.
 assert(Math.abs(car.max.scale/car.honey.scale-1.36)<1e-7);
 assert(Math.abs(car.max.depth/car.honey.depth-1.60)<1e-7);
 assert(car.max.vol>3.5*car.honey.vol&&car.max.vol>4.7*car.start.vol);
 const cuts=await compare({base:{scale:180,hold:true},arm:{scale:180,hold:true,ranks:{press:8}},
   plum:{scale:180,hold:true,fork:'plum'},both:{scale:180,hold:true,fork:'plum',ranks:{press:8}}});
 assert(cuts.plum.vol>cuts.base.vol&&cuts.both.vol>cuts.plum.vol);
 const speed=await compare({base:{scale:40},one:{scale:40,ranks:{quick:1}},max:{scale:40,ranks:{quick:8}},spoon:{scale:40,fork:'cherry',ranks:{quick:8}}});
 assert(speed.spoon.steps<speed.max.steps&&speed.max.steps<speed.one.steps&&speed.one.steps<speed.base.steps);
 const legs=await compare({normal:{scale:180,walk:true},first:{scale:180,walk:true,ranks:{stride:1}},fast:{scale:180,walk:true,ranks:{stride:8}}});
 assert(legs.fast.walk>legs.first.walk&&legs.first.walk>legs.normal.walk);
 const water=await compare({base:{scale:1300},tide:{scale:1300,fork:'tide'}});
 assert(water.tide.effect.startsWith('Ladle')&&water.tide.vol>water.base.vol);
 const center={scale:5900,second:true};
 const exposed=await compare({base:center,edge:{...center,ranks:{layers:8}},ember:{...center,fork:'ember'},both:{...center,ranks:{layers:8},fork:'ember'}});
 assert(exposed.ember.effect.startsWith('Shovel')&&exposed.ember.vol>exposed.base.vol);
 assert(exposed.edge.effect.startsWith('Filling')&&exposed.edge.vol>exposed.base.vol);
 const pinch={scale:61,second:true};
 const tongs=await compare({base:pinch,pinch:{...pinch,fork:'tongs'}});
 assert(tongs.pinch.effect.startsWith('Tongs')&&tongs.pinch.steps<tongs.base.steps);
 const again={scale:1050,second:true};
 const scoops=await compare({base:again,repeat:{...again,fork:'scoop'}});
 assert(scoops.repeat.effect.startsWith('Same flavor'));
 assert(Math.abs(scoops.repeat.scale/scoops.base.scale-1.14*1.15)<1e-6);
 const turn={scale:40,second:true,turn:true};
 const switched=await compare({base:turn,palate:{...turn,ranks:{switch:8}}});
 assert(switched.palate.effect.startsWith('Flavor')&&switched.palate.vol>switched.base.vol);
 logJSON('effects',{car,cuts,speed,legs,water,exposed,switched,tongs,scoops});
};

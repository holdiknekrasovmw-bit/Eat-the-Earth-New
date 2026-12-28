// Check contact against the actual fork tines at all sizes on the growth slider.
module.exports=async({page,ev,wait,assert,load,snap,log,data})=>{
 await load(true);
 await ev(()=>{
  const {game:g,nav:n,world:w,lab,route:r,camera:c}=lane;
  window.moveTo=(size,pose)=>{
    n.dismiss();if(lab&&!pose)lab.frame(Math.log(size)/Math.log(lab.cap));
    else{
      r.here.size=size;r.extras.recalc();n.grow(size,true);
      if(!pose)n.view(1);else w.orbit.locate(...pose);
    }
    for(let i=0;i<17;i++)lane.step(.032);
    lane.draw();
    let h=g.pick(.5,.5);
    return {s:c.bodySize,p:h?.point.toArray(),prop:h?.bit?.tag.kind,key:h?.cell?.key,allowed:g.allowed(h)};
  };
  const grab=g.hand.grab;
  window.tries=[];
  g.hand.grab=b=>{
     const {bit:p,body,point,normal}=b;
     let dist=1e9,near,triangles=0,q=point.clone(),delta;
     for(let m of p.root.children){
       const v=m.geometry.attributes.position;triangles+=m.geometry.index.count/3;
       for(let j=0;j<v.count;j++){
         q.fromBufferAttribute(v,j).multiply(b.state.scale).applyQuaternion(b.state.rotation).add(b.state.position);
         const d=q.distanceTo(point);
         if(d<dist){dist=d;near=q.toArray();delta=q.sub(point).divideScalar(body).toArray()}
       }
     }
     let contact=grab(b);
     window.tries.push({s:+body.toFixed(2),contact,prop:b.sourceTag?.kind,key:p.key,closed:p.closed,triangles,near:+(dist/body).toFixed(6),delta:delta?.map(d=>+d.toFixed(5)),src:point.toArray().map(x=>+x.toFixed(3)),n:normal.toArray().map(x=>+x.toFixed(3)),locks:b.aim?.locked});
     return contact;
  };
  window.stepFor=dt=>{for(let i=0;i<dt-.0001;i+=.025)lane.step(.025)};
});
 const sizes=[375.108400187453,375,395,392,369,340,312,301,248,180,116,86,60,40,23,19,12,8,5,1,413,467,510,695,940,1300,1700,2200,2700,3150,4300,5900,3710,4390,5050,5560,6230,6357];
 sizes.push(7400,9500,12100,15100,19300,28400,34000,64510,80500,102150,147000,250000,480000,640000,800000,1100000,1360000,1670000,1890000,2200000,2550000,2800000,3010000,3302000,await ev("lane.lab.cap"));
 if(data){
   assert(await ev('lane.route.extras.testGear()'));
   await ev(()=>{
     const b=lane.route.extras;
     for(const key of ['wide','press','quick','layers','switch','stride'])for(let j=0;j<8;j++)b.take(key);
   });
 }
 const ok=[],denied=[],failed=[];
 for(const s of sizes){
   if(data){
     const id=data==='cycle'?['plum','tide','honey','cherry','ember','dessert','mint','tongs','scoop','melon','pizza','icecream','whisk','star','golden'][sizes.indexOf(s)%15]:data;
     assert(await ev(id=>lane.route.extras.equip(id),id));
   }
   const status=await ev(s=>moveTo(s,null),s);
   await ev("tries.length=0");
   if(await ev(hold=>lane.game.take(.5,.5,hold),!!data)){
     await page.waitForFunction("!lane.game.active?.pending");
     await ev(data?"stepFor(.55)":"stepFor(.9)");
     const tries=await ev('tries');
     log('GRIP',JSON.stringify(tries));
     if([1,116,375,695,1700,4300,6357,19300,64510,147000,480000,1100000,2200000,3302000].includes(s))await snap('grip'+s);
     await ev("stepFor(2.38)");
     if(await ev("lane.route.score.bites")){
       ok.push(s);
       await ev("lane.game.undo();stepFor(.11)");
     }else {log('FAILED',s,status);failed.push(s)}
   }else{log('REFUSED',s,status);(status.allowed?failed:denied).push(s)}
 }
 log('RESULT',JSON.stringify({success:ok.length,denied,failed}));
 assert.equal(ok.length,sizes.length);
 assert(!failed.length);
};

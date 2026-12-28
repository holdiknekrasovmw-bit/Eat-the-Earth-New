// Put a real scoop directly on the tangent circle, then restore the icing.
// The observer stands on the other side of the scoop for all three captures.
module.exports=async({load,page,ev,log,assert,snap})=>{
  await load(true);
  await page.keyboard.press('m');
  await ev(()=>{
    const {world:w,lab:l,camera:c,game:g,route:r,nav:n,cuts}=lane,o=w.orbit,R=w.radius;
    n.dismiss();l.frame(1);l.stop();n.dismiss();
    r.extras.testGear();r.extras.equip('tide');g.ui.stats();
    o.locate(-154,18,.49,-.736);
    window.settle=async seconds=>{
      for(let i=0;i<Math.round(60*seconds);i++){
        lane.step(1/60);
        while(g.active?.pending)await new Promise(resolve=>setTimeout(resolve,4));
      }
    };
    window.shotInfo=()=>({bites:r.score.bites,height:o.height,normal:c.footing.up.toArray(),
      ground:o.ground,angle:o.pitch,revision:cuts.ground.revision,standing:o.supported});
    window.alignLimb=()=>{
      const normal=cutNormal.clone(),back=cutBack.clone();
      const a=Math.acos(R/(R+o.eye(c.bodySize,false,-.52)));
      const u=normal.clone().multiplyScalar(Math.cos(a)).addScaledVector(back,Math.sin(a));
      back.multiplyScalar(Math.cos(a)).addScaledVector(normal,-Math.sin(a));
      const right=normal.crossVectors(u,back).normalize();
      o.land(c.quaternion.clone().setFromRotationMatrix(c.matrixWorld.clone().makeBasis(right,u,back)),-.52);
    };
  });
  const target=await ev(async()=>{
    const {world:w,game:g,camera:c}=lane,o=w.orbit;
    await settle(.6);
    window.before=o.remember();
    const p=g.pick(.5,.5);
    if(!g.allowed(p))throw Error('Missing surface');
    const center=c.position.clone().addScaledVector(c.footing.up,-o.ground-o.height);
    window.cutNormal=p.point.clone().sub(center).normalize();
    window.cutBack=c.footing.up.clone().addScaledVector(cutNormal,-c.footing.up.dot(cutNormal)).normalize();
    alignLimb();await settle(.5);
    return shotInfo();
  });
  log('BEFORE',target);
  await snap('Whole');
  const eaten=await ev(async()=>{
    const {world:w,game:g,cuts:k}=lane,o=w.orbit;
    o.recall(before);await settle(.6);
    if(!g.take(.5,.5,false))throw Error('Bite rejected');
    await settle(3.4);
    alignLimb();await settle(.5);
    const [tile]=k.ground.cells;
    return {...shotInfo(),radius:tile.tool.r};
  });
  log('CUT',eaten);
  assert(eaten.standing&&eaten.bites===1&&eaten.radius>100000);
  await snap('Cut');
  // Eating shifts the sightline because the player grows. Undo must restore both.
  assert(eaten.height>target.height&&eaten.angle===target.angle);
  assert(eaten.revision>target.revision);
  await ev(async()=>{const o=lane.world.orbit;o.recall(before);await settle(.6)});
  await snap('Near');
  await page.keyboard.press('z');
  const restored=await ev(async()=>{
    await settle(1);alignLimb();await settle(.5);return shotInfo();
  });
  log('RESTORED',restored);
  assert(restored.standing&&restored.bites===0&&restored.revision>eaten.revision);
  assert(Math.abs(restored.height-target.height)<.001&&Math.abs(restored.ground-target.ground)<.001);
  await snap('Restored');
  assert(await ev('!localStorage.length'));
};

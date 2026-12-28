// The starting street is 120 by 180 metres. From tens of kilometres away
// it fits under a few pixels, yet turning towards it can upload hundreds of
// MB in one frame. Keep the valley terrain and the actual planet on screen.
// Fine scenery and old, tiny cut interiors get a distance limit only during
// a draw. Picking, the support solver, Undo and saves all see the real scene.
export function distantScenery(world,{root,physics}){
  const hidden=[];
  function hide(node){
    if(node.visible){hidden.push(node);node.visible=false}
  }
  function begin(camera){
    const eye=camera.position;
    if(!(camera.bodySize>=120))return;
    // Respect zoom. The normal vertical field of view is 76 degrees.
    const lens=Math.max(1,Math.abs(camera.projectionMatrix.elements[5])*.78);
    const d2=eye.lengthSq()/(lens*lens);
    if(d2>10000**2){
      hide(world.street);
      // Cutting a house or car moves its remaining pieces out of the
      // street into independent physics groups. Include those too.
      for(const rig of physics.rigs){
        if(rig.root.position.lengthSq()<500**2)hide(rig.skin||rig.root);
      }
    }
    if(d2>12500**2)for(const o of world.landscape.children){
      if(o.earthLayer==='detail')hide(o);
    }
    if(d2<5000**2)return;
    const limit=(410*lens)**2;
    for(const patch of root.children){
      const bounds=patch.extent;
      if(!patch.visible||!bounds)continue;
      const distance=bounds.center.distanceToSquared(eye);
      // Keep every surface in the player's vicinity, including smaller
      // scoops nested in a crater. Use the full bounds, not the tool tip.
      if(distance>5000**2&&distance>bounds.radius**2*limit)hide(patch);
    }
  }
  function end(){
    for(const o of hidden)o.visible=true;
    hidden.length=0;
  }
  return {begin,end};
}

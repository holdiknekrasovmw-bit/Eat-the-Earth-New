// Regenerate the final scene's distant street from the actual game.
// node tests/browser/runner.cjs birthday-street ref_ 2970 'threaded&full&shadow=3584' '' 1080
// cp tests/browser/ref_birthday-street.jpg src/interface/birthday-street.jpg
// A normal browser capture test never overwrites a packaged asset.
module.exports=async({load,ev,snap,assert,width,height})=>{
  assert.equal(width,2970);assert.equal(height,1080);
  await load(false,false,'&skipmenu&quiet');
  await ev(()=>{
    const {camera,game,world}=lane;
    document.getElementById('guide')?.remove();
    world.shoes.body.visible=false;
    game.hand.handle.visible=false;
    game.hand.scene.children.forEach(o=>{o.visible=false});
    const v=camera.position.clone();
    camera.quaternion.setFromAxisAngle(v.set(0,1,0),-.315);
    camera.position.copy(v.set(-.014,.482,.406).applyQuaternion(camera.quaternion));
    camera.position.add(v.set(-.36,.735,13.59));
    camera.rotateY(.1);camera.rotateX(-.09);
    camera.fov=80;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    world.weather(3.08);
  });
  await snap('birthday-street');
};

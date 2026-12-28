// Exercise the live merged meshes, worker-built landscape and camera at
// the river-mouth report's player size. Preview never writes a real save.
module.exports=async({load,ev,log,assert,snap})=>{
  await load(false,false,'&preview&size=8.95');
  const results=await ev(()=>{
    const {camera,world,cuts,route}=lane,{orbit}=world;
    if(route.canSave||Math.abs(camera.bodySize-8.95)>.01)throw Error('Expected isolated 8.95× preview');
    const at=(x,y,z)=>camera.position.clone().set(x,y,z);
    const house=cuts.tags.find(t=>t.name==='House 116');
    const yard=world.landscape.children.flatMap(o=>o.landmarks||[]);
    const from=name=>at(0,0,0).setFromMatrixPosition(yard.find(r=>r.tag.name===name).tag.frame);
    const results=[];
    for(const [name,base,axis,offset] of [
      ['House',at(5.576,0,0).applyMatrix4(house.frame),at(0,0,1).transformDirection(house.frame),5],
      ['Silo',from('Silo'),at(1,0,0),9],
      ['Barn',from('Barn'),at(1,0,0),16]
    ]){
      const start=base.clone().addScaledVector(axis,offset);
      start.y+=orbit.eye(camera.bodySize);
      for(const jump of [false,true]){
        orbit.pose(camera,[...start.toArray(),...base.toArray()],true);
        if(jump&&!orbit.jump())throw Error('Failed to launch');
        let stop=Infinity;
        for(let i=0;i<32;i++){
          orbit.step(1/30,false,0,-26,false,true);
          stop=Math.min(stop,camera.position.clone().sub(base).dot(axis));
        }
        results.push({name,jump,offset,stop});
      }
    }
    return results;
  });
  log('Large player',results);
  for(const {name,stop,offset} of results){
    assert(stop>{House:.25,Barn:8.6,Silo:4.7}[name]&&stop<offset-1,name+' stopped at '+stop);
  }
  await snap('Barn');
};

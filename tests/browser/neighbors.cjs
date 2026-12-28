module.exports=async(ctx)=>{
  const {page,load,wait,ev,assert,snap,log,data}=ctx;
  const length={movie:25.5,hands:12.6,profile:18.4}[data];
  if(length&&ctx.flags.includes('record'))ctx.mix=await require('./offline.cjs')(page,length);
  await load(false,data==='live');
  const pose=async(params,name)=>{
    await ev(params=>lane.setup(params),params);
    await snap(name);
  };
  assert(!await ev('lane.route.canSave'));
  log('Scene',await ev('lane.info()'));
  if(data==='profile')return require('./neighbors-profile.cjs')(ctx);
  if(data==='hands')return require('./neighbors-hands.cjs')(ctx);
  if(data==='movie')return require('./neighbors-film.cjs')(ctx);
  if(data==='contact')return require('./neighbors-sample.cjs')(ctx);
  if(data.startsWith('study'))return require('./neighbors-study.cjs')(ctx);
  if(data==='controls'||data==='live')return require('./street-controls.cjs')(ctx);
  if(data==='location'){
    const places=[[0,11,0],[0,16,0],[0,21,0],[0,27,0],[0,33,0],[0,-4,0],[0,-12,0],[0,-20,0],
      [0,-30,0],[0,-39,0],[0,-46,-.89],[0,46,-.97],[0,-46,0],[0,46,0]];
    for(const [i,[x,z,direction]] of places.entries())await pose({center:[x,0,z],direction,selected:-1},'site'+i);
    return;
  }
  await pose({time:.32,selected:-1},'line');
  if(data==='quick')return;
  for(let i=0;i<4;i++){
    await pose({selected:i,zoom:1},'face'+i);
    await pose({selected:i,zoom:0},'body'+i);
  }
  await pose({selected:-1,yaw:Math.PI},'back');
  await pose({selected:-1,yaw:1.55},'side');
  await pose({selected:-1,yaw:0,motion:'walk',age:.78},'walk');
  await pose({motion:'bite',age:1.568},'bite');
  await pose({selected:0,zoom:.85,motion:'bite',age:1.51},'taste');
};

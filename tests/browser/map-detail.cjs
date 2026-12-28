// Reproducible before/after camera positions, including the areas just
// outside the starter street. Capture the game world without the HUD.
module.exports=async({load,ev,log,snap,assert,data})=>{
  await load(false,false,'&preview&size=8.95');
  const poses=await ev(()=>{
    const {world,renderer,options,route}=lane;
    if(route.canSave)throw Error('Use a disposable preview');
    document.body.style.visibility='hidden';
    renderer.domElement.style.visibility='visible';
    options.hand.scene.visible=false;
    const local=(u,w,a,s,eye,look,fov=54,h=world.geo.land.altitude(u,w))=>{
      function xyz([x,y,z]){
        const p=15*(u+s*(x*Math.cos(a)-z*Math.sin(a)));
        const q=15*(w+s*(x*Math.sin(a)+z*Math.cos(a)));
        return [p,(h-1.08+s*y)*15-(p*p+q*q)/12742000,q];
      }
      return [...xyz(eye),...xyz(look),fov];
    };
    const trees=world.landscape.children.find(o=>o.material.name==='Painted foliage').geometry.attributes.position;
    let i=0;
    while(i<trees.count&&(trees.getY(i)>35||trees.getX(i)<86||trees.getX(i)>180||Math.abs(trees.getZ(i))>115))i++;
    const x=trees.getX(i),y=trees.getY(i),z=trees.getZ(i);
    return {
      Dock:local(2.23,41.68,.067,1,[-.13,1.13,.63],[.76,.316,-.042],57,0),
      Jetty:local(2.23,41.68,.067,1,[-.16,.68,.27],[.54,.32,-.053],56,0),
      Bridge:[195,14,-4,184.5,-5,-55.1,56],
      Span:[193.8,3.4,-94.2,184.5,-4.2,-55.1,63],
      Bend:[102.45,11.9,66.42,104.98,7.97,60.36,55],
      Road:[169,5.9,-52.5,183,1.8,-54.9,61],
      Farm:[-96.2,24.12,-83.44,-115.91,12.87,-122.55,58],
      Barn:[-113,12,-98,-121,12,-118,60],
      Tractor:local(-7.99,-6.616,-.627,.941,[.49,.39,.69],[0,.24,0],52),
      Lighthouse:[437,91,788,398,72,719,52],
      Lantern:[419,96,738,398.4,91.1,718.65,53],
      Mill:[-398,97,-157,-476,78,-213,50],
      Court:[37.4,3.6,17,40,1.8,7.4,57],
      Briar:[-39.6,4.3,-51.8,-39.6,2.8,-62.4,61],
      Park:[1,2.35,-52,0,.58,-60,61],
      Valley:[200,390,-520,555,335,-995,54],
      Ridge:[-830,840,-470,-386,525,-1250,53],
      Orchard:[-36,30,-81,-125,16,-214,55],
      Woods:[x-16,y+8,z+5,x,y+3,z,55],
      Harvest:local(0,0,0,1,[-.78,1.61,13.19],[-1.134,1.27,12.852],56,0),
      Fields:local(0,0,0,1,[.2,3.4,15.5],[-1.26,1.26,12.96],53,0)
    };
  });
  for(const [name,pose] of Object.entries(poses)){
    if(data&&data!=='_'&&!data.split(',').includes(name))continue;
    const metrics=await ev(pose=>{
      lane.nav.setPose(pose);
      for(let i=0;i<4;i++)lane.draw();
      lane.draw();
      const {elements,triangles,visible}=lane.info();
      return [elements,triangles,lane.renderer.info.render.drawCalls,visible];
    },pose);
    assert(metrics[0]>0&&metrics[1]>0);
    log(name,...metrics);
    await snap(name);
  }
};

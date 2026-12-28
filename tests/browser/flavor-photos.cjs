// Render each target as seen in the game, without moving a player save.
// Every photo has a real ray test for the recipe behind its centre point.
const path=require('node:path');
const {keys}=require('../../src/recipes.js');
const {layers}=require('../../src/portions.js');
module.exports=async({page,load,ev,log,assert,data,write,file,width,height})=>{
  await load(false);
  assert(width===320&&height===256,'Use a 320 by 256 viewport');
  const subjects={
    velvet:[-.97,1.4,14.04,2.86,.7,10.25,35],
    cocoa:[-9,1.75,47,1,0,46,54],
    matcha:[1.25,1.51,-60.1,5.2,.14,-62.5,52],
    birthday:[.45,3.2,8.34,16.2,2.3,9,41],
    lemon:[3.75,2.8,-6.5,16.2,2.9,-9.8,43],
    berry:[3.6,1.58,13.07,4.54,1.22,11.94,34],
    blueberry:[.73,1.55,-21.75,-2.95,.8,-17.3,36],
    forest:[-3.46,.93,3.39,-4.89,.6,2.58,42],
    mint:[5.95,1.12,5.72,8.272,.735,4.82,43],
    caramel:[3.75,.93,12.71,4.84,.75,11.94,45],
    roll:[.6,.55,11.67,2.13,.34,11.2,41],
    vanilla:[5.81,1.34,4.4,6.53,.14,1.84,48],
    cookies:[0,7,23,0,0,9,58],
    pistachio:[2.3,5.4,27.1,9.4,.1,25.8,47],
    carrot:[419,74,310,578,26,260,42],
    coconut:[283,434,-910,-18,302,-1239,53],
    tiramisu:[357,283,-279,538.2,155,-689.7,53],
    lime:[279,44,850,126.2,-15.4,730.9,48],
    ube:[6698,324,3600,5871,-20,2400,52],
    neapolitan:[326200,1240000,757200,49410.5,-151.4,-34915.6,61]
  };
  assert.deepEqual(Object.keys(subjects),keys);
  await ev(()=>{
    lane.options.hand.scene.visible=false;
    lane.world.shoes.body.visible=false;
    lane.nav.dismiss();
  });
  const shots={},issues=[];
  for(const [key,pose] of Object.entries(subjects)){
    const center=await ev(async ({key,pose,size})=>{
      const {camera:c,nav,game,route,renderer}=lane;
      nav.grow(size,true);
      nav.setPose(pose);c.updateMatrixWorld(true);
      // Find the nearest actual tube in the bicycle's open frame.
      if(key==='mint'){
        search: for(let r=0;r<48;r+=2)for(let k=0;k<24;k++){
          const a=k*Math.PI/12;
          const h=game.pick(.5+r*Math.cos(a)/320,.5+r*Math.sin(a)/256);
          if(h && route.extras.filling(h)===key){
            c.lookAt(h.point);c.updateMatrixWorld(true);break search;
          }
        }
      }
      // Accumulate the eight subpixel samples at a fixed pose. Three.js
      // updates its world pass once per animation frame.
      for(let i=0;i<(lane.options.temporal?9:1);i++){
        await new Promise(requestAnimationFrame);
        lane.draw();
      }
      await renderer.backend.device?.queue?.onSubmittedWorkDone();
      const hit=game.pick(.5,.5,5e6);
      return {key:hit&&route.extras.filling(hit),point:hit?.point.toArray().map(v=>v.toFixed(2)),kind:hit?.bit?.tag.kind};
    },{key,pose,size:layers[key]?.size??1});
    if(key!==center.key)issues.push([key,center]);
    log(key,JSON.stringify(center));
    const bytes=await page.screenshot({path:file(key),quality:92});
    shots[key]='data:image/jpeg;base64,'+bytes.toString('base64');
  }
  log('MISMATCH',JSON.stringify(issues));
  assert.deepEqual(issues,[]);
  if(data==='bake'){
    write(path.join(__dirname,'../../src/locations.js'),'// Verified with tests/browser/flavor-photos.cjs.\nexport const locations='+JSON.stringify(shots,null,2)+';\n');
  }
}

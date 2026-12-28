// Compare poses on the same rig at the same distance. Capture the final
// browser composite so every tile contains one complete WebGPU frame.
module.exports=async({ev,page,write,file,log,data,assert,width,height})=>{
  const [,mode='bite',who='0123',yaw='0',pick='0',zoom='0.585']=data.split(':');
  const columns=mode==='walk'?5:4;
  const when=mode==='profile'?[0,.48,.89,1.15,1.52,1.89,2.17,2.41,2.58,2.72,2.91,3.26,3.48,3.72,4.04,4.57]:
    mode==='jaw'?[0,.29,.39,.47,.5,.529,.558,.579,.611,.644,.694,.728,.779,.823,.864,1]:
    mode==='detail'?[.61,.943,1.12,1.31,1.64,2.07,2.413,2.72]:mode==='sample'||mode==='over'?[0,.32,.62,.83,.98,1.2,1.52,1.79,2.15,2.58,3.37,4.59]:mode==='walk'?[0,.25,.49,.775,1,1.1,1.2,1.3,1.4,1.5,2.67,2.86,3,3.18,3.4]:
    mode==='idle'?[0,.6,1.57,2.35,3.14,4.42,5.33,5.87]:mode==='face'?[0,.2,.379,.44,.49,.54,.59,.632,.688,.767,.83,.935]:
    [.021,.15,.258,.35,.424,.482,.536,.603,.66,.746,.81,.925];
  for(const index of who.split('').map(Number)){
    const frames=[];
    for(const t of when){
      await ev(async({mode,index,angle,tool,zoom,t})=>{
        const detail=mode==='detail',profile=mode==='profile',jaw=mode==='jaw',over=mode==='over';
        if(detail||profile||over)mode='sample';
        const actor=lane.cast[index].look.id;
        const duration=lane.clips[actor].action;
        lane.setup({selected:index,tool,yaw:mode==='idle'?angle+t:angle,center:[-.05,0,22.5],
          motion:mode==='sample'?'sample':mode==='walk'?'walk':mode==='idle'?'idle':'bite',zoom,time:mode==='idle'?.32:.32+(mode==='walk'||mode==='sample'?t:t*duration),
          age:mode==='walk'||mode==='sample'?t:t*duration});
        if(over)lane.setup({age:t,time:t+.32,crop:[-.09,1.115,.242,zoom,0,1.042]});
        else if(jaw||profile){
          lane.draw(false);
          const a=lane.cast[index],center=a.head.position.clone();
          if(jaw){
            const focus=center.clone().set(0,a.look.mouth[1]-.008,a.look.mouth[2]*.74);
            center.add(focus.applyQuaternion(a.head.quaternion));
            lane.setup({yaw:angle-a.head.rotation.y,crop:[center.x*.001,center.y*.001,center.z*.001,zoom,.004]});
          }else{
            lane.setup({crop:[center.x*.001,(center.y-124)*.001,(center.z+88)*.001,zoom,.042]});
          }
        }else if(detail){
          lane.draw(false);
          const a=lane.cast[index];
          const c=a.tool.grip.position.clone().multiplyScalar(.001*a.look.mitt).applyQuaternion(a.limbs[0].palm.quaternion);
          c.addScaledVector(a.limbs[0].palm.position,.001);
          lane.setup({crop:[c.x,c.y,c.z,zoom,.092]});
        }
        lane.draw();
        await lane.renderer.backend.device?.queue?.onSubmittedWorkDone();
      },{index,mode,angle:+yaw,tool:+pick,zoom:+zoom,t});
      const b=await page.screenshot({type:'jpeg',quality:97});
      frames.push('data:image/jpeg;base64,'+b.toString('base64'));
    }
    assert.equal(new Set(frames).size,frames.length);
    const image=await ev(async({frames,columns,w,h})=>{
      const strip=document.createElement('canvas');
      strip.width=w*columns;strip.height=h*Math.ceil(frames.length/columns);
      const ctx=strip.getContext('2d');
      for(let i=0;i<frames.length;i++){
        const pic=new Image();pic.src=frames[i];await pic.decode();
        ctx.drawImage(pic,i%columns*w,Math.floor(i/columns)*h,w,h);
      }
      return strip.toDataURL('image/jpeg',.966);
    },{frames,columns,w:width,h:height});
    const out=Buffer.from(image.split(',')[1],'base64');
    assert(out.length>9600);
    write(file(mode+index),out);
    log(mode,index,out.length);
  }
}

import * as T from 'three/webgpu';
import {neighbors,portraitPose} from './neighbors.js';
import {motion} from './neighbor-motion.js';
import {contactDye} from './figure-contact.js';
import {makeNeighbor} from './neighbor-rig.js';
import {portraitLight} from './neighbor-light.js';

// One transparent canvas covers all four positions, including the two
// rows on a phone. The street's color, camera and shadow passes stay
// independent. The standees underneath also cover reduced motion and
// the first few frames while the materials are being prepared.
const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
async function studio(gameRenderer){
  const gpu=gameRenderer.backend.isWebGPUBackend;
  // The two WebGPU canvases share the same device and Three depth
  // convention. An opposite depth test can cull the entire lineup.
  const renderer=new T.WebGPURenderer({antialias:true,alpha:true,
    reversedDepthBuffer:gameRenderer.reversedDepthBuffer,
    device:gpu?gameRenderer.backend.device:undefined,forceWebGL:!gpu});
  await renderer.init();
  renderer.setClearColor(0,0);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,20);
  camera.position.z=8;
  const sun=new T.DirectionalLight(0xffefd8,2.48);
  sun.castShadow=true;
  sun.shadow.mapSize.setScalar(gpu?2048:1024);
  sun.shadow.bias=-.00019;sun.shadow.normalBias=.0019;sun.shadow.radius=1.5;
  sun.position.set(-4.02,6.36,8.44);
  Object.assign(sun.shadow.camera,{near:3,far:21});
  const edge=new T.DirectionalLight(0xffe7c3,2.18);
  edge.position.set(2.2,2.6,-3.4);
  const bounce=new T.DirectionalLight(0xebedff,.81);
  bounce.position.set(3.4,.57,2.8);
  scene.add(sun,sun.target,edge,bounce,new T.HemisphereLight(0xfff9ff,0xffdac6,1.47));
  const portrait=portraitLight(),actors=[];
  const canvas=renderer.domElement;
  canvas.className='liveCharacters';
  canvas.setAttribute('aria-hidden','true');
  for(const [i,c] of neighbors.entries()){
    await next();
    const a=contactDye(makeNeighbor(c.id));
    portrait(a);
    a.root.rotation.y=portraitPose[i].turn;
    // A soft studio reflection keeps the bevel legible on silver.
    const steel=new Set();
    a.tool.fork.traverse(o=>{
      if(o.isMesh&&o.material.metalness>.8)steel.add(o.material);
    });
    for(const m of steel)m.metalness*=.66;
    actors.push(a);scene.add(a.root);
  }
  function place(list,slots){
    const bounds=list.getBoundingClientRect();
    const w=bounds.width,h=bounds.height;
    if(!w||!h)return;
    const pixel=Math.min(Math.max(devicePixelRatio,1.2),Math.sqrt((gpu?1820000:930000)/(w*h)));
    renderer.setSize(Math.ceil(w*pixel),Math.ceil(h*pixel),false);
    const frames=slots.map(s=>s.getBoundingClientRect());
    const scale=Math.min(frames[0].height,frames[0].width*12/7)/2.072;
    const x=w/(scale*2),y=h/(scale*2);
    Object.assign(camera,{left:-x,right:x,top:y,bottom:-y});
    camera.updateProjectionMatrix();
    const spread=Math.max(2.64,x+.53,y+.62);
    Object.assign(sun.shadow.camera,{left:-spread,right:spread,top:spread,bottom:-spread});
    sun.shadow.camera.updateProjectionMatrix();
    for(const [i,a] of actors.entries()){
      const r=frames[i];
      a.root.position.set((r.left-bounds.left+r.width/2)/scale-x+portraitPose[i].offset,
        (bounds.bottom-r.bottom)/scale-y+.056,0);
    }
  }
  return {renderer,canvas,actors,place,render:()=>renderer.render(scene,camera)};
}

// The studio is lazy and reused for subsequent openings. Disconnecting
// the chooser stops all work. A preview bite only advances the rig clock.
export function dressingRoom(gameRenderer){
  let pending,session=0;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  return (list,tool,index)=>{
    const ticket=++session;
    if(!gameRenderer||reduce.matches)return;
    let selected=index;
    const slots=[...list.querySelectorAll('.standee')];
    const takes=neighbors.map(()=>-1),attention=neighbors.map(()=>0);
    const connected=()=>ticket===session&&list.isConnected&&!reduce.matches;
    const choose=i=>{
      selected=i;
      if(takes[i]===-1)takes[i]=0;
    };
    choose(index);
    let observer;
    const stop=()=>{
      observer?.disconnect();
      list.classList.remove('acting');
      list.querySelector('.liveCharacters')?.remove();
    };
    const fallback=e=>{
      stop();
      console.warn('Using character stills',e.message);
    };
    async function start(){
      if(!connected())return;
      const preview=await (pending??=studio(gameRenderer));
      if(!connected())return;
      const {actors,canvas,render,place}=preview;
      for(const a of actors)a.setTool(tool);
      list.append(canvas);
      let resize=true;
      observer=new ResizeObserver(()=>{resize=true});
      observer.observe(list);for(const slot of slots)observer.observe(slot);
      let time=.32,previous=performance.now(),ready=false;
      const gaze=actors.map((_,i)=>Math.sign(selected-i));
      function paint(now){
        if(resize){place(list,slots);resize=false}
        const dt=Math.max(0,Math.min(.068,(now-previous)/1000));
        previous=now;time+=dt;
        for(const [i,a] of actors.entries()){
          const length=motion[a.look.id].action;
          if(takes[i]>=0){
            takes[i]+=dt;
            if(takes[i]>=length)takes[i]=-1;
          }
          attention[i]+=((i===selected?1:0)-attention[i])*(1-Math.exp(-dt*6.7));
          const turn=portraitPose[i].turn;
          a.root.rotation.y=turn*(1-.49*attention[i]);
          gaze[i]+=(Math.sign(selected-i)-gaze[i])*(1-Math.exp(-dt*7.54));
          const look=-.26*turn+.066*gaze[i]*(1-attention[i]);
          a.pose({t:time,chew:Math.max(0,takes[i])/length,look});
        }
        render();
        if(!ready){list.classList.add('acting');ready=true}
      }
      function draw(now){
        if(!connected()){stop();return}
        // Idle breathing and glances do not require a full-rate pass.
        if(resize||takes.some(t=>t>=0)||now-previous>=31){
          try{paint(now)}catch(e){fallback(e);return}
        }
        requestAnimationFrame(draw);
      }
      draw(previous);
    }
    // Let an immediate tab change or a quick return to play stay cheap.
    setTimeout(()=>start().catch(fallback),210);
    return choose;
  };
}

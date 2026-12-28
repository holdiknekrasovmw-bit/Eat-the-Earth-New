import {globe} from './title-globe.js';
import poster from './interface/title/globe.webp';

// The menu opens before the engine. Use the same pose on its first paint
// and wait for the world's maps before handing it to the real 3D cutaway.
export function titleEarth(screen,level){
  const sky=document.createElement('div');
  sky.className='titleSky';
  sky.setAttribute('aria-hidden','true');
  sky.innerHTML='<div class="titleStars"></div><div class="titleOrb"><img alt="" draggable="false" fetchpriority="high"><canvas width="1" height="1"></canvas></div>';
  screen.append(sky);
  const orb=sky.querySelector('.titleOrb'),canvas=orb.querySelector('canvas');
  orb.querySelector('img').src=poster;
  // A single tiled star field with a handful of independently pulsing glints.
  let seed=903;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  const dots=Array.from({length:168},()=>{
    const r=rand()**4;
    return '<circle cx="'+(rand()*840|0)+'" cy="'+(rand()*660|0)+'" r="'+(.43+r).toFixed(2)+'" opacity="'+(.22+.65*rand()).toFixed(2)+'"/>';
  });
  const stars='<svg xmlns="http://www.w3.org/2000/svg" width="840" height="660" fill="#d0ecff">'+dots.join('')+'</svg>';
  sky.firstChild.style.backgroundImage='url("data:image/svg+xml,'+encodeURIComponent(stars)+'")';
  for(const [x,y,s] of [[5,63,11],[35,9,9],[42,78,16],[50,19,14],[58,91,8],[78,8,9],[95,66,11],[90,31,8]]){
    const star=document.createElement('i');
    star.style.cssText='left:'+x+'%;top:'+y+'%;width:'+s+'px;animation-delay:-'+(rand()*5)+'s';
    sky.firstChild.append(star);
  }
  for(const [x,y,size] of [[61,94,2.4],[54,92,.92],[64,99,1.1],[73,94,1.35],[77,99,.7],[89,86,2.1],[94,81,.79],[92,92,.56]]){
    const crumb=document.createElement('b');
    crumb.style.cssText='left:'+x+'%;top:'+y+'%;width:'+size+'%;rotate:'+(rand()*360)+'deg;animation-delay:-'+(rand()*7)+'s';
    orb.append(crumb);
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const portrait=matchMedia('(max-aspect-ratio: 1/1)');
  const title=screen.querySelector('h1'),actions=screen.querySelector('.titleActions');
  let open=false,pass=null,frame=0,start=0,last=0,ticket=0,width=1,clear;
  function fit(){
    if(!open)return;
    if(portrait.matches&&!screen.classList.contains('party')){
      const top=title.getBoundingClientRect().bottom,bottom=actions.getBoundingClientRect().top;
      orb.style.top=(top+bottom)*.5+'px';
      orb.style.width=Math.max(1,Math.min(innerWidth*.86,(bottom-top)*.91))+'px';
    }else{
      orb.style.top=orb.style.width='';
    }
    width=Math.max(1,Math.min(1600,Math.round(orb.clientWidth*Math.min(devicePixelRatio,2))));
  }
  const sizes=new ResizeObserver(fit);
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(now-last<1000/30-1)return;
    if(!start)start=now;
    last=now;
    if(canvas.width!==width)canvas.width=canvas.height=width;
    pass.draw((now-start)*.001);
    orb.classList.add('turning');
  }
  function reset(){
    orb.classList.remove('turning');
    canvas.width=canvas.height=1;
  }
  function stop(fading=false){
    ticket++;
    cancelAnimationFrame(frame);
    clearTimeout(clear);
    pass?.dispose();pass=null;
    // Keep the last frame through the CSS exit so a spinning Earth
    // doesn't snap back to the poster while Play is fading out.
    if(fading)clear=setTimeout(reset,210);
    else reset();
    start=last=0;
  }
  async function animate(){
    const maps=level.world?.filmMaps;
    if(!open||!level.ready||document.hidden||reduced.matches||document.documentElement.classList.contains('stillUI')){
      stop();return;
    }
    if(pass||!maps)return;
    const id=++ticket;
    const sources=[maps.color.image,maps.clouds.image];
    // Do not hold two more full-resolution planet textures during play.
    const copies=[];
    try{
      for(const [i,src] of sources.entries()){
        const w=i?1536:2560;
        copies.push(await createImageBitmap(src,{resizeWidth:w,resizeHeight:w/2,resizeQuality:'high'}));
        if(id!==ticket)return;
      }
      pass=globe(canvas,...copies);
      if(pass)frame=requestAnimationFrame(tick);
    }catch(error){
      stop();console.warn('Using the still cake Earth',error);
    }finally{for(const copy of copies)copy.close()}
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();stop()});
  canvas.addEventListener('webglcontextrestored',animate);
  reduced.addEventListener('change',animate);
  document.addEventListener('visibilitychange',animate);
  return {
    show(){
      if(!open){clearTimeout(clear);reset()}
      open=true;
      for(const box of [screen,title,actions])sizes.observe(box);
      fit();animate();
    },
    ready:animate,
    hide(){open=false;sizes.disconnect();stop(true)}
  };
}

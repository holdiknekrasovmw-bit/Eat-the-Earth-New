import {mainMenu} from './menu.js';
import {lockLoadingInput} from './loading-input.js';
import {startIntro} from './intro.js';
import {startParty} from './party.js';
import {onTheWay} from './story.js';

// A title view is a reversible camera pose, never movement in the saved
// world. Neither the input listeners nor the active play timer run here.
// The menu itself may already be open, with a choice waiting in it.
export function mountTitle(level,q,door){
  const {route,game,nav}=level;
  const story=level.story=onTheWay(level);
  let busy=false;
  // An early New game joins the same queue as Continue. Wait for any
  // in-flight restore before replacing the world, without reloading.
  async function newGame(queued=false){
    if(busy||level.party||!menu.open)return;
    busy=true;
    const begin=queued?50:0;
    menu.screen.classList.add('preparing');
    menu.progress(begin);
    menu.busy('Setting the table');
    try{
      if(!await level.newGame(fraction=>menu.progress(Math.round(begin+(100-begin)*fraction)))){
        menu.error('Couldn’t reset the save. Reload and try again.');
        return;
      }
      menu.ready();
      play();
    }catch(error){
      console.error(error);
      menu.error('Couldn’t reset the save. Reload and try again.');
    }finally{busy=false;menu.screen.classList.remove('preparing')}
  }
  const menu=level.menu=door?.menu??mainMenu(level,{
    onPlay:()=>play(),onNew:newGame,onHost:()=>connect(null),onJoin:connect,
    onTitle:()=>title(),onLeave:()=>leave()
  });
  door?.attach({play:()=>play(),new:newGame,host:()=>connect(null),join:connect,title:()=>title(),leave:()=>leave()});
  // Let a tap or game key pass directly into the live game. Simply
  // moving the mouse cannot skip the scene or rotate the next camera.
  let restoreInput=null;
  function finish(outcome='none'){
    if(!restoreInput)return;
    restoreInput.abort();restoreInput=null;
    nav.resume();
    route.reports?.control(outcome,level.intro?.time);
    if(route.here.ratio<1)nav.hint(!route.score.bites,true);
  }
  function skip(event){
    // A desktop click can lead directly into a scoop, without locking
    // the cursor. A tap to dismiss the film must not also change a save.
    if(event?.type==='pointerdown'){
      event.preventDefault();
      if(event.pointerType!=='mouse')event.stopImmediatePropagation();
    }
    if(event?.type==='keydown'){
      if(event.code==='KeyM'){
        if(!event.repeat)game.ui.mute();
        event.stopImmediatePropagation();
        return;
      }
      if(event.ctrlKey||event.altKey||event.metaKey||event.repeat||
        !/^(Escape|Space|Enter|Arrow\w+|Key[WASDECBQFGUPZH]|Digit[0-9]|Numpad[0-9])$/.test(event.code))return;
      if(event.code==='Escape'){
        event.preventDefault();event.stopImmediatePropagation();
      }
    }
    level.intro.stop();finish(event?'skipped':'party');
  }
  level.beforeStreet=dt=>{
    if(!level.intro?.playing){finish();return false}
    if(level.party?.count>1){skip();return false}
    if(!document.hidden)level.intro.step(dt);
    if(!level.intro.playing){story.landed();finish('watched')}
    return true;
  };
  function play(guest=false){
    if(!menu.open)return;
    if(!guest&&route.score.bites)level.timing?.begin();
    menu.hide();
    story.begin();
    game.sound.wake();
    if(!guest&&!route.here.ratio)level.intro.play();
    else level.intro.stop();
    route.reports?.begin(!!level.intro.playing);
    restoreInput=new AbortController();
    if(level.intro.playing){
      for(const name of ['pointerdown','keydown','wheel'])
        window.addEventListener(name,skip,{capture:true,signal:restoreInput.signal});
    }else finish();
    route.save();
  }
  function title(){
    route.reports?.pause(true);
    story.stop();
    if(level.party)return leave();
    if(level.intro)level.intro.dispose();
    restoreInput?.abort();restoreInput=null;
    const early=menu.open&&!level.started;
    if((!menu.open||early)&&nav.enabled){
      game.ui.close();
      game.stop();
      if(level.started){nav.remember();route.save()}
      nav.suspend();
    }
    level.intro=startIntro(level,q);
    menu.room(null);
    if(early)menu.seat();else menu.show();
    level.started=true;
  }
  async function connect(code){
    if(busy||level.party||!menu.open)return;
    busy=true;
    const unlock=lockLoadingInput();
    try{
      menu.busy(code?'Joining the table…':'Opening a room…');
      game.sound.wake();
      const room=await startParty(level,code,leave);
      level.party=room;
      play(room.guest);
    }catch(e){
      route.reports?.roomFailure();
      if(route.guest)await leave();
      menu.room(null);
      menu.error(e.message||'Could not connect to the room.');
    }finally{busy=false;unlock()}
  }
  async function leave(reason){
    if(reason)route.reports?.issue('Left room unexpectedly');
    route.reports?.pause(true);
    story.stop();
    const room=level.party;
    level.party=null;
    game.ui.close();
    game.stop();
    room?.close();
    if(route.guest){
      nav.suspend();
      if(!menu.open)menu.show();
      menu.busy('Returning home…');
      game.clean();
      route.setGuest(false);
      nav.grow(route.size(),true);nav.view(1);
      const unlock=lockLoadingInput();
      try{await game.restore(message=>{menu.busy(message);return new Promise(r=>setTimeout(r,0))})}
      finally{unlock()}
      nav.recall();
      game.wear(route.here.character);
      game.ui.resume();
    }
    title();
    if(reason)menu.error(reason);
  }
  title();
  return menu;
}

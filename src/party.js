import {openRoom} from './coop-link.js';
import {coPlayers} from './coop-actors.js';
import {peerSound} from './coop-sound.js';
import {sharedCuts} from './shared-cuts.js';
import {sharedLift} from './shared-lift.js';
import {packWorld,unpackWorld,warmWorld} from './journey.js';
import {neighbors} from './neighbors.js';

// Only the player joining the room needs the history. A host sends one
// snapshot, a small ordered message per new cut, and transient poses.
// Poses never enter the save or the raycaster.
const names=neighbors.map(n=>n.id);
const yieldFrame=()=>new Promise(r=>setTimeout(r,0));
export async function startParty(level,code,exit){
  const {route,world,game,nav,camera,menu}=level;
  const guest=code!==null;
  let ready=false,closed=false,loading=false,clock=0;
  let link,room,actors,cuts,timer,resolve,reject,releasePages,restoring=null;
  const connected=new Promise((yes,no)=>{resolve=yes;reject=no});
  const seats=new Map(),suggested=new Map(),present=new Set(),poses=new Map(),pending=[];
  const count=()=>present.size||1;
  function display(){
    if(closed||!link)return;
    menu.room({host:!guest,code:link.code,count:count(),max:4,link:link.invite,share:link.share});
    game.ui.stats();
  }
  function roster(){
    display();
    link.send({type:'playing',ids:[...present]});
  }
  function peers({ids}){
    if(closed||!link)return;
    for(const id of new Set([...poses.keys(),...present,...seats.keys()]))if(!ids.includes(id)){
      actors.remove(id);cuts.remove(id);
      present.delete(id);poses.delete(id);seats.delete(id);suggested.delete(id);
    }
    if(!guest)roster();else if(ready)display();
  }
  function close(){
    if(closed)return;
    closed=true;
    clearTimeout(timer);
    releasePages?.();
    game.share(null);
    link?.close();
    actors?.dispose();
    cuts?.close();
    menu.room(null);
  }
  function fail(message){
    if(closed)return;
    close();
    if(ready)exit(message);
    else reject(Error(message));
  }
  function finish(){
    ready=true;clearTimeout(timer);
    game.share(cuts);
    display();resolve(room);
  }
  function pose(to){
    const packet=actors.packet();
    link.send({type:'pose',id:link.id,packet},to);
  }
  function welcome(id){
    if(seats.has(id))return;
    try{
      const used=[...seats.values()];
      const slot=[1,2,3].find(i=>!used.includes(i));
      if(!slot||route.here.ratio>=1)throw Error();
      const viewed=[...world.orbit.remember(),camera.fov];
      const worldState=packWorld({...route.here,view:viewed});
      const occupied=new Set([route.here.character||names[0],...suggested.values(),...[...poses.values()].map(p=>p.id)]);
      const look=names.find(n=>!occupied.has(n))||names[slot];
      seats.set(id,slot);
      suggested.set(id,look);
      if(!link.send({type:'world',worldState,slot,look,hostLook:route.here.character||names[0]},id))throw Error();
      pose(id);
      for(const [peer,packet] of poses)link.send({type:'pose',id:peer,packet},id);
      actors.prepare([look]);
    }catch{
      seats.delete(id);suggested.delete(id);
      link.send({type:'unavailable'},id);
    }
  }
  async function visit(m){
    clearTimeout(timer);loading=true;
    try{
      const state=unpackWorld(m.worldState);
      if(![1,2,3].includes(m.slot)||!names.includes(m.look))throw Error();
      menu.busy('Joining the neighborhood…');
      route.setGuest();
      game.clean();
      route.adopt(state);
      // Give undecided guests a different neighbor. An explicit choice
      // always wins, even if a friend happens to have picked the same one.
      if(!names.includes(route.here.character))route.here.character=m.look;
      nav.grow(route.size(),true);nav.view(1);
      await game.restore(message=>{menu.busy(message);return yieldFrame()});
      if(closed)return;
      nav.recall();
      world.orbit.joinBeside(m.slot,route.here.ratio);
      game.wear(route.here.character);
      game.ui.resume();
      await actors.prepare([m.hostLook]);
      if(closed)return;
      loading=false;
      game.share(cuts);
      for(const packet of pending)cuts.receive(link.host,packet);
      pending.length=0;
      if(closed)return;
      present.add(link.id);
      link.send({type:'ready'});
      pose();
      finish();
    }catch(error){
      console.warn('Could not load shared Earth',error.message);
      fail('Could not load that shared Earth. Your own save is unchanged.');
    }
  }
  function message(sender,m){
    if(closed||!m||!link)return;
    if(m.type==='pose'){
      const id=guest?m.id:sender;
      if(id===link.id||!link.ids.includes(id)||!guest&&!present.has(id))return;
      if(!actors.receive(id,m.packet))return;
      suggested.delete(id);
      poses.set(id,m.packet);
      if(!guest&&present.size>2)link.send({type:'pose',id,packet:m.packet});
      return;
    }
    if(guest){
      if(sender!==link.host)return;
      if(m.type==='unavailable')return fail('That world isn’t available to join.');
      if(m.type==='world'&&!ready&&!loading){restoring=visit(m);return}
      if(m.type==='playing'&&Array.isArray(m.ids)){
        present.clear();
        for(const id of m.ids)if(link.ids.includes(id))present.add(id);
        if(ready)display();
        return;
      }
      if(!ready){
        if(m.type==='bite'&&loading)pending.push(m);
        return;
      }
    }else{
      if(m.type==='join')return welcome(sender);
      if(m.type==='ready'&&seats.has(sender)){present.add(sender);roster();pose(sender);return}
      if(!present.has(sender))return;
    }
    cuts.receive(sender,m);
  }
  function step(dt){
    if(closed)return;
    cuts.step();
    if(closed)return;
    clock+=dt;
    if(clock>=1/15){
      clock%=1/15;
      if(link.ids.length>1)pose();
    }
    actors.step(dt);
  }
  // A big world can take a while on a slow line. Only give up once it
  // has stopped arriving.
  function wait(){
    clearTimeout(timer);
    timer=setTimeout(()=>fail('The host didn’t answer. Try the room again.'),30000);
  }
  link=await openRoom({code,onPeers:peers,onMessage:message,onClose:fail,
    onProgress(){if(guest&&timer&&!ready&&!loading)wait()}});
  actors=coPlayers(level,peerSound(level));
  const lifted=sharedLift(level,actors);
  cuts=sharedCuts(level,link,count,fail,lifted);
  room={step,close,actors,present:lifted.present,restore:lifted.restore,guest,code:link.code,get count(){return count()}};
  present.add(link.host);
  if(guest){
    wait();
    link.send({type:'join'});
  }else{
    seats.set(link.id,0);
    releasePages=warmWorld(route.here);
    finish();
  }
  try{return await connected}
  catch(e){
    // Never let a late restoration worker write into a personal save.
    await restoring;
    throw e;
  }
}

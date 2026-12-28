import {foleyBank} from './foley.js';
import {clamp,fade,rng} from './scalar.js';
import {spongeOf} from './portions.js';

// A room can be left and rejoined on the same audio context. Keep one
// short bank per context, shared by every visible player.

const pitch={dessert:1,mint:.94,cherry:.86,honey:.82,plum:.76,tongs:.91,scoop:.73,tide:.69,ember:.63,melon:1.12,pizza:.98,icecream:.71,whisk:1.16,star:.87,golden:.59};

export function peerSound({camera,game}){
  const offset=camera.position.clone(),turn=camera.quaternion.clone(),rand=rng(9523);
  return ({type,tool,key,amount,point,distance,unit})=>{
    const reach=type==='contact'?7:type==='tear'?5.7:type==='crunch'?3.8:0;
    const sound=game.sound,ctx=sound?.context;
    if(!ctx||sound.muted||!sound.output||game.ui?.open||globalThis.document?.hidden)return;
    if(!(distance>=0&&distance<reach&&unit>0)||!point||ctx.state==='closed')return;
    // Don't queue a missed sound to play when a browser tab regains focus.
    if(ctx.state==='suspended'&&!ctx.startRendering)return;

    // The listener stays at the origin. Project a short sound into the
    // actual eye frame so pitch, yaw and local up work at either pole.
    offset.subVectors(point,camera.position).applyQuaternion(turn.copy(camera.quaternion).invert())
      .multiplyScalar(1/unit);
    if(!Number.isFinite(offset.lengthSq()))return;
    const bank=foleyBank(ctx);
    const pan=ctx.createPanner(),shade=ctx.createBiquadFilter();
    pan.panningModel='HRTF';
    pan.distanceModel='inverse';pan.refDistance=1;pan.rolloffFactor=.78;
    pan.positionX.value=offset.x;pan.positionY.value=offset.y;pan.positionZ.value=offset.z;
    const far=fade(.8,reach,distance);
    shade.type='lowpass';shade.Q.value=-3;
    shade.frequency.value=(type==='crunch'?3800:6200)*(1-.58*far);
    shade.connect(pan).connect(sound.output);
    const time=ctx.currentTime,level=fade(reach,reach*.5,distance);
    const weight=Number.isFinite(amount)?.35+.65*Math.sqrt(clamp(amount,.14,1.47)):1;
    function layer(ids,gain,rate,at=0){
      const source=ctx.createBufferSource(),amp=ctx.createGain();
      source.buffer=bank[rand.pick(ids.split(' '))];
      source.playbackRate.value=rate*rand.range(.951,1.038);
      amp.gain.value=level*gain;
      source.connect(amp).connect(shade);
      source.start(time+at);
    }
    if(type==='contact'){
      const steel=pitch[tool]||1;
      layer('press sink',.109,steel*1.14);
      const metal=tool==='tongs'?'jaws':tool==='cherry'||tool==='tide'||tool==='melon'||tool==='icecream'?'bowl':
        tool==='plum'||tool==='dessert'?'edge fork':'scrape steel';
      layer(metal,.035,steel);
    }else if(type==='tear'){
      const dry=['roll','cocoa','birthday','mint'].includes(spongeOf(key));
      layer(dry?'split lift':'rip cake',.227*weight,dry?1.04:.93);
      layer(dry?'crumb flake':'tug give',.066*weight,1.02,.046);
      layer('press sink',.13*weight,.96,.01);
    }else{
      // Outside the player's head the last sound is the cake yielding.
      // A remote listener should never hear a swallow in their own ear.
      layer('chomp soft bite',.171*weight,.97);
      layer('fold lift',.06*weight,1.12,.023);
    }
  };
}

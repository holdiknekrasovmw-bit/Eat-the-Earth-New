// The picnic is built at human scale. The origin is the player's plate,
// with the tabletop at y=0 and the lens on the near side of the plate.
import * as T from 'three/webgpu';
import {V,group} from './lib.js';
import {frameBirthday} from './birthday-cameras.js';
export {birthdayView} from './birthday-cameras.js';
import {birthdayFork} from './birthday-fork.js';
import {bakeryCard} from './birthday-card.js';
import {birthdayCandle} from './candle.js';
import {birthdayPlate} from './birthday-plate.js';
import {birthdayCake} from './birthday-cake.js';
import {birthdayTable} from './birthday-table.js';
import {birthdayStreet,birthdayBalloons} from './birthday-party.js';
import {picnicKit} from './birthday-props.js';

const cakeAt=V(-.052,0,-.286);
export function createBirthday({ending=false,environment,character,lite=false,abduction=false,limited=false}={}){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.005,38);
  const root=group(scene,0,0,0,0,'The birthday');
  if(environment)scene.environment=environment;
  scene.background=new T.Color(0x97d9fa);
  const sun=new T.DirectionalLight(0xffebcf,3.48);
  sun.position.set(-1.45,2.4,1.16);
  sun.target.position.set(0,.09,-.268);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-.94,right:.94,top:.91,bottom:-.90,near:.36,far:5.5});
  sun.shadow.mapSize.setScalar(lite?1024:2048);
  sun.shadow.bias=-.00013;sun.shadow.normalBias=.00043;sun.shadow.radius=1.25;
  sun.shadow.camera.updateProjectionMatrix();
  const sky=new T.HemisphereLight(0xe4f0ff,0xfbd1a6,1.23);
  const bounce=new T.DirectionalLight(0xffe8ba,1.46);
  bounce.position.set(1.8,.94,-1.6);
  root.add(sun,sun.target,sky,bounce,bounce.target);
  const kit=picnicKit(limited);
  const ready=ending?birthdayStreet(root,kit):null;
  const ribbons=group(root,0,0,0,0,'Birthday balloons');
  const balloons=ending?birthdayBalloons(ribbons,kit):null;
  const table=birthdayTable(root,kit);
  const cake=ending||abduction?birthdayCake(root,kit,abduction):null;
  cake?.position.copy(cakeAt);
  const card=abduction?null:bakeryCard(table,kit);
  const candle=birthdayCandle({spare:ending});
  candle.root.position.copy(cakeAt);candle.root.position.y=.20;
  candle.root.rotation.y=ending?0:1.17;root.add(candle.root);
  const plate=birthdayPlate();root.add(plate.root);
  const fork=abduction?null:birthdayFork(plate.root,plate,{environment,ceramic:ending});
  if(character)fork?.wear(character);
  function compose(time,{w,h,cameraTime=time,airTime=cameraTime}){
    frameBirthday(camera,cameraTime,w,h,ending);
    balloons?.(airTime);
    const beat=time-(ending?2:7.9);
    plate.update(ending||abduction?-1:beat);fork?.update(beat);
    // Nobody blows out the candle when the saucer interrupts the party.
    candle.update(ending?time:airTime,abduction?-1:ending?.88+time:time-6.33);
  }
  function dispose(){
    root.removeFromParent();
    fork?.dispose();candle.dispose();plate.dispose();kit.dispose();
    sun.shadow.dispose();
  }
  return {scene,camera,root,compose,dispose,ready,card,candle,plate,cake,table,kit,sun,ribbons,fork};
}

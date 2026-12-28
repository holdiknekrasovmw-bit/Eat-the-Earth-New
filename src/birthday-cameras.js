import {track} from './neighbor-motion.js';
import {fade,mix,V} from './lib.js';

// Ending opens with precisely the same candle centre and lens as the
// shot above the cherry. Both are relative to the base of the wax.
export const birthdayView=Object.freeze({distance:.588,eye:.097,target:.030,fov:22.2});
const {distance,eye,target,fov}=birthdayView;

// t, eye, focus, vertical lens angle and portrait angle. Keep a single
// eyeline from the near side of the table, even through the two cuts.
export function shot(frames){
  const tracks=frames[0].slice(1).map((_,j)=>track(frames.map(p=>[p[0],p[j+1]])));
  return (t,pose)=>{for(let i=0;i<tracks.length;i++)pose[i]=tracks[i](t)};
}
const arrive=shot([
  [.92,-.00254,.2301,-.1553, -.00254,.2224,-.18329,15,19],
  [1.07,-.001,.241,-.128, -.003,.2225,-.184,29,36],
  [1.34,.007,.288,-.043, -.015,.216,-.204,37,53],
  [1.86,.026,.374,.144, -.046,.181,-.271,42,66],
  [2.26,.043,.400,.257, -.015,.183,-.268,43,66],
  [2.5,.049,.406,.264, -.003,.183,-.261,43,66]
]);
// An insert of the actual little tent card next to the cake.
const insert=shot([
  [2.46,.132,.221,-.031, .209,.071,-.343,31.4,61],
  [3.61,.139,.213,-.053, .209,.071,-.343,30.9,62],
  [4.21,.14,.212,-.055, .209,.071,-.343,30.8,62]
]);
const wish=shot([
  [4.14,-.026,.378,.21, -.058,.242,-.278,34,49],
  [5.74,-.008,.339,.121, -.052,.246,-.283,31,47],
  [6.29,-.008,.348,.135, -.052,.244,-.283,31.2,47],
  [6.65,-.011,.327,.104, -.053,.245,-.286,31,47],
  [7.06,-.009,.333,.113, -.052,.252,-.28,31,47],
  [7.32,-.004,.342,.144, -.048,.238,-.237,33,52],
  [7.65,.018,.376,.29, -.012,.111,-.018,42.3,65],
  [8.02,.026,.387,.344, .022,.052,.055,46,68],
  [8.51,.021,.375,.333, .028,.051,.057,45.5,68],
  [8.93,.021,.373,.329, .029,.051,.057,45.5,68],
  [9.23,.022,.382,.342, .032,.065,.059,45.8,68],
  [9.94,.028,.416,.367, .036,.106,.073,43,68],
  [10.69,.021,.411,.364, .038,.099,.071,42,68],
  [11.52,.018,.409,.361, .035,.098,.071,42,68],
  [11.99,.022,.414,.366, .036,.101,.071,45,68]
]);
const beyond=V(2.293,-.043,-4.436);
const rise=shot([
  [11.91,.021,.414,.365,0,0,0,45,68],
  [12.54,.095,.535,.332,0,0,0,45,68],
  [13.18,.187,.691,.286,0,0,0,35.3,63],
  [13.93,.216,.722,.271,0,0,0,34.2,63]
]);
const home=shot([
  [.244,-.052,.20+eye,-.286+distance,-.052,.20+target,-.286,fov,fov],
  [.56,-.022,.354,.331,-.052,.217,-.303,38,59],
  [.91,.007,.43,.435,-.045,.213,-.318,45,67],
  [1.28,.012,.443,.452,-.043,.211,-.32,45,68],
  [1.64,.017,.412,.389,-.017,.131,-.122,46,68],
  [2.06,.025,.384,.341,.019,.057,.054,46,68],
  [2.43,.021,.374,.332,.029,.052,.056,45,68],
  [2.682,.021,.371,.329,.034,.05,.059,44,66],
  [3.09,.018,.37,.329,.035,.05,.061,44,66],
  [3.69,.015,.383,.342,.026,.069,.05,45,68],
  [4.62,.009,.401,.366,.009,.076,.026,45,68],
  [5.22,.006,.416,.397,-.004,.084,-.056,46,69],
  [5.99,.003,.452,.463,-.029,.133,-.211,45,69],
  [6.69,.002,.455,.474,-.031,.134,-.227,45,69]
]);
const frame=[],gaze=V();
export function frameBirthday(camera,t,w,h,ending){
  const compose=ending?home:t<2.46?arrive:t<4.18?insert:t<11.91?wish:rise;
  compose(t,frame);
  camera.position.fromArray(frame);
  const aspect=w/h;
  camera.aspect=aspect;
  const crop=fade(1.21,.455,aspect);
  camera.fov=mix(frame[6],frame[7],crop);
  if(!ending&&t<1.22)camera.fov=Math.min(camera.fov,mix(24/Math.max(1,aspect),52,fade(.94,1.22,t)));
  if(compose===insert){
    // Keep both edges of the printed clue inside a narrow phone frame.
    const distance=camera.position.distanceTo(gaze.set(frame[3],frame[4],frame[5]));
    const fit=360/Math.PI*Math.atan(.105/(distance*aspect));
    camera.fov=Math.max(camera.fov,fit);
  }
  if(compose===rise){
    const turn=fade(11.91,13.118,t);
    // A narrow screen still needs to see both ends of the car. Rise
    // slightly off the bench so the present stays in the foreground.
    const wide=Math.min(85,360/Math.PI*Math.atan(.42/aspect));
    camera.fov=mix(camera.fov,Math.max(camera.fov,wide),turn);
    camera.position.y+=.115*crop*turn;
    camera.position.z-=.127*crop*turn;
    gaze.set(.036,.101,.071).sub(camera.position).normalize();
    gaze.lerp(beyond.clone().sub(camera.position).normalize(),turn);
    gaze.add(camera.position);
    camera.lookAt(gaze);
  }else camera.lookAt(frame[3],frame[4],frame[5]);
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
}

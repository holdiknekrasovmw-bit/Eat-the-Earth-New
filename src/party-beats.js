import {carGlance} from './film-timing.js';
import {clamp,fade} from './scalar.js';
import {track} from './neighbor-motion.js';
import {neighborFor} from './neighbors.js';

// Seats remain planted through the beam. When we land the friends have
// stepped out of the path between the picnic bench and the red car.
export function blocking(i,t){
  // The right guest stays in the group for the landing. Clear the
  // aisle while the shot is tight on the host, before the turn to the car.
  const free=i===2?fade(36.55,38.92,t):fade(29+i*.2,33.8,t);
  return {
    x:[-.715,.009,.713][i]+[-.15,-.119,1.062][i]*free,
    z:(i===1?-1.127:-1.251)+[0,-.197,.771][i]*free,
    yaw:[.312,.006,-.335][i]+[.25,.32,-.758][i]*free
  };
}

// Each pair gives the instant the eyes move, before the head follows.
const marks=[
  [[0,'cake'],[.526,'you'],[1.84,2],[2.64,'you'],[3.69,'cake'],[4.173,'you'],
   [5.18,'you'],[6.19,2],[7.28,'cake'],[8.67,'sprinkles'],[9.34,'you'],
   [10.39,'sky'],[11.49,'you'],[11.84,'sky'],[13.04,'you'],[14.22,'sky'],
   [33.91,'you'],[35.27,1],[35.93,'you'],[carGlance,'car'],[carGlance+1.13,'you']],
  [[0,0],[.37,'you'],[1.89,2],[2.76,'cake'],[3.59,2],[4.38,'you'],
   [6.16,'wick'],[7.36,'you'],[7.93,'wick'],[8.58,'sprinkles'],[9.61,0],
   [10.24,'sky'],[12.97,'you'],[14.18,'sky'],[33.77,0],[34.24,'you'],[36.31,0],[37.32,'you'],[carGlance+.46,'car']],
  [[0,'wick'],[.408,'you'],[1.97,1],[2.44,'you'],[3.51,'wick'],[4.15,'you'],
   [6.26,'wick'],[7.25,1],[8.12,'wick'],[8.91,'sprinkles'],[9.72,0],
   [10.65,'sky'],[12.89,'you'],[14.5,'sky'],[33.63,0],[34.29,'you'],[36.29,0],[37.17,'you'],[carGlance+.61,'car']]
];
const points={
  you:[-.037,.57,.328],cake:[-.052,.201,-.286],wick:[-.052,.304,-.286],
  sprinkles:[.068,.51,-.184],sky:[-.03,5.1,.27],car:[2.29,.16,-4.436]
};
const natural={hal:.128,nia:.218,mack:-.147,dot:-.122};
const correction={hal:.031,nia:.049,mack:-.009,dot:.068};
export function eyeLine(id,i,t,ids){
  const mine=blocking(i,t),y=neighborFor(id).eye*.001-.735;
  function aim(target){
    let x,h,z;
    if(typeof target==='number'){
      const other=blocking(target,t);
      x=other.x;z=other.z+.151;h=neighborFor(ids[target]).eye*.001-.735;
    }else [x,h,z]=points[target];
    const azimuth=Math.atan2(x-mine.x,z-mine.z)-mine.yaw;
    const yaw=Math.atan2(Math.sin(azimuth),Math.cos(azimuth));
    const downward=Math.atan2(y-h,Math.hypot(x-mine.x,z-mine.z));
    return [clamp(yaw,-1.138,1.138),clamp(downward,-.388,.784)];
  }
  const actions=marks[i];
  // Some reactions interrupt an unfinished turn. Each part of the body
  // finishes its own arc while the next turn is already starting.
  let n=0;
  while(n+1<actions.length&&actions[n+1][0]<=t-.7)n++;
  let [h0,v0]=aim(actions[n][1]);
  let yaw=h0,pitch=v0,horizontal=h0,vertical=v0,ribs=h0,dip=0,tilt=0;
  for(n++;n<actions.length&&actions[n][0]<=t;n++){
    const [at,target]=actions[n],age=t-at;
    const [h,v]=aim(target),dh=h-h0,dv=v-v0;
    const scale=Math.hypot(dh,dv);
    const speed=clamp(.234+.19*scale,.256,.487);
    const head=fade(.057,speed+.04,age),eye=fade(0,.073+scale*.028,age);
    const follow=fade(.16,speed+.18,age);
    const impulse=Math.sin(Math.PI*head);
    horizontal+=dh*eye;vertical+=dv*eye;
    yaw+=dh*head;pitch+=dv*head;
    ribs+=dh*follow;dip+=.048*impulse;tilt-=dh*impulse*.052;
    h0=h;v0=v;
  }
  const glance=clamp((horizontal-.82*yaw)*1.93,-1.41,1.41);
  const up=clamp((vertical-.76*pitch)*1.89,-.89,1.23);
  return {look:.831*yaw-natural[id],pitch:correction[id]+.716*pitch+dip,
    eyes:glance,down:up,twist:ribs*.326,tilt};
}

// Independent beats for each performer. A row gives the time and
// the head dip, head tilt, chest pitch, rib tilt, hip shift (mm),
// bend at the knees (mm) and height of the fork through a gesture.
function poses(keys){
  const curves=Array.from({length:7},(_,i)=>track(keys.map(row=>[row[0],row[i+1]])));
  return t=>{
    const p=curves.map((curve,i)=>curve(t-[0,.023,.057,.071,.104,.036,.119][i]));
    return {nod:p[0],tilt:p[1],lean:p[2],side:p[3],shift:p[4],dip:p[5],toast:p[6]};
  };
}
export const host=poses([
  [0,.084,.03,.139,.055,-19,44,.07],[.74,-.081,.099,.054,.024,13,6,.75],
  [1.34,.022,.04,.174,-.04,21,24,.94],[2.37,-.062,-.043,.106,.036,12,8,.31],
  [3.97,.05,.07,.084,.028,-21,32,.051],
  [4.476,-.042,.071,.154,.061,-9,14,.42],[4.913,.019,.134,.246,.023,18,17,.63],
  [5.32,-.069,.045,.195,.028,23,3,.48],[5.78,.016,.011,.167,.035,9,11,.163],[6.71,-.018,-.086,.184,-.04,-9,13,.085],
  [8.24,.083,.04,.24,.01,21,24,.013],[8.87,-.11,.07,-.045,-.013,-33,27,.32],
  [9.49,.048,.106,.181,.034,-18,6,.42],[9.92,-.065,.035,.245,.092,19,2,.35],
  [10.65,.051,.024,.292,.024,45,15,.22],[11.23,-.024,-.133,.137,-.079,23,19,.055],
  [11.96,-.093,.042,-.043,-.074,-28,41,.06],[14.29,-.117,-.075,-.09,.064,20,29,.11],
  [33.65,.055,.07,.111,-.093,-21,34,.124],[34.25,-.105,-.091,-.01,.07,-28,9,.07],
  [34.547,.013,.04,.174,.067,15,21,.32],[34.9,-.06,.04,.186,.011,39,21,.126],
  [35.41,.102,.121,.226,.02,32,38,.03],[35.94,-.078,.082,.16,-.088,23,15,.03],
  [36.67,.033,.047,.186,-.033,5,15,.025],[37.046,-.013,.121,.209,-.04,8,12,.068],
  [37.63,.012,.104,.215,-.046,6,18,.046],[38.11,-.027,.082,.197,-.04,4,12,.041],
  [carGlance-.085,.005,.137,.211,-.041,8,12,.068],[carGlance+.44,.015,-.041,.138,.037,-12,22,.024],
  [carGlance+1.18,-.026,.021,.124,.009,-22,18,.08]
]);
export const blower=poses([
  [0,.15,.053,.111,.04,23,46,.114],[.857,-.055,.123,.032,-.063,-21,1,.46],
  [1.656,.079,.027,.147,.041,-3,28,.77],[2.196,-.094,-.069,.03,-.054,21,6,.32],
  [2.648,.08,-.073,.167,.096,17,11,.093],[4.216,.03,.06,.112,.087,-33,5,.08],
  [6.663,.027,.09,.181,-.023,-8,8,.017],[8.421,.113,.05,.224,.02,0,5,.014],
  [9.12,-.081,-.042,-.048,.056,37,28,.21],[9.817,.037,.062,.178,-.09,-13,11,.16],
  [10.66,-.09,.137,-.03,.078,23,32,.02],[11.49,-.18,.061,-.09,-.01,35,44,.21],
  [13.264,.049,-.072,.081,-.073,-4,24,.04],[14.68,-.13,-.14,-.101,-.103,-34,69,.13],
  [33.7,.031,.01,.084,.071,-7,34,.116],[34.54,-.124,-.072,-.04,.078,29,6,.11],
  [35.42,.093,.081,.129,-.035,-18,14,.08]
]);
export const friend=poses([
  [0,.026,.04,.138,-.02,12,33,.024],[.876,-.138,-.16,-.054,-.083,48,4,.847],
  [1.322,.081,-.129,.18,-.04,26,18,.703],[1.884,-.119,.051,.073,.023,12,3,.93],
  [2.38,.004,.063,.052,.071,-17,13,.23],[2.811,-.114,-.064,.146,.027,-31,11,.36],
  [3.04,.073,-.085,.224,.051,-11,21,.445],[3.41,-.056,.022,.176,-.084,-17,16,.128],
  [3.978,.079,.129,.266,-.063,13,26,.29],[4.38,.013,.101,.13,.033,0,9,.12],
  [6.667,.016,.07,.189,.044,17,17,.033],[8.16,.048,.013,.224,-.036,-18,12,.026],
  [8.872,-.112,-.097,-.061,.03,31,48,.37],[9.712,.03,.04,.097,.072,8,29,.23],
  [10.43,.011,.126,.192,.033,-21,26,.08],[11.34,-.122,.01,-.086,-.014,3,17,.14],
  [13.14,.01,.107,.122,.053,-17,23,.06],[14.81,-.144,-.131,-.04,.021,12,13,.31],
  [33.88,.02,.07,.148,.046,14,12,.04],[34.7,-.07,-.07,.051,-.069,-23,23,.19],
  [35.62,.068,-.052,.247,-.074,18,24,.02]
]);

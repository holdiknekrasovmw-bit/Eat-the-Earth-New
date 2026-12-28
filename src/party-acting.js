import {fade,mix} from './scalar.js';
import {carGlance} from './film-timing.js';
import {voiceAt} from './party-lines.js';
import {host,blower,friend,eyeLine} from './party-beats.js';
import {speech} from './party-speech.js';

// The speaking parts stay on their respective sides of the table.
// At a solo birthday the player's own model never appears in the crowd.
export function seats(player='hal'){
  const host=player==='hal'?'mack':'hal';
  const friend=player==='nia'?'dot':'nia';
  const middle=['mack','dot','nia','hal'].find(id=>id!==player&&id!==host&&id!==friend);
  return [host,middle,friend];
}
const voices=[['cheer','dig'],[],['hello','laugh']];
function sample(track,f,j){
  const k=Math.floor(f),i=k*3+j;
  return mix(track[i]||0,track[i+3]||0,f-k)*.01;
}
const energy={cheer:.892,hello:.91,dig:.931,laugh:.728};
export function delivery(index,t){
  for(const name of voices[index]){
    const a=speech[name],f=(t-voiceAt[name])*60;
    if(f< -3||f>a.length/3+.7)continue;
    const jaw=.17*sample(a,f-1.35,0)+.58*sample(a,f,0)+.25*sample(a,f+1.25,0);
    return {open:jaw*energy[name],round:sample(a,f,1),wide:sample(a,f,2),voice:name};
  }
  return {open:0,round:0,wide:0};
}
export const beat=(t,a,b,c,d)=>fade(a,b,t)*fade(d,c,t);
const blinks=[
  [.871,2.014,4.31,6.675,8.487,10.774,12.09,14.18,34.162,35.32,36.73,38.18,39.84],
  [.637,2.313,3.92,7.134,8.49,9.86,11.326,13.19,34.47,36.66,37.84],
  [1.904,2.563,3.487,5.633,8.426,10.583,12.65,14.818,34.105,35.67,36.94]
];
function blinkAt(t,i){
  let value=0;
  for(const b of blinks[i])if(t>b-.076&&t<b+.164)
    value=Math.max(value,beat(t,b-.076,b-.01,b+.018,b+.164));
  return value;
}
// A gesture drives the same two physical bones throughout. Start and
// finish on the normal resting swing. The wrist is a little late on
// the way up and catches up to the fingers on the way down.
function hands(i,t){
  const a={sign:0,shoulder:0,fingers:.146,raise:0,fold:0,reach:0,inward:0,wrist:0,roll:0,wiggle:0,
    forkX:0,forkY:0,forkZ:0,forkSide:0,forkTip:0,forkRoll:0};
  function sign(v,raise,fold,reach,inward,wrist,roll,wiggle=0){
    if(v<=0)return;
    // Let the startled gesture turn into shielding the eyes without a
    // one-frame wrist flip when the second gesture becomes stronger.
    const weight=v/(a.sign+v);
    for(const [key,value] of Object.entries({raise,fold,reach,inward,wrist,roll,wiggle})){
      a[key]=mix(a[key],value,weight);
    }
    a.sign=Math.max(v,a.sign);
  }
  function gesture(v,x,y,z,side,tip,roll){
    a.forkX+=v*x;a.forkY+=v*y;a.forkZ+=v*z;
    a.forkSide+=v*side;a.forkTip+=v*tip;a.forkRoll+=v*roll;
  }
  const f=(s,u,v,w)=>beat(t,s,u,v,w);
  const greet=f(.42,.897,1.837,2.61);
  const shield=f(10.46+.34*i,11.65+.24*i,12.52,13.44);
  if(i===0){
    sign(f(4.23,4.74,5.342,6.25),.573,1.62,.41,-.208,-.14,-1.113);
    gesture(f(4.147,4.67,5.354,6.14),-68,72,57,-.317,-.236,.333);
    sign(greet,.26,2.414,.71,-.14,.231,1.304);
    sign(f(9.32,9.94,10.73,11.57),.39,1.84,.555,-.23,-.12,-1.22);
    // Chase the hat. Reach for the player just as the beam wins.
    sign(f(10.56,11.42,11.85,12.69),1.89,2.56,.28,-.42,.25,1.13);
    const catchYou=f(12.46,13.62,15.18,16.19),stretch=f(13.72,14.39,14.67,15.43);
    sign(catchYou,1.62+.56*stretch,2.1+.43*stretch,.22,-.08,.18,1.17);
    gesture(catchYou,-164,-67,112,-.68,-.37,.41);
    // Brace, then lean across the table, palm up in disbelief.
    const brace=f(34.04,34.87,35.3,36.12),ask=f(35.47,36.52,37.82,38.75);
    sign(brace,1.06,2.57,.67,-.29,.29,.96);
    sign(ask,1.24,2.58,.25,-.05,-.39,-1.21);
    a.shoulder=41*catchYou+23*stretch+37*brace+33*ask;
    gesture(ask,-81,-39,39,-.26,.16,-.21);
    gesture(f(9.17,9.89,10.51,11.63),-74,11,55,-.22,-.177,.391);
    gesture(f(34.11,34.61,35.95,36.774),-126,-113,-72,-.413,-.32,.377);
  }else if(i===1){
    // The middle guest ducks behind a forearm, then peeks out.
    const cover=f(12.49,13.49,13.86,14.84);
    sign(cover,1.73,2.66,.07,-.72,.17,1.47);
    sign(f(13.91,14.79,15.49,16.46),.79,2.89,.23,-.64,-.11,.75);
    gesture(f(12.71,13.58,14.08,15.17),-112,91,73,-.49,.26,.24);
    const duck=f(34.01,34.82,35.28,36.14);
    sign(duck,1.71,2.52,.1,-.74,.09,1.25);
    sign(f(35.14,36.08,36.8,37.75),1.22,1.77,.37,-.28,-.32,.78);
    gesture(duck,-95,81,121,-.71,.39,-.32);
    a.shoulder=34*cover+41*duck;
    sign(greet,.328,2.243,.576,-.15,.411,.92);
    sign(f(8.397,9.21,10.04,10.72),.438,1.814,.663,-.102,-.209,-1.236);
    gesture(f(8.382,8.927,9.806,10.72),-75,33,74,-.53,-.193,.174);
  }else{
    // Frantic overhead signal. The elbow and wrist reverse at different times.
    const wave=f(12.11,13.46,15.56,16.64),phase=(t-13.52)*8.41;
    sign(wave,2.01+.17*Math.cos(phase),2.81,.56+.15*Math.sin(phase),-.12,
      .19,1.48,.41*Math.sin(phase-.62));
    gesture(wave,-153,78,55,-.54,.37,.31);
    const start=f(34.17,34.99,35.51,36.86);
    // Pull the hand in to the cheek after recoiling.
    const worry=f(35.32,35.97,36.49,37.41);
    sign(start,1.43-.61*worry,2.77+.13*worry,.83-.57*worry,.02-.69*worry,.157,.97);
    sign(worry,.82,2.9,.26,-.67,.157,.97);
    gesture(start,-131,108,79,-.71,.36,-.54);
    sign(greet,.344,2.645,.635,-.312,.157,1.271,.367*Math.sin(12.34*(t-.892)));
    sign(f(2.634,3.05,3.65,4.46),.538,1.79,.72,-.109,-.202,-1.17);
    a.shoulder=36*wave+50*start+27*f(2.441,2.956,3.241,3.971);
    gesture(f(3.03,3.696,4.137,4.83),59,-89,144,-.316,-.537,.062);
    sign(f(8.492,8.942,9.97,10.81),.433,2.401,.423,-.535,.112,-.67);
  }
  sign(shield,.634,2.27,.52,-.23,.433,1.36);
  gesture(greet,-29,36,19,-.24,.12,.275);
  gesture(shield,-56,-35,68,-.39,-.188,-.227);
  a.fingers=.052+.234*a.sign-.038*Math.sin(9.43*t+.41*i);
  return a;
}

const performances=[host,blower,friend];
export function partyPose(id,i,t,ids=['hal','mack','nia']){
  const p=performances[i](t),focus=eyeLine(id,i,t,ids);
  const words=delivery(i,t);
  const f=(a,b,c,d)=>beat(t,a,b,c,d);
  const greet=f(.406,.87+.04*i,1.987,2.644);
  const ask=i===0?f(4.18,4.68,5.42,6.16):f(2.414,2.826,4.142,4.734);
  const waiting=f(4.29,5.01,7.82,8.644);
  const flinch=f(8.022,8.19,8.295,8.57);
  const start=f(8.38+i*.062,8.774+i*.08,9.063+i*.12,9.83);
  const amazed=f(8.728+i*.11,9.43+i*.08,15.37,15.774);
  const startled=i===0?f(9.34,9.83,11.18,11.86):0;
  const stunned=f(33.8,34.451,carGlance,carGlance+1.56);
  const high=fade(11.57+i*.133,13.5,t)*fade(16,15.5,t);
  const smile=1.72*greet+1.12*ask+.6*waiting-2.9*start-1.82*amazed-2.7*stunned;
  const speechOpen=words.open||0;
  // Body weight follows the hands. The beam pulls left to right across
  // the table. On return the shock travels out from the place setting.
  const suck=f(10.19,10.72,11.06,11.74);
  const surge=f(12.77+i*.09,13.57+i*.08,13.85+i*.09,14.68+i*.06);
  const reach=f(13.87+i*.09,14.56+i*.09,15.16,15.86);
  const jump=f(34.23,34.84+i*.06,35.16+i*.07,35.98+i*.13);
  const check=f(35.1+i*.08,35.85+i*.09,36.37,37.23);
  const shrug=i===0?f(36.64,37.24,37.62,38.48):0;
  if(i===0){
    p.lean+=.19*surge+.411*reach-.29*jump+.12*check-.115*shrug;
    p.shift+=61*surge+102*reach-112*jump+68*check;
    p.side+=.15*jump-.163*reach;
    p.tilt-=.11*suck+.115*check-.133*shrug;
    p.nod-=.086*surge+.18*reach-.09*jump+.067*shrug;
  }else if(i===1){
    p.dip+=196*surge+201*jump;
    p.lean+=.25*surge+.26*jump+.13*check;
    p.shift-=88*surge+72*jump;
    p.side+=.163*surge+.206*jump-.095*check;
    p.nod+=.21*surge+.08*jump-.149*check;
  }else{
    p.shift+=126*surge+141*jump-85*check;
    p.side-=.203*surge+.18*jump-.118*reach;
    p.lean-=.253*surge+.22*jump;
    p.nod+=.131*surge+.174*jump-.077*check;
  }
  const alarm=.39*start+.34*suck+.5*surge+.41*reach+.56*jump+.24*check;
  const gasp=.169*amazed+.12*stunned+alarm+.147*shrug;
  const frightened=alarm*(i===2?1.41:1.08);
  return {t:t+.287*i,look:focus.look*(1-high),
    pitch:focus.pitch+p.nod+.044*speechOpen-high*(.33+.38*fade(13.76,15.31,t)),
    blink:Math.max(blinkAt(t,i),.57*flinch,i===1?.96*Math.max(surge,jump):0),
    toast:p.toast,blow:0,chew:0,acting:{
      ...hands(i,t),open:speechOpen+(1-speechOpen)*gasp,round:words.round+.392*start+frightened,wide:words.wide,
      alert:alarm+.61*amazed+.27*startled+.62*stunned,lean:p.lean,side:p.side,turn:focus.twist,
      shift:p.shift,dip:p.dip,full:0,eyes:focus.eyes,down:focus.down-.382*high,tilt:p.tilt+focus.tilt,
      alarm:.69*amazed+.73*startled+stunned+alarm,smile:smile-2.9*frightened,
      brow:.71*greet+.49*ask+.34*waiting+1.13*start+.73*amazed+.32*startled+1.1*stunned+.92*alarm+.84*shrug,
      accent:(i===0?-1:1)*(.39*ask-.27*waiting+.691*amazed+.34*stunned),
      startle:start+.222*flinch
    }};
}

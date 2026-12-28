import {track,gesture} from './neighbor-motion.js';

// Time the thought before the bite and the reaction after it separately.
// The four scores meet on the same few frames around lip contact. A
// utensil can change length without changing any of these acting choices.
const keys={
  hal:track([[0,0],[.207,.192],[.34,.346],[.47,.47],[.59,.59],[.741,.758],[.9,.903],[1,1]]),
  nia:track([[0,0],[.182,.191],[.296,.282],[.432,.432],[.594,.594],[.772,.797],[.899,.891],[1,1]]),
  mack:track([[0,0],[.189,.209],[.304,.303],[.459,.459],[.58,.58],[.751,.732],[.899,.89],[1,1]]),
  dot:track([[0,0],[.183,.206],[.352,.344],[.462,.462],[.586,.586],[.759,.773],[.899,.896],[1,1]])
};
const pat=gesture([[.306,0],[.436,.194],[.546,.626],[.645,1],[.739,1],[.864,.512],[.964,.047],[1,0]]);
const tap=gesture([[.625,0],[.683,1],[.75,0]],.009);
const weigh=gesture([[.038,0],[.182,.796],[.238,1],[.397,0]]);
const judge=gesture([[.565,0],[.682,.317],[.787,1],[.883,.737],[1,0]]);
const approve=gesture([[.73,0],[.791,-.18],[.878,1],[1,0]]);
const sniff=gesture([[.129,0],[.245,.866],[.268,1],[.31,.64],[.331,.724],[.417,0]],.011);
const wince=gesture([[.563,0],[.712,1],[.81,.88],[.916,.424],[1,0]]);
const gulp=gesture([[.744,0],[.795,-.12],[.902,1],[1,0]]);
const adjust=gesture([[.162,0],[.306,.122],[.462,.502],[.572,.841],[.641,1],[.686,1],
  [.769,.768],[.858,.375],[.939,.088],[1,0]],.019);
const slide=gesture([[.51,0],[.624,-2.9],[.646,-2.3],[.692,7.7],[.711,7.4],[.821,0],[.895,.61],[1,0]],.009);
const inspect=gesture([[0,0],[.09,.4],[.194,1],[.291,.824],[.436,0]]);
export function performanceAt(id,t){
  const k=keys[id](t);
  switch(id){
    case 'hal':
      return {k,reach:pat(t),tap:tap(t),tilt:0,yaw:0,pitch:-.018*pat(t),brow:0,glance:0};
    case 'nia':{
      // An inspection at arm's length, a side-eye, a tiny decision.
      const check=weigh(t),look=judge(t),yes=approve(t);
      return {k,reach:0,check,tilt:-.058*check+.044*look,yaw:.111*look,
        pitch:-.049*check-.04*look+.072*yes,brow:check*.68+look,glance:judge(t+.042)*1.21};
    }
    case 'mack':{
      // A double sniff before committing, followed by a crooked chew.
      const smell=sniff(t),chew=wince(t),swallow=gulp(t);
      return {k,reach:0,smell,tilt:.04*smell-.088*chew,yaw:-.04*smell+.119*chew,
        pitch:.009*smell-.053*chew+.05*swallow,brow:-.53*smell-.63*chew,glance:-.72*chew};
    }
    case 'dot':{
      const reach=adjust(t),peek=inspect(t);
      return {k,reach,slide:slide(t),tilt:-.037*reach-.081*peek,yaw:.126*reach,
        pitch:.067*peek+.056*reach,brow:-.66*peek+.27*reach,glance:-.411*peek};
    }
  }
}

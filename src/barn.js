import {TAU,tint} from './lib.js';
import {gable,sash} from './farmhouse.js';

const {PI,sin,cos}=Math;
const red=0xce3824,navy=0x23374b,cream=0xffefd0,white=0xfff8e4,iron=0x414a54;

function slidingDoors(p,paint){
  const {box,beam}=p;
  box(0,.327,.018,.821,.637,.041,cream);
  box(0,.31,.036,.74,.571,.024,0x4e211f);
  box(0,.032,.052,.799,.045,.111,0xab8568);
  box(0,.599,.051,1.047,.025,.032,navy);
  box(0,.638,.033,1.083,.031,.102,white);
  for(const side of [-1,1]){
    const x=.18*side;
    // Slats fit behind the rails. Both leaves hang from a single track.
    box(x,.305,.055,.348,.526,.033,tint(paint,.46));
    for(let i=0;i<6;i++){
      const a=x+(i-3)*.057,b=a+.057,v=(i+3)/12,t=v+1/12;
      p.panel('wood',paint,[[a,.048,.073,0,v,.68],[b,.048,.073,0,t,.68],
        [b,.562,.073,1,t,.96],[a,.562,.073,1,v,.96]]);
    }
    for(const sign of [-1,1]){
      box(x+.159*sign,.307,.078,.027,.518,.026,white);
      beam([x+.151*sign,.067,.079],[x-.151*sign,.544,.079],.018,.024,cream);
      const hook=x+.121*sign;
      box(hook,.568,.091,.026,.087,.014,iron);
      box(hook,.599,.084,.039,.03,.031,navy);
      box(hook,.597,.101,.013,.012,.011,0x99adb9);
    }
    for(const y of [.059,.551])box(x,y,.083,.342,.027,.028,white);
    const grip=side*.044;
    for(const y of [.269,.352])box(grip,y,.09,.022,.02,.039,navy);
    box(grip,.311,.109,.014,.088,.015,iron);
  }
  sash(p,0,.91,.003,.209,.161);
  for(const side of [-1,1]){
    beam([side*.476,.712,.024],[side*.134,.962,.024],.022,.024,cream);
    box(side*.133,.86,.021,.031,.324,.025,cream);
    beam([0,1.109,.021],[side*.145,1.024,.021],.025,.028,white);
  }
  box(0,.766,.044,.354,.035,.097,cream);
  box(0,1.027,.026,.308,.026,.051,cream);
}

function cupola(p){
  const {box,lathe,beam,polygon}=p;
  box(0,1.225,0,.312,.179,.312,navy);
  box(0,1.307,0,.336,.026,.336,cream);
  box(0,1.393,0,.259,.174,.259,navy);
  for(let j=0;j<4;j++){
    const f=p.child(0,0,j*PI/2);
    f.box(.121,1.395,.121,.039,.174,.039,cream);
    for(let k=0;k<4;k++){
      const y=1.327+k*.034;
      f.box(0,y,.133,.218,.014,.029,0xb2c1c8);
      f.box(0,y+.005,.147,.213,.007,.011,white);
    }
    f.beam([.187,1.492,.187],[.026,1.638,.026],.017,.018,0xff7548);
  }
  box(0,1.463,0,.326,.032,.326,cream);
  box(0,1.483,0,.39,.021,.39,navy);
  lathe(0,0,[[1.49,.274],[1.631,.043]],red,4,PI/4);
  const brass=0xffb039;
  lathe(0,0,[[1.62,.019],[1.672,.012],[1.822,.008]],navy,8);
  lathe(0,0,[[1.634,.014],[1.649,.031],[1.672,.029],[1.687,.014]],brass,8);
  beam([-.133,1.728,0],[.134,1.728,0],.014,.014,navy);
  polygon([[.165,1.728,0],[.105,1.759,0],[.105,1.697,0]],brass);
  // Fletching and a cockerel silhouette on the rotating spindle.
  for(const side of [-1,1])polygon([[-.073,1.728,0],[-.101,1.728,0],
    [-.147,1.728+side*.037,0],[-.106,1.728+side*.037,0]],brass);
  polygon([[-.067,1.795,0],[-.018,1.753,0],[.021,1.758,0],[.054,1.817,0],[.001,1.788,0]],navy);
  polygon([[.018,1.79,0],[.071,1.818,0],[.044,1.837,0],[.026,1.829,0]],navy);
  polygon([[-.019,1.777,0],[-.04,1.816,0],[-.082,1.82,0],[-.09,1.786,0],[-.058,1.8,0]],navy);
}

export function barn(p,paint=red){
  const done=p.structure('Barn','velvet',.55,1.19,true);
  gable(p,1.16,1.58,.69,1.23,paint,navy,'barn');
  p.box(0,-.086,0,1.23,.248,1.65,0x978578,false);
  for(const side of [-1,1]){
    const wall=p.child(side*.59,0,-side*PI/2);
    for(let j=-1;j<=1;j++)sash(wall,j*.465,.428,.004,.191,.147);
    slidingDoors(p.child(0,.79*side,side<0?PI:0),paint);
  }
  cupola(p.child(0,-.16));
  done();
}

export function silo(p,h,w,paint=0xe8d9b8){
  const done=p.structure('Silo','vanilla',w,h,true);
  const {lathe,box,beam}=p;
  lathe(0,0,[[-.32,w,.56],[.041,w+.019],[.073,w+.019]],0x92857a,24);
  const cap=[[h-.04,w*1.117],[h,w*1.147],[h+.34*w,w*.963],
             [h+.689*w,w*.623],[h+.78*w,w*.17]];
  // A rolled seam in the steel lines up with every roof gore.
  for(let i=0;i<32;i++){
    const a=i*TAU/32,b=(i+1)*TAU/32;
    const u=(i%16)/16,v=u+1/16;
    const start=[w*sin(a),w*cos(a)],end=[w*sin(b),w*cos(b)];
    p.panel('zinc',paint,[
      [start[0],.056,start[1],u,0,.78],[end[0],.056,end[1],v,0,.78],
      [end[0],h-.012,end[1],v,1,1.19],[start[0],h-.012,start[1],u,1,1.19]
    ]);
    if(i%2===0){
      for(let k=2;k<cap.length;k++){
        const link=([y,r])=>[r*sin(a),y+.002,r*cos(a)];
        beam(link(cap[k-1]),link(cap[k]),.012,.012,0x7c98b0,false);
      }
    }
  }
  for(let i=1;i<8;i++){
    const y=.046+i*(h-.095)/8;
    lathe(0,0,[[y,w+.009,.69],[y+.013,w+.009,1.2],[y+.018,w+.005,1.37]],0x737575,24);
    box(-.074,y+.008,w+.001,.028,.039,.035,iron);
  }
  lathe(0,0,cap,0x45607b,32);
  lathe(0,0,[[h-.056,w*1.114],[h-.036,w*1.114]],navy,32);
  const v=h+.78*w;
  lathe(0,0,[[v-.024,.065],[v+.069,.065]],navy,12);
  for(let i=0;i<3;i++)lathe(0,0,[[v+.02*i,.073],[v+.02*i+.009,.069]],0x94a9ac,12);
  lathe(0,0,[[v+.059,.09],[v+.075,.093],[v+.122,.023]],0x394d62,12);
  // The stiles lean out around the eave. Brackets cross the gap
  // between the rungs and the tank, even on its narrower side.
  for(const s of [-1,1]){
    const x=.059*s;
    box(x,h*.5,w+.031,.013,h-.081,.018,iron);
    for(let k=0;k<4;k++)box(x,.171+k*h*.235,w+.011,.015,.016,.058,iron);
    const rail=[[h-.055,w+.031],[h+.002,w*1.191],[h+.072,w*1.191],[h+.12,w*.931]];
    for(let i=1;i<rail.length;i++)beam([x,...rail[i-1]],[x,...rail[i]],.015,.016,navy);
  }
  for(let j=.112;j<h-.055;j+=.079)box(0,j,w+.038,.128,.013,.013,0x596375);
  done();
}

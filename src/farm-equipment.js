import {TAU,tint} from './lib.js';

const {PI,sin,cos}=Math;
const cream=0xfff0cb,navy=0x25374d,iron=0x495062,silver=0xa6b3bc;

export function beehives(kit){
  for(let i=0;i<6;i++){
    const x=-6.108+(i%2)*.554,z=-1.28+Math.floor(i/2)*.551;
    const {base,box,beam,vertex,join,cap}=kit.place(x,z,-.309);
    const paint=[0xffbd31,0x48b6a8,0xfa9762][i%3];
    // Splay the legs in both directions. The ground falls away toward
    // the path, so sink each foot into its own point on the slope.
    for(const u of [-1,1]){
      for(const v of [-1,1]){
        const a=.128*u,b=.123*v;
        beam([a,base(a,b)-.014,b],[.106*u,.143,.104*v],.035,.038,0x81512c);
      }
      box(.112*u,.119,0,.041,.041,.307,0x68412e);
    }
    box(0,.145,0,.338,.037,.319,0x865639);
    box(0,.173,0,.291,.032,.282,0x472a1e);
    box(0,.156,.18,.256,.019,.102,cream);
    box(0,.135,.221,.271,.022,.019,0xb39165);
    for(const s of [-1,1])box(.112*s,.173,.136,.071,.028,.036,cream);
    // A shadow line separates the stack of supers. Each handle has an
    // undercut and its own projecting grip on the front and back.
    for(let j=0;j<3;j++){
      const y=.228+j*.082,c=j===2?cream:paint;
      box(0,y,0,.294,.08,.287,c);
      box(0,y+.039,0,.285,.012,.28,tint(c,.44));
      for(const s of [-1,1]){
        box(0,y,.145*s,.096,.022,.008,0x6f452b);
        box(0,y+.011,.151*s,.112,.012,.02,tint(c,1.25));
      }
    }
    box(0,.439,0,.323,.029,.318,0x654e3e);
    box(0,.457,0,.34,.032,.341,cream);
    // Close both gables with one triangular prism. A dark hexagonal
    // ventilation hole sits in a brass escutcheon below the roof.
    let start;
    for(const z of [-.168,.168]){
      vertex(-.165,.472,z,cream);vertex(.165,.472,z,cream);start=vertex(0,.535,z,cream);
    }
    cap(start-5,3);join(start-5,3);
    for(const [z,r,c] of [[.167,.021,0xb56b20],[.171,.015,0x4e322c]]){
      for(const t of [z,z+.005])for(let k=0;k<6;k++){
        const a=k*TAU/6;
        start=vertex(r*cos(a),.497+r*sin(a),t,c);
      }
      cap(start-11,6);join(start-11,6);
    }
    for(const s of [-1,1]){
      beam([0,.536,0],[s*.187,.473,0],.378,.018,0x506e81);
      for(let k=-3;k<=3;k++){
        const v=k*.058;
        beam([0,.545,v],[s*.187,.482,v],.008,.009,0x82a1af);
      }
    }
    box(0,.544,0,.027,.019,.389,0x31465a);
  }
}

function wheel(p,side,z,paint){
  const rear=z<0,rad=rear?.131:.082,n=rear?24:20;
  const point=(x,r,a)=>[side*x,rad*(1+cos(a)*r),z+side*sin(a)*r*rad];
  // Reuse each ring between the tyre, the rolled lip and the deep hub.
  const profile=[[.082,.58,navy],[.084,.83,0x282735],[.096,.967,0x363443],
    [.162,.967,0x333543],[.177,.844,0x29283a],[.181,.599,0x20212d],
    [.177,.492,0x1a1d27],[.184,.458,cream],[.185,.389,cream],
    [.17,.324,0xb7a48d],[.17,.204,0xe9d5b6],[.185,.164,paint],[.192,.143,paint]];
  for(let j=0;j<profile.length;j++){
    const [x,r,c]=profile[j];
    let k;
    for(let i=0;i<n;i++)k=p.vertex(...point(x,r,i*TAU/n),c);
    if(j)p.join(k-2*n+1,n,j===profile.length-1);
    else p.cap(k-n+1,n);
  }
  for(let i=0;i<n;i+=2){
    const a=i*TAU/n;
    for(const s of [-1,1]){
      p.beam(point(.13,.991,a),point(.13+s*.038,.965,a+.218),rad*.128,rad*.135,0x3f4150);
    }
  }
  for(let j=0;j<6;j++)p.beam(point(.169,.257,j*TAU/6),point(.179,.257,j*TAU/6),.008,.008,iron);
}

function cab(p,paint){
  const {beam,box,lathe}=p;
  // Narrow the glass towards the roof. The four raked pillars surround
  // one reflection per face, including the windshield behind the stack.
  const corner=(i,j,top)=>top?[.104*i,.398,-.097+.093*j]:[.123*i,.253,-.095+.118*j];
  const corners=[[-1,1],[1,1],[1,-1],[-1,-1]];
  for(let i=0;i<4;i++){
    const a=corners[i],b=corners[(i+1)%4];
    const lo=corner(...a,false),hi=corner(...a,true);
    const l=corner(...b,false),h=corner(...b,true);
    p.panel('glass',0xd4edff,[[...lo,0,0],[...l,1,0],[...h,1,1],[...hi,0,1]]);
    beam(lo,hi,.017,.017,paint);
    beam(lo,l,.018,.019,navy);
  }
  p.polygon(corners.map(c=>corner(...c,true)),navy);
  p.polygon(corners.map(c=>corner(...c,false)).reverse(),navy);
  box(0,.403,-.096,.259,.021,.239,navy);
  box(0,.42,-.095,.289,.025,.261,paint);
  box(0,.434,-.095,.234,.014,.204,tint(paint,1.15));
  for(let i=-2;i<=2;i++)box(.043*i,.442,-.098,.009,.008,.173,tint(paint,1.26));
  for(const s of [-1,1]){
    // Raked door seals, a handle and a grab rail above the steps.
    beam([.123*s,.254,-.136],[.104*s,.396,-.13],.008,.009,navy);
    box(.121*s,.29,-.109,.011,.009,.04,silver);
    beam([.137*s,.158,.021],[.14*s,.292,.014],.009,.01,silver);
    beam([.14*s,.292,.014],[.114*s,.302,.009],.009,.01,silver);
    box(.106*s,.405,.032,.043,.03,.017,iron);
    box(.106*s,.406,.042,.031,.022,.011,cream);
    beam([s*.106,.377,-.003],[s*.161,.362,.019],.009,.009,navy);
    box(s*.161,.349,.019,.029,.048,.015,navy);
    box(s*.161,.35,.009,.023,.038,.007,silver);
  }
  beam([.048,.26,.027],[-.043,.347,.009],.006,.007,iron);
  beam([-.076,.318,.016],[-.01,.382,.005],.009,.009,navy);
  lathe(-.102,-.168,[[.429,.021],[.451,.021]],iron,8);
  lathe(-.102,-.168,[[.449,.018],[.477,.018,1.5],[.49,.011]],0xff9421,8);
}

export function tractor(p,paint=0xf15423){
  const {box,beam,lathe}=p;
  box(0,.124,.003,.195,.083,.455,navy);
  box(0,.207,-.104,.241,.11,.246,paint);
  // A chamfer over each side of the bonnet leads into the grille.
  for(const [z,h,w] of [[-.01,.264,.105],[.218,.253,.098],[.262,.237,.088]]){
    let k;
    for(const [x,y,shade] of [[-w,.143,.72],[w,.143,.72],[w,h-.023,1],[w-.021,h,1.17],[-w+.021,h,1.17],[-w,h-.023,1]])
      k=p.vertex(x,y,z,paint,shade);
    if(z<0)p.cap(k-5,6);else p.join(k-11,6,z>.25);
  }
  box(0,.189,.262,.166,.095,.015,navy);
  for(let i=-4;i<=4;i++)box(.016*i,.189,.273,.006,.08,.009,0x7a8890);
  box(0,.121,.254,.244,.042,.063,iron);
  box(0,.127,.286,.199,.017,.007,silver);
  box(0,.132,-.247,.092,.052,.117,navy);
  lathe(0,-.286,[[.145,.013],[.179,.014]],silver,8);
  box(0,.186,-.22,.23,.119,.031,paint);
  box(0,.181,-.237,.074,.052,.008,cream);
  // Inset reflector on the hitch and raised enamel on the grille.
  let k;
  for(const z of [-.247,-.24]){
    p.vertex(-.031,.16,z,0xcc2d1b);p.vertex(.031,.16,z,0xcc2d1b);k=p.vertex(0,.205,z,0xff9223);
  }
  p.cap(k-5,3);p.join(k-5,3);
  box(0,.205,.28,.045,.022,.009,cream);
  box(0,.205,.285,.031,.012,.004,paint);
  cab(p,paint);
  for(const side of [-1,1]){
    const x=side*.146;
    box(side*.099,.218,.127,.012,.019,.183,cream);
    for(let j=0;j<5;j++)box(side*.103,.184,.106+j*.021,.011,.036,.01,navy);
    beam([x,.238,-.266],[x,.282,-.207],.075,.015,paint);
    box(x,.282,-.148,.077,.017,.128,paint);
    beam([x,.282,-.086],[x,.219,-.035],.075,.015,paint);
    box(side*.126,.111,.038,.071,.014,.085,iron);
    for(let j=0;j<4;j++)box(side*.142,.121,.013+.016*j,.046,.007,.007,silver);
    box(side*.092,.216,.248,.044,.04,.032,iron);
    box(side*.092,.216,.267,.033,.029,.016,0xffefac);
    box(side*.092,.191,.26,.034,.01,.013,0xff9218);
    box(x,.263,-.241,.042,.023,.017,0xce3824);
    for(const z of [-.153,.157])wheel(p,side,z,paint);
  }
  lathe(.066,.14,[[.244,.019],[.265,.019],[.344,.014],[.353,.01],[.391,.011]],navy,10);
  beam([.066,.385,.14],[.066,.399,.114],.018,.018,iron);
}

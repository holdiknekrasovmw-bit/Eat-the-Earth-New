// A windmill at the bend above the western fields. The sails, gallery
// and tower form a single cuttable structure, including the open lattice.
import {TAU} from './lib.js';
import {sash} from './farmhouse.js';
const {sin,cos}=Math;
// Give the pennant and canvas panels two faces and a rolled edge.
// Points run counter-clockwise as viewed from the spindle.
function cloth(p,points,paint,depth){
  const n=points.length;
  let first;
  for(const s of [-1,1])for(const [x,y,z] of points){
    const k=p.vertex(x,y,z+s*depth,paint,s<0?.79:1);
    first??=k;
  }
  p.cap(first,n);p.join(first,n);
}
function spindle(p){
  // A tapered iron hub, brass bearing and a ring of eight bolt heads.
  const n=16,key=0xffbc55;
  let previous;
  for(const [z,r,c] of [[.803,.126,0x573123],[.931,.166,0x673d25],
    [.95,.177,0x384557],[.99,.177,0x222f43],[1.014,.159,0x4c5b6a],
    [1.016,.096,0xe6892e],[1.058,.086,key],[1.081,.051,0x9a5320]]){
    let first;
    for(let i=0;i<n;i++){
      const a=i*TAU/n;
      const k=p.vertex(r*cos(a),2.545+r*sin(a),z,c);
      first??=k;
    }
    if(previous===undefined)p.cap(first,n);else p.join(previous,n,z===1.081);
    previous=first;
  }
  for(let i=0;i<8;i++){
    const a=TAU*i/8;
    p.box(.127*cos(a),2.545+.127*sin(a),1.019,.024,.024,.021,key);
  }
}
export function windmill(p){
  const {lathe,box,beam,child}=p;
  const finish=p.structure('Orchard mill','vanilla',.443,2.494,true);
  const milk=0xffecd2,ochre=0xf7cb8e,cranberry=0xc73b26,scarlet=0xe9552a;
  const wood=0x6a3d28,navy=0x263042,slate=0x374656;
  lathe(0,0,[[-.512,.741,.61],[.07,.718],[.093,.729],[.119,.729],
    [.131,.694,.78],[.19,.653]],0x938178,18);
  // Sweep horizontal clapboards and roof slates around the tower with
  // the original taper. Both use the farm atlas already in this draw.
  function sweep(rings,tile,color){
    const point=(i,[y,r])=>[sin(i*TAU/18)*r,y,cos(i*TAU/18)*r];
    const rim=ring=>Array.from({length:18},(_,i)=>point(i,ring));
    p.polygon(rim(rings[0]).reverse(),color);
    p.polygon(rim(rings.at(-1)),color);
    for(let j=1;j<rings.length;j++)for(let i=0;i<18;i++){
      const a=rings[j-1],b=rings[j],u=(i%6)/6,v=u+1/6;
      p.panel(tile,color,[[...point(i,a),u,0,.84],[...point(i+1,a),v,0,.84],
        [...point(i+1,b),v,1,1.12],[...point(i,b),u,1,1.12]]);
    }
  }
  sweep([[.174,.639],[1.124,.559],[2.385,.438]],'wood',milk);
  lathe(0,0,[[2.32,.451],[2.388,.534],[2.462,.551]],navy,18);
  sweep([[2.454,.545],[2.732,.441],[2.914,.226],[3.021,.048]],'slate',cranberry);
  lathe(0,0,[[3.019,.053],[3.198,.016]],wood,7);
  cloth(p,[[0,3.204,0],[-.436,3.125,.012],[0,3.077,0]],scarlet,.009);
  lathe(0,0,[[3.18,.027],[3.212,.039],[3.241,.019]],ochre,8);
  lathe(0,0,[[.879,.694,.69],[.891,.779],[.922,.802],[.935,.792,.6],
    [.949,.802],[.977,.802],[.991,.794]],wood,18);
  box(0,.38,.614,.314,.463,.061,wood);
  box(0,.39,.65,.248,.427,.024,cranberry);
  p.panel('wood',scarlet,[[-.114,.183,.663,0,0],[.114,.183,.663,0,.5],
    [.114,.585,.663,1,.5],[-.114,.585,.663,1,0]]);
  box(0,.632,.65,.389,.051,.104,navy);
  box(0,.662,.652,.413,.019,.122,ochre);
  for(const s of [-1,1]){
    box(.133*s,.387,.66,.021,.436,.04,milk);
    box(0,.384+.137*s,.67,.229,.023,.021,wood);
    box(-.084,.384+.137*s,.684,.063,.017,.011,navy);
  }
  box(.085,.387,.674,.023,.069,.027,navy);
  box(.077,.399,.691,.047,.017,.021,ochre);
  box(0,.086,.731,.378,.083,.119,0xb99f82);
  box(0,.147,.693,.353,.06,.105,0xdcc397);
  for(let i=0;i<18;i++){
    const a=i*TAU/18,b=a+TAU/18,s=sin(a),c=cos(a);
    const x=.765*s,z=.765*c;
    beam([.58*s,.594,.58*c],[x,.907,z],.049,.049,wood);
    box(x,1.092,z,.034,.321,.034,wood);
    box(x,1.258,z,.051,.032,.051,cranberry);
    for(const h of [1.08,1.228])
      beam([x,h,z],[.765*sin(b),h,.765*cos(b)],.031,.038,h<1.2?ochre:milk);
    beam([x,.997,z],[.765*sin(b),1.079,.765*cos(b)],.018,.019,ochre);
    if(i%2===0){
      beam([.545*s,2.453,.545*c],[.441*s,2.732,.441*c],.018,.02,scarlet);
      beam([.441*s,2.732,.441*c],[.226*s,2.914,.226*c],.018,.02,scarlet);
    }
    if(i%3===0){
      const w=child(0,0,-a);
      for(const [y,offset] of [[1.512,.538],[2.047,.486]]){
        sash(w,0,y,offset,.15,.207,cranberry);
        for(const s of [-1,1])w.box(.126*s,y,offset,.041,.238,.026,0x41756f);
      }
    }
  }
  beam([0,2.545,.392],[0,2.545,.984],.153,.147,wood);
  for(let i=0;i<4;i++){
    const a=i*TAU/4+.655,c=cos(a),s=sin(a);
    const v=(r,w,z)=>[c*r-s*w,2.545+s*r+c*w,z];
    beam(v(.034,0,.856),v(1.941,0,.856),.068,.083,wood);
    beam(v(.53,.323,.876),v(1.921,.321,.876),.029,.029,wood);
    for(let j=0;j<=9;j++){
      const t=.539+.153*j;
      beam(v(t,-.047,.891),v(t,.358,.909),.019,.019,wood);
      if(j>0&&j!==8)cloth(p,[v(t-.149,0,.867),v(t,0,.867),
        v(t,.308,.887),v(t-.149,.308,.887)],j===9?scarlet:j%2?milk:0xffdda6,.009);
    }
    beam(v(.034,.026,.943),v(.719,.072,.905),.038,.035,scarlet);
    beam(v(.207,0,.892),v(.545,.329,.9),.023,.023,wood);
    beam(v(1.615,.317,.917),v(1.768,0,.897),.013,.018,navy);
    for(const t of [.247,.323,1.884]){
      beam(v(t,-.049,.868),v(t,.049,.868),.03,.109,slate);
      box(...v(t,0,.925),.019,.019,.014,ochre);
    }
  }
  spindle(p);
  finish();
}

// A half-raised sectional door gives a glimpse of one neighbor's garage.
// All geometry below is local to the inside face of the opening.
import * as THREE from 'three/webgpu';
import {group,mesh,box,eased,beam,cyl,sphere,pipe,masonry,half,PI} from './homes-forms.js';
import {plain,metal,slab} from './homes-surfaces.js';

const rubber=0x1c2022,graphite=0x353b3d,chrome=metal(0x959591),steel=metal(0x5c6367);
const red=0xa3241a,white=0xbfb6a7;
const dim=new Map();
function dark(c,gain=.43){
  const k=[c,gain].join('/');
  if(!dim.has(k)){
    const m=plain(c).clone();
    m.color.multiplyScalar(gain);
    dim.set(k,m);
  }
  return dim.get(k);
}
const rings=new Map();
function ring(p,x,y,z,r,t,c,n=22,ns=6){
  const key=[r,t,n,ns].join(',');
  if(!rings.has(key))rings.set(key,new THREE.TorusGeometry(r,t,ns,n));
  return mesh(p,rings.get(key),c,x,y,z);
}
function wheel(p,x,y,z,r,t,c,n=24){
  return cyl(p,x,y,z,r,t,c,r,n).rotation.x=half;
}
function bike(p,x,z){
  const q=group(p,x,0,z,-.32),c=metal(0xe17527),tire=0x171c21;
  for(const xx of [-.538,.538]){
    ring(q,xx,.356,0,.327,.032,tire,32,7);
    ring(q,xx,.356,0,.294,.012,chrome,28,5);
    wheel(q,xx,.356,0,.039,.131,steel,12);
    for(let i=0;i<15;i++){
      const a=i*PI*2/15;
      pipe(q,[xx,.356,i%2?.027:-.027],[xx+.294*Math.cos(a),.356+.294*Math.sin(a),0],.0031,chrome,3);
    }
    const tag=box(q,xx-.202,.391,.011,.082,.029,.011,0xe79932);
    tag.rotation.z=-.126;
  }
  const hub=[-.073,.324,0],saddle=[-.221,.861,0],neck=[.389,.807,0],base=[.421,.667,0];
  for(let k of [-1,1]){
    const rear=[-.538,.356,k*.062],front=[.538,.356,k*.061];
    pipe(q,rear,hub,.017,c,7);pipe(q,rear,saddle,.017,c,7);
    pipe(q,front,[.446,.618,k*.053],.023,steel,8);
    pipe(q,[.446,.618,k*.053],base,.023,steel,8);
  }
  pipe(q,hub,saddle,.021,c,8);pipe(q,hub,base,.032,c,9);
  pipe(q,[-.188,.761,0],neck,.025,c,8);pipe(q,base,neck,.032,c,9);
  pipe(q,[-.221,.861,0],[-.243,.957,0],.018,chrome,7);
  pipe(q,neck,[.363,.946,0],.018,chrome,7);
  pipe(q,[.362,.928,0],[.432,.972,0],.019,steel,8);
  pipe(q,[.432,.972,-.147],[.432,.972,.147],.014,chrome,7);
  for(let k of [-1,1]){
    const h=[.432,.972,.147*k],j=[.355,1.024,.207*k];
    pipe(q,h,j,.015,chrome,7);
    pipe(q,j,[.229,1.024,.238*k],.019,tire,8);
  }
  sphere(q,-.257,.971,0,.142,.041,.066,tire);
  wheel(q,hub[0],hub[1],0,.046,.137,steel,12);
  ring(q,hub[0],hub[1],.067,.083,.008,steel,18,4);
  ring(q,-.538,.356,.062,.048,.007,graphite,14,4);
  for(let s of [-1,1]){
    pipe(q,[-.538,.356+.049*s,.067],[hub[0],hub[1]+.082*s,.067],.005,rubber,5);
    pipe(q,[hub[0],hub[1],.078*s],[hub[0]-.101*s,hub[1]-.116*s,.079*s],.012,chrome,6);
    box(q,hub[0]-.101*s,hub[1]-.116*s,.133*s,.063,.022,.113,rubber);
  }
  pipe(q,[-.17,.395,-.018],[-.329,.021,-.183],.008,steel,6);
  // Caged water bottle on the down tube.
  pipe(q,[.058,.503,0],[.208,.609,0],.032,white,8);
  pipe(q,[.208,.609,0],[.237,.628,0],.023,0x247e95,8);
  pipe(q,[.061,.481,.022],[.147,.544,.022],.012,steel,6);
}
function mower(p,x,z){
  const q=group(p,x,0,z,.527),red=metal(0xbe3323);
  eased(q,0,.153,.002,.574,.155,.811,red,.048);
  eased(q,0,.103,.037,.619,.073,.814,red,.033);
  for(let sx of [-1,1])for(let sz of [-1,1]){
    const r=sz<0?.141:.107;
    const w=group(q,.328*sx,r,.294*sz,sx*half);
    wheel(w,0,0,0,r,.078,rubber,16);
    wheel(w,0,0,.041,r*.727,.022,0x726e67,16);
    wheel(w,0,0,.054,r*.44,.022,0x393731,14);
    wheel(w,0,0,.072,.021,.018,steel,9);
  }
  cyl(q,0,.265,.053,.208,.166,graphite,.194,16);
  cyl(q,0,.369,.053,.163,.077,rubber,.153,16);
  cyl(q,0,.411,.053,.118,.017,red,.118,14);
  eased(q,.121,.348,-.19,.205,.097,.169,rubber,.028);
  cyl(q,.153,.406,-.195,.046,.02,0xb49952);
  for(let j=0;j<8;j++)box(q,(j-3.5)*.024,.289,.241,.011,.049,.044,steel);
  eased(q,0,.264,-.643,.429,.35,.645,graphite,.036).rotation.x=-.087;
  for(let s of [-1,1]){
    pipe(q,[.218*s,.146,-.166],[.213*s,.503,-.618],.023,steel,8);
    pipe(q,[.213*s,.503,-.618],[.226*s,1.04,-1.282],.018,steel,8);
    pipe(q,[.226*s,1.04,-1.282],[.226*s,1.122,-1.228],.011,red,8);
  }
  pipe(q,[-.226,1.04,-1.282],[.226,1.04,-1.282],.024,rubber);
  pipe(q,[-.226,1.122,-1.228],[.226,1.122,-1.228],.009,red);
}
function toolbox(p,x,z){
  const q=group(p,x,0,z,-.17);
  for(const i of [-1,1])for(const j of [-1,1]){
    box(q,i*.342,.122,.183*j,.053,.084,.033,steel);
    wheel(q,i*.342,.064,.183*j,.064,.055,rubber,10);
  }
  eased(q,0,.534,0,.869,.779,.537,dark(red),.016);
  box(q,0,.524,.265,.781,.697,.033,dark(0x361617));
  for(let i=0;i<6;i++){
    const y=.239+.115*i;
    const z=i===3?.317:.284;
    eased(q,0,y,z,.75,.103,.053,red,.008);
    box(q,0,y+.027,z+.034,.622,.027,.028,chrome);
  }
  box(q,0,.827,.314,.226,.031,.008,0xd39a4d);
  eased(q,0,.923,0,.879,.042,.556,rubber);
  eased(q,.035,1.107,-.036,.614,.335,.432,red,.035);
  box(q,.035,1.142,-.036,.626,.043,.44,dark(0x841e12));
  for(let i of [-1,1]){
    box(q,.035+.21*i,1.147,.184,.058,.089,.024,steel);
    pipe(q,[.035+.078*i,1.274,-.036],[.035+.078*i,1.343,-.036],.013,rubber,6);
  }
  pipe(q,[-.043,1.343,-.036],[.113,1.343,-.036],.015,rubber,7);
}
function bench(p){
  const q=group(p,.037,0,-3.706),timber=dark(0x976e45);
  for(const sx of [-1,1])for(const sz of [-1,1])
    box(q,1.13*sx,.481,.31*sz,.108,.96,.125,timber);
  box(q,0,.942,0,2.502,.116,.877,dark(0xc89354));
  box(q,0,.182,0,2.341,.062,.772,timber);
  box(q,0,1.691,-.425,2.438,1.361,.074,dark(0x97683d,.28));
  for(let j=-11;j<=11;j++)box(q,.103*j,1.684,-.382,.008,1.32,.012,dark(0x68462e));
  for(let j=0;j<7;j++){
    const x=-1.08+.156*j,y=1.964-.058*j;
    pipe(q,[x,y,-.328],[x,1.404,-.328],.017,chrome,7);
    ring(q,x,y,-.328,.029,.012,chrome,9,4);
    pipe(q,[x,1.374,-.328],[x,1.504,-.328],.024,j%2?dark(0x21546d):dark(0xb83521),8);
  }
  for(let i=0;i<2;i++){
    const x=.486+i*.256;
    pipe(q,[x,1.389,-.32],[x,1.862,-.32],.023,dark(0x9c6236),7);
    box(q,x,1.842,-.32,.174,.057,.078,steel);
  }
  for(let j=0;j<4;j++){
    const x=-.783+j*.507,h=j%2?.368:.532;
    box(q,x,.212+h*.5,.032,.472,h,.581,dark(j%2?0x445965:0x856341));
    box(q,x,.211+h,.032,.492,.059,.604,dark(j%2?0x354451:0x443525));
    box(q,x,.154+h,.324,.102,.032,.012,dark(0xc6bba5));
  }
  // Cordless drill, paint tins and wall shelf.
  eased(q,-.788,1.05,.132,.256,.085,.134,graphite);
  box(q,-.782,1.19,.127,.091,.268,.119,dark(0xe8a337)).rotation.z=.173;
  eased(q,-.735,1.329,.123,.241,.136,.127,0xb9882a,.027);
  pipe(q,[-.642,1.329,.123],[-.547,1.329,.123],.044,rubber,9);
  pipe(q,[-.548,1.329,.123],[-.471,1.329,.123],.008,chrome,6);
  for(let i=0;i<3;i++){
    const x=.396+.236*i,h=i===0?.19:.285;
    cyl(q,x,1+h*.5,.072,.111,h,dark(0xada693));
    cyl(q,x,1+h*.5,.072,.113,h*.688,dark(i===1?0xbb543e:0x246682));
    cyl(q,x,1+h,.072,.115,.022,chrome);
  }
  box(q,0,2.331,-.192,2.483,.088,.451,timber);
  box(q,0,2.271,-.052,2.02,.047,.053,dark(0xd6d3be));
}
function shelving(p,x,z){
  const q=group(p,x,0,z);
  for(let i of [-1,1])for(let j of [-1,1])box(q,i*.482,1.125,j*.32,.055,2.25,.053,dark(0x606059));
  for(let i=0;i<5;i++){
    const y=i*.522+.078;
    box(q,0,y,0,1.022,.057,.731,dark(0x716f68));
    const h=i%2?.365:.391;
    if(i===2||i===3){
      for(let s of [-1,1]){
        box(q,s*.216,y+h*.5+.029,0,.392,h,.545,dark(0xb48650));
        box(q,s*.216,y+h*.5+.029,0,.049,h+.004,.549,dark(0xbe9e75));
        box(q,s*.216-.071,y+.271,.279,.076,.042,.007,dark(0xebe4d5));
      }
    }else{
      const b=dark(i===0?0x394b53:i===1?0x24526d:0x7d804e);
      eased(q,0,y+h*.5+.029,0,.823,h,.538,b,.027);
      box(q,0,y+h+.029,0,.851,.04,.553,dark(0x262d2e));
      box(q,0,y+h-.008,.277,.193,.033,.024,graphite);
    }
  }
}
function floor(p){
  const g=new THREE.PlaneGeometry(4.73,4.71,51,47);
  g.rotateX(-half);g.translate(0,.022,-2.23);
  const shadow=new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
  const pos=g.attributes.position;
  // Soft contact shadows and a fast daylight falloff inside the rolling door.
  const masks=[[-1.49,-.88,.59,.66,.68],[-.633,-2.388,.788,.617,.71],[.766,-1.102,.998,.415,.58],[0,-3.683,2.01,.797,.61],
    [.255,-1.275,.227,.102,.67],[1.266,-.94,.232,.11,.68],[1.729,-.637,.222,.225,.69],[-.328,-2.137,.197,.144,.44],[-1.029,-2.153,.225,.144,.39]];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);
    let lum=Math.min(1,.143+.866*Math.exp(.59*z));
    for(const [mx,mz,rx,rz,d] of masks)lum*=1-d*Math.exp(-(((x-mx)/rx)**2+((z-mz)/rz)**2));
    lum*=Math.min(1,.48+(2.36-Math.abs(x))*1.18);
    shadow.setXYZ(i,lum,lum,lum);
  }
  g.setAttribute('color',shadow);
  mesh(p,g,slab());
  box(p,0,.009,.148,4.153,.011,.085,0x978e85).rotation.x=.221;
}
function wallTools(p){
  // A shop broom, a rake, coiled cord, and a plastic fuel can by the mower.
  const q=group(p,-2.307,0,-1.644,half);
  const cord=dark(0xe87b1f,.74);
  for(let i=0;i<4;i++){
    const loop=ring(q,.176+i*.011,1.183-i*.009,.036+i*.019,.202+i*.004,.012,cord,20,5);
    loop.scale.y=1.286;
  }
  pipe(q,[.193,1.442,0],[.193,1.442,.144],.019,steel,7);
  pipe(q,[.006,1.095,.096],[-.029,.677,.086],.013,cord,6);
  box(q,-.029,.665,.086,.041,.083,.032,graphite);
  for(let i=0;i<2;i++){
    const x=-.246-.287*i;
    pipe(q,[x,.129,.159],[x-.261,1.694,.025],.021,i===0?dark(0xd0af73):steel,8);
    if(i===0){
      box(q,x,.041,.164,.458,.076,.103,dark(0x584235));
      box(q,x,.106,.164,.436,.054,.093,dark(0xb35524));
    }else{
      box(q,x,.119,.156,.428,.036,.034,steel);
      for(let j=-5;j<=5;j++)pipe(q,[x+j*.04,.118,.157],[x+j*.04,.028,.193],.007,steel,4);
    }
  }
  eased(q,.681,.192,.358,.349,.343,.254,red,.053);
  eased(q,.672,.386,.358,.213,.046,.062,red);
  for(let i of [-1,1])box(q,.672+.088*i,.35,.358,.043,.077,.062,red);
  cyl(q,.808,.346,.304,.045,.053,graphite);
}
export function workshop(p,w,h,front,back,brick,opening) {
  const q=group(p,0,0,front),d=front-back,jamb=(w-opening)*.5;
  for(let s of [-1,1]){
    masonry(q,(w*.5-.108)*s,h*.5,-d*.5,.215,h,d,brick);
    masonry(q,(w*.5-jamb*.5)*s,1.192,-.142,jamb,2.384,.285,brick);
    box(q,2.36*s,1.417,-2.36,.055,2.837,4.602,dark(0x938d83,.395));
    box(q,2.327*s,.361,-2.36,.044,.723,4.583,dark(0x525456,.466));
    box(q,s*2.112,1.143,-.312,.067,2.286,.09,steel);
    box(q,s*2.112,2.421,-1.468,.062,.056,2.346,steel);
    beam(q,[s*2.112,2.192,-.312],[s*2.112,2.419,-.539],.061,.051,steel);
    box(q,s*2.112,2.497,-2.499,.046,.594,.04,steel);
  }
  masonry(q,0,h*.5,-d+.107,w,h,.216,brick);
  masonry(q,0,(h+2.317)*.5,-.142,w-.001,h-2.432,.284,brick);
  box(q,0,1.404,-4.424,4.752,2.806,.105,dark(0x837568,.27));
  box(q,0,2.801,-2.276,4.803,.088,4.419,dark(0x847e72,.24));
  box(q,0,2.443,-1.385,4.139,.078,1.789,dark(0xaba894,.37));
  box(q,0,2.39,-.343,4.13,.064,.421,dark(0xaaa194,.37)).rotation.x=.72;
  // A shallow shop fixture directs a warm pool onto the bench and tools.
  const hood=group(q,0,2.364,-1.82);
  box(hood,0,.027,0,1.18,.071,.263,steel);
  box(hood,0,-.013,0,1.102,.029,.196,new THREE.MeshBasicMaterial({color:0xffe3bd})).castShadow=false;
  const lamp=new THREE.SpotLight(0xffda9e,69,4.82,1.142,.677,2);
  lamp.name='Workbench';
  lamp.position.set(0,2.32,-1.82);
  lamp.target.position.set(.127,1.06,-2.714);
  lamp.castShadow=true;
  lamp.shadow.mapSize.set(768,768);
  Object.assign(lamp.shadow.camera,{near:.15,far:4.82});
  Object.assign(lamp.shadow,{bias:-.00028,normalBias:.007,radius:1.46,autoUpdate:false,needsUpdate:true});
  q.add(lamp,lamp.target);
  floor(q);
  const items=group(q,0,.02);
  bench(items);shelving(items,-1.755,-3.781);shelving(items,1.772,-3.81);
  toolbox(items,-.634,-2.457);bike(items,.764,-1.105);mower(items,-1.493,-.86);
  wallTools(items);
  // Folded stepladder straddling the side wall.
  const ladder=group(q,1.948,0,-2.301,.556);
  ladder.rotation.x=-.183;
  for(let s of [-1,1])box(ladder,.242*s,1.115,0,.067,2.226,.111,dark(0xe68a27,.61));
  for(let i=0;i<7;i++)box(ladder,0,.223+i*.296,0,.477,.044,.098,steel);
  box(ladder,0,2.219,0,.595,.087,.181,rubber);
  const cone=group(q,1.729,.022,-.637);
  eased(cone,0,.023,0,.331,.052,.331,rubber);
  cyl(cone,0,.253,0,.14,.428,0xe5551d,.041,15);
  cyl(cone,0,.286,0,.094,.067,white,.079,15);
  cyl(cone,0,.469,0,.031,.009,rubber,.031,15);
}

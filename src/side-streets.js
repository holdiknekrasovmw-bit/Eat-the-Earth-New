// Two short courts behind the original back fences. The local origin is
// the middle of the turning circle, +Z runs back to the cross street.
import * as T from 'three/webgpu';
import {PI,half,TAU,mix,fade,rng,group,mesh,box,cyl,ball,flat,mat,ring,
        beam,rod,metal,shade,tex as paint,Surface} from './lib.js';
import {G,crossZ,courtEntry} from './plan.js';
import {batch,food} from './static.js';
import {buildHome} from './homes.js';
import {curbside,streetBlade} from './curbside.js';
import {addTree,addBush,addFlowers} from './grove.js';
import {timber,fence} from './fence.js';

const {cx,halfRoad,bend}=courtEntry;
const cz=19,radius=6.4,neck=3.11;
const mouth=crossZ-4.1-cz,arcEnd=mouth-bend;
const neckZ=Math.sqrt((radius+neck)**2-(halfRoad+neck)**2);
const angle=Math.atan2(neckZ,halfRoad+neck);
const asphalt=.154,edge=.224,walk=.207;
const courts=[
  {side:1,name:'Maple',cross:'Clover St',seed:1844,styles:[1,5],numbers:[301,303]},
  {side:-1,name:'Willow',cross:'Briar Ave',seed:1483,styles:[0,3],numbers:[401,403]},
];

// The circular bulb meets a narrower straight road with two tangent
// fillets. The final flared return joins the existing concrete sidewalk.
function outline(){
  const rows=[];
  const section=(steps,sample)=>{
    for(let i=rows.length?1:0;i<=steps;i++)rows.push(sample(i/steps));
  };
  section(30,t=>{
    const a=mix(-half,angle,t),nx=Math.cos(a),nz=Math.sin(a);
    return {x:radius*nx,z:radius*nz,nx,nz};
  });
  section(9,t=>{
    const a=angle*(1-t),nx=Math.cos(a),nz=Math.sin(a);
    return {x:halfRoad+neck*(1-nx),z:neckZ-neck*nz,nx,nz};
  });
  section(28,t=>({x:halfRoad,z:mix(neckZ,arcEnd,t),nx:1,nz:0}));
  section(18,t=>{
    const a=half*t,nx=Math.cos(a),nz=-Math.sin(a);
    return {x:halfRoad+bend*(1-nx),z:arcEnd-bend*nz,nx,nz};
  });
  return rows;
}
const grade=z=>mix(asphalt,.002,fade(mouth,mouth+1.52,z));
function laneWidth(z){
  if(z< -radius||z>mouth+1.52)return -1;
  if(z<radius*Math.sin(angle))return Math.sqrt(Math.max(0,radius*radius-z*z));
  if(z<neckZ)return halfRoad+neck-Math.sqrt(neck*neck-(z-neckZ)**2);
  if(z<=arcEnd)return halfRoad;
  if(z<mouth)return halfRoad+bend-Math.sqrt(bend*bend-(z-arcEnd)**2);
  return halfRoad+bend;
}
function surfaceHeight(x,z){
  const side=x<0?-1:1,localZ=side*z-cz;
  const width=laneWidth(localZ),dx=Math.abs(x*side-cx);
  return width>=0&&dx<=width?grade(localZ):null;
}
function road(p,m,r){
  const rows=outline(),s=new Surface();
  const length=rows.length;
  const returnBlend=j=>fade(length-6,length-1,j);
  for(let i=1;i<=8;i++)rows.push({x:halfRoad+bend,z:mouth+i*.19});
  for(let j=0;j<rows.length;j++){
    const {x:w,z}=rows[j];
    for(let i=0;i<=22;i++){
      const x=(i/11-1)*w,wear=Math.abs(Math.abs(x)-1.11);
      const c=r.range(.954,1.043)*(1-.061*Math.exp(-((wear/.54)**2))-.112*fade(.84,1,Math.abs(x/w)));
      const y=grade(z),lift=(i===0||i===22)?mix(1,G/asphalt,returnBlend(j)):1;
      const k=s.vert(x,y*lift,z,x/6.72,-z/6.72,c);
      if(i&&j)s.quad(k-24,k-1,k,k-23);
    }
  }
  // Roll the exposed flanks of the entry ramp down to the cross street.
  // Without these triangles the ramp has an open, raised edge at the turn.
  for(const side of [-1,1]){
    const outside=(halfRoad+bend+1.52)*side;
    const corner=s.vert(outside,.001,mouth,outside/6.72,-mouth/6.72,.90);
    for(let i=0;i<8;i++){
      const k=23*(length-1+i)+(side>0?22:0);
      if(side>0)s.tri(k,k+23,corner);else s.tri(k,corner,k+23);
    }
  }
  s.finish(p,m.road,false).name='Road surface';
  const concrete=new Surface(),sod=new Surface();
  for(const side of [-1,1]){
    const strip=(surface,points)=>{
      const u=surface===concrete?3.65:2.94;
      for(const [j,pt] of points.entries()){
        const {x,z,nx,nz,line}=pt;
        for(let i=0;i<line.length;i++){
          const [d,y,c]=line[i];
          const xx=(x+nx*d)*side,zz=z+nz*d;
          const k=surface.vert(xx,y,zz,xx/u,-zz/u,c);
          if(i&&j){
            const b=k-line.length;
            if(side>0)surface.quad(b-1,k-1,k,b);
            else surface.quad(b-1,b,k,k-1);
          }
        }
      }
    };
    const lip=[],grass=[],slabs=[];
    for(let j=0;j<length;j++){
      const row=rows[j],{x,z}=row;
      const flare=fade(arcEnd-2,mouth,z);
      const drive=side>0?Math.max(fade(2.46,1.91,Math.abs(x-4.06))*fade(-1.41,-2.41,z),
        fade(2.25,1.79,Math.abs(z-15.4))):0;
      const ramp=Math.min(1,flare+drive);
      // The straight walk occupies 38.55–40.15 m, and the grass behind
      // its curb is lower. Taper the channel before the final tangent.
      const join=returnBlend(j);
      const curb=mix(mix(edge,asphalt+.003,ramp),G,join),high=mix(mix(walk,asphalt+.004,flare),G+.004,join);
      const near=mix(.748,2.25,flare),far=mix(2.086,3.85,flare);
      const channel=Math.max(.001,1-join);
      const bottom=mix(asphalt+.003,G,join);
      lip.push({...row,line:[[-.2*channel,bottom,.78],[-.015*channel,bottom,.6],
        [0,curb-.009*channel,.76],[.022,curb,1.09],[mix(.161,.18,join),curb,.99],[.187,curb-.02,.78]]});
      grass.push({...row,line:[[.165,mix(curb-.009,G-.018,join),.82],
        [near+.026,mix(high-.009,G-.018,join),.93]]});
      const seam=(j<30?j%3===0:j<39?j%4===0:j<=67?(j-39)%4===0:(j-67)%3===0);
      const tone=seam?.88:r.range(.91,.992);
      if(seam&&j>0&&j<length-1){
        const {nx,nz}=row;
        const mark=flat(p,0xb1a696,(x+nx*(near+far)/2)*side,high+.003,
          z+nz*(near+far)/2,far-near-.052,.015);
        mark.rotation.order='YXZ';mark.rotation.y=-Math.atan2(nz,nx*side);
        mark.name='Lemon paving';
      }
      const bevel=.021*channel;
      slabs.push({...row,line:[[near-bevel,G-.018*join,.73],[near,high-.014,.85],
        [near+bevel,high,tone],[far-bevel,high,tone],[far,high-.012,.83],[far+.044*channel,G-.015,.676]]});
    }
    strip(concrete,lip);strip(sod,grass);strip(concrete,slabs);
  }
  concrete.finish(p,m.stone,false).name='Lemon paving';
  sod.finish(p,m.grass,false).name='Matcha turf';
  flat(p,0xfff8e9,-1.46,asphalt+.003,19.26,2.59,.236).name='Road surface';
}

// Garage paving and entrance paths meet the actual edge of the circular
// walk. The last row of concrete rolls down to the road at each opening.
function driveways(parent,m,r,front){
  const s=new Surface(),scale=.74;
  const meet=(x,d)=>front?-Math.sqrt((radius+d)**2-x*x):halfRoad+d;
  function point(u,along,y,color){
    const x=front?u:along,z=front?along:u+11.27;
    return s.vert(x,y,z,x/3.65,-z/3.65,color);
  }
  for(const driveway of [false,true]){
    const [lo,hi]=driveway?[3.28,7.92]:[-3.06,-1.34];
    const n=driveway?12:4;
    for(let j=0;j<=12;j++){
      for(let i=0;i<=n;i++){
        const u=mix(lo,hi,i/n)*scale;
        const d=j>8?mix(2.033,-.053,(j-8)/4):2.033;
        const along=mix(front?-11.61:10.17,meet(u,d),Math.min(1,j/8));
        const y=j<=8?mix(G+.012,walk+.008,j/8):mix(walk+.008,asphalt+.009,fade(.853,0,d));
        const tone=(i===0||i===n||i===6||j%4===0)?.803:r.range(.922,1.047);
        const k=point(u,along,y,tone);
        if(i&&j)s.quad(k-n-2,k-1,k,k-n-1);
      }
      if(!driveway&&j===8)break;
    }
  }
  s.finish(parent,m.stone,false).name='Lemon paving';
}

function cottage(parent,map,m,r,court,index){
  const front=index===0,scale=.74,number=court.numbers[index];
  const home=group(parent,front?0:10.17,G,front?-11.61:11.27,front?0:-half,
    number+' '+court.name+' Court');
  home.scale.setScalar(scale);
  const {tag,walls,floors}=buildHome(home,{id:number,style:court.styles[index],number,scenery:true});
  for(const wall of walls)tag.blocks.push(map.rect(home,...wall));
  for(const [x,z,X,Z,y] of floors)tag.blocks.push(map.rect(home,x,z,X,Z,y*scale));
  driveways(parent,m,r,front);
  const garden=group(parent,home.position.x,G,home.position.z,front?0:-half);
  for(const [i,x] of [-5.21,-4.13,-3.15,.992,1.998].entries()){
    const shrub=addBush(garden,x,i===3?1.998:1.33,r.range(.965,1.38),r.range(.715,1.045),
      1.029,r.int(1,1e6),i%3?'hedge':'flowering');
    shrub.name=court.name+' azalea '+(index*5+i+1);
  }
  const flowers=addFlowers(garden,-3.66,2.018,1.82,.491,r.int(1,1e6),front?'pink':'yellow');
  flowers.name=number+' flower bed';
  const mount=front?group(parent,0,.186,-18.22):group(parent,halfRoad+11.99,.188,11.27,-half);
  const post=curbside(mount,{id:front?3:1,number},map);
  for(const part of mount.children){
    if(part===post)continue;
    // The storm grate supplied with each mailbox faces its old curb.
    // Align its back edge with this road, including the round section.
    if(front){
      const a=.721;
      part.position.x=-(radius-.177)*Math.sin(a);
      part.position.z=18.22-(radius-.177)*Math.cos(a);
      part.rotation.y=a;
    }else part.position.z=12.164;
    part.position.y=asphalt+.002-mount.position.y;
    part.scale.y=.551;
    part.name=number+' storm drain';
  }
}

// The plate faces outbound traffic. Both street blades read from either
// direction, including the approach along the main cross street.
function corner(p,map,court){
  const stem=group(p,-3.61,.176,19.86,.025,court.name+' Court signs');
  const zinc=metal(0xc4c1b8),bracket=metal(0x767874);
  cyl(stem,zinc,0,1.38,0,.041,2.85,10);
  cyl(stem,zinc,0,.10,0,.072,.312,10,.052);
  const octagon=new T.CircleGeometry(.424,8,PI/8);
  const red=mat(0xffffff,.51,.091,{map:paint(384,384,(c,w,h)=>{
    c.fillStyle='#e92128';c.fillRect(0,0,w,h);
    c.translate(w/2,h/2);c.beginPath();
    for(let i=0;i<8;i++){
      const a=i*PI/4+PI/8;c.lineTo(Math.cos(a)*180,Math.sin(a)*180);
    }
    c.closePath();c.lineWidth=9;c.strokeStyle='#fffce7';c.stroke();
    c.fillStyle='#fffef2';c.textAlign='center';c.font='bold 126px Arial';
    c.fillText('STOP',0,44,292);
  })});
  cyl(stem,zinc,0,2.373,-.059,.427,.036,8).rotation.set(half,PI/8,0);
  mesh(stem,octagon,red,0,2.373,-.08).rotation.y=PI;
  for(const y of [2.146,2.611])box(stem,bracket,0,y,-.019,.479,.049,.059);
  // The stud joins the brackets without running through either printed face.
  cyl(stem,bracket,0,3.11,0,.026,.094,12);
  streetBlade(stem,...court.cross.split(' '),2.945,half,1.194);
  streetBlade(stem,court.name,'Ct',3.307,0,1.226);
  food(stem,'sign',{north:court.side<0}).blocks.push(map.disk(stem,0,0,.071));
}

// The maple yard has a twin swing with two moulded seats and a red ball.
function swings(yard,map){
  const a=group(yard,12.46,0,-1.42,-half,'Maple swings');
  const oak=timber(0xba7743),cap=0x347978;
  box(a,oak,0,2.53,0,3.98,.176,.175,.014);
  // Trace the chain edges for support even where a link is thinner than
  // one sample. A nick in the A-frame must not release both seats.
  const tag=food(a,'detail',{flavor:'lemon',type:'truss'});
  for(const d of [-1,1]){
    for(const z of [-1.097,1.097]){
      beam(a,oak,[d*1.845,-.022,z],[d*1.734,2.526,0],.137,.137);
      tag.blocks.push(map.disk(a,d*1.845,z,.082));
    }
    box(a,cap,d*1.74,2.494,0,.199,.282,.29,.017);
    box(a,oak,d*1.791,1.332,0,.155,.119,1.197);
    for(const z of [-1,1]){
      cyl(a,0xffd584,d*1.74,2.515,z*.146,.037,.017,8).rotation.x=half;
      cyl(a,cap,d*1.865,1.332,z*.525,.033,.024,8).rotation.z=half;
    }
    const x=d*.846;
    box(a,d>0?0xf14b39:0xffbc30,x,.552,0,.72,.081,.319,.035);
    tag.blocks.push(map.rect(a,x-.364,-.154,x+.364,.154));
    for(const off of [-.34,.34]){
      const x0=x+off,x1=x+off*1.19;
      cyl(a,cap,x1,2.424,0,.046,.201,9);
      rod(a,0x776450,[x0,.619,0],[x1,2.471,0],.017);
      for(const dz of [-.117,.117])rod(a,cap,[x0,.53,dz],[x0,.733,0],.02);
    }
  }
  const b=group(yard,10.327,0,1.055,0,'Striped playground ball');
  ball(b,0xd33931,0,.188,0,.189,.189,.189,18);
  ring(b,0xffeacd,0,.188,0,.185,.011).rotation.x=.827;
  shade(b,0,.006,0,.564,.586,.44);
  food(b,'detail',{flavor:'velvet'}).blocks.push(map.disk(b,0,0,.174));
}

// A free-standing basketball hoop and striped half court in Willow's yard.
function basketball(yard,map){
  const hoop=group(yard,15.744,0,-1.648,-half,'Willow basketball hoop');
  const chalk=0xfff9e9,teal=0x2d7476,red=0xe75030;
  const pole=metal(0x535253);
  const pad=group(yard,12.56,0,-1.648,-half);
  const line=(x,z,w,d)=>{flat(pad,chalk,x,.034,z,w,d).name='Lemon paving'};
  const slab=box(pad,0xbea991,0,.003,0,5.58,.052,6.965);
  slab.name='Lemon paving';slab.castShadow=false;
  // Keep the painted key, stripe and free-throw arc on the same edible
  // pavement as the slab so there is no floating paint after a cut.
  flat(pad,0x4a8985,0,.0315,-1.434,2.656,3.492).name='Lemon paving';
  const arc=mesh(pad,new T.RingGeometry(1.047,1.097,32,1,PI,PI),chalk,0,.034,.312,false);
  arc.rotation.x=-half;arc.name='Lemon paving';
  for(const d of [-1,1]){
    line(2.514*d,0,.052,6.36);line(0,3.18*d,5.068,.052);
    line(1.328*d,-1.446,.05,3.5);
    for(let i=0;i<4;i++)line(1.435*d,-2.407+i*.607,.184,i===0?.176:.05);
  }
  line(0,.312,2.714,.052);
  box(hoop,0x384248,0,.131,-.132,.84,.246,.977,.061);
  cyl(hoop,pole,0,1.634,0,.077,3.085,12);
  for(const h of [2.866,3.156])box(hoop,pole,0,h,.329,.095,.087,.698);
  box(hoop,teal,0,3.127,.685,1.73,1.111,.115,.062);
  box(hoop,chalk,0,3.127,.747,1.579,.969,.026,.037);
  for(const d of [-1,1]){
    box(hoop,teal,.293*d,2.968,.766,.035,.442,.021);
    box(hoop,teal,0,2.968+d*.216,.766,.622,.034,.021);
    for(const y of [2.742,3.516])cyl(hoop,pole,d*.664,y,.762,.026,.018,8).rotation.x=half;
  }
  box(hoop,red,0,2.774,.857,.227,.091,.197,.016);
  for(const d of [-1,1])rod(hoop,red,[.068*d,2.638,.748],[.159*d,2.808,.993],.018);
  ring(hoop,red,0,2.806,1.126,.211,.018,24).rotation.x=half;
  for(let i=0;i<10;i++){
    const a=i*TAU/10;
    for(const d of [-1,1]){
      rod(hoop,chalk,[.21*Math.cos(a),2.802,1.126+.21*Math.sin(a)],
        [.136*Math.cos(a+.63*d),2.49,1.126+.136*Math.sin(a+.63*d)],.006,5);
    }
  }
  food(hoop,'detail',{flavor:'velvet',type:'truss'}).blocks.push(map.rect(hoop,-.42,-.62,.42,.36));
  const b=group(yard,11.612,.028,-.716,.142,'Willow basketball');
  ball(b,0xc95b26,0,.128,0,.128,.128,.128,18);
  for(const t of [0,half])ring(b,0x5a3829,0,.128,0,.126,.005).rotation.x=t;
  food(b,'detail',{flavor:'lemon'}).blocks.push(map.disk(b,0,0,.118));
}

function bookBox(yard,map,r){
  const g=group(yard,-5.408,0,11.661,half-.421,'Maple book exchange');
  const white=0xfff5e1,wall=timber(0x3c908b),roof=0xbb4935;
  const tag=food(g,'detail',{flavor:'mint'});
  box(g,timber(0xa77649),0,.524,-.067,.145,1.074,.145,.01);
  box(g,white,0,.988,0,.868,.062,.478,.008);
  box(g,wall,0,1.264,-.193,.744,.526,.044);
  box(g,white,0,1.257,0,.714,.037,.379,.007);
  for(const d of [-1,1]){
    box(g,wall,d*.363,1.26,0,.056,.529,.398);
    box(g,white,d*.361,1.26,.192,.069,.515,.028);
    beam(g,roof,[0,1.77,0],[d*.467,1.5,0],.068,.508);
    beam(g,white,[0,1.743,.238],[d*.441,1.486,.238],.044,.052);
  }
  const pediment=new T.Shape();
  pediment.moveTo(-.392,1.49);pediment.lineTo(.392,1.49);
  pediment.lineTo(0,1.735);pediment.closePath();
  mesh(g,new T.ExtrudeGeometry(pediment,{depth:.388,bevelEnabled:false}),wall,0,0,-.195);
  cyl(g,white,0,1.591,.201,.059,.02,16).rotation.x=half;
  cyl(g,roof,0,1.591,.211,.043,.014,16).rotation.x=half;
  for(const d of [-1,1]){
    box(g,white,.025*d,1.589,.221,.045,.047,.009).rotation.z=d*.136;
    box(g,0xbd893d,-.36,1.252+d*.168,.213,.066,.06,.022);
  }
  cyl(g,0xffb23b,.36,1.252,.231,.026,.064,10).rotation.x=half;
  box(g,white,0,1.505,0,.816,.046,.426);
  const colors=[0x406988,0x4a9778,0xaa5141,0xffba36,0x85bfb4,0xbe716b,0xf2ca94];
  for(const y of [1.019,1.275])for(let i=0;i<11;i++){
    const h=r.range(.147,.202),x=-.298+i*.057;
    box(g,r.pick(colors),x,y+h/2,.039,.055,h,.21);
    box(g,white,x,y+h*.752,.145,.035,.018,.004);
  }
  shade(g,0,.006,0,.678,.613,.415);
  tag.blocks.push(map.disk(g,0,0,.278));
}
function gardenSeat(yard,map){
  const g=group(yard,-5.595,0,11.63,half,'Willow bench');
  const iron=0x365a54,slat=timber(0xcd8652);
  for(const d of [-1,1]){
    const x=d*.695;
    box(g,iron,x,.416,0,.067,.067,.592);
    for(const z of [-.221,.221])box(g,iron,x,.209,z,.068,.429,.06);
    beam(g,iron,[x,.357,-.225],[x,.897,-.351],.071,.051);
    box(g,iron,x,.655,.025,.062,.056,.577,.013);
    box(g,iron,x,.536,.219,.054,.26,.054);
    box(g,slat,x,.69,.026,.088,.028,.581);
    for(let j=0;j<4;j++){
      cyl(g,iron,x,.546+j*.102,-.202-j*.023,.013,.014,6).rotation.x=half-.222;
      cyl(g,iron,x,.487,-.171+j*.124,.013,.012,6);
    }
  }
  for(let j=0;j<4;j++){
    box(g,slat,0,.464,-.171+j*.124,1.736,.046,.111,.011);
    box(g,slat,0,.55+j*.102,-.224-j*.023,1.736,.092,.046,.009).rotation.x=-.222;
  }
  shade(g,0,.006,0,2.04,.991,.362,2);
  food(g,'detail',{flavor:'caramel'}).blocks.push(map.rect(g,-.86,-.353,.86,.298));
}

function backGarden(p,map,court,r){
  const yard=group(p,0,G,0),maple=court.side>0;
  const seed=()=>r.int(1,1e6);
  const tree=(x,z,h,type,name)=>{addTree(yard,x,z,h,seed(),type).name=court.name+' '+name};
  const hedge=(x,z,w,h,d,name,type='hedge')=>{
    addBush(yard,x,z,w,h,d,seed(),type).name=court.name+' '+name;
  };
  const flowers=(x,z,w,d,name,type)=>{
    addFlowers(yard,x,z,w,d,seed(),type).name=court.name+' '+name;
  };
  const barrier=(a,b,name,tall=false)=>{
    const options=tall?{style:'cedar',height:1.59,low:true,color:0xb5825c}:
      {style:maple?'picket':'rail',height:.974};
    const section=fence(yard,a,b,{...options,seed:seed()});
    section.name=court.name+' '+name;
    section.foodTag.blocks.push(map.rect(section,-.068,-.067,section.foodTag.length+.068,.067));
  };
  barrier([17.02,-13.13],[17.02,2.359],'rear fence',true);
  barrier([8.978,-12.68],[16.876,-12.68],'cedar fence',true);
  barrier([8.898,2.426],[16.88,2.426],'yard fence');
  barrier([8.837,-.368],[8.837,2.324],'gate post');
  barrier([8.837,-9.18],[8.837,-1.734],'garden fence');
  if(maple)swings(yard,map);else basketball(yard,map);
  tree(8.18,3.735,maple?8.558:8.951,maple?'maple':'birch','street tree');
  tree(10.241,-7.152,maple?10.673:9.661,maple?'oak':'maple','yard tree');
  tree(-6.633,-6.722,maple?6.712:6.94,maple?'birch':'oak','porch tree');
  hedge(7.585,6.533,1.716,1.169,1.607,'corner azalea','flowering');
  hedge(7.64,5.318,1.336,1.028,1.854,'boxwood');
  flowers(6.575,6.465,1.225,1.246,'sunny border',maple?'yellow':'pink');
  hedge(8.014,-5.984,1.224,1.124,3.342,'garden border','flowering');
  for(let i=0;i<4;i++)hedge(10.15+1.948*i,-11.692,2.474,r.range(1.519,2.303),2.063,'hedge '+(i+1));
  hedge(-5.171,-8.457,2.877,1.374,1.466,'corner hedge','flowering');
  flowers(-4.854,-7.789,2.053,.504,'porch flowers',maple?'yellow':'mixed');
  hedge(-7.764,6.746,2.52,1.441,2.537,'verge shrub','shrub');
  hedge(-7.193,8.558,2.377,1.159,2.329,'verge hedge','flowering');
  flowers(-6.118,8.745,1.24,1.658,'shady border',maple?'mixed':'yellow');
  flowers(-5.921,13.481,1.367,2.167,'meadow flowers',maple?'yellow':'pink');
  if(maple)bookBox(yard,map,r);else gardenSeat(yard,map);
}

export function sideStreets(scene,m,map,options={}){
  const base=map.base,branches=[];
  map.base=(x,z)=>surfaceHeight(x,z)??base(x,z);
  for(const court of courts){
    const {name,side,seed}=court;
    const p=group(scene,side*cx,0,side*cz,side>0?0:PI,name+' Court');
    branches.push(p);
    const r=rng(seed);
    road(p,m,r);
    cottage(p,map,m,r,court,0);
    cottage(p,map,m,r,court,1);
    corner(p,map,court);
    backGarden(p,map,court,r);
    p.traverse(o=>{if(o.foodTag)o.foodTag.extension=true});
    batch(p);
  }
  return branches;
}

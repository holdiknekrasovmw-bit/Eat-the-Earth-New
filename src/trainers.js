import * as T from 'three/webgpu';
import {Surface,group,ball,tube,cyl,ring,TAU,mat} from './lib.js';
import {shape} from './figure-mesh.js';

// Local origin at the heel bone, toe along -Z. Cross-sections carry
// the sole, canvas upper and rounded rubber toe in the same shoe last.
function last(g,rows,tone,round=.78){
  const s=new Surface(),n=32,color=new T.Color(tone);
  const curve=x=>Math.sign(x)*Math.abs(x)**round;
  for(let j=0;j<rows.length;j++){
    const [z,width,base,top,bias=0]=rows[j];
    for(let i=0;i<n;i++){
      const a=i*TAU/n;
      const x=curve(Math.sin(a)),y=curve(Math.cos(a));
      const v=s.vert((bias+width*x)*.001,(base+(top-base)*(.5+.5*y))*.001,z*.001,0,0,color);
      const next=i===n-1?v-n+1:v+1;
      if(j)s.quad(v-n,v,next,next-n);
    }
  }
  for(let i=1;i<n-1;i++){
    const h=(rows.length-1)*n;s.tri(0,i,i+1);s.tri(h,h+i+1,h+i);
  }
  s.finish(g,mat(0xffffff,.72,0,{vertexColors:true}));
}
function bake(g,material){
  const s=new Surface();
  g.updateMatrixWorld(true);
  const p=new T.Vector3(),normal=p.clone(),nmat=new T.Matrix3(),color=new T.Color();
  g.traverse(o=>{
    if(!o.isMesh)return;
    const geo=o.geometry,ix=geo.index.array,{position,normal:n,color:c}=geo.attributes;
    nmat.getNormalMatrix(o.matrixWorld);
    const start=s.pos.length/3;
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld);
      normal.fromBufferAttribute(n,i).applyNormalMatrix(nmat);
      if(c)color.fromBufferAttribute(c,i);else color.copy(o.material.color);
      s.vert(p.x,p.y,p.z,0,0,color,normal.toArray());
    }
    for(const i of ix)s.idx.push(start+i);
  });
  const out=new T.Mesh(s.geometry(),material);
  out.receiveShadow=true;
  return out;
}

// The knee is the pivot. Round the joint into the top of the shin and
// carry the outfit up to the waist. One shared thigh and one hip batch
// per outfit, with the same vertex colour material as the shoes.
export const thighLength=.38;
function upperLegs(look,m){
  const thigh=group(),hips=group();
  const denim=look.id==='mack',shorts=look.id==='hal';
  const tint=(p,c,x,z)=>c.multiplyScalar(.96-.06*z-.07*x*x);
  shape(thigh,denim?look.pants:look.skin,[
    [-.052,.046,.046],[-.037,.073,.072],[-.016,.082,.084,-.003],
    [.012,.086,.094,-.009],[.045,.09,.096,-.007],[.091,.092,.099],
    [.18,.102,.111],[.29,.112,.119],[thighLength,.106,.118]
  ],28,tint);
  if(shorts){
    shape(thigh,look.pants,[[.064,.112,.119],[.122,.125,.135,0,0,.82,.82],
      [.14,.122,.136,0,0,.84],[.27,.132,.146],[thighLength,.128,.133]],28,tint);
    shape(thigh,look.cuff,[[.06,.095,.104,0,0,.9,.62],[.063,.126,.133,0,0,.84,.8],
      [.07,.13,.138,0,0,.84],[.104,.132,.14,0,0,.84],[.111,.129,.138,0,0,.84],
      [.113,.121,.13,0,0,.84,.68]],28,tint);
  }
  if(denim||shorts){
    shape(hips,look.pants,[[.194,.086,.074],[.246,.205,.119,0,0,.84],
      [.316,.253,.163,0,0,.85],[thighLength,.254,.172,0,0,.86]],36,tint);
  }else{
    const hem=look.id==='dot'?-.026:.073;
    const pleats=(p,c,x,z)=>{
      const fold=Math.cos(14*Math.atan2(x,z))*(1-p.y/thighLength);
      p.z+=.009*fold*z;c.multiplyScalar(.96+.084*fold);
    };
    shape(hips,look.pants,[[hem,.31,.164,0,0,.82,.65],[hem+.006,.324,.185,0,0,.82],
      [hem+.023,.322,.185,0,0,.82],[.188,.302,.178,0,0,.83],
      [.306,.282,.172,0,0,.87],[thighLength,.275,.181]],84,pleats);
    shape(hips,look.cuff,[[hem+.012,.325,.187,0,0,.82],
      [hem+.026,.324,.187,0,0,.82]],84,pleats);
  }
  return {thigh:bake(thigh,m),hips:bake(hips,m)};
}

export function trainers(look,street=false){
  const id=look?.id,boot=id==='mack',flat=id==='dot',sneaker=id==='hal'||id==='nia';
  const g=group(),leg=group();
  const rubber=boot?0x5b361f:flat?0x462435:0xffedcf,red=look?.shoe??0xd53323,edge=look?.shoeEdge??0x87212a,lace=boot?0xf4b55a:0xfff5dc;
  const cloth=look?.pants??0x244164,blue=look?.cuff??0x345773,trim=look?.sole??0x18545c;
  const m=mat(0xffffff,.76,0,{vertexColors:true});
  const sole=[[-215,5,15,25,-6],[-211,23,12,30,-6],[-201,37,7,31,-5],
    [-184,49,2,28,-2],[-160,56,0,26,0],[-133,57,0,25,1],[-103,55,0,25,1],
    [-60,48,2,27,2],[-20,46,0,28,1],[32,46,0,30],[55,40,1,30],
    [69,28,4,30],[76,11,6,28],[77,2,12,25]];
  if(flat)for(const row of sole)row[3]*=.68;
  last(g,sole,rubber,.39);
  last(g,sole.map(([z,w,b,t,x])=>[z,w+.7,b+(t-b)*.61,b+(t-b)*.74,x]),trim,.46);
  if(street){
    const edgeLine=sole.map(([z,w,b,t,x])=>[z,w+1.35,b+(t-b)*.747,b+(t-b)*.946,x]);
    last(g,edgeLine,boot?0xb0784c:flat?edge:0xffeaca,.48);
  }
  if(flat){
    last(g,[[-214,7,19,29,-6],[-207,30,13,45,-5],[-189,45,13,54,-2],[-153,54,10,60,-1],
      [-118,52,9,61],[-95,49,12,56],[-70,48,13,47],[-20,47,12,59],[19,44,13,78],
      [45,40,12,85],[64,34,11,79],[73,23,12,67],[76,9,11,54]],red);
    const rim=ring(g,edge,0,.06,-.019,.043,.003,42);
    rim.rotation.x=Math.PI/2-.172;rim.scale.y=1.71;
    ball(g,look.skin,0,.061,-.033,.042,.043,.085,24);
    ball(g,red,0,.054,-.149,.048,.014,.046,19);
    ball(g,0xffbe66,0,.064,-.146,.013,.008,.009);
    if(street)for(const side of [-1,1]){
      tube(g,0xa9475d,[[0,.063,-.145],[.02*side,.069,-.145],[.031*side,.064,-.148],
        [.026*side,.059,-.154],[.009*side,.061,-.149]],.0046,13,8);
      tube(g,0xc16169,[[0,.063,-.146],[side*.012,.062,-.158],[side*.025,.058,-.167]],.0025,8);
    }
  }else{
  last(g,[[-205,13,22,36,-6],[-192,35,18,47,-4],[-161,50,17,59,-1],
    [-138,53,21,62],[-107,50,21,69,1],[-81,46,20,79,2],[-52,43,22,99,2],
    [-23,42,22,109,1],[22,43,23,112],[45,41,21,106],
    [63,31,22,90],[72,12,25,82],[73,1,35,80]],red);
  if(boot||sneaker){
    if(boot){
      cyl(g,red,0,.123,.006,.049,.071,32,.055);
      cyl(g,edge,0,.159,.006,.058,.018,32);
      for(let i=0;i<9;i++)for(const side of [-1,1]){
        const z=-.175+i*.0285;
        const tread=ball(g,0x432723,side*.026,.009,z,.024,.009,.011,10);
        tread.rotation.y=-side*.25;
      }
      if(street){
        last(g,[[-212,12,22,35,-6],[-199,35,22,47,-5],[-180,49,23,59,-2],
          [-162,55,22,65,-2],[-145,56,24,67],[-139,53,25,64]],0x73402c,.76);
        tube(g,0x4d3027,[[-.054,.03,-.142],[-.04,.058,-.142],[0,.067,-.143],
          [.04,.058,-.142],[.054,.03,-.142]],.0031,26);
        tube(g,0xce8a53,[[-.054,.03,-.147],[-.04,.058,-.147],[0,.067,-.148],
          [.04,.058,-.147],[.054,.03,-.147]],.0011,23);
        for(const s of [-1,1]){
          tube(g,0xb57442,[[s*.053,.042,-.138],[s*.051,.037,-.11],
            [s*.049,.04,-.065],[s*.042,.062,-.048],[s*.047,.107,-.033]],.0016,24);
          tube(g,edge,[[s*.042,.069,-.072],[s*.046,.093,-.036],[s*.049,.12,-.002]],.0045,12);
        }
      }
    }else{
      const stripe=id==="hal"?lace:trim;
      for(const side of [-1,1])for(const offset of [0,.026]){
        tube(g,stripe,[[side*.046,.026,-.091+offset],[side*.047,.046,-.082+offset],[side*.042,.063,-.071+offset],[side*.039,.08,-.061+offset]],.0063,10);
      }
    }
  }else last(g,[[-213,4,23,30,-6],[-205,28,19,45,-6],[-191,44,20,54,-4],
    [-172,52,21,60,-2],[-150,54,23,64],[-138,54,24,63]],rubber);
  // Welt, heel tab, eyelets and individual cotton laces.
  if(!boot&&!sneaker)tube(g,edge,[[-.049,.034,-.137],[-.042,.051,-.137],[0,.065,-.137],[.042,.051,-.137],[.05,.035,-.137]],.0016);
  const tongue=ball(g,edge,0,.083,-.071,.029,.011,.071,20);
  tongue.rotation.x=-.52;
  const flag=ball(g,0xeeb847,0,.105,-.047,.018,.003,.008);
  flag.rotation.x=-.52;
  function top(i){return -.124+.0172*i}
  function row(i){return .067+.0072*i+.00064*i*i}
  for(const side of [-1,1]){
    const welt=[],tape=[];
    for(let i=0;i<=4;i++){
      const x=side*(.027-.0008*i),y=row(i),z=top(i);
      welt.push([x*1.34,y-.009,z]);tape.push([x*1.14,y-.004,z]);
      const eye=ring(g,0xffca71,x,y,z,.0041,.0012,12,5);
      eye.rotation.set(-2.03,0,side*.17);
      if(i<4)tube(g,lace,[[x,y,z],[.002*side,y+.006+.001*side,z+.0084],[-x,row(i+1),top(i+1)]],.00242,7);
    }
    tube(g,look?edge:0xff8054,welt,.0011,12);
    tube(g,red,tape,.005,12);
    tube(g,lace,[[.027*side,.067,-.124],[.005*side,.069,-.124],[0,.069,-.124]],.0023,6);
  }
  const opening=ring(g,edge,0,.105,.012,.041,.006,28);
  opening.rotation.x=Math.PI/2;opening.scale.y=1.26;
  if(street){
    const loop=boot?.024:.034;
    for(const s of [-1,1]){
      tube(g,lace,[[0,.108,-.064],[loop*s*.62,.122,-.066],[loop*s,.123,-.059],
        [s*loop*1.12,.115,-.055],[s*loop*.65,.11,-.06],[0,.108,-.064]],.00291,19,8);
      tube(g,lace,[[0,.108,-.065],[s*.012,.105,-.072],[s*.02,.096,-.083],[s*.024,.091,-.094]],.0025,13,7);
      const aglet=ball(g,boot?0xca7942:0xf5d294,s*.024,.09,-.095,.00283,.00255,.0051,9);
      aglet.rotation.x=-.48;
    }
    ball(g,lace,0,.108,-.065,.009,.005,.005,13);
  }
  }
  if(!street&&!flat){
  cyl(g,lace,0,.12,.009,.038,.083,26,.039);
  for(const y of [.137,.144])cyl(g,trim,0,y,.009,.0396,.0035,26);
  }
  // The shin is posed separately so an ankle can flex over a slope.
  if(flat||sneaker){
    shape(leg,look.skin,[[-.05,.038,.039],[.15,.043,.046],[.38,.056,.062,.003],
      [.59,.069,.075,.006],[.72,.073,.078,.006],[.87,.074,.074],[.98,.074,.074],
      [1,.066,.066]],28);
    if(id==='hal'){
      cyl(leg,lace,0,.084,0,.049,.221,28,.056);
      for(const y of [.14,.17])cyl(leg,trim,0,y,0,.056,.012,28,.057);
    }
  }else{
  cyl(leg,cloth,0,.52,0,.061,1.04,24,.083);
  cyl(leg,blue,0,.042,0,.064,.084,24,.066);
  cyl(leg,0x456787,0,.079,0,.066,.009,24);
  cyl(leg,0x173650,0,.09,0,.062,.013,24,.063);
  tube(leg,look?.cuff??0x52788a,[[.059,.09,0],[.063,.38,0],[.079,1,0]],.002,8);
  }
  const shoe=bake(g,m),shin=bake(leg,m);
  shoe.name='Canvas sneaker';shin.name='Cuffed denim';
  return street||!look?{shoe,shin}:{shoe,shin,...upperLegs(look,m)};
}

// A thrown porcelain plate with a glazed foot, gilded crest, tapered
// raspberry stains, fork tracks and the last scraps of red velvet.
import * as T from 'three/webgpu';
import {V,TAU,group,ring,mesh,mat,shade,tex,rng,fade} from './lib.js';
import {polish} from './champ-sun.js';
const {cos,sin,PI}=Math;

function crumbs(){
  const random=rng(2046),pieces=[];
  for(const [x,z,r] of [[.213,.081,.014],[-.24,.092,.016],[.021,.19,.011],[-.088,-.138,.012],
      [.169,-.24,.0085],[-.211,-.09,.006],[.247,.237,.006],[.32,-.09,.005]]){
    for(let i=0;i<24;i++){
      const a=random()*TAU,d=i?random()**1.6*.117:0;
      pieces.push({x:x+cos(a)*d,z:z+sin(a)*d,r:i?r*random.range(.055,.43):r,red:random()<.38});
    }
  }
  return pieces;
}

function glaze(bits){
  return tex(1024,1024,(g,w)=>{
    const random=rng(476),size=w/1.24;
    g.translate(w/2,w/2);g.scale(size,size);
    const bevel=g.createRadialGradient(0,0,.32,0,0,.62);
    for(const [f,c] of [[0,'#fffae9'],[.28,'#fff6de'],[.42,'#e7d6ba'],[.51,'#ffffef'],
        [.70,'#fcf1db'],[.72,'#174453'],[.82,'#1d5860'],[.87,'#14515b'],[.89,'#fff7d8'],[1,'#fffdef']])bevel.addColorStop(f,c);
    g.fillStyle=bevel;g.fillRect(-.62,-.62,1.24,1.24);
    for(let i=0;i<48;i++){
      g.save();g.rotate(i*TAU/48);g.translate(.561,0);
      g.fillStyle='#ffd27a';g.beginPath();
      for(let j=0;j<8;j++){
        const a=TAU*j/8,r=j%2?.004:i%4===0?.017:.011;
        g.lineTo(cos(a)*r,sin(a)*r);
      }
      g.fill();g.beginPath();g.arc(0,.036,.0027,0,TAU);g.fill();g.restore();
    }
    // Concentric arcs pulled from a single dollop. Leave the four
    // porcelain stripes exposed where the points raked through it.
    function drag(a,b,r,s,colors,width){
      for(let j=0;j<s;j++){
        const fraction=j/s,from=a+random.range(-.21,.08),to=b-random()**2*.5;
        const rr=r+fraction*width;
        g.strokeStyle=random.pick(colors);g.lineWidth=random.range(.0007,.0042);
        g.beginPath();g.arc(-.013,-.137,rr,from,to);g.stroke();
      }
    }
    g.save();g.translate(-.026,.031);g.rotate(-.34);
    g.lineCap='round';
    drag(.81,2.54,.249,190,['#e49d7a3a','#ecd6aa79','#9b583029','#e7ad8d52'],.125);
    drag(.93,2.51,.258,76,['#ad152f96','#ea495887','#a7303085','#ff8b5f88'],.035);
    drag(1.09,2.32,.288,46,['#7f1327ce','#c81d2fbf','#dc3445c9'],.021);
    drag(1.46,2.41,.346,31,['#bd3345cd','#e8776557','#901323af'],.012);
    drag(.97,2.1,.385,16,['#fa857681','#9c241684'],.002);
    for(let i=0;i<4;i++)drag(.75,2.4,.271+.022*i,4,['#fff9ebcc','#fff5e5a6'],.0028);
    for(let i=0;i<380;i++){
      const a=random.range(.6,2.68),r=random.range(.21,.374);
      g.fillStyle=random.pick(['#9a042e3e','#b4110c33','#dc8050a3','#fffde29e']);
      g.beginPath();g.arc(r*cos(a),-.137+sin(a)*r,.0006+.0034*random()**4,0,TAU);g.fill();
    }
    g.restore();
    // Bake contact shadows into the dish, including the tiniest crumbs.
    for(const b of bits){
      const s=b.r*2.9,a=g.createRadialGradient(0,0,0,0,0,s);
      a.addColorStop(0,'#4c110bee');a.addColorStop(.37,'#6526077f');a.addColorStop(1,'#8f3b1100');
      g.save();g.translate(b.x+b.r*.38,b.z-b.r*.6);g.fillStyle=a;g.fillRect(-s,-s,2*s,2*s);g.restore();
    }
  });
}

export function cleanPlate(parent){
  const setting=group(parent,0,0,.06),bits=crumbs();
  shade(setting,0,.0009,0,1.61,1.61,.76);
  const profile=[[0,.014],[.327,.014],[.334,.003],[.351,.003],[.356,.017],
    [.404,.026],[.492,.046],[.538,.068],[.595,.079],[.61,.083],[.616,.089],
    [.615,.095],[.607,.1],[.585,.099],[.542,.094],[.513,.087],[.472,.071],
    [.444,.063],[.413,.06],[.353,.06],[0,.06]];
  const geo=new T.LatheGeometry(profile.map(v=>new T.Vector2(...v)),160);
  const {position:p,uv}=geo.attributes;
  for(let i=0;i<p.count;i++)uv.setXY(i,.5+p.getX(i)/1.24,.5-p.getZ(i)/1.24);
  mesh(setting,geo,mat(0xffffff,.27,.04,{map:glaze(bits)}));
  const gold=polish(true);
  for(const [r,y,w] of [[.609,.099,.0049],[.586,.099,.0025],[.536,.093,.0022],[.522,.09,.0016],[.46,.068,.0019]]){
    ring(setting,gold,0,y,0,r,w,144,10).rotation.x=PI/2;
  }
  const base=new T.IcosahedronGeometry(1,1),random=rng(591);
  const batch=new T.InstancedMesh(base,mat(0xffffff,.86),bits.length),obj=new T.Object3D();
  for(const [i,{x,z,r,red}] of bits.entries()){
    obj.position.set(x,.06+.44*r,z);
    obj.scale.set(r*1.23,r*.84,r*.89);obj.rotation.set(random(),random()*TAU,random());
    obj.updateMatrix();batch.setMatrixAt(i,obj.matrix);
    batch.setColorAt(i,new T.Color(red?0xbf2237:0x7c261b).multiplyScalar(.55+.97*random()));
  }
  batch.castShadow=batch.receiveShadow=true;setting.add(batch);
  const curve=new T.CatmullRomCurve3([V(-.149,.069,.06),V(-.139,.091,.017),V(-.065,.093,-.087),
    V(.049,.068,-.131),V(.107,.064,-.206)]);
  const stalk=new T.TubeGeometry(curve,46,.005,12);
  const pts=stalk.attributes.position,hues=new Float32Array(pts.count*3);
  for(let i=0;i<pts.count;i++){
    const t=stalk.attributes.uv.getX(i),p=curve.getPointAt(t);
    const s=.82+.64*fade(.15,0,t)+.37*fade(.88,1,t);
    pts.setXYZ(i,p.x+(pts.getX(i)-p.x)*s,p.y+(pts.getY(i)-p.y)*s,p.z+(pts.getZ(i)-p.z)*s);
    new T.Color(0x789933).lerp(new T.Color(0x64220c),.8*fade(.25,0,t)+.64*fade(.82,1,t)).toArray(hues,i*3);
  }
  stalk.setAttribute('color',new T.BufferAttribute(hues,3));
  mesh(setting,stalk,mat(0xffffff,.36,0,{vertexColors:true}));
  const scar=mesh(setting,new T.SphereGeometry(.013,24,16),mat(0x9d1629,.23),-.149,.069,.06);
  scar.scale.set(1.32,.83,1.13);
  return setting;
}

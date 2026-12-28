import * as T from 'three/webgpu';
import {group,Surface,V,half,TAU,fade,rng} from './lib.js';

function weave(kit){
  const n=256,bytes=new Uint8Array(n*n*4);
  const pigment=rng(2037);
  // Woven cotton. Warp and weft cross independently. The little
  // over-under highlights are filtered as the table recedes.
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(n*y+x)*4,a=x<n/2,b=y<n/2;
    const red=Number(a)+Number(b);
    const stripe=Math.abs(x-142)<2||Math.abs(y-142)<2;
    const tone=(stripe?.955:1)*(.949+pigment()*.047+.027*Math.cos(Math.PI*x/2)*Math.sin(Math.PI*y/2));
    bytes[i]=Math.min(255,tone*(red===2?228:255));
    bytes[i+1]=tone*[242,192,126][red];
    bytes[i+2]=tone*[214,165,114][red];bytes[i+3]=255;
  }
  const map=kit.own(new T.DataTexture(bytes,n,n));
  map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;map.anisotropy=8;map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;map.needsUpdate=true;
  return kit.own(new T.MeshStandardMaterial({map,vertexColors:true,roughness:.93,side:T.DoubleSide}));
}
function picnicTable(table,kit){
  const {box,mat}=kit;
  const cloth=new Surface();
  const n=84,d=.782,drop=.175;
  const path=[[-drop,-drop],[-.109,-.109],[-.038,-.037],[-.012,-.012],
    [-.006,-.003],[-.003,-.0009],[0,0],[.019,0],[.124,0],[.31,0],[.53,0],
    [d-.041,0],[d,0],[d+.003,-.0009],[d+.006,-.003],[d+.012,-.012],
    [d+.038,-.037],[d+.109,-.109],[d+drop,-drop]];
  for(let j=0;j<path.length;j++){
    const [v,y]=path[j],drape=fade(0,-drop,y);
    for(let i=0;i<=n;i++){
      const x=(i/n-.5)*1.46;
      const pleat=.016*Math.cos(x*36)+.009*Math.cos(x*82+v*11)+.021*Math.sin(x*18-v*7);
      const z=.209-Math.max(-.009,Math.min(d+.009,v))+drape*pleat;
      const k=cloth.vert(x,y-drape*Math.sin(39*x)*.009,z,x/.082,v/.082,.986-drape*.089);
      if(i&&j)cloth.quad(k-n-2,k-n-1,k,k-1);
    }
  }
  kit.mesh(table,cloth.geometry(),weave(kit)).name='Picnic gingham';
  const slats=[0xc17d43,0x9e572e,0xbe7040,0xb6693b];
  for(let i=0;i<6;i++){
    box(table,mat(slats[i%4]),0,-.021,.143-i*.129,1.7,.039,.127,.0045);
  }
  for(const s of [-1,1]){
    box(table,0x874f34,s*.67,-.074,-.18,.063,.069,.75,.008);
    box(table,0x9c5c35,0,-.311,-.181+s*.635,1.72,.053,.23,.013);
    // The whole set is in frame on a portrait screen, down to the
    // bench ends, A-frames and the stretcher between them.
    const x=s*.605;
    box(table,0x88472b,x,-.377,-.181,.071,.084,1.452,.004);
    for(const dir of [-1,1]){
      const leg=box(table,0x99532d,x-s*.075,-.384,-.181+dir*.384,.078,.784,.092,.005);
      leg.rotation.x=-dir*.459;
      const cap=kit.cylinder(table,mat(0x674e41,.42,.43),x-s*.075,-.379,-.181+dir*.426,.014,.178,24);
      cap.rotation.z=half;
    }
  }
  box(table,0x724026,0,-.381,-.181,1.292,.115,.078,.006);
}
function napkin(table,kit){
  const {box,mat}=kit;
  const fold=group(table,-.209,.00015,.031,-.16,'Folded linen');
  const blue=mat(0x347782,.93),trim=mat(0xf7e1bb,.91);
  for(let i=0;i<3;i++){
    box(fold,blue,.001*i,.0017+i*.0023,0,.102-i*.003,.0034,.189-i*.003,.0015);
  }
  for(const z of [.061,.067,.074]){
    box(fold,trim,.002,.00813,z,.092,.00018,z===.067?.0037:.0016);
  }
}
function cup(parent,kit,x,z,coat,yaw){
  const {spin,mat,ring,cylinder}=kit;
  const paper=mat(0xfff7e2,.74);
  const mug=group(parent,x,.0001,z,yaw,'Lemon squash');
  spin(mug,mat(coat),[[0,0],[.027,0],[.028,.0006],[.0282,.004],[.039,.102],
    [.0388,.103],[.0377,.103],[.0374,.1],[.036,.081],[.015,.073]],52);
  ring(mug,paper,0,.103,0,.0386,.00156,60);
  ring(mug,paper,0,.011,0,.0291,.0009,52);
  ring(mug,paper,0,.083,0,.0368,.00135,56);
  const juice=mat(0xe29c39,.24);
  cylinder(mug,juice,0,.085,0,.03655,.005,42);
  const straw=group(mug,-.019,.071,.001);
  straw.rotation.z=.191;
  cylinder(straw,paper,0,.057,0,.00331,.114,10);
  const stripes=mat(0xe14f54,.51);
  for(let j=0;j<7;j++){
    cylinder(straw,stripes,0,.025+j*.013,0,.00335,.0061,10);
  }
  cylinder(straw,mat(0x844040),0,.1141,0,.00277,.00016,10);
  const wheel=group(mug,.027,.094,.017,.61);
  wheel.rotation.x=.164;
  const peel=cylinder(wheel,mat(0xffc230),0,0,0,.026,.008,36);
  peel.rotation.x=half;
  const pulp=cylinder(wheel,mat(0xffdc68),0,0,.002,.022,.0053,36);
  pulp.rotation.x=half;
  const pith=mat(0xffefac);
  for(let i=0;i<5;i++)kit.box(wheel,pith,0,0,.00476,.0014,.043,.00029).rotation.z=i*Math.PI/5;
}
function gift(parent,kit,x,z,yaw,wrap,ribbon){
  const {box,tube}=kit;
  const present=group(parent,x,.0001,z,yaw,'Wrapped present');
  box(present,wrap,0,.073,0,.216,.146,.178,.0042);
  box(present,wrap,0,.152,0,.223,.028,.185,.0044);
  box(present,ribbon,0,.084,0,.031,.168,.1857,.0018);
  box(present,ribbon,0,.084,0,.224,.168,.03,.0018);
  for(const s of [-1,1]){
    const loop=tube(present,ribbon,[[0,.172,0],[s*.034,.205,.016],
      [s*.063,.196,.011],[s*.04,.179,-.005],[0,.172,0]],.0074,24,7);
    loop.scale.z=1.56;
    kit.ball(present,ribbon,0,.176,0,.014,.011,.014,16);
  }
}
function shadowKit(kit){
  const bytes=new Uint8Array(64*64*4);
  for(let i=0;i<4096;i++){
    const rad=Math.hypot((i%64-31.5)/32,(Math.floor(i/64)-31.5)/32);
    bytes.set([255,255,255,Math.round(255*fade(.996,.33,rad)**1.4)],i*4);
  }
  const haze=kit.own(new T.DataTexture(bytes,64,64));
  haze.magFilter=haze.minFilter=T.LinearFilter;haze.needsUpdate=true;
  const texture=kit.own(new T.MeshBasicMaterial({map:haze,color:0x3e162a,transparent:true,depthWrite:false,opacity:.46}));
  return (p,x,z,w,d=w)=>{
    const blur=kit.mesh(p,new T.PlaneGeometry(w,d),texture,x,.00013,z,false);
    blur.rotation.x=-half;blur.receiveShadow=false;
  };
}
function confetti(parent,kit){
  const r=rng(62998),colors=[0xd62743,0x247684,0xcf902a,0xfbd453,0xee8364];
  const positions=[];
  while(positions.length<96){
    const x=r.range(-.59,.56),z=r.range(-.535,.19);
    if(Math.hypot(x,z)<.139||Math.hypot(x+.052,z+.286)<.17||
      x<-.144&&x>-.277&&z>-.08||x>.107&&x<.24&&z>-.13)continue;
    positions.push([x,z]);
  }
  const bits=new T.BoxGeometry(.0049,.00068,.011);
  kit.repeat(parent,bits,0xffffff,positions.length,(o,i)=>{
    const [x,z]=positions[i];
    o.position.set(x,.00061,z);o.rotation.y=r()*TAU;
    o.scale.z=r.range(.51,1.08);
    return r.pick(colors);
  }).name='Paper confetti';
  for(const [x,z,color] of [[.282,-.114,0x37978d],[-.34,.147,0xe9545d],[-.451,-.224,0xffbe4d]]){
    const loop=[];
    for(let i=0;i<35;i++){
      const a=i/3;
      loop.push([x+i*.00243,.0072-.006*Math.cos(a),z+.0058*Math.sin(a)+Math.cos(a*.42)*.0037]);
    }
    const curl=kit.tube(parent,color,loop,.00125,56,6);
    curl.name='Gift ribbon';
  }
}
export function birthdayTable(root,kit){
  const table=group(root,0,0,0,0,'The picnic table');
  picnicTable(table,kit);napkin(table,kit);
  cup(table,kit,-.303,-.133,0x478995,-.29);
  cup(table,kit,.347,-.348,0xe8795c,.66);
  gift(table,kit,-.569,-.391,.117,0x3c9d9e,0xffcc62);
  gift(table,kit,.552,-.409,-.183,0xffc16a,0xb2374e);
  const shade=shadowKit(kit);
  shade(table,0,0,.348);
  shade(table,-.051,-.286,.394);
  shade(table,-.303,-.133,.112);
  shade(table,.347,-.348,.113);
  shade(table,-.209,.031,.189,.258);
  shade(table,.552,-.409,.37,.33);
  shade(table,-.569,-.391,.37,.33);
  confetti(table,kit);
  return table;
}

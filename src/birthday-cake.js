import * as T from 'three/webgpu';
import {group,Surface,TAU,rng,fade,mix,V} from './lib.js';

function turn(cols,rows,shape){
  const g=new Surface();
  for(let j=0;j<=rows;j++){
    const t=j/rows;
    for(let i=0;i<=cols;i++){
      const a=TAU*i/cols;
      const [r,y,tone=1,x=0,z=0]=shape(a,t,j);
      const n=g.vert(r*Math.sin(a)+x,y,r*Math.cos(a)+z,i/cols,t,tone);
      if(i&&j)g.quad(n-cols-2,n-cols-1,n,n-1);
    }
  }
  const geometry=g.geometry();
  const n=geometry.attributes.normal,a=V(),b=V();
  for(let row=0;row<=rows;row++){
    const first=row*(cols+1),last=first+cols;
    a.fromBufferAttribute(n,first).add(b.fromBufferAttribute(n,last)).normalize();
    n.setXYZ(first,a.x,a.y,a.z);n.setXYZ(last,a.x,a.y,a.z);
  }
  return geometry;
}
export function pipe(){
  return turn(52,18,(a,t)=>{
    const curl=a+t*1.89;
    const ridge=Math.pow(.5+.5*Math.cos(curl*7+.41*Math.sin(curl*7)),.8);
    const barrel=Math.sin(Math.PI*t)**.36*(1.49-.89*t)*(.787+.219*ridge);
    return [barrel,t,(.64+.36*ridge**.42)*(.72+.28*t),.13*t*t+.17*t**6,-.14*t*t];
  });
}
function fruit(){
  return turn(32,22,(a,t)=>{
    const h=Math.sin(Math.PI*(t-.5)),w=Math.cos(Math.PI*(t-.5));
    const dimple=fade(.71,1,h)*Math.exp(-2.1*w*w);
    const shade=.53+.455*t-.2*dimple;
    return [w*(1+.02*Math.sin(3*a)+.037*h),h-.193*dimple,shade];
  });
}
export function birthdayCake(root,kit,plain=false){
  const {own,mat,mesh,spin,ring,repeat,tube}=kit;
  const cake=group(root,0,0,0,0,'Birthday cake');
  const r=rng(32224);
  const china=own(new T.MeshPhysicalMaterial({color:0x74c4b9,roughness:.282,clearcoat:.62}));
  const milk=mat(0xfff0d6,.51),gold=mat(0xeab151,.32,.41);
  const piped=own(new T.MeshStandardMaterial({color:0xffedd4,vertexColors:true,roughness:.62}));
  const base=spin(cake,china,[[.0001,.0002],[.081,.0002],[.085,.002],[.085,.004],
    [.079,.008],[.063,.009],[.042,.012],[.032,.019],[.029,.025],[.033,.03],
    [.051,.036],[.136,.043],[.161,.0435],[.171,.0464],[.173,.0488],[.17,.0519],
    [.146,.053],[.00001,.053]],112);
  base.name='Pressed glass cake stand';
  ring(cake,gold,0,.048,0,.1723,.0011,128);
  ring(cake,gold,0,.0064,0,.081,.001);
  ring(cake,milk,0,.052,0,.1607,.00175);
  // Subtle knife marks in the buttercream. Keep the outer turned edge
  // broad enough to catch the same low grazing light as the candles.
  const butter=turn(172,42,(a,t)=>{
    const y=.052+.141*t;
    const ripples=Math.sin(t*58+Math.sin(a*3.0)+1.4*Math.cos(a))*Math.sin(t*17+a);
    const rad=.1379+.00048*Math.sin(a*6+.53*t)+.00068*ripples-.003*(1-fade(0,.067,t));
    const shade=(.95+.05*ripples)*(.69+.31*fade(.04,.14,t))*(1-.26*fade(.72,.94,t));
    return [rad,y,shade];
  });
  const pink=own(new T.MeshStandardMaterial({color:0xffb4a6,vertexColors:true,roughness:.61}));
  mesh(cake,butter,pink).name='Hand-smoothed buttercream';
  // Pour the top in a single connected sheet. Each run ends in a
  // rounded bead at a slightly different height on the warm sponge.
  const top=turn(288,19,(a,t,j)=>{
    const f=a*19+.69*Math.cos(5*a)+.34*Math.sin(7*a);
    const drop=(.5+.5*Math.sin(f))**2.54;
    const low=.177-.0031*Math.sin(9*a)-(.019+.015*Math.cos(7*a))*drop;
    if(j===0)return [.13695,low+.0017,.66];
    if(j===1)return [.1391,low+.00044,.82];
    if(j===2)return [.14024,low+.00152,.91];
    if(j<9)return [.1406, mix(low+.0017,.193,(j-2)/6),.95];
    const lip=[[.1397,.196],[.1381,.1981],[.1338,.1995],[.129,.2],
      [.1198,.2],[.096,.19967],[.079,.19957],[.062,.19981],[.034,.19972],[.015,.19996],[0,.2]][j-9];
    const shade=1-.31*Math.exp(-(((lip[0]-.115)/.016)**2))-.22*fade(.031,.007,lip[0]);
    return [lip[0],lip[1]+.00023*Math.cos(a*5)*fade(.028,.097,lip[0]),shade];
  });
  mesh(cake,top,piped).name='Vanilla glaze';
  const cream=pipe();
  repeat(cake,cream,piped,14,(o,i,a)=>{
    a+=TAU/14;
    const filled=!plain&&i%2===0;
    o.position.set(.115*Math.sin(a),.197,.115*Math.cos(a));
    o.scale.set(.0186,filled?.0191:i===13?.017:.0297,.0186);
    o.rotation.y=a+.26*Math.sin(i*62);
  }).name='Piped buttercream rosettes';
  if(!plain){
    const gloss=own(new T.MeshPhysicalMaterial({color:0xe7192d,vertexColors:true,roughness:.247,
      clearcoat:.82,clearcoatRoughness:.15}));
    const cherry=fruit();
    repeat(cake,cherry,gloss,7,(o,i)=>{
      let a=i*TAU/7;
      a+=TAU/14;
      o.position.set(.114*Math.sin(a),.2225,.114*Math.cos(a));
      o.rotation.z=.27*Math.sin(4*a);
      o.scale.set(.013,.0128,.01268);
    }).name='Sour cherries';
    // Leave the centre flame and the icing clear.
    for(let i=0;i<7;i++){
      const a=(i+.5)*TAU/7,x=.114*Math.sin(a),z=.114*Math.cos(a);
      const bend=(i%2?1:-1)*r.range(.009,.018);
      const h=r.range(.012,.021);
      tube(cake,mat(0x626523,.6),[[x,.229,z],[x+bend*.15,.236,z],[x+bend*.47,.234+h*.77,z+.003],
        [x+bend,.234+h,z+.0037]],.00075,16,5);
    }
  }
  repeat(cake,cream,piped,42,(o,i,a)=>{
    o.position.set(.1385*Math.sin(a),.0525,.1385*Math.cos(a));
    o.rotation.y=a;o.rotation.x=.18;
    o.scale.set(.0105,.0148,.0095);
  });
  // A short row of looped piping and candied pearls catches the sun.
  const thread=mat(0xe4444a,.52),pearls=mat(0xffd585,.39,.09),loops=[];
  for(let i=0;i<160;i++){
    const a=i*TAU/160,u=.5-.5*Math.cos(10*a);
    loops.push(V(.1387*Math.sin(a),.137-.036*u**.71,.1387*Math.cos(a)));
  }
  tube(cake,thread,loops,.0021,240,7,true);
  repeat(cake,new T.SphereGeometry(.0044,10,8),pearls,10,(o,i,a)=>{
    o.position.set(.139*Math.sin(a),.137,.139*Math.cos(a));
  });
  const colors=[0xe13439,0xd78931,0x2c898f,0xc33753,0xffc252];
  repeat(cake,new T.CapsuleGeometry(.00123,.0035,3,7),mat(0xffffff,.55),69,(o,i)=>{
    const a=i*2.39996,rad=r.range(.027,.090);
    o.position.set(rad*Math.sin(a),.2005,rad*Math.cos(a));
    o.rotation.set(Math.PI/2,r()*TAU,0,'YXZ');
    o.scale.setScalar(r.range(.79,1.09));
    return r.pick(colors);
  }).name='A pinch of sprinkles';
  const socket=mesh(cake,cream,piped,0,.197,0);
  socket.scale.set(.0124,.0135,.0124);
  return cake;
}

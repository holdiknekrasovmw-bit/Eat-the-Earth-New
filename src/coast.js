import {scenery} from './scenery.js';
import {mix} from './lib.js';
import {jetty} from './jetty.js';
const red=0xf03623,blue=0x1687bc,cream=0xfaf5df,amber=0xffac17,slate=0x173752,white=0xfffff8,teal=0x15b3a5;
const {sin,PI}=Math;
// Two curved skins and a stitched edge let a cut go cleanly through the
// cloth from either direction. Share each pair of points across panels.
function sail(surface,p,side,panels,paint){
  const fore=side>0,cols=5,rows=9,stride=2*(cols+1);
  const wall=(a,b)=>fore?surface.quad(a,b,b+1,a+1):surface.quad(b,a,a+1,b+1);
  for(let j=0;j<=rows;j++){
    const v=j/rows;
    const dyed=fore?j===1||j===2||panels>1&&j===3:panels===2&&j>=4&&j<=7||panels===1&&(j===5||j===6);
    const c=dyed?paint:j%2?white:cream;
    for(let i=0;i<=cols;i++){
      const u=i/cols;
      const x=.103+side*((fore?.032:.007)+u*(fore?.645:.811)*(1-.971*v));
      const y=mix(fore?.311:.47,fore?1.707:1.855,v)+.071*(1-v)*u;
      const z=(1-v)*((fore?.006:.154)*u+.182*sin(u*PI));
      const k=p.vertex(x,y,z-.008,c,.9);
      p.vertex(x,y,z+.008,c);
      if(i&&j){
        const a=k-stride-2,b=k-stride,d=k-2,t=fore?1:0,s=1-t;
        surface.quad(a+t,b+t,k+t,d+t);
        surface.quad(a+s,d+s,k+s,b+s);
      }
      if(i&&j===0)wall(k-2,k);
      if(i&&j===rows)wall(k,k-2);
      if(j&&i===0)wall(k,k-stride);
      if(j&&i===cols)wall(k-stride,k);
    }
  }
}
function sloop(kit,x,z,a,size,paint,panels,moored=false){
  const p=kit.place(x,z,a,size);
  const done=p.structure('Sloop','birthday',.216,.364);
  const {box,beam,lathe,vertex,join}=p;
  const {surface,rand}=kit;
  const line=[[-.704,-.16],[-.704,.16],[-.361,.249],[.167,.228],[.56,.122],[.844,0],[.56,-.122],[.167,-.228],[-.361,-.249]];
  for(const [h,w,c] of [[-.096,.81,slate],[.105,.974,paint],[.126,.993,cream],[.145,1,cream],[.19,1.009,paint],[.204,1.014,slate]]){
    const k=surface.pos.length/3;
    for(const [x,z] of line)vertex(x*w,h+.047*x*x,z*w,c);
    if(h>0)join(k-line.length,line.length,false);else p.cap(k,line.length);
  }
  // Sweep the gunwale all the way to the cabin roof. Separate window,
  // roof and deck boxes would leave three false bottoms in the middle.
  const cabin=[[-1,-.79],[-1,.79],[-.85,.99],[.54,1],[.91,.77],[1,0],[.91,-.77],[.54,-1],[-.85,-.99]];
  for(const [y,w,d,c] of [[.212,.326,.174,0xf7bb68],[.247,.311,.169,cream],
    [.26,.239,.126,cream],[.265,.237,.126,slate],[.339,.22,.119,0x326888],
    [.345,.25,.137,slate],[.382,.25,.137,white],[.392,.231,.122,cream]]){
    const k=surface.pos.length/3;
    for(const [x,z] of cabin)vertex(-.113+x*w,y,z*d,c);
    join(k-cabin.length,cabin.length,y===.392);
  }
  box(-.54,.241,0,.179,.051,.239,slate);
  for(const s of [-1,1]){
    for(const u of [-.255,-.113,.031])box(u,.302,.124*s,.016,.085,.016,cream);
    beam([-.572,.207,s*.178],[.186,.213,s*.204],.026,.027,0xffde8c);
    beam([.186,.213,s*.204],[.765,.239,s*.028],.022,.021,0xffde8c);
  }
  lathe(.105,0,[[.334,.022],[1.976,.014]],0xb78555,7);
  const flag=surface.pos.length/3;
  for(const s of [-.007,.007]){
    vertex(.104,1.978,s,red);vertex(-.255,1.917,.047+s,red);vertex(.104,1.84,s,red);
  }
  p.cap(flag,3);join(flag,3);
  if(moored){
    // Stowed sail, lines, pewter guard rails and hanging fenders.
    lathe(.105,0,[[.39,.035],[.46,.049],[1.12,.03],[1.19,.021]],cream,10);
    for(const y of [.48,.71,.94])lathe(.105,0,[[y,.048],[y+.022,.048]],slate,10);
    box(-.165,.405,0,.181,.027,.133,slate);
    box(-.165,.421,0,.153,.012,.112,0x368bbe);
    for(const s of [-1,1]){
      beam([.105,1.21,0],[-.471,.225,.206*s],.009,.009,cream);
      for(const u of [-.483,.121]){
        lathe(u,.25*s,[[.015,.013],[.036,.033],[.14,.033],[.163,.012]],white,9);
        beam([u,.16,s*.25],[u,.325,s*.197],.012,.012,slate);
        beam([u,.219,s*.194],[u,.326,s*.197],.016,.016,cream);
      }
      beam([-.483,.324,s*.197],[.121,.324,s*.197],.017,.017,cream);
      beam([.121,.324,s*.197],[.702,.325,s*.026],.014,.014,cream);
      beam([.702,.325,s*.026],[.702,.225,s*.026],.013,.013,cream);
    }
    done();return;
  }
  beam([-.687,.455,.144],[.109,.466,0],.029,.029,slate);
  beam([.111,1.738,0],[.764,.23,0],.012,.012,cream);
  for(const side of [-1,1])sail(surface,p,side,panels,paint);
  done();
  for(const s of [-1,1]){
    let last;
    for(let j=0;j<=24;j++){
      const t=j/24,u=.638-2.76*t,z=s*(.125+.72*t**.74+rand.range(-.027,.026));
      const k=vertex(u,-.028,z,0x4db9ca);
      vertex(u,.036*(1-t*.93)+.0035,z+s*rand.range(.04,.104),0xf4fbfa);
      vertex(u,-.033,z+s*.178,0xa1e8ed);
      if(last!=null){surface.quad(last,k,k+1,last+1);surface.quad(last+1,k+1,k+2,last+2)}
      last=k;
    }
  }
}
export function sailing(scene,land){
  const kit=scenery(land,78251);
  // Preserve the wake generator's sequence and the original boat order.
  const paint=Array.from({length:27},()=>kit.rand.pick([0xd0a270,0xb58e5d,0xd4a572]));
  for(const [x,z,a,size,color,panels,moored] of [
    [3.913,42.167,.131,.523,blue,0,true],[9.1,48.189,1.259,.729,red,2],
    [15.802,56.237,.243,1.156,teal,1],[22.366,54.98,2.747,.969,red,1],
    [31.077,55.73,-.52,.891,amber,2],[26.971,64.46,.371,.832,blue,0],
    [13.125,69.276,2.122,.78,amber,1],[-8.53,45.156,.17,.886,teal,2],
    [-17.594,53.347,-.39,.847,red,1],[-30.34,46.3,1.851,.75,amber,0],
    [-4.05,59.3,-.72,.88,red,1],[-47.7,49.85,.252,1.086,red,1],
    [47.51,49.6,-.466,.875,red,1],[43.589,43.535,-1.232,.79,teal,0],
    [56.822,56.27,.939,1.111,blue,0],[13.113,-64.823,.33,.649,red,2],[10.021,-67.971,2.41,.58,blue,0]
  ])sloop(kit,x,z,a,size,color,panels,moored);
  jetty(kit,paint);
  kit.finish(scene,'Bay water');
}

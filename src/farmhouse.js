import {tint} from './lib.js';
const {PI}=Math;
const cream=0xffefd0,white=0xfff9e6,navy=0x20364c,wood=0x885434;

function pane(p,x,y,z,w,h){
  const a=x-w/2,b=x+w/2,l=y-h/2,t=y+h/2;
  p.panel('glass',white,[[a,l,z,0,0],[b,l,z,1,0],[b,t,z,1,1],[a,t,z,0,1]]);
}
export function sash(p,x,y,z,w,h,trim=white,shutters=null){
  const {box}=p;
  // A deep reveal, apron and drip cap surround the reflected skyline.
  box(x,y-.006,z,w+.049,h+.069,.023,0x714235);
  box(x,y,z+.012,w+.039,h+.043,.029,trim);
  box(x,y,z+.024,w+.008,h+.008,.016,navy);
  pane(p,x,y,z+.034,w,h);
  const n=w>.16?3:2;
  for(let j=1;j<n;j++)box(x+w*(j/n-.5),y,z+.035,.008,h+.007,.012,cream);
  box(x,y+.023*h,z+.038,w+.007,.012,.016,trim);
  box(x,y-.5*h-.018,z+.021,w+.068,.027,.062,trim);
  box(x,y+.5*h+.021,z+.02,w+.062,.013,.053,cream);
  if(shutters)for(const sign of [-1,1]){
    const u=x+sign*(.685*w+.027);
    box(u,y,z+.01,.34*w,h+.028,.029,tint(shutters,.67));
    for(let i=-4;i<=4;i++)box(u,y+h*i*.107,z+.026,w*.271,.016,.012,tint(shutters,1.16));
    for(const t of [-1,1])box(u,y+t*h*.497,z+.026,.341*w,.019,.014,shutters);
  }
}

// Each exposed board has a projecting lower edge and a tucked-in top.
// Rotate the grain for the full-height boards and battens on a barn.
function siding(p,w,h,paint,barn){
  const lo=barn?.026:.052,top=h+.009;
  if(barn){
    const n=Math.round(w/.087);
    for(let i=0;i<n;i++){
      const a=w*(i/n-.5),b=w*((i+1)/n-.5),v=(i%12)/12,t=v+1/12;
      p.panel('wood',paint,[[a,lo,0,0,v,.72],[b,lo,0,0,t,.72],[b,top,0,1,t],[a,top,0,1,v]]);
      if(i)p.box(a,(lo+top)/2,.004,.014,top-lo,.017,tint(paint,1.29));
    }
  }else for(let i=0;i<12;i++){
    const y=lo+(top-lo)*i/12,t=y+(top-lo)/12,v=i/12,b=v+1/12;
    const edge=i===11?.72:1;
    p.panel('wood',paint,[[-w/2,y,.008,0,v],[w/2,y,.008,1,v],[w/2,t,0,1,b,edge],[-w/2,t,0,0,b,edge]]);
    p.polygon([[-w/2,y,0],[w/2,y,0],[w/2,y,.008],[-w/2,y,.008]],paint,.57);
  }
  p.box(0,top-.014,.009,w,.048,.031,tint(paint,.58));
  p.box(0,lo+.003,.011,w,.022,.027,cream);
}

// A folded sheet spans the whole slope between a pair of purlins.
// The raised ribs lie directly above the folded seams in the finish.
function pitch(p,rise,fall,span,roof,metal,small=false){
  const [a,high]=rise,[b,low]=fall;
  const steps=metal?1:small?3:8;
  const at=(x,t,y=0)=>[x,high+(low-high)*t+y,a+(b-a)*t];
  const {panel,polygon,beam}=p;
  const tile=metal?'zinc':'slate',width=small?.25:1;
  for(let j=0;j<steps;j++){
    const u=j/steps,v=(j+1)/steps,h=metal?.031:.038;
    const lo=small?1-(j+1)/8:1-v,hi=small?1-j/8:1-u;
    panel(tile,roof,[
      [...at(-span,v,h),0,lo,1.19],[...at(span,v,h),width,lo,1.19],
      [...at(span,u,.031),width,hi,metal?1.04:.94],[...at(-span,u,.031),0,hi,metal?1.04:.94]
    ]);
    if(!metal)polygon([at(-span,v,.031),at(span,v,.031),at(span,v,h),at(-span,v,h)],roof,.66);
  }
  polygon([at(-span,0,-.028),at(span,0,-.028),at(span,1,-.028),at(-span,1,-.028)],roof,.41);
  for(const side of [-1,1]){
    const x=side*span;
    const end=[at(x,0,-.028),at(x,1,-.028),at(x,1,.031),at(x,0,.031)];
    polygon(side>0?end.reverse():end,cream);
    beam(at(x,0),at(x,1),.029,.062,cream);
    beam(at(x,0,.034),at(x,1,.034),.036,.013,tint(roof,1.36));
  }
  if(metal)for(let j=1;j<16;j++){
    const x=span*(j/8-1);
    beam(at(x,0,.034),at(x,1,.034),.011,.014,tint(roof,1.78));
  }
}

export function gable(p,w,d,wall,ridge,paint,roof,type='house'){
  const barn=type==='barn',small=type==='dormer',span=d/2+.09;
  const top=barn?[[0,ridge],[w*.374,wall+.296],[w*.552,wall-.026]]:
                 [[0,ridge],[w*.581,wall-.049]];
  const [a,h]=top.at(-2),[b,y]=top.at(-1);
  const eave=y+(h-y)*(b-w/2)/(b-a);
  const edge=[...top.slice(0,-1),[w/2,eave],[w/2,wall]];
  const gable=[...edge,...edge.slice(1).reverse().map(([x,y])=>[-x,y])].reverse();
  for(const side of [-1,1]){
    const end=p.child(0,side*d/2,side<0?PI:0),slope=p.child(0,0,-side*PI/2);
    if(small){
      end.box(0,wall/2,-.012,w,wall,.024,paint);
      slope.box(0,wall/2,w/2-.012,d,wall,.024,paint);
    }else{
      siding(end,w,wall,paint,barn);
      siding(slope.child(0,w/2),d,wall,paint,barn);
    }
    end.panel('wood',paint,gable.map(([x,y])=>{
      const u=x/w+.5,v=(y-wall)/(ridge-wall);
      return [x,y,0,barn?v:u,barn?u:v,.92-.15*v];
    }));
    for(const s of [-1,1])end.box(s*(w/2-.009),wall/2,.006,.053,wall+.049,.063,cream);
    end.box(0,wall,.02,w+.045,.045,.043,cream);
    for(let j=1;j<top.length;j++)pitch(slope,top[j-1],top[j],span,roof,barn,small);
    slope.box(0,y-.007,b,2*span+.028,.077,.039,cream);
    if(!small){
      // Shadow under the eaves, rafter tails and a zinc rain gutter.
      slope.box(0,eave-.039,w/2,d,.069,.031,tint(paint,.54));
      for(let j=-5;j<=5;j++)slope.beam([d*j/11,y-.015,b-.002],[d*j/11,y+.054,w/2-.024],.031,.034,cream);
      slope.box(0,y+.022,b+.019,2*span,.032,.036,0x64788b);
      slope.box(0,y+.038,b+.029,2*span,.009,.025,0x98acba);
      const x=d*.463;
      slope.beam([x,y+.021,b+.022],[x,y-.059,w/2+.022],.021,.022,0x778d9b);
      slope.lathe(x,w/2+.022,[[.031,.013],[y-.056,.013]],0x8496a1,8);
      for(const level of [.099,y-.081])slope.box(x,level,w/2+.018,.041,.012,.039,navy);
    }
  }
  const n=small?4:barn?1:14;
  for(let k=0;k<n;k++){
    const t=(span+.021)*2/n,u=(k-n/2)*t;
    p.beam([0,ridge+.035,u],[0,ridge+(barn?.035:.044),u+t],.092,.039,tint(roof,k%2?1.37:1.22));
  }
}

function door(f,paint){
  const {box,lathe}=f;
  box(0,.302,.013,.303,.488,.036,0x744032);
  box(0,.303,.027,.282,.473,.04,cream);
  box(0,.295,.047,.223,.455,.025,paint);
  box(0,.403,.059,.163,.158,.009,navy);
  pane(f,0,.403,.065,.149,.146);
  for(const s of [-1,1]){
    box(.026*s,.403,.066,.009,.148,.009,cream);
    box(.049*s,.208,.061,.077,.15,.011,tint(paint,.61));
    box(.049*s,.208,.067,.062,.132,.01,tint(paint,.96));
  }
  box(0,.403,.067,.15,.009,.009,cream);
  box(0,.544,.035,.33,.023,.086,white);
  box(.083,.297,.065,.022,.046,.018,navy);
  lathe(.083,.076,[[.287,.005],[.293,.013],[.304,.013],[.31,.005]],0xffb738,7);
  box(.183,.421,.03,.041,.092,.044,navy);
  box(.183,.426,.055,.036,.057,.028,0xffdb85);
  box(.183,.461,.052,.061,.013,.05,navy);
}

function chimney(p){
  const q=p.child(-.492,-.163),{box}=q;
  for(let j=0;j<4;j++){
    const face=q.child(0,0,j*PI/2),w=.087;
    face.panel('brick',white,[[-w,.775,w,0,0],[w,.775,w,.25,0],[w,1.146,w,.25,1],[-w,1.146,w,0,1]]);
  }
  box(0,1.111,0,.192,.023,.192,0x7d3728);
  box(0,1.142,0,.215,.045,.215,0xc98263);
  box(0,1.169,0,.197,.018,.197,0xf4c198);
  for(const x of [-.043,.043]){
    q.lathe(x,0,[[1.173,.038],[1.22,.032],[1.224,.04],[1.239,.04]],0x99402a,10);
    q.lathe(x,0,[[1.237,.033],[1.24,.032]],0x302132,10);
  }
}

export function farmhouse(p,paint,roof,shutters){
  const {child,box,beam}=p;
  gable(child(0,0,PI/2),.871,1.419,.661,1.031,paint,roof);
  box(0,-.163,0,1.49,.462,.917,0x897a72,false);
  for(const side of [-1,1]){
    const g=child(.71*side,0,-side*PI/2);
    sash(g,0,.81,.007,.135,.128,cream);
    for(const sign of [-1,1])sash(g,.205*sign,.393,.008,.173,.236);
    const front=child(0,.437*side,side<0?PI:0);
    for(const sign of [-1,1])sash(front,sign*.431,.399,.003,.191,.254,white,shutters);
    door(front,shutters);
    const dormer=child(side*.36,.222,0,.263,.762);
    gable(dormer,.817,.576,.618,.966,cream,roof,'dormer');
    sash(p,side*.36,.868,.30,.122,.108);
  }
  // A sloping standing-seam porch roof above the landing.
  pitch(p,[.304,.75],[.87,.603],.478,roof,true);
  box(0,.596,.868,.986,.054,.035,cream);
  box(0,.606,.798,.958,.067,.046,shutters);
  box(0,.038,.647,.85,.122,.388,wood);
  box(0,-.023,.897,.634,.115,.134,0xa6907d);
  box(0,.044,.883,.671,.034,.121,0xcbb7a0);
  box(0,.087,.845,.864,.039,.019,tint(wood,1.21));
  for(let i=-4;i<=4;i++)box(i*.091,.101,.652,.087,.012,.373,tint(wood,i%2?1.28:1.15));
  for(const sign of [-1,1]){
    const x=.39*sign;
    p.lathe(x,.794,[[.155,.029],[.24,.024],[.255,.029],[.268,.022],[.515,.019],[.548,.028],[.6,.027]],white,8);
    box(x,.165,.794,.064,.128,.064,cream);
    box(x,.231,.794,.07,.021,.07,white);
    box(x,.564,.794,.073,.031,.075,cream);
    beam([x,.456,.794],[.26*sign,.588,.794],.026,.025,white);
    beam([x,.456,.794],[x,.616,.611],.026,.025,white);
    box(x,.26,.62,.043,.032,.328,white);
    box(x,.124,.62,.031,.02,.328,cream);
    for(let i=0;i<5;i++)box(x,.183,.501+.056*i,.014,.134,.014,cream);
  }
  chimney(p);
}

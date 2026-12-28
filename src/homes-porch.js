import {group,box,eased,cyl,pipe,sphere,beam,sheet,quad,finish,leanRoof,ridgeRoof,clap,PI,half} from './homes-forms.js';
import {metal,paint,plain,randFrom} from './homes-surfaces.js';
import {vent} from './homes-detail.js';
const stone=0xd6cfc5, espresso=0x6d4b40;

function leafSpray(p,x,y,z,r,seed,bloom) {
  const rand=randFrom(seed), hues=[0x36673c,0x669438,0x91b93c], sheets=hues.map(()=>sheet());
  for(let i=0;i<36;i++){
    const m=sheets[i%3],u=rand()*PI*2,dx=Math.cos(u),dz=Math.sin(u);
    const l=r*(.25+rand()*1.45),h=r*(.32+rand()*.84),w=r*(.054+rand()*.21);
    const section=(u,v,wid)=>[x+dx*l*u-dz*wid,y+v,z+dz*l*u+dx*wid];
    const root=[x,y,z],tip=[x+dx*l,y+h-l*l/r*.324,z+dz*l];
    for(let s of [-1,1]){
      const a=section(.316,h*.855,w*s),b=section(.74,h-l*l/r*.059,w*.568*s);
      quad(m,root,a,b,tip);quad(m,tip,b,a,root);
    }
  }
  sheets.forEach((m,i)=>finish(p,m,plain(hues[i])));
  if(!bloom)return;
  const flowers=sheet(),hearts=sheet(),stems=sheet();
  for(let i=0;i<13;i++){
    const a=rand()*PI*2, dx=Math.sin(a),dz=Math.cos(a),l=r*(1+rand())*.62;
    const pt=[x+l*dx,y+r*(.55+rand()*.78),z+l*dz],size=r*(.17+rand()*.11);
    const root=[x+.33*dx*l,y,z+.33*dz*l],tip=pt.map((v,j)=>v+[dz*.006,0,-dx*.006][j]);
    const start=root.map((v,j)=>v+[dz*.008,0,-dx*.008][j]);
    quad(stems,root,start,tip,pt);quad(stems,pt,tip,start,root);
    const petal=(ang,f)=>[pt[0]+size*(Math.sin(ang)*dz+Math.cos(ang)*dx*.54)*f,pt[1]-size*Math.cos(ang)*.74*f,pt[2]+size*(Math.cos(ang)*dz*.54-Math.sin(ang)*dx)*f];
    for(let j=0;j<6;j++){
      const t=PI*j/3;
      quad(flowers,pt,petal(t-.52,.62),petal(t,1),petal(t+.52,.62));
      quad(flowers,pt,petal(t+.52,.62),petal(t,1),petal(t-.52,.62));
    }
    const st=pt.map((v,j)=>v+[dx*.012,.014,dz*.012][j]),a0=petal(0,.27),a1=petal(half,.27),a2=petal(PI,.27),a3=petal(PI*1.5,.27);
    quad(hearts,st,a0,a1,a2);quad(hearts,st,a2,a3,a0);
  }
  finish(p,flowers,plain(bloom));finish(p,hearts,plain(0xffc352));finish(p,stems,plain(0x396531));
}

function urn(p,x,y,z,r,c,seed,bloom){
  const q=group(p,x,y,z);
  cyl(q,0,r*.083,0,r*.84,r*.166,c,r*.919,15);
  cyl(q,0,r*.761,0,r*.714,r*1.44,c,r,15);
  cyl(q,0,r*1.33,0,r*1.07,r*.302,c,r*1.11,15);
  cyl(q,0,r*1.49,0,r*.967,.015,espresso,r*.967,15);
  leafSpray(q,0,r*1.49,0,r,seed,bloom);
}
function basket(p,x,y,z,bloom,seed){
  const q=group(p,x,y,z),rope=0x534238,ceramic=paint(0xc17248);
  cyl(q,0,-.043,0,.055,.086,rope);
  const r=.232;
  for(let i=0;i<3;i++){
    const a=i*PI*2/3;
    pipe(q,[0,-.052,0],[Math.cos(a)*r,-.683,Math.sin(a)*r],.008,rope,5);
  }
  cyl(q,0,-.727,0,.123,.165,ceramic,r,16);
  cyl(q,0,-.682,0,r,.056,ceramic,r+.012,16);
  cyl(q,0,-.644,0,r-.013,.026,espresso,r-.018,14);
  leafSpray(q,0,-.636,0,.236,seed,bloom);
  const rando=randFrom(seed+19),leaves=sheet();
  for(let i=0;i<9;i++){
    const a=i*2.233,dx=Math.cos(a),dz=Math.sin(a);
    const start=[.147*dx,-.606,.147*dz],len=.178+rando()*.273;
    const end=[.269*dx,-.611-len,.269*dz];
    const mid=[dx*.277,-.617,dz*.277];
    pipe(q,start,mid,.006,0x456433,4);pipe(q,mid,end,.005,0x416830,4);
    for(let j=0;j<9;j++){
      const y=-.621-len*j*.1,side=j%2?.064:-.066;
      const points=[[dx*.269,y,.269*dz],[dx*.311,y-.033,.311*dz],[dx*.288-dz*side,y-.078,.288*dz+dx*side],[dx*.269-dz*side,y-.024,.269*dz+dx*side]];
      quad(leaves,...points);quad(leaves,...points.reverse());
    }
  }
  finish(q,leaves,plain(0x6d9c32));
}
function chimes(p,x,y,z){
  const q=group(p,x,y,z),bronze=metal(0xb37c39),wood=0x734631;
  cyl(q,0,-.104,0,.012,.208,wood,.012,6);
  cyl(q,0,-.204,0,.106,.036,wood,.093,15);
  cyl(q,0,-.431,0,.006,.448,wood,.006,6);
  for(let i=0;i<6;i++){
    const a=i*PI/3,dx=.074*Math.cos(a),dz=.074*Math.sin(a),len=.272+i*.034;
    cyl(q,dx,-.271,dz,.003,.134,wood,.003,4);
    cyl(q,dx,-.319-len*.5,dz,.016,len,bronze,.016,8);
  }
  cyl(q,0,-.46,0,.052,.028,wood,.052,10);
  box(q,0,-.722,0,.084,.084,.013,paint(0x358486)).rotation.z=PI*.25;
}
function swing(p,x,y,z,h,theme){
  const q=group(p,x,y,z),c=theme.trim,chain=metal(0x605844),w=1.742;
  for(let j=0;j<6;j++)eased(q,0,.432,(j-2.5)*.104,w,.061,.097,c);
  for(let j=-7;j<=7;j++){
    const a=.548+.063*Math.cos(j*.47);
    eased(q,.106*j,.442+.5*a,-.337,.094,a,.059,c).rotation.x=-.208;
  }
  box(q,0,.601,-.351,w,.059,.068,c);
  box(q,0,.382,.266,w,.086,.073,c);
  for(let s of [-1,1]){
    const xx=.821*s;
    box(q,xx,.387,0,.072,.094,.614,c);
    box(q,xx,.528,.264,.072,.312,.069,c);
    eased(q,xx,.711,.019,.126,.063,.681,c,.017);
    const eye=[.901*s,h,.015],joint=[.901*s,.962,.015];
    pipe(q,joint,eye,.013,chain,7);
    pipe(q,joint,[.878*s,.412,.27],.011,chain,6);
    pipe(q,joint,[.878*s,.546,-.264],.011,chain,6);
    for(let y=.981;y<h;y+=.043)box(q,.901*s,y,.015,.034,.02,.026,chain);
    const pillow=group(q,s*.537,.712,-.083,-s*.221);
    pillow.rotation.x=-.305;
    eased(pillow,0,0,0,.389,.369,.154,s===1?theme.cushion:theme.shutter,.064);
    for(let u of [-1,0,1])sphere(pillow,u*.074,0,.075,.011,.011,.006,c);
  }
  eased(q,0,.519,.029,1.534,.114,.497,theme.cushion,.046);
  for(let j=-6;j<=6;j++)box(q,.109*j,.576,.024,.021,.006,.413,0xfaecd0);
}
function topiary(p,x,y,z,seed){
  const q=group(p,x,y,z),pot=paint(0x566068);
  cyl(q,0,.042,0,.181,.088,pot,.176,12);
  cyl(q,0,.143,0,.119,.184,pot,.089,12);
  cyl(q,0,.281,0,.089,.158,pot,.228,16);
  cyl(q,0,.385,0,.241,.065,pot,.228,16);
  cyl(q,0,.421,0,.211,.014,espresso,.211,15);
  cyl(q,0,.601,0,.029,.372,espresso,.031,8);
  sphere(q,0,.813,0,.247,.278,.247,0x3e683b);
  const r=randFrom(seed);
  for(let i=0;i<26;i++){
    const a=i*2.39996,v=(i+.5)/13-1,d=.214*Math.sqrt(1-v*v);
    const radius=.073+r()*.044;
    const hues=[0x476d32,0x5a8733,0x5a7c39,0x326439];
    const cluster=cyl(q,Math.sin(a)*d,.815+.235*v,Math.cos(a)*d,radius,radius*1.45,hues[i%4],radius*.7,5);
    cluster.rotation.set(r()*PI,a,r()*PI);
  }
}
export function flowerbox(p,x,y,w,theme){
  const q=group(p,x,y,.229),trim=theme.trim;
  box(q,0,0,0,w,.244,.273,trim);
  box(q,0,.099,0,w+.079,.078,.324,trim);
  box(q,0,.137,0,w-.021,.02,.267,espresso);
  for(let s of [-1,1]){
    box(q,w*.327*s,-.132,-.023,.079,.056,.304,0x514339);
    beam(q,[w*.327*s,-.132,.078],[w*.327*s,-.35,-.167],.054,.054,0x514339);
  }
  const n=Math.ceil(w/.49);
  for(let i=0;i<n;i++)leafSpray(q,w*((i+.5)/n-.5),.127,0,.2,i+theme.style*11+17,i%2===0?theme.flower:0xffeed6);
}
function chair(p,x,y,z,ang,c,accent){
  const q=group(p,x,y,z,ang);
  for(const s of [-1,1]){
    beam(q,[s*.302,.024,-.265],[s*.302,.696,-.22],.073,.081,c);
    beam(q,[s*.302,.022,.292],[s*.302,.65,.261],.072,.072,c);
    beam(q,[s*.302,.362,-.289],[s*.302,.427,.314],.073,.086,c);
    eased(q,.321*s,.661,.032,.119,.058,.669,c,.015).rotation.x=.046;
    beam(q,[s*.302,.363,-.205],[s*.302,.991,-.362],.056,.078,c);
  }
  box(q,0,.366,.29,.61,.094,.072,c);
  box(q,0,.43,.035,.593,.072,.568,c).rotation.x=-.077;
  box(q,0,.679,-.27,.622,.07,.048,c).rotation.x=-.18;
  for(let j=-3;j<=3;j++){
    const h=.687-.013*j*j;
    eased(q,.083*j,.426+h*.5,-.274,.072,h,.057,c,.009).rotation.x=-.223;
  }
  eased(q,0,.49,.052,.537,.103,.502,accent,.041).rotation.x=-.08;
  for(let i=-2;i<=2;i++)eased(q,.108*i,.496,.052,.014,.105,.501,0xffefcf).rotation.x=-.08;
  const pillow=group(q,0,.681,-.111,.15);
  pillow.rotation.x=-.283;
  eased(pillow,0,0,0,.389,.314,.132,accent,.059);
  sphere(pillow,0,0,.062,.017,.017,.014,0xffedcc);
}
function table(p,x,y,z,c){
  const q=group(p,x,y,z);
  for(let i=-1;i<=1;i+=2)for(let j=-1;j<=1;j+=2)
    box(q,i*.149,.241,j*.149,.052,.481,.052,c);
  box(q,0,.176,0,.34,.045,.34,c);
  cyl(q,0,.504,0,.271,.057,c,.271,20);
  const tea=paint(0xedb23c);
  cyl(q,-.07,.596,.047,.05,.13,tea,.067);
  cyl(q,-.07,.663,.047,.057,.003,0x654333);
  for(const u of [.569,.638])pipe(q,[-.015,u,.047],[.037,u,.047],.009,tea);
  pipe(q,[.037,.638,.047],[.037,.569,.047],.009,tea);
  box(q,.091,.548,-.068,.135,.028,.202,0xd56743).rotation.y=.226;
  box(q,.091,.553,-.068,.136,.013,.202,0xffedd3).rotation.y=.226;
}
function parcel(p,x,y,z,seed){
  const q=group(p,x,y,z,.07*seed);
  box(q,0,.121,0,.419,.242,.312,0xc6945d);
  box(q,0,.121,0,.067,.244,.315,0xd3b47f);
  box(q,-.113,.245,-.034,.126,.003,.108,0xffefdc);
  for(let i=0;i<10;i++)box(q,-.152+i*.008,.247,-.014,.002+Math.sin(i*19)*.001,.002,.033,0x483e32);
}
function mat(p,x,y,z,accent,style){
  const q=group(p,x,y,z);
  box(q,0,.011,0,1.125,.019,.628,espresso);
  box(q,0,.022,0,1.046,.015,.554,0xba8249);
  for(let s of [-1,1])for(let j=0;j<2;j++){
    box(q,s*(.479-j*.035),.03,0,.017,.006,.483-j*.062,accent);
    box(q,0,.03,s*(.241-j*.035),.975-j*.065,.006,.017,accent);
  }
  if(style%3===0){
    for(let i=-1;i<=1;i++){
      box(q,i*.22,.034,0,.119,.004,.119,accent).rotation.y=.785;
      box(q,i*.22,.037,0,.061,.004,.061,0xba8249).rotation.y=.785;
    }
  }else if(style%3===1){
    for(let s of [-1,1])for(let j=0;j<4;j++)box(q,s*(.392-j*.032),.034,0,.011,.006,.366,accent);
  }else{
    for(let j=-4;j<=4;j++)box(q,j*.094,.031,0,.043,.009,.397,accent);
  }
}

function post(p,x,z,y,top,theme,kind){
  const q=group(p,x,y,z),h=top-y,c=theme.trim;
  if(kind==='craft'){
    eased(q,0,.386,0,.542,.776,.542,0x767e8b,.016);
    eased(q,0,.783,0,.612,.108,.612,stone,.021);
    eased(q,0,.868,0,.521,.114,.521,c,.019);
    cyl(q,0,(.91+h)*.5,0,.313,h-.9,c,.19,4).rotation.y=PI*.25;
    box(q,0,h-.167,0,.327,.082,.327,c);
    box(q,0,h-.083,0,.435,.149,.435,c);
  }else if(kind==='round'){
    box(q,0,.065,0,.414,.132,.414,c);
    cyl(q,0,(.132+h)*.5,0,.151,h-.132,c,.122,18);
    for(const [y,r,d] of [[.15,.201,.065],[.193,.178,.048],[h-.179,.157,.046],[h-.102,.178,.09]])cyl(q,0,y,0,r,d,c,r,18);
    box(q,0,h-.03,0,.39,.071,.39,c);
  }else{
    box(q,0,h*.5,0,.254,h,.254,c);
    box(q,0,.387,0,.291,.774,.291,c);
    for(const [y,w,d] of [[.047,.297,.111],[.789,.287,.078],[h-.221,.239,.065],[h-.09,.32,.149]])
      box(q,0,y,0,w,d,w,c);
  }
}
function rail(p,x0,x1,z,floor,theme,kind) {
  const c=theme.trim,w=x1-x0,y=floor+.849,m=(x1+x0)/2;
  const n=Math.round(w/.215);
  box(p,m,y,z,w,.114,.146,c);eased(p,m,y+.037,z,w,.059,.172,c);
  box(p,m,floor+.144,z,w,.076,.082,c);
  for(let i=1;i<n;i++)box(p,x0+w*i/n,floor+.473,z,.072,.674,.072,c);
  if(kind==='brace'&&w>1.29){
    for(let s of [-1,1])beam(p,[m+s*(w*.5-.078),floor+1.756,z],[m+s*(w*.5-.682),floor+2.374,z],.094,.101,c);
  }
}

function steps(p,front,floor,w,theme,kind,coll){
  const x=-2.2,n=floor>.62?4:3,step=.332,dy=floor/n;
  for(let i=1;i<n;i++){
    const h=floor-i*dy,z=front+(i-.5)*step;
    box(p,x,h*.5-.027,z,w,h-.035,step,0xbab7af);
    eased(p,x,h-.027,z+.016,w+.096,.054,step+.046,0xded6c8,.009);
    coll.floors.push([x-w/2,front+(i-1)*step,x+w/2,front+i*step,h]);
  }
  if(theme.style===0||theme.style===2||theme.style===6||theme.style===7){
    for(let s of [-1,1]){
      const xx=x+s*(w*.5-.054);
      const z=front+(n-1)*step-.114,hh=dy+.804,c=theme.trim;
      const zTop=front-.167,top=floor+.921;
      for(const [base,baseZ,h] of [[dy,z,hh],[floor,zTop,top]]){
        eased(p,xx,(h+base)*.5,baseZ,.174,h-base,.174,c,.017);
        eased(p,xx,h,baseZ,.228,.083,.228,c,.018);
        eased(p,xx,base+.076,baseZ,.158,.146,.158,c);
        cyl(p,xx,h+.061,baseZ,.131,.071,c,.046,4).rotation.y=PI*.25;
      }
      const a=[xx,top-.093,zTop],b=[xx,hh-.069,z];
      beam(p,a,b,.128,.112,c);
      for(let i=1;i<n;i++)for(const t of [.232,.659]){
        const v=front+(i-1+t)*step;
        if(v>z-.091)continue;
        const h0=floor-i*dy,h1=a[1]+(b[1]-a[1])*(v-zTop)/(z-zTop);
        box(p,xx,(h1+h0)*.5,v,.071,h1-h0,.071,c);
      }
      coll.walls.push([xx-.081,front-.22,xx+.081,z+.085]);
    }
  }
}

export function porch(p,theme,coll,config) {
  const {trim,roof,style}=theme;
  const {left,right,deck,top,depth,kind='post',gable,porchRoof=roof}=config;
  const width=right-left,cx=(left+right)*.5,front=depth+.38,postZ=depth-.2,walk=1.97;
  const open=kind==='craft'?1.16:1.037;
  const posts=[left+.225,right-.225];
  if(posts[0]<-2.2-open-1.05)posts.splice(1,0,-2.2-open);
  if(posts[posts.length-1]>-2.2+open+1.05)posts.splice(posts.length-1,0,-2.2+open);
  const c=group(p,cx,0,0), floor=config.planks?theme.porch:stone;
  box(c,0,(deck-.089)*.5,depth*.5,width-.101,deck-.089,depth-.02,0xacaaa8);
  box(c,0,deck-.089,depth*.5,width,.105,depth,floor);
  if(config.planks) {
    const count=Math.ceil(depth/.139);
    for(let i=0;i<count;i++)box(c,0,deck-.021,(i+.5)*depth/count,width,.042,depth/count-.007,floor);
    box(c,0,deck-.082,depth,width+.03,.141,.045,trim);
  }else box(c,0,deck-.037,depth*.5,width+.066,.074,depth+.064,stone);
  coll.floors.push([left,0,right,depth+.04,deck]);
  steps(p,depth,deck,walk,theme,kind,coll);
  if(gable){
    ridgeRoof(c,width,-config.extension,front,top,gable,.343,porchRoof,trim);
    const face=group(c,0,0,postZ+.116);
    clap(face,width,top-.23,top,config.pediment||theme.wall,width*.5*gable,.247);
    const y=top+width*gable*.138;
    box(c,0,top-.206,postZ+.119,width+.213,.142,.223,trim);
    if(config.truss){
      const h=width*gable*.5;
      box(face,0,top+h*.5-.059,.141,.186,h,.173,trim);
      for(let s of [-1,1]){
        beam(face,[0,top-.124,.142],[s*width*.267,top+h*.418,.142],.166,.162,trim);
        beam(face,[s*(width*.503),top-.126,.143],[0,top+h-.127,.143],.149,.154,trim);
      }
    }else if(width*gable>.85)vent(face,0,y,.046,width*.14,width*.092,trim,style===4||style===6);
  }else{
    leanRoof(c,width+.499,front,-.179,top,.209,porchRoof,trim,true);
    // The sloping canopy returns close the void above the level porch ceiling.
    const sides=sheet();
    for(let i of [-1,1]){
      const x=i*(width*.5-.084),last=depth+.11;
      const a=[x,top-.246,0],b=[x,top-.246,last],d=[x,top+front*.209-.101,0],e=[x,top-.082,last];
      if(i===1)quad(sides,b,a,d,e);else quad(sides,a,b,e,d);
      beam(c,d,e,.092,.093,trim);
    }
    finish(c,sides,plain(trim));
  }
  box(c,0,top-.251,depth*.5,width-.126,.128,depth-.126,0xe5d9c2);
  if(!theme.scenery){
    const count=Math.ceil(depth/.133);
    for(let i=1;i<count;i++)box(c,0,top-.32,depth*i/count,width-.231,.016,.025,0xd5c6aa);
    const cap=0x52473c;
    cyl(p,-2.2,top-.349,.957,.164,.063,cap,.177,16);
    cyl(p,-2.2,top-.389,.957,.129,.052,0xffe5af,.148,16);
    cyl(p,-2.2,top-.421,.957,.139,.019,cap,.141,16);
    sphere(p,-2.2,top-.429,.957,.119,.04,.119,paint(0xffefce));
  }
  box(c,0,top-.314,postZ,width+.196,.279,.31,trim);
  box(c,0,top-.422,postZ,width+.151,.065,.345,trim);
  for(let s of [-1,1])box(c,(width/2-.137)*s,top-.344,postZ*.5,.209,.191,postZ,trim);
  for(let i=0;i<posts.length;i++){
    const x=posts[i],m=kind==='craft'?.348:.155;
    post(p,x,postZ,deck,top-.405,theme,kind);
    coll.walls.push([x-m,postZ-m,x+m,postZ+m]);
    if(i>0&&Math.sign(posts[i-1]+2.2)===Math.sign(x+2.2)){
      rail(p,posts[i-1],x,postZ,deck,theme,kind);
      coll.walls.push([posts[i-1],postZ-.071,x,postZ+.071]);
    }
    if((i===0||i===posts.length-1)&&config.sideRails){
      const r=group(p,x,0,postZ,half);
      rail(r,0,postZ,0,deck,theme,kind);
      coll.walls.push([x-.073,0,x+.073,postZ]);
    }
  }
  if(theme.scenery)return;
  mat(p,-2.2,deck,.704,theme.shutter,style);
  const bloom=theme.flower;
  if(style===0)basket(p,left+.905,top-.414,postZ,bloom,51);
  if(style===2||style===7)basket(p,right-.985,top-.414,postZ,bloom,66+style);
  if(style===3||style===5)chimes(p,style===3?left+.673:right-.919,top-.414,postZ);
  if(style===4){
    for(let s of [-1,1])topiary(p,-2.2+s*1.083,deck,.667,style+s);
    return;
  }
  if(right>-1.3+1.55){
    const x=right-.894,z=.805,w=right+1.05;
    chair(p,x,deck,z,-.278,trim,theme.cushion);
    table(p,x-.794,deck,1.036,theme.shutter);
    coll.walls.push([x-.996,.398,x+.444,1.234]);
    if(w>3.825)chair(p,x-1.55,deck,.723,.215,trim,theme.cushion);
  } else if(right>-1.1)urn(p,-1.357,deck,.757,.206,paint(theme.cushion),31,bloom);
  if(style===5){
    const x=left+1.675;
    swing(p,x,deck,1,top-deck-.29,theme);
    urn(p,x+1.147,deck,1.263,.255,paint(0xca7041),19,bloom);
    basket(p,x+.915,top-.414,postZ,bloom,78);
    coll.walls.push([x-.946,.495,x+1.394,1.43]);
  }else if(left<-4.95){
    const x=left+.776;
    chair(p,x,deck,.857,.26,theme.shutter,theme.cushion);
    urn(p,x+.756,deck,.698,.303,paint(0xc76737),style*5+36,bloom);
    coll.walls.push([left+.336,.389,x+.956,1.281]);
  }else urn(p,Math.min(left+.491,-3.055),deck,.945,.249,paint(0xca7041),style*19+5,bloom);
  if(style===0||style===3||style===7)parcel(p,style===0?-.754:-1.182,deck,.575,style+1);
}

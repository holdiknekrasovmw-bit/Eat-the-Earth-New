// Joinery and masonry details. The visible glazing is inset inside several layers of
// woodwork, so the reveals, meeting rails and muntins cast real shadows into it.
import {group,box,eased,panel,beam,pipe,sphere,cyl,masonry,tile,PI,half} from './homes-forms.js';
import {metal,paint,glass,enamel} from './homes-surfaces.js';

const soot=0x414164, black=0x322e4b, bronze=0x453553, gold=0xe8a434, linen=0xffedbf;

function pane(p,x,y,z,w,h,k=0){
  k=Math.abs(k%9);
  const i=k%3,j=Math.floor(k/3);
  return tile(p,x,y,z,w,h,glass(),(i+.013)/3,(j+.013)/3,(i+.987)/3,(j+.987)/3);
}
export function windowUnit(p,x,y,W,H,theme,o={}){
  const {trim,shutter}=theme,part=o.small||theme.scenery?box:eased;
  const q=group(p,x,y,o.z||0),w=W*.5,h=H*.5;
  const sw=o.small?.085:.112,n=o.count===3?3:2;
  // Keep one unbroken sky reflection over both sashes, framed by a broad
  // outer casing and a clean cross. A fine inner shadow gives the glass depth.
  // The reveal is open behind the pane. Keep its slim perimeter tucked
  // under the trim even on hardware with a conventional depth buffer.
  for(const side of [-1,1]){
    box(q,side*(w+.031),0,.049,.066,H+.133,.054,0x536077);
    box(q,0,side*(h+.032),.049,W,.069,.054,0x536077);
  }
  pane(q,0,0,.091,W,H,o.glass??2);
  for(let sign of [-1,1]){
    part(q,(w+.006)*sign,0,.112,sw,H+.113,.156,trim,.013);
    part(q,0,h*sign,.112,W+.084,sw,.154,trim,.014);
  }
  part(q,0,-h-.079,.128,W+.224,.076,.236,trim,.011);
  if(!o.small)part(q,0,h+.062,.114,W+.181,.054,.188,trim,.009);
  box(q,0,0,.122,W,.054,.057,trim);
  for(let i=1;i<n;i++)box(q,W*(i/n-.5),0,.122,.057,H,.06,trim);
  if(o.shutters){
    const span=typeof o.shutters==='number'?o.shutters:.38;
    for(let side of [-1,1]){
      const x=(w+.103+span*.5)*side;
      part(q,x,0,.065,span,H+.095,.076,shutter,.008);
      const count=theme.scenery?6:8;
      for(let i=0;i<count;i++)box(q,x,H*((i+.5)/count-.5),.111,span-.035,H/count-.012,.023,shutter).rotation.x=-.119;
    }
  }
  return q;
}
export function lantern(p,x,y,s=1){
  const q=group(p,x,y),c=metal(0x303953);
  q.scale.setScalar(s);
  eased(q,0,0,.068,.201,.316,.084,c,.012);
  eased(q,0,0,.158,.192,.259,.159,paint(0xffdf8c),.011);
  for(let side of [-1,1]){
    box(q,side*.093,0,.226,.028,.279,.044,c);
    eased(q,0,side*.144,.157,.236,.054,.208,c,.009);
  }
}
export function houseNumber(p,x,y,num,mirrored){
  const str=String(num),q=group(p,x,y,.056),w=str.length*.096+.095;
  q.scale.setScalar(1.132);
  if(mirrored)q.scale.x*=-1;
  q.userData.address=num;
  box(q,0,0,0,w+.02,.206,.069,metal(0xb69a62));
  box(q,0,0,.03,w,.182,.029,0x23353b);
  for(let j=0;j<str.length;j++){
    const i=Number(str[j]);
    tile(q,(j-(str.length-1)/2)*.096,0,.048,.098,.146,enamel(),(i+.013)/10,.01,(i+.987)/10,.99);
  }
  for(let i of [-1,1])sphere(q,i*(w*.5-.024),0,.046,.009,.009,.008,metal(gold));
}

const moulding=[[0,0],[.007,.008],[.012,.017],[.022,.019],[.029,.012],[.038,.012],[.056,.029],[.06,.031]];
function inset(p,x,y,z,w,h,c,groove) {
  box(p,x,y,z-.005,w,h,.016,groove);
  panel(p,x,y,z+.002,w-.013,h-.013,moulding,c);
}
function farLantern(p,x,y){
  box(p,x,y,.106,.151,.253,.176,bronze);
  box(p,x,y,.192,.126,.171,.135,0xffdfa1);
  box(p,x,y+.126,.174,.204,.078,.223,bronze);
  box(p,x,y-.099,.189,.166,.033,.175,bronze);
  for(const d of [-1,1])box(p,x+d*.062,y,.246,.019,.182,.041,bronze);
}
export function doorway(p,x,floor,theme,number,mirrored,wide=false){
  const {trim,door,entry}=theme;
  const q=group(p,x,floor), c=paint(door),g=metal(gold),h=2.18,halfW=wide?.918:.58;
  if(theme.scenery){
    // Everything on the outer lots stays in the original paint and glass
    // batches, including the sill, window bars, lever and striped doormat.
    box(q,0,h*.5,.088,halfW*2+.137,h,.157,trim);
    box(q,0,h*.5,.175,.996,h,.047,door);
    box(q,0,h+.083,.111,halfW*2+.248,.175,.204,trim);
    box(q,0,h+.176,.143,halfW*2+.333,.051,.274,trim);
    box(q,0,.026,.157,halfW*2+.198,.052,.332,0xbfa997);
    box(q,0,.011,.689,1.079,.026,.591,theme.shutter);
    for(const d of [-1,1])box(q,0,.024,.689+.213*d,1.079,.006,.036,linen);
    if(entry!=='solid'){
      box(q,0,1.738,.206,.845,.625,.033,trim);
      pane(q,0,1.738,.226,.797,.574,2);
      box(q,0,1.738,.232,.029,.581,.022,trim);
      box(q,0,1.738,.233,.797,.028,.025,trim);
    }else{
      box(q,0,.817,.219,.292,.083,.049,gold);
      box(q,0,.821,.246,.249,.035,.011,black);
    }
    box(q,.444,1.034,.222,.062,.206,.064,gold);
    box(q,.394,1.069,.269,.162,.042,.049,gold);
    for(let side of [-1,1]){
      for(let j=0;j<(entry==='solid'?3:2);j++)
        panel(q,.206*side,.473+j*.629,.197,.338,.527,[[0,0],[.025,.028],[.053,.014]],door);
      if(wide){
        pane(q,.719*side,1.427,.174,.256,1.432,2);
        for(let i=1;i<4;i++)box(q,.719*side,.711+i*.358,.185,.263,.034,.036,trim);
      }
      farLantern(q,side*(halfW+.246),1.714);
    }
    return;
  }
  box(q,0,.017,.16,halfW*2+.206,.057,.35,0xad9981);
  box(q,0,.049,.115,1.15,.02,.19,metal(0x78664c));
  box(q,0,h*.5+.013,.053,halfW*2,h,.099,0x3b3531);
  eased(q,0,h*.5+.025,.102,1.004,h-.047,.036,c);
  for(const s of [-1,1]){
    eased(q,halfW*s,h*.5+.026,.117,.169,h+.072,.196,trim,.015);
    box(q,(halfW+.065)*s,h*.5+.026,.18,.055,h+.072,.084,trim);
    box(q,halfW*s,.142,.13,.174,.263,.189,trim);
    if(wide){
      box(q,.557*s,h*.5,.113,.084,h,.126,trim);
      box(q,.724*s,.366,.104,.275,.668,.12,trim);
      pane(q,.724*s,1.416,.109,.275,1.442,8);
      for(let i=0;i<5;i++)box(q,.724*s,.694+i*.36,.134,.291,.029,.054,trim);
    }
  }
  eased(q,0,h+.085,.114,halfW*2+.241,.179,.174,trim);
  box(q,0,h+.164,.131,halfW*2+.325,.057,.21,trim);
  box(q,0,h+.209,.15,halfW*2+.396,.048,.268,trim);
  const topLite=entry==='lite',tall=entry==='tall',gy=tall?1.467:1.787,gh=tall?1.135:.532;
  for(const s of [-1,1]){
    if(!topLite&&!tall)inset(q,s*.209,1.779,.125,.345,.584,c,0x593828);
    if(!tall)inset(q,s*.209,1.074,.125,.345,.648,c,0x593828);
    inset(q,s*.209,.429,.125,.345,.516,c,0x593828);
  }
  if(topLite||tall){
    box(q,0,gy,.137,.858,gh+.089,.082,c);
    pane(q,0,gy,.18,.774,gh,2);
    for(const s of [-1,1]) {
      box(q,s*.376,gy,.187,.023,gh,.024,trim);
      box(q,0,gy+s*gh*.5,.187,.786,.024,.027,trim);
    }
    box(q,0,gy,.187,.031,gh,.039,trim);
    box(q,0,gy,.188,.774,.034,.042,trim);
  }else{
    box(q,0,1.60,.146,.063,.163,.049,g);
    sphere(q,0,1.679,.178,.038,.038,.022,g);
    for(const i of [-1,1])pipe(q,[i*.055,1.595,.208],[i*.02,1.671,.19],.012,g);
    pipe(q,[-.065,1.589,.208],[.065,1.589,.208],.013,g);
    eased(q,0,.865,.174,.31,.086,.029,g);
    box(q,0,.86,.189,.264,.033,.014,black);
    eased(q,0,.875,.198,.267,.031,.014,g,.003).rotation.x=.107;
  }
  for(let y of [.289,1.069,1.947])cyl(q,-.493,y,.132,.011,.113,metal(gold),.011,8);
  eased(q,.421,1.064,.145,.083,.262,.042,g,.01);
  for(let i=0;i<2;i++)pipe(q,[.421,1.02+i*.137,.162],[.421,1.02+i*.137,.192],.029,g,16);
  box(q,.421,1.157,.193,.003,.023,.003,black);
  sphere(q,.418,1.017,.209,.056,.056,.055,g);
  box(q,halfW+.16,1.248,.076,.057,.113,.055,metal(soot));
  sphere(q,halfW+.16,1.248,.111,.016,.016,.008,paint(linen));
  lantern(q,-halfW-.272,1.784,1);
  if(wide)lantern(q,halfW+.272,1.784,1);
  houseNumber(q,halfW+.416,wide?1.414:1.786,number,mirrored);
}
export function garageDoor(p,x,y,z,width,theme){
  const q=group(p,x,y,z),h=2.365,w=width*.5;
  const {trim,garage,style}=theme;
  const c=paint(garage),hinge=metal(0x393b51);
  const open=style===3&&!theme.scenery,bright=style===0||style===2||style===5;
  const part=theme.scenery?box:eased;
  if(!open) {
    box(q,0,h*.5,.04,width+.075,h+.035,.083,0xb5acaa);
    for(let j=0;j<4;j++){
      const cy=h*(j+.5)/4;
      for(let i=0;i<4;i++){
        const xx=width*((i+.5)/4-.5);
        part(q,xx,cy,.111,width*.25-.019,h*.25-.021,.087,garage,.005);
        if(j===3&&bright){
          box(q,xx,cy,.161,.88,.344,.027,0x736e67);
          pane(q,xx,cy,.179,.814,.273,2);
        }else if(theme.scenery)
          panel(q,xx,cy,.152,width*.25-.134,h*.25-.141,[[0,0],[.042,.027],[.077,.015]],garage);
        else if(style===1||style===6)
          panel(q,xx,cy,.151,width*.25-.129,h*.25-.146,[[0,0],[.028,.022],[.059,.022],[.082,.011]],garage);
      }
    }
  }else{
    box(q,0,2.053,-.124,width+.03,.659,.071,c);
    for(let i=0;i<4;i++){
      const span=(width-.072)/4;
      part(q,span*(i-1.5),2.053,-.083,span-.017,.621,.055,c,.008);
    }
    box(q,0,1.734,-.124,width+.026,.063,.086,soot);
    for(let s of [-1,1])box(q,s*(w+.016),1.174,-.143,.104,2.342,.312,0x45405a);
  }
  for(let s of [-1,1]){
    part(q,(w+.067)*s,h*.5,.106,.164,h+.03,.221,trim,.012);
    if(theme.scenery){
      farLantern(q,(w+.327)*s,1.929);
      box(q,.112*s,1.075,.187,.046,.242,.074,bronze);
      for(const y of [.284,1.48]){
        box(q,(w-.21)*s,y,.181,.391,.049,.064,bronze);
        box(q,(w-.062)*s,y,.186,.081,.126,.073,bronze);
      }
    }else lantern(q,(w+.327)*s,1.929,.974);
  }
  part(q,0,h+.071,.119,width+.339,.153,.238,trim,.014);
  box(q,w+.061,1.272,.228,.077,.154,.032,0x494963);
  box(q,w+.061,1.297,.25,.056,.027,.014,0x95b9c9);
  if(!theme.scenery&&(style===1||style===6))box(q,0,1.177,.188,.217,.043,.052,hinge);
}
export function flue(p,x,z,h,brickTone,wide=false,style=0){
  const w=wide?1.14:.861,d=.726;
  masonry(p,x,h*.5,z,w,h,d,brickTone);
  for(const [y,a] of [[h-.254,.053],[h-.179,.106],[h-.097,.152]])
    masonry(p,x,y,z,w+a,.09,d+a,brickTone);
  eased(p,x,h-.028,z,w+.234,.102,d+.233,0xb5a694,.017);
  const covered=style===2||style===7;
  for(let s of [-1,1]){
    const f=group(p,x+s*w*.218,h,z);
    eased(f,0,.102,0,.26,.225,.31,0xb5674a,.018);
    eased(f,0,.218,0,.29,.046,.356,0xb96447);
    eased(f,0,.24,0,.214,.02,.271,0x393537);
    if(covered){
      const cap=metal(0x514943);
      for(let i of [-1,1])for(let j of [-1,1])box(f,i*.123,.316,j*.14,.022,.172,.022,cap);
      for(let y of [.262,.305,.354])box(f,0,y,0,.29,.016,.343,cap);
      box(f,0,.385,0,.354,.038,.422,cap);
      panel(f,0,.393,0,.349,.416,[[0,0],[.106,.06]],cap).rotation.x=-half;
    }
  }
}
export function vent(p,x,y,z,w,h,trim,octagonal=false){
  const q=group(p,x,y,z);
  if(!octagonal){
    box(q,0,0,.054,w+.149,h+.123,.1,trim);
    box(q,0,0,.093,w,h,.043,0x433f3b);
    for(let i=-h*.5+.034;i<h*.5;i+=.072)box(q,0,i,.124,w,.046,.052,trim).rotation.x=-.369;
    box(q,0,-h*.5-.041,.097,w+.182,.076,.164,trim);
    return;
  }
  for(let i=0;i<8;i++){
    const a=(i+.5)*PI*.25,b=(i+1.5)*PI*.25,r=w*.5;
    beam(q,[r*Math.sin(a),r*Math.cos(a),.095],[r*Math.sin(b),r*Math.cos(b),.095],.089,.09,trim);
  }
  cyl(q,0,0,.056,w*.492,.052,soot,w*.492,8).rotation.set(half,PI/8,0);
  for(let j=-4;j<=4;j++){
    const v=j*w*.091,len=Math.min(w*.88,w*1.27-Math.abs(v)*2);
    box(q,0,v,.113,len,w*.048,.04,trim).rotation.x=-.29;
  }
}

// Small-scale service hardware. Hooks line up with the four east-side drops
// in utility.js. Local coordinates account for both the mirror and roof overhang.
function meter(p,top){
  const casing=metal(0x908f84),tube=metal(0x878982),copper=metal(0x82614b);
  pipe(p,[0,.038,.089],[0,top,.089],.028,tube,9);
  for(let y=.366;y<top-.146;y+=1.169){
    box(p,0,y,.063,.098,.028,.096,casing);
    cyl(p,0,y,.089,.035,.04,casing);
  }
  const q=group(p,0,1.181);
  eased(q,0,0,.096,.223,.326,.143,casing);
  box(q,0,.108,.102,.237,.018,.157,tube);
  for(const [z,r,c] of [[.166,.088,metal(0x555853)],[.189,.078,chromeRing],[.205,.069,paint(0xbdc1b8)]]){
    pipe(q,[0,0,z],[0,0,z+.024],r,c,16);
  }
  box(q,0,.014,.232,.078,.021,.006,0x404342);
  for(let i=-2;i<=2;i++)box(q,i*.014,.014,.236,.007,.011,.004,0xb0af9e);
  cyl(q,0,-.318,.091,.036,.058,copper);
}
const chromeRing=metal(0xadb4b2);
export function service(p,t){
  const s=t.style;
  if(t.scenery||![0,1,2,4].includes(s))return;
  const cable=0x292b2c,tube=metal(0x888b83),pin=paint(0xcecebb);
  const garage=s===1,project=s===2;
  const x=garage?5.4:-7.39,z=garage?.753:project?.683:0;
  const q=group(p,x,0,z);
  const joint=[0,4.68,.18],h=[-.058,4.654,.124];
  pipe(q,[0,4.68,-.027],joint,.017,tube);
  for(let i=0;i<3;i++)pipe(q,[0,4.68,.084+i*.035],[0,4.68,.098+i*.035],.051,pin,11);
  const points=[joint,[.061,4.609,.2],[.035,4.512,.201],[-.055,4.488,.188],[-.116,4.559,.143],h];
  for(let i=1;i<points.length;i++)pipe(q,points[i-1],points[i],.011,cable,6);
  if(garage){
    const route=[h,[-.059,4.568,-.362],[.084,4.431,-.383],[2.427,3.016,-.383],[2.853,2.934,-.464],[2.862,2.931,-1.742]];
    for(let i=1;i<route.length;i++)pipe(q,route[i-1],route[i],.023,tube,8);
    meter(group(p,8.172,0,-.989,half),2.953);
  }else{
    const shift=project?-.147:-.029;
    const route=[h,[-.041,4.706,.086],[-.043,4.506,.089],[-.043,3.725,.089],[shift,3.574,.089]];
    for(let i=1;i<route.length;i++)pipe(q,route[i-1],route[i],.028,tube,9);
    meter(group(q,shift),3.59);
    if(s===0){
      const y=t.eave-t.slope*.089;
      box(q,-.041,y+.026,.089,.213,.045,.293,metal(0x655b55)).rotation.x=Math.atan(t.slope);
      cyl(q,-.041,y+.111,.089,.064,.156,tube,.042,10);
    }
  }
}

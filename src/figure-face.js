import {comb,gathered} from './figure-hair.js';
import {sculptFace,performanceRig} from './figure-expression.js';
import {fade} from './lib.js';
import {color,group,shape,sweep,oval,seam,patch,sides,part,lit,dark,soften} from './figure-mesh.js';

const berry=0x741f36,red=0xc83229,gold=0xeaa134,cream=0xffe4b6;
function complexion(c,cheek,width,chin){
  const pink=color(c.warm),brown=color(0x60202c);
  return (v,t,x,z)=>{
    const blush=Math.exp(-(((v.y-cheek)/width)**2+((Math.abs(x)-.55)/.26)**2));
    t.lerp(pink,.56*blush*fade(.35,.75,z));
    t.lerp(brown,.28*fade(chin+44,chin,v.y));
    t.multiplyScalar((1-.16*fade(.75,.98,Math.abs(x)))*(1-.14*fade(.5,-.9,z)));
    v.z+=blush*4.3*z;
  };
}
function ears(g,c,width,height,z,size=1,stud=false){
  for(const s of sides){
    const ear=group(g,s*width,height,z,s*.659);
    ear.scale.set(s*size,size,size);
    ear.rotation.z=-s*.133;
    // Bowl, tragus and rolled outer rim are modeled as one pinna.
    const warp=(p,t,u,v)=>{
      const b=fade(.05,.47,v);
      const k=Math.exp(-(((p.x-3)/19)**2+((p.y-2)/26)**2))*b;
      p.z-=11*k;
      t.lerp(color(c.warm),.4*b+.68*k);
      t.multiplyScalar(1-.248*k-.169*fade(12,-29,p.x));
    };
    shape(ear,c.skin,soften([[-42,5,7,0,-6],[-36,17,15,1,-6],[-23,27,19,0,-3],
      [-6,33,23,0,2],[12,36,22,0,4],[28,32,21,0,4],[42,22,13,0,1],[48,3,4]],6),38,warp);
    sweep(ear,lit(c.skin,.026),[[-23,4,7,3],[-14,24,14,8],[2,34,13,8],
      [22,26,14,7],[28,5,10,6],[21,-18,9,3.3],[12,-27,7,.82]],.868);
    sweep(ear,c.warm,[[-8,-6,18,6],[-8,6,18,5.31],[1,14,17,5.53],[12,11,18,3.33],[15,5,17,.33]],.921);
    if(stud){
      const gem=part(group(ear,4,-34,21),'stud');
      oval(gem,dark(gold,.67),0,-2,-4,21,21,17,0,0,0,24);
      oval(gem,c.id==='dot'?0xe4a527:0xffce6e,0,0,1,19,19,18,0,0,0,24);
      oval(gem,0xfff4cb,-6,6,17,5.5,4.6,1.4,.1,0,.19);
    }
  }
}
// Cap and sun visor share a curved bill. Sweep the tip upwards so the
// eyes stay in the light from the normal first-person camera angle.
function bill(parent,dye,w,d,z,y,lift){
  const g=group(parent,0,y,z);
  shape(g,dye,[[-9,w*.901,d*.914,0,0,.745,.479],[-5,w*.995,d*.997,0,0,.745,.756],
    [-2,w,d,0,0,.74],[3,w*.996,d*.991,0,0,.741,1.052],[6,w*.937,d*.92,0,0,.743]],84,
    (p,t,x,f)=>{p.y-=x*x*34;p.y+=f*lift;t.multiplyScalar(1-.121*Math.abs(x));});
  const edge=[];
  for(let i=0;i<=56;i++){
    const a=-.5*Math.PI+Math.PI*i/56,
      u=Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.743,v=Math.cos(a)**.743;
    edge.push([w*.968*u,5.932-34*u*u+v*lift,d*.958*v]);
  }
  seam(g,lit(dye,.178),edge,1.35,63);
}
function hal(g,c,party){
  const {hair,light}=c;
  sculptFace(g,c,[
    [-270,17,24,36],[-260,93,99,34,0,.89,.77],[-238,141,142,31,0,.87,.89],
    [-211,165,162,26,0,.86],[-181,175,169,18,0,.86],[-145,174,170,13,0,.86],
    [-113,167,168,12,0,.86],[-77,156,161,10,0,.88],[-54,149,159,8,0,.9],
    [-32,146,158,6,0,.91],[3,139,151,1,0,.92],[33,141,148,0,0,.92],
    [71,146,149,-8,0,.94],[104,141,145,-12],[141,117,115,-9],[175,64,69,-10],[188,2,4]
  ],50,complexion(c,-45,41,-248));
  // Hair at the nape and the curls above each ear.
  oval(g,hair,0,-14,-101,174,150,103,-.13,0,0,28);
  for(const s of sides){
    const lock=group(g,0,0,0);
    lock.scale.x=s;
    comb(lock,hair,[[30,81,-80,23],[98,26,-136,47],[141,-46,-141,60],[177,-90,-117,35],[217,-87,-72,2]],1.45);
    comb(lock,hair,[[58,-56,-119,36],[124,-107,-144,54],[150,-151,-137,27],[201,-154,-114,1]],1.35);
    comb(lock,hair,[[122,71,46,38],[142,16,35,37],[144,-21,42,28],[128,-56,59,14]],1.36);
    comb(lock,light,[[125,74,27,27],[153,28,19,37],[188,7,14,23],[226,15,16,8],[223,30,20,.6]],1.55);
    // Angular eyebrows. A few millimetres of asymmetry goes a long way.
    const brow=group(g,s*60,s<0?51:58,142,s*.31);
    part(brow,'brow');
    brow.rotation.z=-s*(s<0?.21:.36);
    patch(brow,hair,[[-37,-19,0],[-41,8,0],[-32,15,1],[-14,19,2],[14,17,3],[36,12,1],[40,-13,-1],[12,-10,1],[-11,-12,1]],13,8);
  }
  ears(g,c,159,-50,26,1.03);
  // A single large, raised handlebar. The two tips turn back in on
  // themselves, like a pair of small question marks.
  for(const s of sides){
    const curl=group(g);
    part(curl,'curl');
    curl.scale.x=s;
    const path=[[-8,-59,194,17],[18,-58,200,31],[53,-63,201,38],[94,-82,190,33],
      [132,-98,177,29],[165,-95,158,25],[187,-74,149,18],[185,-53,148,12],
      [170,-47,150,6],[161,-55,155,.44]];
    comb(curl,hair,path,1.078,[0,0,1],23);
  }
  part(shape(g,0xe5794b,soften([[-70,5,9,201],[-66,26,30,201],[-56,43,43,202],[-39,57,53,202],
    [-25,55,51,201],[-13,43,44,198],[0,21,27,189],[6,9,19,171],[9,4,9,152]],6),46,
    (v,t,u,f)=>{
      t.lerp(color(c.skin),.66*fade(-51,8,v.y));t.multiplyScalar((.64+.411*fade(-72,-37,v.y))*(.9+f*.1));
    }),'nose');
  if(party){
    // Take off the baseball cap for the party. Comb the exposed crown
    // back from a loose side part and blend it into the existing curls.
    shape(g,hair,soften([[43,153,133,-31],[66,158,151,-31],[100,161,162,-25],
      [136,146,151,-24],[169,124,122,-22],[190,91,86,-17],[206,36,38,-14],[207,4,5,-11]],7),68,
      (p,t,x,z)=>{
        const hairline=fade(144,58,p.y);
        p.y+=(34*z+12*x)*hairline;
        t.multiplyScalar(.93-.081*Math.sin(29*Math.atan2(x,z)+p.y*.04));
      });
    comb(g,hair,[[76,143,83,8],[37,155,104,32],[-9,150,118,39],[-75,128,106,39],
      [-126,94,83,31],[-149,55,48,19],[-123,19,49,1]],1.12);
    comb(g,light,[[78,145,86,2],[32,159,129,13],[-32,147,142,14],
      [-91,119,132,14],[-144,90,102,6],[-163,92,80,1]],1.08);
    comb(g,hair,[[53,143,76,7],[93,145,82,29],[137,114,63,31],[155,66,36,21],[138,22,48,2]],1.29);
    comb(g,light,[[62,151,78,2],[105,158,82,11],[151,122,56,11],[165,83,38,2]],1.22);
    return [38,12,153,9.6,17.12,.2];
  }
  // A two-tone cloth cap, shaped crown, stitched panel lines, curved bill.
  const cap=group(g,0,0,-6,.074);
  cap.rotation.z=.044;cap.rotation.x=-.076;
  const crown=shape(cap,cream,soften([[70,166,167,-18,0,.95,.64],[83,173,176,-17,0,.93,.95],
    [114,170,187,-16,0,.92],[150,159,179,-19],[186,128,151,-20],[208,74,90,-20],[217,14,26,-24]],7),84,
    (v,t,x,z)=>{
      v.y+=z*16+21*fade(.36,1,z)*fade(119,70,v.y);
      t.multiplyScalar(.83+.17*fade(-.62,.6,z));
    });
  // Follow the crown where the panels turn under the bill.
  const positions=crown.geometry.attributes.position;
  for(const s of sides)for(const j of [10,25,38]){
    const points=[];
    for(let i=s>0?j:84-j;i<positions.count;i+=84){
      const y=positions.getY(i);
      points.push([positions.getX(i)*1.005,y+1.1*fade(105,211,y),positions.getZ(i)*1.005]);
    }
    seam(cap,0xc5966c,points,1.51,36);
  }
  oval(cap,red,0,223,-22,21,12,21);
  bill(cap,red,176,133,149,109,20);
  return [38,12,153,9.6,17.12,.2];
}

// The tennis visor sits high over the brow. Keep one ear clear of the puff.
function nia(g,c,party){
  const {hair}=c;
  sculptFace(g,c,[[-146,13,18,64],[-142,34,42,58,0,.86,.88],[-128,53,63,47,0,.85],
    [-109,71,77,35,0,.84],[-91,82,85,26,0,.84],[-65,96,102,10,0,.88],[-34,111,115,-2,0,.89],
    [-19,111,119,-4,0,.91],[3,107,117,-12,0,.92],[36,111,121,-15,0,.92],
    [75,109,123,-22],[107,86,104,-29],[137,41,62,-27],[145,8,12,-26]],42,complexion(c,-37,24,-134));
  ears(g,c,102,-30,-13,.893,true);
  oval(g,hair,0,29,-86,136,126,139,-.27,0,0,32);
  for(const s of sides){
    oval(g,hair,s*93,43,-33,29,66,81,.36,0,-s*.21);
    // Upper lashes taper outward. White glints are tiny on these faces.
    part(sweep(g,hair,[[s*21,34,107,3],[s*44,45,106,10],[s*66,49,94,8],[s*87,39,72,1]],1.2),'brow');
    sweep(g,hair,[[s*82,68,55,14],[s*101,28,30,16],[s*106,-12,20,6],[s*101,-23,22,.7]],1.5);
  }
  // Short, sharply upturned profile.
  part(shape(g,0xa85034,[[-53,9,11,115],[-47,23,24,122,0,.91,.74],[-39,33,34,127,0,.817],
    [-32,19,37,139,0,.88,1.11],[-22,13,23,125],[-4,10,19,103],[18,4,7,98]],34),'nose');
  // Continue the hairline beneath both bands, including the forward
  // slope that becomes visible when she bends down over a cut.
  shape(g,hair,soften([[48,106,121,-21],[77,117,132,-24],[102,111,129,-37],
    [131,96,123,-50],[159,84,96,-71],[184,77,78,-90],[198,50,61,-104]],10),56,
    (p,t,x,z)=>t.multiplyScalar(.9+.073*Math.sin(Math.atan2(x,z)*42+p.y*.025)));
  oval(g,hair,1,105,-93,116,85,97,-.22,0,0,24);
  // Gather the hair behind the crown when wearing a party hat.
  const puff=part(group(g,-12,party?132:231,party?-195:-128),'puff');
  puff.rotation.x=party?-.47:-.24;
  if(party)puff.scale.setScalar(.924);
  gathered(puff,c);
  const band=group(g,0,party?112:148,party?-131:-93);band.rotation.x=party?-1.005:-.33;
  shape(band,c.shirt,[[-23,99,92],[-17,107,99],[-12,107,100],[13,106,100],[19,99,95]],44,
    (v,t,x,z)=>{t.multiplyScalar(.86+.092*z-.039*Math.sin(x*92))});
  if(party){
    // A narrow ribbon in her team colour follows the hairline.
    shape(g,c.shirt,soften([[71,115,136,-28],[74,122,144,-29],[81,123,144,-30],
      [90,122,143,-31],[96,118,140,-32],[97,115,136,-32]],4),64,
      (p,t,x,z)=>{p.y+=z*8+.042*p.x;t.multiplyScalar(.94+.06*z)});
    return [53,0,102,9.7,16,.43];
  }
  const visor=group(g,0,0,0);
  visor.rotation.set(-.12,.056,-.05);
  shape(visor,c.shirt,[[65,138,172,-52,0,1,.74],[69,146,184,-51],[101,146,184,-51],[107,139,171,-46]],
    38,(v,t,x,z)=>{v.y+=z*7;t.multiplyScalar(1-.07*z);});
  bill(visor,c.shirt,156,118,103,86,21);

  return [53,0,102,9.7,16,.43];
}
function mack(g,c){
  const {hair,light}=c;
  const m=group(g);
  // Keep a long angular jaw, with a rounded shelf below the lower lip.
  const face=sculptFace(m,c,[[-190,9,14,92],[-185,26,35,82,0,.82,.84],[-170,41,57,69,0,.76,.94],
    [-147,54,74,48,0,.78],[-125,65,82,35,0,.79],[-105,75,90,25,0,.81],[-60,90,104,0,0,.85],
    [-33,102,116,-9,0,.86],[2,96,111,-14,0,.86],[49,100,115,-15,0,.82],
    [95,95,110,-20,0,.86],[124,59,87,-23],[141,14,33,-18]],44,complexion(c,-42,36,-175));
  ears(m,c,117,-12,-26,1.17);
  part(shape(m,c.warm,[[-76,3,9,196],[-72,12,31,173,0,.78,.811],[-69,22,54,150,0,.82,.83],
    [-63,33,64,135,0,.87],[-55,31,57,132,0,.83],[-26,20,40,122],[14,13,21,106],[52,7,12,96]],34,
    (p,t,x,z)=>{t.lerp(color(c.skin),.76*fade(-106,-9,p.y));p.y-=(p.z-104)*.114;}),'nose');
  oval(g,hair,-2,14,-102,119,141,101,-.27,0,0,24);
  for(const s of sides){
    const wing=group(m);wing.scale.x=s;
    const brow=group(wing,51,s>0?35:49,89,.41);
    part(brow,'brow');
    brow.rotation.z=s>0?-.33:.235;
    patch(brow,hair,[[-37,-14,1],[-37,8,2],[-19,18,1],[7,17,2],[31,9,1],[43,-15,-4],[15,-8,0],[-7,-7,0]],11,8);
    for(const [x,y,z,r] of [[48,-32,101,3],[58,-42,94,2.8],[71,-32,88,3.6],[63,-52,89,2.1],[42,-47,102,2.4]]){
      const h=y+(s<0?2:0);
      oval(wing,0xc35836,x,h,face.userData.depth(x,h)+.37,r,r,.846,0,x/114,0,12);
    }
    comb(wing,hair,[[85,83,14,20],[102,47,11,21],[104,3,7,17],[91,-25,19,6]],1.24);
    comb(wing,light,[[77,58,0,22],[110,82,-36,34],[162,75,-49,14],[186,50,-58,.5]],1.24);
    comb(wing,hair,[[63,29,-116,31],[91,-49,-114,34],[118,-104,-93,19],[150,-96,-76,.5]],1.2);
    comb(wing,hair,[[53,-16,-109,30],[79,-99,-109,25],[107,-125,-89,2]],1.31);
  }
  // A single wave of red hair, with a curl that doubles back.
  part(comb(m,hair,[[-93,77,-39,27],[-29,146,10,67],[44,149,31,64],[102,107,66,39],[122,138,98,2]],1.7),'lock');
  part(comb(m,0x91301e,[[-91,64,3,13],[-58,125,61,39],[-13,138,81,41],[41,121,94,40],[78,98,125,31],[108,96,155,15],[136,121,151,1]],1.46),'lock');
  part(comb(m,light,[[-96,49,34,10],[-75,123,67,39],[-47,176,89,51],
    [-1,190,117,56],[52,160,131,52],[108,133,145,49],[150,140,157,39],[169,176,147,25],[160,200,139,9],[146,199,133,.8]],1.49,[0,0,1],27),'lock');
  part(comb(m,hair,[[-122,61,23,4],[-97,119,-18,31],[-58,174,-22,40],[-9,191,-15,28],[41,176,21,1]],1.77),'lock');
  return [44,-7,95,8.3,15,.4];
}
function dot(g,c){
  const {hair,light}=c;
  sculptFace(g,c,[[-176,14,24,49],[-158,77,87,44,0,.97,.85],[-133,120,124,33],
    [-106,143,144,19],[-67,151,149,10],[-38,160,151,6],[-18,157,146,0],
    [13,147,144,-5],[44,139,142,-11],[86,130,152,-14],[125,97,136,-23],[161,32,46,-16]],
    48,complexion(c,-43,33,-161));
  oval(g,hair,0,41,-87,220,208,165,-.22,0,0,32);
  oval(g,0xb0a4a8,-9,156,-39,234,156,183,-.29,0,-.2,32);
  for(const s of sides){
    const o=group(g);o.scale.x=s;
    const cream=0xc4b7b8;
    comb(o,hair,[[79,158,-101,47],[166,98,-117,85],[204,-6,-94,75],[181,-91,-65,66],[114,-117,-77,26],[61,-81,-75,8]],1.5);
    comb(o,0xa395a4,[[130,51,-46,30],[169,-15,-9,59],[219,-50,1,46],[284,-24,-19,16],[288,-1,-45,1]],1.55);
    part(comb(o,cream,[[79,136,26,49],[154,105,7,71],[226,65,-19,58],[282,84,-65,25],[297,139,-128,1]],1.68),'lock');
    part(comb(o,light,[[74,174,65,13],[139,167,89,40],[177,136,70,43],[239,115,18,26],[276,138,-16,.8]],.98),'lock');
    part(sweep(o,0x664055,[[21,54,131,3],[58,75,124,8],[88,70,111,6],[105,54,91,.6]],1.33),'brow');
    // One continuous deep red cat-eye frame. The lens aperture is open.
    const rim=group(o,87,13,143,.36);
    part(rim,'specs');
    const pts=[[-76,3,7],[-54,26,8],[-21,38,7],[23,50,6],[67,62,3],[105,68,0],
      [89,11,3],[64,-24,9],[29,-47,12],[-7,-55,10],[-44,-49,9],[-69,-28,8]];
    const p=pts.map(([x,y,z])=>[x,y,z+3]);
    sweep(rim,0x58172d,p.concat([p[0]]).map(([x,y,z],j)=>[x,y,z,j===5?10.6:j<6?10.091:8.56]),1.248,[0,0,1],16);
    sweep(rim,0xa94351,[[-34,34,21,.71],[17,50,20,1.64],[79,63,16,1.52],[101,65,15,.56]],.475);
    sweep(rim,berry,[[38,53,8,2],[72,62,7,9],[104,68,5,10],[99,44,5,8],[93,19,9,1]],1.3);
    seam(o,berry,[[179,47,116],[158,37,46],[154,6,-4],[162,-42,-24]],7.1);
    oval(rim,gold,94,58,17,4.6,4.6,3.4);
  }
  part(seam(g,berry,[[-18,17,168],[0,22,174],[18,17,168]],7.65),'specs');
  ears(g,c,154,-73,21,1.24,true);
  // The front wave rolls away from the glasses.
  part(comb(g,light,[[-151,82,66,8],[-97,132,89,43],[3,168,94,61],[78,206,77,69],[101,275,44,59],
    [53,333,7,49],[-23,339,-27,41],[-70,315,-34,23],[-83,257,-33,2]],1.36,[0,0,1],26),'lock');
  part(comb(g,0xb2a7af,[[-162,111,31,6],[-117,112,78,31],[-67,146,132,46],[-42,201,134,43],
    [-78,264,117,39],[-69,307,99,32],[-18,322,96,25],[32,304,80,16],[56,271,51,1]],1.33,[0,0,1],24),'lock');
  part(shape(g,0xeb845d,[[-47,11,9,163],[-36,36,36,168,0,.85,.87],[-24,32,43,169,0,.89,1.1],[-7,14,27,157],[10,6,12,142]],24),'nose');
  return [54,-1,136,10,17,.32];
}

export function portrait(parent,c,party=false){
  const g=group(parent);
  const eyes={hal,nia,mack,dot}[c.id](g,c,party);
  return performanceRig(parent,g,c,eyes);
}

// Everything here belongs to the existing house, including the metal and
// glazing on top. The roof datum is the upper surface of the slate.
import {group,box,eased,panel,beam,cyl,pipe,tile,sheet,quad,finish,half,PI} from './homes-forms.js';
import {metal,plain,glass} from './homes-surfaces.js';
import {windowUnit,vent} from './homes-detail.js';

const graphite=0x383e4b,zinc=0x949ba1,brass=0xca9a51;
const profile=[[0,0],[.021,.014],[.039,.01],[.056,.024]];

// The garage opens straight onto the yard at grade. Preserve the positions
// of the original door and glass so old bite coordinates still land here.
export function gardenEntry(p,t,eave){
  windowUnit(p,.934,1.752,1.294,1.272,t,{glass:8,small:true});
  if(!t.garageHip)vent(p,0,eave+.269,.032,.736,.402,t.trim);
  const q=group(p,-1.068),trim=t.garage,paint=t.door,part=t.scenery?box:eased;
  const fittings=t.scenery?graphite:metal(graphite);
  box(q,0,1.034,.065,.932,2.065,.135,trim);
  box(q,0,1.052,.139,.819,1.993,.052,paint);
  part(q,0,2.106,.105,1.087,.121,.209,trim);
  box(q,0,.031,.149,.963,.057,.322,zinc);
  for(const d of [-1,1]){
    box(q,d*.457,1.031,.145,.083,2.061,.11,trim);
    panel(q,d*.17,.532,.162,.294,.742,profile,paint);
  }
  box(q,0,1.537,.173,.714,.872,.04,trim);
  tile(q,0,1.537,.199,.639,.8,glass(),.341,.344,.653,.648);
  box(q,0,1.537,.207,.024,.816,.032,trim);
  for(const y of [1.404,1.669])box(q,0,y,.208,.662,.024,.031,trim);
  for(const y of [.272,1.055,1.77])cyl(q,-.406,y,.18,.014,.102,fittings,.014,6);
  part(q,.342,1.023,.174,.083,.171,.035,fittings);
  pipe(q,[.342,1.008,.187],[.342,1.008,.248],.024,fittings,8);
  part(q,.298,1.008,.25,.139,.033,.038,t.scenery?brass:metal(brass));
  // A lipped metal hood with standing seams and open triangular brackets.
  const hood=group(q,0,2.498,.024);
  hood.rotation.x=.29;
  const color=t.style%2?t.shutter:t.door;
  box(hood,0,0,.364,1.59,.081,.77,color);
  box(hood,0,-.044,.74,1.614,.084,.048,trim);
  for(let j=-2;j<=2;j++)box(hood,j*.386,.045,.366,.026,.033,.752,color);
  for(const d of [-1,1]){
    const x=d*.634;
    box(q,x,2.284,.087,.095,.43,.109,trim);
    box(q,x,2.222,.369,.099,.094,.62,trim);
    beam(q,[x,2.081,.117],[x,2.202,.553],.071,.076,trim);
  }
  // A shielded porch light between the kitchen window and the door.
  box(q,.894,1.735,.079,.178,.257,.155,fittings);
  part(q,.894,1.703,.157,.14,.159,.119,0xffda90);
  part(q,.894,1.827,.142,.224,.094,.215,fittings);
}

export function backWindows(p,t){
  const colonial=t.style===1||t.style===4||t.style===6;
  for(let row=0;row<(t.upstairs?2:1);row++){
    for(const x of [-3.094,0,3.132]){
      windowUnit(p,x,row?4.812:1.971,1.889,1.404,t,{
        count:2,small:true,glass:t.nextGlass(),shutters:colonial&&x!==0?.342:false
      });
    }
  }
  if(t.style===0||t.style===3||t.style===5){
    // Short canvas shades, with a folded striped valance over the sash.
    // Keep even the pull bar inside the projection of the rear gutter.
    const accent=t.style===3?t.door:t.cushion;
    const r=group(p,0,2.89,.009);
    r.rotation.x=.497;
    for(let j=-5;j<=5;j++){
      const color=j%2?accent:t.trim;
      box(r,j*.214,0,.302,.214,.034,.632,color);
      box(p,j*.214,2.544,.543,.214,.123,.034,color);
    }
    for(const d of [-1,1])beam(p,[d*1.101,2.35,.01],[d*1.101,2.599,.537],.028,.029,t.shutter);
    box(p,0,2.616,.544,2.395,.042,.041,t.trim);
  }
  for(const x of [-3.094,3.132]){
    box(p,x,.253,.025,.558,.171,.046,t.trim);
    box(p,x,.253,.052,.487,.125,.023,graphite);
    for(let j=-1;j<=1;j++)box(p,x,.253+j*.039,.065,.492,.021,.036,zinc).rotation.x=-.3;
  }
}

// A skylight is recessed between its upstands. Take just the sky portion
// of the existing window atlas so a horizon never runs across the roof.
function skylight(p,x,frame){
  const q=group(p,x);
  box(q,0,.008,0,1.195,.033,1.862,frame);
  box(q,0,.069,0,1.006,.116,1.697,graphite);
  const light=group(q,0,.133);
  light.rotation.x=-half;
  tile(light,0,0,0,.929,1.611,glass(),.009,.504,.32,.658);
  for(const d of [-1,1]){
    box(q,.478*d,.135,0,.064,.055,1.711,frame);
    box(q,0,.137,.823*d,.904,.059,.063,frame);
    box(q,d*.532,.034,0,.023,.035,1.777,frame);
  }
  box(q,0,.14,.326,.907,.031,.038,graphite);
  box(q,0,.023,.948,1.193,.042,.052,frame);
}

// Eight panels on two rails per row. The cell faces share one buffer and
// one of the house's existing paints, including on the small court models.
function solar(p,frame){
  const cells=sheet();
  for(const z of [-.858,.858]){
    for(const d of [-1,1])box(p,0,.046,z+d*.557,4.328,.116,.081,frame);
    for(let i=0;i<4;i++){
      const x=(i-1.5)*1.071;
      box(p,x,.118,z,1.049,.067,1.681,frame);
      box(p,x,.153,z,1.003,.016,1.636,0x587995);
      for(let a=0;a<6;a++)for(let b=0;b<10;b++){
        const u=x+(a-2.5)*.166,v=z+(b-4.5)*.162;
        const point=(s,t)=>[u+s*.08,.166,v+t*.078];
        quad(cells,point(-1,1),point(1,1),point(1,-1),point(-1,-1));
      }
    }
  }
  finish(p,cells,metal(0x23456a));
}

function flueCap(p,x,y,z,slope,frame){
  const q=group(p,x,y,z);
  box(q,0,.013,0,.541,.04,.659,frame).rotation.x=-Math.atan(slope);
  // The boot sits down through the pitched flashing. The pipe stays plumb.
  cyl(q,0,.027,0,.195,.397,graphite,.108,12);
  cyl(q,0,.284,0,.103,.209,frame);
  cyl(q,0,.346,0,.131,.033,frame);
  cyl(q,0,.398,0,.108,.082,graphite);
  for(const h of [.382,.421])cyl(q,0,h,0,.133,.017,frame);
  cyl(q,0,.47,0,.177,.068,frame,.081,12);
}

export function roofFittings(p,t){
  const {style,back,eave,slope}=t,frame=t.scenery?plain(zinc):metal(zinc);
  // Each row gives the horizontal centre, run from the eave and face.
  // The wing, dormers, service drops and brick flues occupy different
  // areas of each style. On the hips keep the whole curb inside the ridge.
  const [x,run,front]=[
    [1.042,2.21,true],[-2.62,2.36,false],[-.378,2.375,true],
    [-2.338,1.831,true],[-2.34,2.217,false],[-3.574,2.366,false],
    [-3.802,2.138,false],[.281,2.27,true]
  ][style];
  const slopeFace=group(p,x,eave+slope*run,front?-run:back+run,front?0:PI);
  slopeFace.rotation.order='YXZ';
  slopeFace.rotation.x=Math.atan(slope);
  if(style===2||style===5)solar(slopeFace,frame);
  else if(style===0||style===7)skylight(slopeFace,0,frame);
  else for(const d of [-1,1])skylight(slopeFace,d*.622,frame);
  const vx=[-.668,.514,-4.51,-2.34,-.36,1.02,.265,-1.146][style];
  const depth=t.hip?2.01:3.154;
  flueCap(p,vx,eave+slope*depth,back+depth,slope,frame);
}

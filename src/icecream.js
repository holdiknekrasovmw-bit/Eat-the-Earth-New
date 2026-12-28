import {Surface,TAU,PI,V,clamp,fade,mix,tint} from './lib.js';

// Equal radii in the x-z plane let the blade turn on the shaft without
// scraping through the shell. Compensate along y for the maker's gauge
// so the mouth is circular in the hand. The rolled rim ends at y = 0.
const radius=118,aspect=.394/.57,cy=-(radius+5)*aspect,cz=22;
const {cos,sin,sqrt}=Math;
const sample=(n,fn)=>Array.from({length:n},(_,i)=>fn(i/(n-1)));
const brass=tint(0xffca75,1);

// Turn a closed section about z. The two poles each share a single
// vertex, including the one directly under the moving blade.
function turn(s,x,y,profile,n){
  let prev;
  for(const [r,z,shade] of profile){
    const ring=[];
    for(let i=0;i<(r?n:1);i++){
      const a=TAU*i/n,u=r*cos(a),v=r*sin(a);
      ring.push(s.vert(x+u,y+aspect*v,z,u/256,v/256,shade));
    }
    if(prev)for(let j=0;j<n;j++){
      const k=(j+1)%n;
      if(prev.length===1)s.tri(prev[0],ring[j],ring[k]);
      else if(!r)s.tri(prev[j],ring[0],prev[k]);
      else s.quad(prev[j],ring[j],ring[k],prev[k]);
    }
    prev=ring;
  }
}

function cup({steel}){
  const shell=(r,shade)=>sample(37,t=>{
    const a=PI*.5*t;
    return [r*sin(a),cz-r*cos(a),mix(shade,1,t*t)];
  });
  turn(steel,0,cy,[
    ...shell(radius,.732),
    [118.2,23.3],[118.9,24.3],[120.3,24.85],[121.6,24.69],[122.59,23.84],[123,22.56],
    [122.9,21.3],[122.36,20.2],[121.28,19.6,.74],[120.97,19,.58],[120.93,18.1,.83],
    ...shell(radius+3,.896).slice(0,-1).reverse()
  ],112);
  // Sample more closely at the belly where the wrist first rolls
  // under the load. The two inner tracks skirt the front bearing.
  return [-2,-1,1,2].map(k=>sample(13,t=>{
    const a=mix(.05,1.36,t**1.28),r=radius*cos(a);
    const x=Math.abs(k)===1?k*Math.hypot(10,.14*r):Math.sign(k)*.803*r;
    return V(x,cy+aspect*radius*sin(a),cz-sqrt(r*r-x*x));
  }));
}

function mechanism({steel,loft,moving,base}){
  const hinge=V(-22,-228,13),blade=new Surface(),lever=new Surface();
  moving.push({s:blade,pivot:V(0,cy,cz),axis:'y',sweep:2.367,name:'Disher blade'},
    {s:lever,pivot:hinge,axis:'z',sweep:.23,name:'Squeeze lever'});

  // Bend a bevelled strip around the inside of the cup. Its broad face
  // runs against the wall, with a raised cutting edge on either side.
  const arc=radius-4.6,rest=.48;
  loft(blade,sample(57,t=>[(t-.5)*PI*arc,2.32,7.4-1.23*sin(PI*t),.36]),
    (y,x,z,u,v)=>({x:arc+x+.78*u*v*v,z,c:.63+.37*v*v}),28);
  for(let i=0;i<blade.pos.length;i+=3){
    const r=blade.pos[i],a=blade.pos[i+1]/arc,w=blade.pos[i+2];
    blade.pos[i]=r*cos(a)*cos(rest)+w*sin(rest);
    blade.pos[i+1]=cy+r*sin(a)*aspect;
    blade.pos[i+2]=cz-r*cos(a)*sin(rest)+w*cos(rest);
  }

  // A pressed support forks out under the hinge and flares back onto
  // the bowl. The keyed spindle runs above it in two raised bearings.
  const shank=[[base,11,5.15],[-341,11.9,5.7],[-308,13.2,6.2],[-289,16.6,7.8],
    [-273,17.8,7.7],[-251,17.6,6.3],[-241,21.6,6],[-235,25,6],[-228,25.7,6],
    [-221,24.4,6],[-214,19.9,6],[-204,14,5.6],[-191,13.7,5.2],
    [-183,16.5,5.9],[-172,24,7.2],[-168,23.8,7.6],[-165.9,16.4,6]];
  loft(steel,shank,(y,x,z,u,v)=>{
    const arm=fade(-253,-228,y)*fade(-202,-228,y);
    return {x:x-arm*9.6,z:z+5*fade(-193,-166,y)+.81*v*(1-u*u),c:.91+.09*u*u};
  },40);
  const axle=(s,profile,shape=1)=>loft(s,profile.map(([y,r])=>[y,r,r,shape]),
    (y,x,z)=>({x,z:cz+z}),32);
  axle(blade,[[-273,5.4],[-178,5.4]],.61);
  axle(steel,[[-282,6.2],[-280,9.6],[-277,10.3],[-264,10.3],[-263,8.7],[-262,7.8]]);
  axle(steel,[[-194,7.6],[-193,9.6],[-191,10.7],[-186,10.7],[-185,9.5],
    [-181,9.5],[-178,13],[-172,14.6],[-165,12.1],[-161,9.6],[-159.7,7]]);
  axle(steel,[[-10,5.8],[-9.3,8.8],[-7.4,9.5],[-3,8.9],[-1.6,8.1],[-.73,6.8],[-.27,4.5]]);
  loft(steel,[[-311,8.9,4],[-305,12.3,6.8],[-289,14,11],[-279,14.6,13.1],
    [-272,13.9,12.6],[-269,12.4,11]],(y,x,z)=>({x,z:z+3.5+11*fade(-311,-275,y)}));

  // Concentric washers and a domed brass pivot clamp the squeeze arm.
  turn(steel,hinge.x,hinge.y,[[0,25.4,brass],[4.7,24.7,brass],[7,23.6,brass],
    [7.8,22.4,brass],[7.8,21.6,.32],[8.1,21.3,.37],[11.9,21.3],[12.7,20.4],
    [12.7,18.8],[11.6,18.2,.71],[6,18.2,.54],[6,7.8,.55],[12,7.8,.83],
    [13,6.3],[13,5],[11,3.9],[0,3.9]],40);
  // The lever bows clear of the straight shank, with a rolled, ribbed
  // finger pad that closes beside the grip on the downstroke.
  const pad=y=>fade(-303,-355,y);
  const stem=sample(76,t=>{
    const y=mix(-408,-244,t);
    return [y,5.7+3.9*pad(y),4.1+10.3*pad(y),.59];
  });
  loft(lever,[[-419,1.4,2.2],[-417,5.6,8.1],[-414,8.1,12.1],...stem,
    [-239,8.6,4.7],[-234,12.3,5.2],[-228,14.3,5.47],[-223,12.8,5.3],
    [-220,8.3,4.4],[-218.4,3.1,2.3]],(y,x,z,u,v)=>{
    const bow=68*sin(clamp((hinge.y-y)/146,0,1)*PI*.5);
    const ribs=pad(y)*fade(-413,-398,y)*fade(-.15,-.86,u)*(.5+.5*cos(y*.835))**2;
    return {x:hinge.x-bow+9*fade(-366,-422,y)+x+1.75*ribs,
      z:hinge.z+z+6.2*pad(y),c:1-.48*ribs-.14*(1-v*v)};
  },28);
}

export function icecream(kit){
  const rails=cup(kit);
  mechanism(kit);
  return rails;
}

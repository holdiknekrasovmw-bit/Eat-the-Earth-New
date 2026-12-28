// A procedural albedo atlas in valley coordinates. The meadows have
// different scales of pigment, and each water line is measured from
// the actual banks used for cutting and walking.
import {write} from './bake.mjs';
import {landform,outerRim,spine,banks,snowline,seaLevel,shelfBend} from '../src/watershed.js';
import {noise,folds,rockFace} from '../src/land-noise.js';
import {mix,fade,clamp,rng} from '../src/lib.js';
const {abs,sin,min,max,sqrt}=Math;
const terrain=landform(),rim=outerRim(terrain),altitude=rim.lookup,{radius}=terrain;
const outer=process.argv[2]==='outer';
const W=outer?rim.count*2:(+process.argv[2]||4096),H=outer?512:W,pitch=radius*2/W;
const art=new Uint8ClampedArray(W*H*3);
const prng=rng(39412051);
const color=(v)=>Math.floor(v*255);
const smooth=(x,y,r)=>.25*(altitude(x+r,y)+altitude(x-r,y)+altitude(x,y-r)+altitude(x,y+r));
const out=(k,r,g,b)=>{art[k]=r;art[k+1]=g;art[k+2]=b};
console.time('Drawing');
for(let j=0,k=0;j<H;j++){
 const rad=radius+rim.rimStep((j+.5)/H*rim.rows);
 for(let i=0;i<W;i++,k+=3){
  let x=(i+.5)*pitch-radius,z=(j+.5)*pitch-radius;
  if(outer)[x,z]=rim.point((i+.5)*rim.count/W,rad);
  const axis=spine(z),level=z>20?.055:seaLevel(z+shelfBend(x,z));
 const falls=fade(.28,1,abs(seaLevel(z-.45)-seaLevel(z+.45)))*fade(-52,-43,z);
 const whitewater=.88*fade(3,.21,abs(z+48.52))+.64*fade(3,.14,abs(z+33.42))+.32*fade(1.2,0,abs(z+50.47));
  const d=banks(x,z),elev=altitude(x,z);
  const fast=noise(x*4.3+z*1.42,z*6.73-x*.9),fleck=prng()-.5,wide=noise(x*.111+27,z*.135+2);
  const medium=folds(x*.82+.15*fast,z*.88-.17*fast);
  const mark=.67*medium+.25*fast+.13*fleck;
  const sea=fade(37,60,z),rawEdge=d+.056*fast+.08*medium+.027*fleck;
  // Project the tide line onto the actual triangles at steep cliffs.
  // A horizontal distance alone would paint tall vertical wedges of sea.
  const tide=elev-level;
  const edge=sea>0&&tide>.012?max(rawEdge,min(1.48,tide*1.8)-.14+.045*fast):rawEdge;
  if(edge<.014){
   const broad=folds(x*.197+.25*medium,z*.213+.35*medium);
   const flow=mix((x-axis)*1.22+.17*sin(z*2.3+x*.73),z*.97+x*.21,sea)+.088*broad+.04*medium;
   const run=mix(z,x,sea);
   const tint=noise(flow*1.43,run*.49);
   const current=noise(flow*5.64+.7*wide,run*1.83);
   const streak=noise(flow*12.9+.83*tint,run*2.8);
   const depth=max(0,-d+.77*broad+.26*medium+.15*tint);
   const blue=fade(.01,3.12+sea*4,depth);
   const abyss=fade(1.3,23,depth+2.8*broad)*sea;
   let red=mix(28,9,blue)+24*broad,green=mix(206,101,blue)-abyss*42+28*broad,sky=mix(188,186,blue)-abyss*33+14*broad;
   green+=16*tint+7*current;red+=6*current;sky+=7*mark+13*tint;
   const sand=fade(-.52,.09,edge);
   red=mix(red,144,sand);green=mix(green,233,sand);sky=mix(sky,210,sand);
   const crest=sin(6.62*d+1.25*medium-1.48*broad+.46*fast);
   const runup=fade(-3.2,-.4,d)*sea*fade(.34,.99,crest)*fade(-.27,.62,tint+medium+.33*fast);
   const surf=fade(-.44,-.03,edge+mark*.18)*(.43+.36*sea+.31*fast);
   const span=.49*noise(3.1*flow,run*9.83)+.34*noise(6.77*flow,run*14.18)+.1*streak+.17*fast;
   const shimmer=fade(.39,.7,span-.04*medium+.17*broad)*(.72+.33*blue);
   const light=max(0,falls*(.76+.28*tint+.19*streak)+whitewater*(.82+.79*mark+.46*current));
   const foam=min(1,max(surf,runup,shimmer,light));
   out(k,mix(red,241,foam),mix(green,255,foam),mix(sky,248,foam));
   continue;
  }
  const jump=outer?.618:.236;
  const a=altitude(x+jump,z)-altitude(x-jump,z),b=altitude(x,z+jump)-altitude(x,z-jump);
  const steep=sqrt(a*a+b*b)/(2*jump);
  const curve=(smooth(x,z,.77)-elev)*.42+(smooth(x,z,2.21)-elev)*.18;
  const slope=steep*.73+.11*fast+.25*medium;
  const rough=fade(1.7,11,elev-level+2*wide+medium);
  const stain=folds(x*.36+.42*wide,z*.31+.23*medium);
  const dry=fade(-.48,.91,.57*wide+.62*stain+.38*noise(1.77*x,1.96*z)+.23*mark+.19*fleck+.18*elev/9-.3*rough);
  const leaflet=fade(.36,.85,fast+.25*stain+.26*medium+.43*fleck);
  let r=mix(82,166,dry)+15*medium+leaflet*32;
  let g=mix(139,187,dry)+14*medium+leaflet*22;
  let bl=mix(59,51,dry)+8*wide+leaflet*8;
  const grain=1+.03*fleck+.036*fast+.06*stain;
  // Low meadows stay yellow-green. Dark spruces and meandering moraine
  // mark the tree line before the rock bands begin.
  const treeLine=fade(4.8,17.6,elev+.8*wide+1.73*mark);
  r=mix(r,57+29*dry,rough*.59);g=mix(g,117+19*dry,rough);bl=mix(bl,76+13*dry,rough);
  const stone=max(.81*treeLine,fade(.53,1.23,slope+.15*stain+.22*rough))*fade(.43,1.32,edge+elev);
  const crag=rockFace(x+.33*medium,z+.27*stain);
  const strata=elev*2.83+x*.72-z*.95+.45*medium;
  const slate=fade(-.75,.47,sin(strata*1.46+1.56*stain))*.43+.26*sin(strata*4.77+.62*fast)+.26*medium+.14*fast;
  const flank=fade(-.24,.63,wide+.4*crag+.37*medium-.29*steep);
  const fissure=fade(.22,.04,abs(sin(x*1.25+z*.64+elev*.11+1.8*wide+.53*stain+.11*fast)));
  const fracture=fade(.31,.08,abs(sin(x*.38+elev*.743-.71*z+2.1*stain+.11*fast)));
  const v=112+33*crag+17*slate+32*stain+21*mark+9*fleck-18*fissure-14*fracture;
  const ochre=max(flank,.58*fade(19,8,elev));
  r=mix(r,v-17+ochre*46,stone);g=mix(g,v-1+ochre*14,stone);bl=mix(bl,v+22-ochre*26,stone);
  const frost=elev-snowline(x,z)+1.23*wide+.62*fast+3.25*medium+.36*fleck+3.36*curve+1.1*crag;
  const snow=fade(-1.15,.51,frost-2.1*max(steep-.74,0))*fade(4.8,1.41,steep+.54*mark+.75*stain-.32*curve-.15*max(0,elev-20));
  if(snow>0){
   const hollows=fade(-.24,.84,curve+.21*medium+.14*fast-.21*crag);
   const cut=clamp(.26*flank+.35*slate+.47*stain+.08*fast-.34*curve,-1,1);
   r=mix(r,194-49*hollows+25*cut,snow);g=mix(g,218-23*hollows+17*cut,snow);bl=mix(bl,249-9*hollows+13*cut,snow);
  }
  const salt=fade(20,47,z);
  const shoreBand=mix(.30,1.84,salt)*(.81+.48*wide+.27*medium);
  const wet=fade(shoreBand+.23,shoreBand*.28,edge+.084*fast)*fade(.9,.31,elev-level)*fade(-43,-17,z);
  const tone=17*mark+11*fleck-31*fade(.23,0,edge);
  const sand=fade(.02,.21,edge);
  r=mix(r,213+tone+12*sand,wet);g=mix(g,169+tone+22*sand,wet);bl=mix(bl,117+tone+12*sand,wet);
  const reed=fade(2,.32,d)*fade(.07,.83,d)*fade(38,20,z)*fade(1.58,.22,steep)*fade(-.14,.62,.72*wide+stain+.6*medium+.35*fast);
  r=mix(r,63,reed);g=mix(g,121,reed);bl=mix(bl,48,reed);
  const ao=clamp(1-.35*curve-.10*max(0,curve)*steep,.61,1.13);
  const gain=ao*grain*(1+min(.093,max(-.093,(a-b)*.139)));
  out(k,r*gain,g*gain,bl*gain);
 }
}
console.timeEnd('Drawing');
write(outer?'outer':'valley',W,H,art,+process.argv[3]||80);

// The bakery greeting sits on the table. Draw the printing once at sight distance
// and fold the same stock over the back so the feet rest on the cloth.
import * as T from 'three/webgpu';
import {group,half} from './lib.js';
import {translate,currentLanguage} from './locale.js';

function print(){
  const canvas=document.createElement('canvas');
  canvas.width=1120;canvas.height=960;
  const ctx=canvas.getContext('2d');
  const ink='#592738',gilt='#c0783c',berry='#b52e43',milk='#fff4d4',coral='#fc8883',blue='#147571';
  function shape(path,fill,line,w=5){
    if(typeof path==='string')path=new Path2D(path);
    if(fill){ctx.fillStyle=fill;ctx.fill(path)}
    if(line){ctx.lineWidth=w;ctx.strokeStyle=line;ctx.stroke(path)}
  }
  function rect(x,y,w,h,r,fill,line,size){
    const outline=new Path2D();outline.roundRect(x,y,w,h,r);
    shape(outline,fill,line,size);
  }
  function oval(x,y,w,h,fill,line,size){
    const circle=new Path2D();circle.ellipse(x,y,w,h,0,0,Math.PI*2);
    shape(circle,fill,line,size);
  }
  function spark(x,y,s,col){
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);
    shape('M0 -1 Q.1 -.09 .72 0 Q.1 .09 0 1 Q-.1 .09 -.72 0 Q-.1 -.09 0 -1Z',col);
    ctx.restore();
  }
  function type(words,size,y,family,col,width=952){
    ctx.fillStyle=col;ctx.font='800 '+size+'px '+family+', Georgia, serif';
    ctx.fillText(translate(words),560,y,width);
  }
  ctx.textAlign='center';ctx.lineJoin='round';ctx.lineCap='round';
  rect(0,0,1120,960,0,berry);
  rect(20,18,1080,924,64,milk);
  rect(38,36,1044,888,50,null,gilt,5);
  for(let i=0;i<2;i++){
    const x=i?1013:107;
    for(const y of [111,847])spark(x,y,34,gilt);
  }
  const headline='WISH BIG!';
  type(headline,174,224,'Sycamore','#ffc384',826);
  type(headline,174,211,'Sycamore',berry,826);
  oval(560,584,303,54,blue,ink,8);
  oval(560,570,303,50,'#94d5bc',ink,7);
  shape('M316 374 Q311 342 560 316 Q807 345 804 374 L804 531 Q803 586 560 589 Q315 585 316 531Z',coral,ink,9);
  shape('M316 370 Q327 303 559 302 Q790 300 804 369 L804 418 Q772 447 757 412 Q719 392 715 432 Q702 463 673 423 Q640 398 601 427 L407 412 Q390 451 366 414 Q341 408 338 437 L316 420Z',milk,ink,8);
  oval(560,364,244,57,milk,ink,8);
  for(const x of [391,455,664,731]){
    const y=(x<410||x>700)?332:311;
    oval(x,y+21,38,13,'#ffcf98',gilt,4);oval(x,y,23,23,berry,ink,6);oval(x-6,y-7,5,5,milk);
  }
  for(const side of [-1,1]){
    spark(560+side*338,393,52,gilt);spark(560+side*403,448,25,berry);spark(560+side*314,500,19,berry);
  }
  // A glimpse of sponge under the glaze.
  shape('M443 418 Q559 441 675 418 L686 556 Q565 585 433 556 Z',ink);
  for(let j=0;j<3;j++){
    const y=432+j*42;
    shape('M449 '+y+'q111 20 221 0v30q-113 19 -221 0Z','#873126');
    if(j<2)shape('M446 '+(y+28)+'q114 20 227 0v14q-113 22 -227 0Z',milk);
  }
  shape('M421 421 Q455 457 484 440 Q489 479 519 451 Q557 483 580 447 Q615 462 639 437 Q664 449 689 420 Q560 449 421 421Z',milk,ink,6);
  shape('M461 349 Q443 315 496 313 Q506 292 544 299 Q561 286 598 300 Q658 298 666 345 Q602 385 461 349Z',milk,ink,7);
  oval(560,306,41,38,berry,ink,7);
  oval(546,295,10,8,'#ffdab6');
  shape('M562 282 Q567 246 613 236',null,ink,8);
  type('Sycamore',91,731,'Outfit',ink,829);
  type('Bakery',115,853,'Outfit',berry,936);
  return canvas;
}

export function bakeryCard(table,kit){
  const stand=group(table,.209,.00085,-.343,-.224,'Bakery greeting');
  const w=.1715,h=.147,rake=.314,a=h*Math.sin(rake)*.5,y=h*Math.cos(rake)*.5;
  const stock=kit.mat(0xb3303f,.81);
  const front=kit.box(stand,stock,0,y,0,w,h,.00155,.00068);
  front.rotation.x=-rake;
  kit.box(stand,stock,0,y,-2*a,w,h,.00155,.00065).rotation.x=rake;
  const ink=kit.own(new T.CanvasTexture(print()));
  ink.colorSpace=T.SRGBColorSpace;ink.anisotropy=8;
  const card=kit.own(new T.MeshStandardMaterial({map:ink,roughness:.86}));
  const face=kit.mesh(front,new T.PlaneGeometry(w-.001,h-.001),card,0,0,.00081,false);
  face.name='Sycamore Bakery';
  // The language can change after priming the table.
  let printed=currentLanguage();
  stand.refresh=()=>{
    if(printed===currentLanguage())return;
    printed=currentLanguage();
    ink.image=print();ink.needsUpdate=true;
  };
  const fold=kit.cylinder(stand,stock,0,2*y-.0002,-a,.00089,w-.001,12);
  fold.rotation.z=half;
  return stand;
}


import {tex,rng} from './lib.js';

// These swatches travel with the existing two farm draws through both
// worker paths. Keep the bottom right clear for the unpainted fittings.
const tiles={
  slate:[16,16,992,320],wood:[16,368,640,384],glass:[688,368,320,184],
  brick:[688,584,320,176],zinc:[16,792,768,216]
};
function paint(){
  if(typeof document==='undefined'&&typeof OffscreenCanvas==='undefined')return null;
  return tex(1024,1024,g=>{
    const r=rng(703813);
    function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
    function panel(name,c,draw){
      const [x,y,w,h]=tiles[name];
      g.save();g.translate(x,y);
      rect(-8,-8,w+16,h+16,c);
      g.beginPath();g.rect(0,0,w,h);g.clip();draw(w,h);g.restore();
    }
    function wash(x,y,dx,dy,stops){
      const f=g.createLinearGradient(x,y,x+dx,y+dy);
      for(const [pos,color] of stops)f.addColorStop(pos,color);
      return f;
    }
    rect(0,0,1024,1024,'#fff');
    panel('slate','#a6a1a6',(w,h)=>{
      // Half bond, eight courses. Real projecting lips align to the
      // shaded upper edges so the pattern survives grazing views.
      for(let j=0;j<8;j++){
        const y=40*j;
        for(let i=-1;i<16;i++){
          const x=(i+(j%2)*.5)*62;
          rect(x+1,y,60,39,r.pick(['#fff9ef','#eeeeec','#fff','#e9ebf5','#fdf6f4']));
          rect(x+2,y+4,1.5,33,'#ffffffb0');
          rect(x+58,y,3,38,'#504e591c');
        }
        rect(0,y,w,40,wash(0,y,0,40,[[0,'#3c354652'],[.28,'#50455408'],[.9,'#ffffff00'],[1,'#fffac5bd']]));
      }
      for(let i=0;i<950;i++)rect(r()*w,r()*h,r.range(.8,2.4),r.range(1,9),i%3?'#50526317':'#ffffffad');
    });
    panel('wood','#fff7e6',(w,h)=>{
      for(let i=0;i<12;i++){
        const y=i*32;
        rect(0,y,w,32,r.pick(['#fef5e8','#fffcf4','#fff','#f8eee4']));
        rect(0,y,w,32,wash(0,y,0,32,[[0,'#43344567'],[.22,'#533e4012'],[.91,'#ffffff22'],[1,'#fffee6']]));
        for(let j=0;j<3;j++){
          const x=r()*w,t=y+r.range(8,24);
          for(let k=1;k<=3;k++){
            g.strokeStyle='#7e4d393d';g.beginPath();
            g.ellipse(x,t,k*k*2.4,1.94*k,0,0,Math.PI*2);g.stroke();
          }
        }
        for(let x=29;x<w;x+=96){
          rect(x-1,y+23,3,3,'#65483669');rect(x,y+23,2,1,'#ffffdae3');
        }
      }
      for(let j=0;j<1050;j++)rect(r()*w-40,r()*h,r.range(3,88),r.range(.4,1.7),j%2?'#96765923':'#ffffffc4');
    });
    panel('glass','#315371',(w,h)=>{
      rect(0,0,w,h,wash(0,0,0,h,[[0,'#28435b'],[.38,'#699ebd'],[.76,'#c4e9f3'],[1,'#91aabb']]));
      for(const side of [0,1]){
        g.fillStyle=side?'#16374b':'#36596f';g.beginPath();g.moveTo(0,h);
        for(let i=0;i<=24;i++)g.lineTo(w*i/24,112+18*side+16*Math.sin(i*.371+side*3)+r.range(-6,6));
        g.lineTo(w,h);g.fill();
      }
      g.transform(1,0,-.6,1,0,0);
      for(const [x,d] of [[124,28],[162,9],[264,47],[317,14]])rect(x,0,d,h,'#fff9e82f');
    });
    panel('brick','#e6c39a',()=>{
      for(let j=0;j<11;j++)for(let i=-1;i<8;i++){
        const x=40*(i+j%2*.5),y=j*16;
        rect(x+1,y+1,38,14,r.pick(['#af462c','#a94029','#874130','#c04f30','#b84126']));
        rect(x+1,y+2,38,2,'#edb17e44');rect(x+1,y+14,38,2,'#48182266');
      }
    });
    panel('zinc','#d8deed',(w,h)=>{
      for(let i=0;i<16;i++){
        const x=48*i;
        rect(x,0,48,h,wash(x,0,48,0,[[0,'#ffffff'],[.07,'#697182'],[.18,'#dce3ec'],
          [.5,i%3?'#f7feff':'#e8f1fc'],[.92,'#dbdfeb'],[1,'#fff']]));
        for(const y of [14,108,194]){
          rect(x+8,y,3,5,'#374056aa');rect(x+8,y,3,2,'#ffffff');
        }
      }
      for(let i=0;i<720;i++)rect(r()*w,r()*h-20,r.range(.6,2.2),r.range(1,55),i%2?'#33362e10':'#ffffff59');
    });
  },true);
}

// Panels use local, bottom-up UVs. Leave all other vertices in the
// neutral patch, including the tractor wheels and the distant mill.
export function farmPaint(surface){
  const {uv}=surface;
  let cursor=0;
  function neutral(){
    while(cursor<uv.length){
      uv[cursor]=.9+uv[cursor]*.0007;
      uv[cursor+1]=.11+uv[cursor+1]*.0007;
      cursor+=2;
    }
  }
  function decorate(p){
    function panel(tile,color,points){
      neutral();
      const [x,y,w,h]=tiles[tile],first=cursor/2;
      for(const [u,t,v,a,b,light] of points){
        p.vertex(u,t,v,color,light);
        uv[cursor++]=(x+w*a)/1024;
        uv[cursor++]=1-(y+h*(1-b))/1024;
      }
      for(let i=2;i<points.length;i++)surface.tri(first,first+i-1,first+i);
    }
    return {...p,panel,child:(...args)=>decorate(p.child(...args))};
  }
  function finish(){neutral();return {map:paint()}}
  return {decorate,finish};
}

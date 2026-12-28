import {tex,TAU,rng} from './lib.js';

// The complete forest uses one opaque material. The upper atlas contains
// folded leaves and brushed bark, the lower band holds flat sprays of needles.
// All detail stays in the original UVs when the fork moves a piece.
export function forestPaint(){
  return tex(1024,1024,g=>{
    const r=rng(87531);
    function tile(x,y,w,h,ink){
      g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.translate(x,y);
      g.fillStyle=ink;g.fillRect(0,0,w,h);
    }
    tile(0,0,704,640,'#a8ae99');
    const lights=['#fffde2','#fcffdc','#e4f0c5','#eefaca','#e2eddf','#fffffd','#e3efb4'];
    const shade=['#9caa88','#9eb193','#90a582','#a8b891','#b9d199','#c5dba5','#c8de9d'];
    // Clusters turned toward the light. The small, high-value strokes
    // are the last to disappear as the renderer filters the atlas down.
    function leaf(x,y,ca,sa,width,ink,dark){
      const a=width*sa,b=-width*ca;
      g.beginPath();g.moveTo(x,y);
      g.quadraticCurveTo(x+ca*.56+a,y+sa*.56+b,x+ca,y+sa);
      g.quadraticCurveTo(x+ca*.35-a,y+sa*.35-b,x,y);
      g.fillStyle=ink;g.fill();
      if(!dark)return;
      g.beginPath();g.moveTo(x,y);
      g.quadraticCurveTo(x+ca*.35-a,y+sa*.35-b,x+ca,y+sa);
      g.lineTo(x+ca*.32,y+sa*.32);g.closePath();
      g.fillStyle=dark;g.fill();
    }
    for(const [size,n] of [[48,141],[26,282],[13,930],[7,642]]){
      for(let i=0;i<n;i++){
        const u=r.range(-30,734),v=r.range(-30,670),phase=r()*TAU;
        const light=r();
        if(size>10){
          g.beginPath();g.ellipse(u,v+size*.28,size*1.17,size*.8,phase,0,TAU);
          g.fillStyle='#283e4439';g.fill();
        }
        for(let j=0;j<6;j++){
          const a=phase+j*1.047+r.range(-.22,.22),k=size*r.range(.71,1.36);
          const ca=Math.cos(a)*k,sa=Math.sin(a)*k;
          const ink=light+r()*.66>.82?r.pick(lights):r.pick(shade);
          leaf(u,v,ca,sa,.54,ink,light>.7?'#17251718':'#17332b31');
        }
      }
    }
    // Little sprays laid over the broad wash. Pair the leaves on a twig
    // with a brighter, narrower pair opening at the tip. Spend part of
    // the small-leaf budget here so these read as clusters from overhead.
    function twig(x,y,dx,dy,ink,w){
      g.beginPath();g.moveTo(x,y);g.lineTo(x+dx,y+dy);
      g.lineWidth=w;g.strokeStyle=ink;g.stroke();
    }
    for(let i=0;i<219;i++){
      const x=r()*704,y=r()*640,a=r()*TAU,len=r.range(21,46);
      const dx=Math.cos(a)*len,dy=Math.sin(a)*len;
      twig(x,y,dx,dy,'#3847289e',2);
      for(let j=0;j<6;j++){
        const side=j%2?1:-1,t=.124+.141*j;
        const reach=.428-.187*t,w=(.42-.29*t)*side;
        const u=x+t*dx,v=y+t*dy,l=reach*dx+w*dy,m=reach*dy-w*dx;
        leaf(u,v,l,m,.62,j<2?r.pick(shade):r.pick(lights),'#17332b46');
        if(j>=2)twig(u,v,l*.69,m*.69,'#ffffd28c',1.3);
      }
    }
    g.restore();
    tile(704,0,320,640,'#f4decd');
    // The shaded side of each plate has a slim warm arris. Curl the
    // grain around old branch sockets in asymmetrical nested ridges.
    for(let i=0;i<820;i++){
      const x=r()*320,y=r.range(-144,640),k=r.range(26,214),d=r.range(-14,13),w=1+13*r()**3;
      g.beginPath();g.moveTo(x,y);g.lineTo(x+w+d*.26,y+k*.37);
      g.lineTo(x+d,y+k);g.lineTo(x+d*.35-w*.42,y+k*.39);g.closePath();
      g.fillStyle=i%3===0?'#fff9e945':i%3===1?'#65293c33':'#592c431c';g.fill();
      if(w>6)twig(x,y,w+d*.26,k*.37,'#fff9db65',1.8);
    }
    for(let i=0;i<19;i++){
      const x=r.range(12,308),y=r.range(12,628),w=r.range(3.8,9.4),h=w*r.range(1.43,2.19);
      const skew=r.range(-.25,.25);
      for(const side of [-1,1])for(const q of [2.13,1.54,1.13]){
        const k=q*h,y0=y-k*2.6;
        g.beginPath();g.moveTo(x+skew*k*2.6,y0);
        g.bezierCurveTo(x+side*w*.21,y-h,x+side*w*2.1*q,y,x-k*skew*2,y+2*k);
        g.lineWidth=2.7;g.strokeStyle=side>0?'#63333577':'#fff7c58a';g.stroke();
      }
      g.beginPath();g.ellipse(x,y,w,h,skew,0,TAU);
      g.fillStyle='#692f378c';g.fill();
      g.beginPath();g.ellipse(x-1,y,w*.56,h*.58,skew,0,TAU);
      g.strokeStyle='#ffdb8d99';g.lineWidth=2;g.stroke();
      g.fillStyle='#3c1d2d72';g.fill();
    }
    g.restore();
    tile(0,640,1024,384,'#9db59e');
    // Fans overlap in the same radial direction as the boughs.
    for(const size of [45,22,13]){
      for(let i=0;i<216500/size**2;i++){
        const x=r()*1024,y=r.range(-10,392);
        const a=Math.atan2((y-192)*2,x-512)+r.range(-.7,.68);
        const k=size*r.range(.72,1.42),tone=r();
        for(let j=-4;j<=4;j++){
          const tilt=a+j*.17,run=k*(1-.106*Math.abs(j));
          const ink=tone-.08*Math.abs(j)+.43*r()>.63?r.pick(lights):r.pick(shade);
          leaf(x,y,Math.cos(tilt)*run,Math.sin(tilt)*run*.59,.29,ink);
        }
      }
    }
    // Longer, legible spines with overlapping pairs of two-tone needles.
    for(let i=0;i<92;i++){
      const x=r()*1024,y=r()*384,a=Math.atan2(2*y-384,x-512)+r.range(-.38,.38);
      const size=r.range(40,68),dx=Math.cos(a)*size,dy=Math.sin(a)*size*.66;
      twig(x,y,dx,dy,'#3047359c',2.6);
      for(let j=0;j<12;j++){
        const t=j*.074,w=(j%2?1:-1)*(.32-.23*t),d=.38-.19*t;
        const ink=j<4?r.pick(shade):r.pick(lights);
        leaf(x+t*dx,y+t*dy,d*dx+w*dy,d*dy-w*dx,.297,ink);
      }
    }
    g.restore();
  },true);
}

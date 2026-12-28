import { PI, canvas, canvasTexture, tex, rng, mix } from './lib.js';

const tileSize=1024;
const washName=name=>'Gouache · '+name;

// Four repeating gouache washes. A shared set of cut bristles, dry edges and
// overpainting gives a small object the same finish as the broadest surface.
export function wash(name,base,palette,seed,stamps){
  const r=rng(seed);
  const map=tex(tileSize,tileSize,(ctx,w,h)=>{
    ctx.fillStyle=base;ctx.fillRect(0,0,w,h);
    function mark(x,y,long,short,angle,ink,opacity,chip=false){
      const rad=long+short;
      const X=x<rad?[0,w]:x+rad>w?[0,-w]:[0];
      const Y=y<rad?[0,h]:y+rad>h?[0,-h]:[0];
      const path=new Path2D();
      const s=r.range(.3,.96),k=r.range(-.41,.72);
      if(chip){
        path.moveTo(-.53,k*.33);path.lineTo(-.29,-s*.44);path.lineTo(.29,-.38);
        path.lineTo(.51,k*.36);path.lineTo(.025,.56);path.lineTo(-.31,.3);
      }else{
        path.moveTo(-.51,0);path.lineTo(-.42,-s*.44);path.lineTo(-.06,-.52);
        path.lineTo(.46,-.35);path.lineTo(.39,-.17);path.lineTo(.49,-.03);
        path.lineTo(.41,.11);path.lineTo(.49,.43);path.lineTo(.07,.42);
        path.lineTo(-.17,.29);path.lineTo(-.39,.4);
      }
      path.closePath();ctx.fillStyle=ink;ctx.globalAlpha=opacity;
      for(let dx of X)for(let dy of Y){
        ctx.save();ctx.translate(x+dx,y+dy);ctx.rotate(angle);ctx.scale(long,short);
        ctx.fill(path);
        if(!chip){ctx.globalAlpha=opacity*.53;ctx.fillRect(-.35,-.545,.67,.084);ctx.fillRect(-.12,.431,.63,.046)}
        ctx.restore();
      }
    }
    for(const [n,l0,l1,h0,h1,a0,a1,bearing,spread,chip] of stamps){
      for(let i=0;i<n;i++){
        const dir=bearing+spread*(r()-.5);
        const l=mix(l0,l1,r()**1.4),thickness=r.range(h0,h1);
        mark(r()*w,r()*h,l,thickness,dir,r.pick(palette),r.range(a0,a1),chip);
      }
    }
    ctx.globalAlpha=1;
  },true);
  map.name=washName(name);
  return map;
}
export function paintedMaps(paint=wash){
  return {
    road:paint('pavement','#4c536b',['#41485a','#3b3e5b','#69708b','#888da1','#424e61','#5f6277'],92,[
      [310,94,360,55,160,.015,.045,.11,1.32],[560,42,180,18,55,.024,.076,.11,.99],
      [1360,7,45,4,11,.046,.19,.18,1.61],[4700,1,8,1.3,4,.087,.39,.03,3.4,true],
      [280,5,18,3,8,.13,.34,0,2.65,true]
    ]),
    pavement:paint('sandstone','#c8c4c0',['#ddd6cd','#c9b9ad','#aea5aa','#ebdccd','#eee2cd','#ccc4b7'],316,[
      [156,114,391,50,177,.032,.092,0,1.14],[730,19,135,4,27,.028,.109,0,.6],
      [1130,3,22,1.6,4.8,.04,.18,0,2.9,true],[1140,2,10,1,4.1,.085,.32,0,2,true]
    ]),
    turf:paint('grass','#78a34c',['#6f9c32','#9aba54','#b3c650','#508337','#61893e','#b9cf76','#709c56'],677,[
      [510,177,365,47,145,.074,.135,.14,1.41],[1440,21,144,16,52,.054,.175,.2,1.19],
      [3700,8,40,2.5,8,.113,.314,1,1.66,true],[1380,5,23,4,15,.13,.34,1,2.2,true]
    ]),
    bark:paint('mulch','#885137',['#7d4342','#bc7647','#ca8a59','#522f34','#945334','#4d2935'],45,[
      [680,77,231,32,98,.09,.24,.05,2.69],[1360,31,106,13,48,.12,.27,0,PI,true],
      [1500,8,61,5,23,.21,.41,.3,2.4,true]
    ])
  };
}

// Paving, lawns and the river shader can all bind the same textures while
// the worker paints them. Install their pixels once, before the first draw.
export function streetPaint(job){
  if(!job)return {...paintedMaps(),ready(){}};
  const images=job.catch(()=>null);
  const maps=paintedMaps(name=>{
    const map=canvasTexture(null,true);
    map.name=washName(name);
    return map;
  });
  async function ready(gpu){
    const tiles=await images;
    const valid=tiles&&Object.keys(maps).every(k=>tiles[k]?.width===tileSize&&tiles[k]?.height===tileSize);
    if(tiles&&!valid)for(const tile of Object.values(tiles))tile?.close?.();
    const local=valid?null:paintedMaps();
    for(const key in maps){
      const map=maps[key];
      if(local)map.image=local[key].image;
      else if(gpu)map.image=tiles[key];
      else{
        // Automatic WebGL fallback ignores flipY on ImageBitmap uploads.
        map.image=canvas(tileSize,tileSize);
        map.image.getContext('2d').drawImage(tiles[key],0,0);
        tiles[key].close();
      }
      map.needsUpdate=true;
    }
  }
  return {...maps,ready};
}

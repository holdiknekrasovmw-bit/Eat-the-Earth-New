import * as T from 'three/webgpu';
import {Fn,pmremTexture,mix as blend,vec3} from 'three/tsl';
import {surfaceMaps,detailMaterial} from './surfaces.js';
import {Surface,TAU,clamp,fade,mix,V} from './lib.js';
import {kitchenHead} from './kitchen.js';

// Coordinates use the fork maker's frame. One transverse unit is
// 0.394 mm, one length unit 0.570 mm, one depth unit 0.443 mm.
const points=[-28.5,-9.5,9.5,28.5];
const power=(x,k)=>Math.sign(x)*Math.pow(Math.abs(x),k);
const sweep=y=>Math.max(0,(y+88)/87);
export const bend=(x,y)=>-3.8*fade(-145,-85,y)+20.6*sweep(y)**2
  -x*x*.00305*fade(-105,-73,y)*(1-.32*fade(-58,0,y));

// Rounded rectangular cross-sections keep a narrow highlight all the
// way along the rolling shoulder. Close each end, including each point.
function loft(s,sections,form,segments=40){
  const rings=[];
  for(const [y,width,thick,shape=.66,shade=1] of sections){
    const first=s.pos.length/3;
    for(let j=0;j<segments;j++){
      const a=TAU*j/segments;
      const u=power(Math.cos(a),shape),v=power(Math.sin(a),shape);
      const {x,z,c=1}=form(y,u*width,v*thick,u,v);
      const k=s.vert(x,y,z,j/segments,(y+328)/328,c*shade);
      if(rings.length){
        const b=rings.at(-1)+j,n=(j+1)%segments;
        s.quad(b,k,first+n,rings.at(-1)+n);
      }
    }
    rings.push(first);
  }
  for(const end of [0,rings.length-1]){
    const j=rings[end],y=sections[end][0],{x,z}=form(y,0,0,0,0);
    const center=s.vert(x,y,z,.5,(y+328)/328,.94);
    for(let i=0;i<segments;i++){
      const k=j+(i+1)%segments;
      if(end)s.tri(center,k,j+i);else s.tri(center,j+i,k);
    }
  }
}
const oval=(y,x,z)=>({x,z});
const band=(s,y,w,h,len,bevel=.65,c=.886)=>{
  const size=Math.min(bevel,len*.43),m=size*.84;
  loft(s,[[y-len/2,w-m,h-m,.73,c],[y-len/2+size*.28,w-m*.28,h-m*.28,.73,.94],
    [y-len/2+size,w,h,.73],[y+len/2-size,w,h,.73],[y+len/2-size*.28,w-m*.28,h-m*.28,.73],
    [y+len/2,w-m,h-m,.73,c]],oval,52);
};
// The championship fork uses the same casting as the unlocked tool,
// without constructing a second playing hand or its reflection probe.
export const castHead=item=>kitchenHead(item,loft,band);
const handleProfile=[
  [-328,.4,.3],[-327.6,5.9,4.14],[-326,11.2,7.57],[-323,16.14,10.86],[-319,19.15,12.23],
  [-314,20.7,13.29],[-307,21.5,13.79],[-295,21.54,13.88],[-270,20,13.67],[-245,18.4,13.04],
  [-220,16.38,12.05],[-196,15.1,11.3],[-176,14.42,10.76],[-162,14.08,10.25],
  [-151,13.58,9.88],[-147,13.44,9.67],[-143,13.14,9.43],[-141.8,12.85,9.22]
];
// A tine is a short cantilever. Under the tiny transverse force from a
// crust the free point gives a fraction of a millimetre. Keep the heel
// and shank rigid. Use the identical curve for vertices and contact rails.
function springSteel(g,carving,extension){
  const p=g.attributes.position,n=g.attributes.normal;
  const length=carving?119:63.5,base=extension-length;
  const points=[],loads=new Float64Array(8);
  const index=x=>carving?(x<0?0:3):clamp(Math.round(x/19+1.5),0,3);
  const mode=u=>u*u*(1.5-.5*u);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),u=clamp((y-base)/length,0,1);
    if(!u)continue;
    points.push({i,x,z:p.getZ(i),ny:n.getY(i),k:2*index(x),
      weight:mode(u),slope:1.5*u*(2-u)/length});
  }
  p.setUsage(T.StreamDrawUsage);n.setUsage(T.StreamDrawUsage);
  let bent=false;
  function flex(force,normal,factors){
    if(!force&&!bent)return false;
    let peak=0;
    for(let k=0;k<4;k++){
      const coverage=carving?Math.max(factors?.[k&2]||0,factors?.[(k&2)+1]||0):factors?.[k]||0;
      const f=force*coverage*(carving?.00062:.00085);
      const dx=f*((normal?.x||0)*.42+(k-1.5)*.087);
      const dz=f*(normal?.z||0);
      loads[2*k]=dx/.000394;loads[2*k+1]=dz/.000443;
      peak=Math.max(peak,Math.hypot(dx,dz));
    }
    if(!peak&&!bent)return false;
    for(const {i,x,z,ny,k,weight,slope} of points){
      const dx=loads[k],dz=loads[k+1];
      p.setX(i,x+dx*weight);p.setZ(i,z+dz*weight);
      n.setY(i,ny-slope*(n.getX(i)*dx+n.getZ(i)*dz));
    }
    p.needsUpdate=n.needsUpdate=true;
    bent=peak>0;
    return peak;
  }
  function sample(p){
    const k=2*index(p.x),w=mode(clamp((p.y-base)/length,0,1));
    p.x+=w*loads[k];p.z+=w*loads[k+1];
  }
  return {flex,sample,get bent(){return bent}};
}
// Crumbs sit on the steel itself. Group the triangles by their footprint
// in the fork's own coordinates, so placing a fleck only needs to test
// the few faces directly underneath it.
export function metalSurface(g){
  const cells=new Map(),positions=g.attributes.position,ix=g.index.array;
  const a=V(),b=V(),c=V(),n=V(),hit=V();
  const ray=new T.Ray(V(),V(0,0,-1));
  const cell=v=>Math.floor(v/3);
  function triangle(j){
    a.fromBufferAttribute(positions,ix[j]);
    b.fromBufferAttribute(positions,ix[j+1]);
    c.fromBufferAttribute(positions,ix[j+2]);
  }
  for(let j=0;j<ix.length;j+=3){
    triangle(j);
    const high=cell(Math.max(a.y,b.y,c.y)),right=cell(Math.max(a.x,b.x,c.x));
    for(let y=cell(Math.min(a.y,b.y,c.y));y<=high;y++){
      for(let x=cell(Math.min(a.x,b.x,c.x));x<=right;x++){
        const key=x+256*y;
        let group=cells.get(key);
        if(!group){group=[];cells.set(key,group)}
        group.push(j);
      }
    }
  }
  return (x,y)=>{
    const group=cells.get(cell(x)+256*cell(y));
    if(!group)return null;
    ray.origin.set(x,y,164);
    let height=-Infinity;
    for(const j of group){
      triangle(j);
      if(!ray.intersectTriangle(a,b,c,true,hit)||hit.z<height)continue;
      height=hit.z;T.Triangle.getNormal(a,b,c,n);
    }
    if(height===-Infinity)return null;
    return {height,pitch:Math.atan2(-n.y,n.z),roll:Math.atan2(n.x,n.z)};
  };
}

// Keep the colour of the reflected street on the steel, with a neutral
// key for the polished edge. The area light broadens with roughness and
// moves along the curvature as the player turns or rolls the casting.
function polishedSteel(map){
  const reflected=pmremTexture(map);
  const white=reflected.dot(vec3(.219,.638,.143));
  const balanced=blend(white.mul(vec3(.928,.987,1.041)),reflected,.245);
  const key=Fn(builder=>{
    const ray=builder.context.getUV(),roughness=builder.context.getTextureLevel();
    const width=roughness.mul(roughness).mul(.61).add(.033);
    const across=ray.x.mul(.791).sub(ray.z.mul(.612));
    const distance=across.sub(.147).div(width);
    const strip=distance.mul(distance).negate().exp();
    const falloff=ray.y.smoothstep(.431,.943).mul(roughness.smoothstep(.29,.74).oneMinus());
    const bounce=across.add(.123).abs().smoothstep(.02,.23).oneMinus();
    return vec3(1,.968,.917).mul(strip.mul(.886).add(bounce.mul(.123))).mul(falloff);
  })();
  return balanced.add(key);
}
export function utensil(){
  const fork=new T.Group();fork.name='Dessert fork';
  const polished=(color,roughness,metalness,extra={})=>new T.MeshPhysicalMaterial({
    color,roughness,metalness,vertexColors:true,clearcoat:.32,clearcoatRoughness:.17,...extra
  });
  const brushed=surfaceMaps('brushed');
  const silver=new T.MeshPhysicalNodeMaterial({
    color:0xe6eef8,roughness:.19,metalness:.926,vertexColors:true,clearcoat:.164,clearcoatRoughness:.112,
    normalMap:brushed.normal,roughnessMap:brushed.roughness
  });
  const brass=polished(0xffcf81,.245,.805);
  const deep=polished(0x245967,.29,.38);
  const enamel=polished(0x086575,.285,.079,{clearcoat:.84,clearcoatRoughness:.158});
  detailMaterial(brass,'brushed');detailMaterial(enamel,'enamel');detailMaterial(deep,'brushed');
  const steel=new Surface(),gold=new Surface(),seams=new Surface(),grip=new Surface();
  const stem=[
    [-143,11,5.13],[-131,10.38,4.96],[-126,9.28,4.5],[-121,8.71,4.03],[-114,8.55,3.4],
    [-108,9.03,3.1],[-103,10.32,2.93],[-99,12.04,2.8],[-95,15.63,2.73],[-91,20.71,2.61],
    [-88,24.41,2.57],[-85,27.62,2.54],[-82,30.22,2.52],[-79,32.19,2.5],
    [-76,33.4,2.48],[-73,34.03,2.42],[-70,34.15,2.39],[-67.6,34.1,2.35],
    [-66,34.08,2.31],[-65,34.06,2.16],[-64.4,34.01,1.8],[-64,33.91,1.47]
  ];
  loft(steel,stem.map(([y,w,h])=>[y,w,h,.42]),(y,x,z,u,v)=>{
    const channel=Math.abs(u),width=fade(-128,-103,y)*(1-fade(-92,-68,y));
    const ridge=.78*width*Math.exp(-(((channel-.684)*7.2)**2));
    return {x,z:bend(x,y)+z+v*(.46*(1-u*u)+ridge),c:1-.16*width*Math.exp(-(((channel-.51)*10)**2))};
  },72);
  for(const mid of points){
    const rings=[[-69,5.36,1.9,.51],[-66,5.6,2.15,.54],[-64,6.35,2.25,.53],
      [-63,5.74,2.26,.48],[-61,5.25,2.25,.49]];
    for(let j=0;j<=30;j++){
      const t=j/30,y=mix(-59,-6,t);
      rings.push([y,5.11-2.94*t**1.23,2.23-.92*t**1.56,.49+.3*t]);
    }
    rings.push([-4.45,1.83,1.17,.83],[-2.4,1.34,.998,.91],[-1.6,1.139,.876,.94],
      [-.76,.808,.652,.96],[-.4,.46,.384,.99],[-.29,.15,.142,1]);
    loft(steel,rings,(y,w,z,u,v)=>{
      const x=mid+w;
      const lap=fade(-60,-22,y);
      return {x,z:bend(mid,y)-.00485*mid*w*(1-lap)+z+v*(1-u*u)*.168,
        c:.918+.082*fade(-67,-58,y)};
    },28);
  }
  band(steel,-136.6,13.48,9.68,11.7,1.54);
  band(steel,-129.4,12,8.78,3.3,.98);
  band(gold,-143.06,13.86,10.05,3.68,.68);
  band(gold,-130.83,13.2,9.43,2.13,.52);
  band(seams,-138.32,13.54,9.75,1.06,.23);
  band(seams,-134.83,13.54,9.75,.91,.2);
  band(gold,-156.4,14.1,10.25,2.36,.41);
  band(gold,-160.22,14.19,10.34,1.03,.23);
  band(gold,-310.85,21.7,13.96,2.07,.29);
  loft(grip,handleProfile.map(([y,w,h])=>[y,w,h,.718]),(y,x,z,u,v)=>{
    const c=(.63+.37*Math.abs(v))*(1-.12*fade(-317,-306,y)*fade(-161,-173,y));
    return {x,z,c};
  },56);
  for(const [shape,material,name] of [[steel,silver,'Steel • tines and shank'],[grip,enamel,'Glazed handle'],
       [gold,brass,'Rolled collars'],[seams,deep,'Ferrule grooves']]){
    const o=shape.finish(fork,material,true,true);o.name=name;
  }
  // Stable mesh slots keep the street, light pass and cast proxies
  // together even when a moving head is fitted between two strokes.
  const main=fork.children[0];
  const stations=[-60,-55.2,-50.4,-45.6,-40.8,-36,-31.2,-26.4,-21.6,-16,-11,-6,-1.6];
  const cache=new Map([['dessert',{
    rails:points.map(x=>stations.map(y=>V(x,y,bend(x,y)))),
    pieces:[{geometry:main.geometry,finish:'steel',pivot:V(),name:'Tines'}]
  }]]);
  const spare=Array.from({length:2},()=>{
    const m=new T.Mesh(main.geometry,silver);m.visible=false;
    m.castShadow=m.receiveShadow=true;fork.add(m);return m;
  });
  const mounts=[main,...spare];
  let tines=null;
  const actions=[];
  fork.animate=(press,release,radians=0)=>{
    for(const {mesh,side,axis,sweep,spin} of actions){
      if(side)mesh.rotation.z=-side*.129*(1-press*(1-release));
      else if(sweep)mesh.rotation[axis]=sweep*release;
      else if(axis==='x'){
        // Wheel radii in the maker's frame compensate for two different
        // casting scales. Rotate in physical space to keep the edge round.
        mesh.matrixAutoUpdate=false;
        mesh.matrix.makeRotationX(-spin*(.106*press/.05+radians));
        mesh.matrix.elements[6]*=.57/.443;
        mesh.matrix.elements[9]*=.443/.57;
        mesh.matrix.setPosition(mesh.position);
        mesh.matrixWorldNeedsUpdate=true;
      }else mesh.rotation[axis]=spin*(.43*Math.sin(TAU*press)+radians);
    }
  };
  // Coordinates of actual moving steel in the maker's frame. A contact
  // sample on an open jaw follows its hinge, not the closed pose.
  fork.railPoint=(out,k,i)=>{
    out.copy(fork.rails[k][i]);
    if(tines?.bent)tines.sample(out);
    if(fork.item?.id==='tongs'||fork.item?.id==='whisk'){
      const jaw=actions[fork.item.id==='whisk'||k<2?0:1].mesh;
      out.sub(jaw.position).applyQuaternion(jaw.quaternion).add(jaw.position);
    }
    return out;
  };
  fork.deflect=(force,normal,coverage)=>tines?.flex(force,normal,coverage)??false;
  fork.rails=cache.get('dessert').rails;
  fork.fit=item=>{
    if(item===fork.item)return false;
    tines?.flex(0);
    if(!cache.has(item.id))cache.set(item.id,castHead(item));
    const casting=cache.get(item.id);
    const {rails,pieces}=casting;
    if(item.id==='dessert'||item.id==='plum'){
      casting.tines??=springSteel(pieces[0].geometry,item.id==='plum',(item.length-187)/.57);
    }
    tines=casting.tines;
    fork.name=item.name;fork.item=item;fork.rails=rails;
    silver.color.setHex(item.metal);brass.color.setHex(item.trim);
    enamel.color.setHex(item.grip);deep.color.copy(enamel.color).multiplyScalar(.42);
    actions.length=0;
    for(const [i,mesh] of mounts.entries()){
      const part=pieces[i];
      mesh.visible=!!part;mesh.matrixAutoUpdate=true;
      if(!part)continue;
      const {geometry,pivot,side,name}=part;
      mesh.geometry=geometry;mesh.name=name;
      mesh.rotation.set(0,0,0);mesh.position.copy(pivot);
      if(side||part.axis)actions.push({mesh,side,axis:part.axis,sweep:part.sweep,spin:part.spin});
    }
    fork.extension=(item.length-187)*.001;
    fork.animate(0,0);
    return true;
  };
  // The street probe is captured once, before the utensil is visible.
  // Use the silver's own reflection gain independently of the skin.
  fork.setReflections=(map,rotation)=>{
    if(!map)return;
    silver.envNode=polishedSteel(map);
    for(const [m,level] of [[silver,.81],[brass,.65],[enamel,.394],[deep,.419]]){
      if(rotation)m.envMapRotation=rotation;
      m.envMap=map;m.envMapIntensity=level;m.needsUpdate=true;
    }
  };
  return fork;
}

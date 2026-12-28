module.exports=async({p,ev,url,diag,log,ready,snap,until,tap,wait,assert,save,cdp})=>{
 await p.goto(url,{waitUntil:'commit'});await p.locator('#menuPlay').waitFor();await tap('#menuPlay');await ready();await wait(1100);await diag('ready');
 const sample=async(label)=>{
   await cdp.send('HeapProfiler.collectGarbage');
   const r=await ev(()=>{
    const bytes=new Set(),geometry=new Set(),textures=new Set(),rows=[],tex=[],source=new Set();
    function size(a){
      let length=0;
      for(const item of a){if(!item)continue;const buf=(item.isInterleavedBufferAttribute?item.data:item).array.buffer;if(bytes.has(buf))continue;bytes.add(buf);length+=buf.byteLength}
      return length;
    }
    const B=n=>Math.round(n/1048576*1000)/1000;
    function visit(node,family){
     if(node.geometry&&!geometry.has(node.geometry)){
      const g=node.geometry;geometry.add(g);const att=g.attributes;
      const id=node.regions?.[0]?.tag?.kind||node.foodTag?.kind||node.parent?.name||node.name||'other';
      const a={};for(const [k,attr] of Object.entries(att))a[k]=size([attr]);
      const i=size([g.index]);const total=Object.values(a).reduce((a,b)=>a+b,0)+i;
      rows.push({family,id,name:node.name,where:node.parent?.name,detail:node.earthLayer||'',n:node.regions?.length,index:i,a,tris:(g.index?.count||att.position?.count||0)/3,total});
     }
     if(node.material)for(const [k,texture] of Object.entries(node.material)){
      if(!texture?.isTexture||textures.has(texture))continue;textures.add(texture);
      const img=texture.image;if(!img||source.has(img))continue;source.add(img);
      tex.push({family,id:k,name:texture.name,w:img.width,h:img.height,bytes:img.width*img.height*4,type:img.constructor.name});
     }
    }
    const w=lane.world;
    for(const [k,n] of Object.entries({street:w.street,planet:w.planet,landscape:w.landscape,hand:lane.options.hand.scene,rest:lane.scene}))n.traverse(o=>visit(o,k));
    rows.sort((a,b)=>b.total-a.total);tex.sort((a,b)=>b.bytes-a.bytes);
    const grouped={};
    for(const r of rows){const n=r.family+'.'+r.id; const g=grouped[n]??={n:0,total:0,tris:0,index:0,by:{}};g.n++;g.total+=r.total;g.tris+=r.tris;g.index+=r.index;for(const [a,b] of Object.entries(r.a))g.by[a]=(g.by[a]||0)+b}
    const order=Object.entries(grouped).sort(([,a],[,b])=>b.total-a.total).map(([id,g])=>[id,B(g.total),g.n,Math.round(g.tris/1000),Object.keys(g.by).join('.')]);
    return {total:B(rows.reduce((a,b)=>a+b.total,0)),imgMB:B(tex.reduce((a,b)=>a+(b.bytes||0),0)),order,rows,tex};
   });
   await diag(label);await save(label,r);log(label,'geometries',r.rows.length,r.total,'textures',r.tex.length,r.imgMB,'top groups',r.order.slice(0,18).map(a=>a.slice(0,4).join(' ')).join(' / '));
 };
 await sample('film');await p.touchscreen.tap(190,260);await until('lane.nav.enabled');await wait(2300);await sample('street');
 await p.touchscreen.tap(210,330);await wait(2600);await diag('next');
};

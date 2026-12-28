// Exercise the original plate, its cavity and the actual transported mesh,
// including the matrix on the frame when the two surfaces change parents.
const {ids}=require('./tool-slots.cjs');
module.exports=async({ev,assert,log})=>{
  for(let selected=0;selected<4;selected++){
    const readings=await ev(selected=>{
      const entries=[];
      const actor=lane.cast[selected];
      for(let tool=0;tool<15;tool++){
        lane.setup({selected,tool,motion:'sample',age:.95,time:1.27});
        lane.draw(false);
        const o=lane.counter.mounts.get(selected);
        const {parcel,source,portion,rest}=o;
        const starts=source.root.visible&&!parcel.visible&&rest.every(p=>!p.root.visible);
        const draw=age=>{lane.setup({age,time:age+.32});lane.draw(false)};
        const local=node=>actor.root.worldToLocal(node.getWorldPosition(actor.root.position.clone()));
        // In the actor's coordinates the mailbox is in front (+Z).
        // The tip leads the grip, the grip leads the wrist and the tip
        // advances into the source until after the crust has separated.
        let travel=-Infinity,lead=Infinity;
        for(const u of [.374,.415,.509,.59,.652]){
          draw(1.64*u);
          const wrist=local(actor.limbs[0].palm),grip=local(actor.tool.grip),edge=local(actor.tool.mount);
          lead=Math.min(lead,edge.z-grip.z-.053,grip.z-wrist.z,edge.z-travel);
          travel=edge.z;
        }
        draw(1.64*.59);
        portion.root.updateWorldMatrix(true,false);
        source.root.updateWorldMatrix(true,false);
        const delta=Math.max(...source.root.matrixWorld.elements.map((v,i)=>Math.abs(v-portion.root.matrixWorld.elements[i])));
        const take=!source.root.visible&&parcel.visible&&portion.root.parent===parcel&&rest.length&&rest.every(p=>p.root.visible);
        const filling=p=>p.root.children.some(m=>m.name==='Freshly exposed sponge');
        const layered=filling(portion)&&rest.some(filling);
        const center=()=>portion.root.localToWorld(portion.center.clone());
        const from=center(),extension=actor.tool.extension;
        draw(1.14);
        const dust=o.frame.getObjectByName('Falling crumbs');
        const flecks=dust.visible&&dust.instanceMatrix.array.every(Number.isFinite);
        draw(1.53);
        const lift=center().y-from.y;
        const up=parcel.visible&&!dust.visible;
        draw(3.38);
        entries.push({tool:o.item,starts,take,delta,lead,extension,layered,volume:portion.volume,lift,up,flecks,ate:!parcel.visible&&!source.root.visible});
      }
      return entries;
    },selected);
    assert.equal(new Set(readings.map(r=>r.tool)).size,15);
    assert.deepEqual(readings.map(r=>r.tool),ids);
    for(const r of readings){
      const context=selected+' '+JSON.stringify(r);
      assert(r.starts&&r.take&&r.ate&&r.up&&r.flecks&&r.layered&&r.volume>0,context);
      assert(r.delta<1e-5&&r.lead>0&&r.extension<.01&&r.lift>.08,context);
    }
    log(selected,'max error',Math.max(...readings.map(r=>r.delta)),'minimum rise',Math.min(...readings.map(r=>r.lift)));
  }
  assert.equal(await ev('localStorage.length'),0);
};

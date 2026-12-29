import * as T from 'three/webgpu';
import {rest} from './rest.js';
import { half, fade, group } from './lib.js';
import {streetVerges} from './verges.js';
import {grassColor,lawnDetail} from './ground-grass.js';
import { batch,food } from './static.js';
import { fixStreetTransforms } from './street-draws.js';
import { parcels, lot } from './plan.js';
import { groundMaterials, roadways, baseLawn, parcelPaving } from './paving.js';
import { buildHome } from './homes.js';
import { streetWear, parcelWear } from './wear.js';
import { prepareUtilities } from './utility.js';
import { curbside, signs } from './curbside.js';
import { buildBike } from './bike.js';
import { gardens } from './gardens.js';
import { pollinators } from './garden-life.js';
import { summerBreeze } from './breeze.js';
import { outskirts } from './surroundings.js';
import { sideStreets } from './side-streets.js';
import {park} from './parking.js';
import {takeStreetWork,readyStreetWork} from './prepare-street.js';
export {startStreetWork} from './prepare-street.js';

export async function buildStreet({scene,tex,map,progress,options}){
  const prep=options.background===false?null:takeStreetWork();
  const m=groundMaterials(tex),blocks=[];
  await progress('Laying the sidewalks');
  roadways(scene,m);
  const pave=(parent,q)=>{
    const p=lot(parent,q);
    baseLawn(p,q,m);parcelPaving(p,q,m);
    return p;
  };
  // Start saved pavement work before building houses. Reparent the
  // same lots in their original order to keep saved object IDs stable.
  let lots;
  if(options.earlyCuts){
    const staging=new T.Group();
    await rest();
    lots=parcels.map(q=>pave(staging,q));
    options.earlyCuts.start(scene,staging);
    await rest();
  }
  streetWear(scene,m);
  signs(scene,map);
  const placeUtilities=prepareUtilities(scene,map);
  // Keep the Continue button responsive during construction. A progress
  // report already yields, so only take a turn between those reports.
  await rest();
  for(const q of parcels){
    const p=lots?lots[q.id]:pave(scene,q);
    if(lots)scene.add(p);
    blocks.push(p);parcelWear(p,q,m);
    const {walls,floors,tag}=buildHome(p,q);
    for(const a of walls)tag.blocks.push(map.rect(p,...a));
    for(const a of floors)tag.blocks.push(map.rect(p,...a));
    gardens(p,q,map,m,options.lite);curbside(p,q,map);
    if(q.id===1){
      const bike=group(p,-5.01,.004,7.935,half-.04,'Sunflower bicycle');
      buildBike(bike);
      food(bike,'bike').blocks.push(map.rect(p,-5.88,7.705,-4.13,8.115));
    }
    batch(p);
    if(q.id%3===1)await progress(['Planting the gardens','Painting the porches','Finishing the block'][Math.floor(q.id/3)]);
    else await rest();
  }
  options.earlyCuts?.lots?.(blocks);
  await progress('Raising the water tower');
  await outskirts(scene,m,map,options.limited);
  await rest();
  const courts=sideStreets(scene,m,map,options);
  const vehicles=park(scene,map,await readyStreetWork(prep));
  const verges=streetVerges(scene,blocks[0].getObjectByName('Cut lawn'));
  // Paint the edge blades after batching so replay keeps the original
  // layer order. Their constant UVs have no usable normal-map tangent.
  const rim=grassColor(new T.MeshStandardNodeMaterial({roughness:.94}));
  for(const block of blocks)block.getObjectByName('Fringe grass').material=rim;
  const wind=options.still?null:summerBreeze(scene,[...blocks,...courts]);
  const garden=options.still?null:pollinators(scene);
  function weather(t){wind?.step(t);garden?.(t)}
  weather(0);
  // Draw fewer individual blades as each lot recedes. The underlying
  // ground has the same palette and remains visible all the way to the hills.
  const lawns=blocks.map((block,i)=>[block.getObjectByName('Cut lawn').geometry,parcels[i]]);
  function detail(pos,density=1){
    verges(pos,density);
    for(const [g,q] of lawns){
      const distance=Math.hypot(pos.x-q.side*9.8,pos.z-q.center);
      const fraction=.125+.875*fade(44,15,distance);
      lawnDetail(g,fraction*density);
    }
  }
  function fitUtilities(geo){
    placeUtilities(geo);
    fixStreetTransforms(scene);
  }
  return {vehicles,blocks,weather,detail,wind,fitUtilities};
}

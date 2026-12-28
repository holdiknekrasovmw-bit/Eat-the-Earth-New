import * as T from 'three/webgpu';
import {populate} from './basin.js';
import {riverMaterial,riverMaps} from './current.js';
import {fieldArt,fields} from './meadow.js';
import {startTerrain,prepareValley,prepareContinents} from './prepare-valley.js';
import {planetSkin,continents} from './globe.js';
import {addContinent} from './continents.js';
import {bounded,unpack} from './transfer.js';
import {hemisphere} from './atlas.js';
import {farMap} from './crossing.js';
import {geography} from './earth-space.js';
import {bendGeometry,placeLandscape} from './valley-curve.js';

async function watershed(landscape,options,progress,job,survey){
  let water;
  if(job?.terrain){
    const [data,maps]=await Promise.all([job.terrain,riverMaps()]);
    if(data){
      try{
        const extra=data.ring?null:await survey;
        const terrain=await prepareValley(landscape,options,progress,data,maps,extra,await job.farms);
        options.prepared=true;
        return terrain;
      }catch(e){console.info('Preparing terrain locally',e.message)}
    }
    water=maps;
  }
  // On devices without workers, decode the field while calculating the
  // heights. Reuse any water maps already loaded before a worker failed.
  const [source,maps,geo]=await Promise.all([fieldArt(),water||riverMaps(),Promise.resolve(job?.basis).then(geography)]);
  const art=await fields(geo.land,options.lite,source,options.limited);
  const river=await riverMaterial(art.color,options.still,options.lite,options.streetPaint,maps);
  populate(landscape,geo.land,art,river.material);
  for(const mesh of landscape.children)bendGeometry(mesh.geometry);
  return {geo,...river};
}

export async function buildValley(options,progress,job=startTerrain(options),upload=options.upload){
  const landscape=new T.Group();
  landscape.name='Watershed';
  // The full planet, foothills and river all have independent artwork.
  // Join every decode here so even an early failure reaches the loader.
  const survey=job?.survey||prepareContinents();
  const [terrain,atlas,hills,{patches}]=await Promise.all([
    watershed(landscape,options,progress,job,survey),
    hemisphere(options.lite,upload,options.bitmap,survey.then(result=>result.heights),options.limited),
    farMap(),survey
  ]);
  const {geo,material,weather}=terrain;
  placeLandscape(landscape,material);
  const [skin]=await Promise.all([
    planetSkin(geo,material.map,{...options,hemisphere:atlas,hills}),
    progress('Tracing the coast')
  ]);
  const planet=new T.Group();
  planet.name='Continents';
  if(patches){
    for(const patch of patches)addContinent(planet,bounded(unpack(patch),patch.bounds),skin.material);
    options.preparedContinents=true;
  }else continents(planet,geo,skin.material);
  return {landscape,planet,geo,weather,keyAt:skin.keyAt,skin:skin.material,clouds:skin.clouds,field:material.map,hills:skin.hills,west:skin.west};
}

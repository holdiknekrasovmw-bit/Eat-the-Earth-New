# Rebuilding the scenery

All material maps are checked in under `src/terrain`. The normal HTML build uses those files directly. You can edit a road, move a building or change the lights without running any of the following tools.

These optional commands assume the project root as your current directory, Node.js 22.14 or newer, the locked npm dependencies and the `cwebp` executable from libwebp on your path. Run the scripts from the extracted source directory. Each one replaces its corresponding texture in `src/terrain`.

## Street reflections and icing

The game includes the uncut street's full HDR mip chain, overhead icing map and both resolutions of the diffuse lighting volume in `src/prelit.js`. Use `?liveprobe` on a regular desktop build while editing the street to see changes in reflections immediately. Regenerate the cached textures together when the street, lighting or renderer changes.

1. Run `node build.cjs Bake.html --bake-light`. This development page starts in an unsaved preview.
2. Open the page with WebGPU in a full desktop window and wait for the game to finish loading. In the developer console run the following expression and save its result as `src/prelit.js`.
3. Rebuild the game normally and run `npm test`.

```js
'export default ' + JSON.stringify(await lane.bakeLight()) + ';'
```

## Valley and skies

```sh
node tools/valley.mjs 4096 80
node tools/valley.mjs outer 82
node tools/currents.mjs
node tools/sky.mjs
node tools/night.mjs
```

Changing mountains or channels in `src/watershed.js` affects the first three commands. The game reads the same terrain functions for the mesh and for the fork. The mountains are part of the surface. The daylight texture supplies the sky and clouds. `tools/night.mjs` draws the dust lane and stars behind the globe.

## Planet

`node tools/surface.mjs` bakes the seamless ridge, field and ocean detail in `granite.webp`. This layer repeats at several scales so you can see texture under the fork as well as mountain ranges near the horizon. You can rebuild it without the elevation and vector files below.

The offline baker combines an elevation grid and land and water outlines. It shades the mountain chains, colors the biomes and coastal shelves, and bakes cloud density. `continents.webp` is the surface icing. `cloudbanks.webp` supplies the separate cloud layer. The shader in `src/globe.js` samples clouds at two altitudes and projects their shadows back onto the surface as you walk. `relief.webp` stores the bump signal, land mask and a dry-land value used for cake flavors. The relief, land shapes, lakes and rivers also inform the closer coastline and the compressed elevation data used for walking, aiming, cutting and drawing.

`tools/region.mjs` reads the local data through `tools/region-data.mjs`. `tools/pacific.mjs` sculpts the local river valley, coastal ridges and islands in both the paint and the elevation grid. The original continental relief takes over beyond 127 km. It bakes a near-coast strip (`shore.webp`) at progressively wider spacings from 1,520 to 540,000 metres, a local height grid in quarter metres and a global grid in metres. The terrain textures stay fixed on the icing when a forkful turns. The height fields are delta-coded together into `src/terrain/heights.js` and decoded at load time by `src/elevations.js`. Rebuild the strip after changing the geographic rotation in `src/earth-space.js`, the grid dimensions in `src/shore-grid.js` or the underlying geography.

If you need to rebuild the global textures, coastal strip or height fields, save these four inputs in `checks/geodata` using the filenames below. The HTML build and game do not use these raw files.

| Input | Source |
| --- | --- |
| [ETOPO5.DAT](https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO5/TOPO/ETOPO5/ETOPO5.DAT) | National Geophysical Data Center (1993). [5-minute Gridded Global Relief Data (ETOPO5)](https://doi.org/10.7289/V5D798BF). NOAA. Use the 18,662,400-byte signed big-endian file. |
| [ne_50m_land.geojson](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_land.geojson) | [Natural Earth land at 1:50m](https://www.naturalearthdata.com/downloads/50m-physical-vectors/), v5.1.2 |
| [ne_50m_lakes.geojson](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_lakes.geojson) | Natural Earth lakes at 1:50m, v5.1.2 |
| [ne_50m_rivers_lake_centerlines.geojson](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_rivers_lake_centerlines.geojson) | Natural Earth rivers and lake centerlines at 1:50m, v5.1.2 |

Data accessed December 24, 2026. Natural Earth publishes its map data under [public-domain terms](https://www.naturalearthdata.com/about/terms-of-use/). Elevations, color and climate are stylized for play.

```sh
node tools/planet.mjs 4320 checks/geodata
node tools/region.mjs checks/geodata
npm test
npm run build
npm run build:playtest
```

For repeated color adjustments, add `--cache` on the first planet run. Add `--cached` on later runs to reuse the cloud field. Regenerate it after changing `tools/climate.mjs` or the geography.

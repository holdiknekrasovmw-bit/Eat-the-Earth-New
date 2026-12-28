import {decodeBytes} from './decode-bytes.js';
import packed from './terrain/heights.js';
import {unpackElevations} from './shore-grid.js';

// A single, compressed height field is shared by drawing, the worker,
// the fork and the foot queries. Quarter metres around the valley and
// full metres at continental scale. Both sides of the coastline meet
// the same sea level.
export const packedElevations=()=>decodeBytes(packed);
export const elevations=()=>unpackElevations(packedElevations());

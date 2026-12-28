import {normalViewGeometry,positionViewDirection,vec3} from 'three/tsl';

// Valley and continent triangles meet along the same curved coastline.
// Give both sides the same thin blue rim at a grazing angle.
export function limbLight(){
  const edge=normalViewGeometry.dot(positionViewDirection).abs().saturate().oneMinus();
  return vec3(.04,.18,.62).mul(edge.pow(2.72))
    .add(vec3(.071,.49,.91).mul(edge.pow(8.7)))
    .add(vec3(.5,.69,1.18).mul(edge.pow(24)));
}

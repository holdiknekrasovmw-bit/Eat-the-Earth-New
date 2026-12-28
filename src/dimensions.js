// One world unit is a metre, including the globe, the district and
// the small bite on the car. No change of reference frame on growth.
export const planetRadius=6_371_000;
export const reliefCeiling=9_200;
export const fieldUnit=15,streetHeight=1.08*fieldUnit;
export const baseRadius=planetRadius+streetHeight;
export const totalVolume=4*Math.PI*planetRadius**3/3;
export const walkUnit=s=>s*Math.pow(s/(1+s/7450),-.19);

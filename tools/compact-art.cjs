// Optional offline baking tool. The checked-in WebPs need no runtime image
// library. Rerun with Sharp 0.35.5 after repainting the large terrain maps.
const sharp=require('sharp');
const {createHash}=require('node:crypto');
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const terrain=join(__dirname,'../src/terrain'),dest=join(terrain,'compact');
const widths={afternoon:2160,cloudbanks:1728,continents:2160,orbit:2048,outer:1728,shore:2048,valley:2048};
// Exclude relief, currents and all gameplay masks. Changing those pixels
// could affect a flavor or the placement of a river between two players.
async function bake(){
  mkdirSync(dest,{recursive:true});
  for(const [name,width] of Object.entries(widths)){
    const input=readFileSync(join(terrain,name+'.webp'));
    const hash=createHash('sha256').update(input).digest('hex').slice(0,20);
    const bytes=await sharp(input).resize({width}).webp({quality:89,effort:5}).toBuffer();
    writeFileSync(join(dest,name+'-'+hash+'.webp'),bytes);
  }
}
bake().catch(error=>{console.error(error);process.exitCode=1});

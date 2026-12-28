// Character measurements in millimetres, relative to the street at 1×.
// Same first-person eye and reach for everyone. These dimensions are
// for the silhouettes of the other players and the wardrobe only.
export const neighbors=[
  {id:'hal',name:'Hal',skin:0xe69c69,nail:0xf7b996,warm:0xd36542,hair:0x432023,light:0x673327,
    shirt:0x176469,edge:0x10484e,stripe:0xf8b832,trim:0xffedc8,pants:0xe8bb7d,cuff:0xffdb9c,
    shoe:0xca302a,shoeEdge:0x932124,sole:0x962627,
    waist:673,eye:1434,neck:30,hip:141,thigh:290,shin:287,ankle:114,
    shoulder:293,shoulderY:385,upper:318,lower:287,mitt:1.33,mouth:[0,-138,191],phase:.15},
  {id:'nia',name:'Nia',skin:0x995036,nail:0xc47658,warm:0x88322a,hair:0x2c1923,light:0x452434,
    shirt:0xf3a51a,edge:0xd16a16,stripe:0xffdf85,trim:0xfff2da,pants:0xf3a51a,cuff:0xffefcc,
    shoe:0xffedcd,shoeEdge:0x276056,sole:0x196451,
    waist:903,eye:1495,neck:22,hip:91,thigh:415,shin:411,ankle:99,
    shoulder:164,shoulderY:278,upper:308,lower:293,mitt:1.02,mouth:[0,-93,122],phase:2.12},
  {id:'mack',name:'Mack',skin:0xf1aa78,nail:0xffc39b,warm:0xd96b47,hair:0x933420,light:0xc74720,
    shirt:0xc44333,edge:0x89242a,stripe:0xee9b4c,trim:0xffe8b5,pants:0x304967,cuff:0x687890,
    shoe:0x8e492b,shoeEdge:0x5d2d24,sole:0x442522,
    waist:816,eye:1576,neck:81,hip:98,thigh:367,shin:364,ankle:108,
    shoulder:177,shoulderY:416,upper:338,lower:308,mitt:1.13,mouth:[0,-124,125],phase:4.4},
  {id:'dot',name:'Dot',skin:0xeaa26f,nail:0xc14353,warm:0xd35c4b,hair:0x857886,light:0xddd1c7,
    shirt:0x77a878,edge:0x4b7966,stripe:0xb3c790,trim:0xffedc9,pants:0x793454,cuff:0x9d4b66,
    shoe:0x7b2446,shoeEdge:0x43182f,sole:0x4d2138,
    waist:585,eye:1223,neck:34,hip:100,thigh:258,shin:261,ankle:81,
    shoulder:182,shoulderY:340,upper:281,lower:248,mitt:1.06,mouth:[0,-83,170],phase:5.9}
];
export const neighborFor=id=>neighbors.find(n=>n.id===id)||neighbors[0];

// Shared cross-section where the grip and forearm flex together.
export const armWidth=c=>c.id==='hal'?1.66:c.id==='nia'?.95:c.id==='mack'?1.05:.98;
export const wristRadius=26.4;

// Shared floor marks for the live character picker and its static renders.
export const portraitPose=[
  {turn:.128,offset:.006},{turn:.062,offset:-.012},
  {turn:-.084,offset:.04},{turn:-.14,offset:.032}
];

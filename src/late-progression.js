// Total calories in the current world. Order follows the wheel, and every
// serving counts no matter where it was taken or which tool was in hand.
export const toolGoals={
  dessert:0, mint:0, cherry:25e3, honey:125e3, plum:2e6, tongs:6e6, scoop:20e6,
  melon:52e6, tide:140e6, pizza:450e6, ember:2.5e9, icecream:23e9, whisk:400e9, star:4e12, golden:150e12
};

// Historical requirements apply only to servings from older builds.
export const lateWidths={tongs:.8,scoop:1,melon:1.3};
export const lateSizes={melon:7.75,tide:9.6,pizza:13.25,ember:22.5,icecream:40,whisk:90,golden:1000};
export const formerWidths={whisk:30,golden:450};

// Before this order, these instruments were earned by span alone.
// Consult this table only for cuts already present at the first upgrade.
export const priorWidths={tide:1.3,ember:1.8,pizza:4.1,icecream:12};

// Scale actual strokes, never calories. The ball holds more than a
// shallow slab at the same span. Compare volumes at a fixed body size.
export const latePower={
  melon:   {width:1.11,tempo:1},
  tide:    {width:1.32,tempo:1},
  pizza:   {width:1.39,tempo:1.02},
  ember:   {width:1.40,tempo:1},
  icecream:{width:1.34,tempo:1},
  whisk:   {width:1.35,tempo:1.08},
  star:    {width:1.58,tempo:1.03},
  golden:  {width:1.64,tempo:1}
};


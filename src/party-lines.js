// English recorded starts, mix gain, subtitle window and script.
// The left guest joins the other voice partway through the first line.
export const lines=[
  ['hello',    .746,.83,  .69, 2.52,'Happy birthday!'],
  ['thanks',  2.54, .91, 2.53, 4.53,'Aw, you guys.'],
  ['dig',     4.55, .96, 4.54, 5.68,'Can we dig in?'],
  ['piece',   5.71, .93, 5.69, 8.02,'Yeah, just… save me a piece.'],
  ['wait',   13.464,.96,13.4,15.46,'Wait, wait!'],
  ['right',  18.15, .99,18.09,19.06,'Right.'],
  ['planet', 19.19,1.02,19.12,21.74,'We’ve turned your planet into cake.'],
  ['question',21.94,.92,21.86,23.52,'Can you change it back?'],
  ['job',    23.60,1.105,23.54,27.03,'No. Your job is to eat the whole thing.'],
  ['full',   27.066,.93,27.04,28.71,'What if I get full?'],
  ['threat', 28.83,1.18,28.76,31.64,'Finish the Earth or we’ll have to eat you.'],
  ['birthday',31.99,.93,31.94,33.89,'Happy birthday.'],
  ['what',   36.16, .98,36.10,38.55,'What the hell just happened?']
];
export const greetLeft=.115;
export const voiceAt=Object.fromEntries(lines.map(([name,start])=>[name,start]));
voiceAt.cheer=voiceAt.hello+greetLeft;
voiceAt.laugh=3.116;
voiceAt.gulp=17.29;

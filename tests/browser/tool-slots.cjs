// Keep the expected keyboard and wheel order independent of the game catalog.
const shortcuts=Object.freeze({
  dessert:'1',mint:'2',cherry:'3',honey:'4',plum:'5',tongs:'6',scoop:'7',
  melon:'8',tide:'9',pizza:'0',ember:'Shift+1',icecream:'Shift+2',whisk:'Shift+3',star:'Shift+4',golden:'Shift+5'
});
module.exports={shortcuts,ids:Object.freeze(Object.keys(shortcuts))};

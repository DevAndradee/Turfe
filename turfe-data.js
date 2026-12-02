const skins = [
  {name:"Palomino Solar", coat:"#eeb35e", shade:"#9d5426", mane:"#fff0cd", socks:"#b06938", silk:"#ffdc59"},
  {name:"Ônix", coat:"#46516d", shade:"#181a30", mane:"#151529", socks:"#201e36", silk:"#ba91ff"},
  {name:"Tordilho Lunar", coat:"#f4f3ff", shade:"#8391a8", mane:"#e3e3f9", socks:"#545c79", silk:"#54efff"},
  {name:"Alazão Rubi", coat:"#d8794f", shade:"#903938", mane:"#a64e34", socks:"#8a4035", silk:"#ff8895"},
  {name:"Pampa", coat:"#fff0db", shade:"#a89791", mane:"#543128", socks:"#8e6759", silk:"#a5f66d"},
  {name:"Castanho Mogno", coat:"#9f5037", shade:"#582837", mane:"#251928", socks:"#352230", silk:"#ff8fe1"}
];
const names = ["Faísca","Meia-Noite","Neblina","Vendaval","Cometa","Trovão"];

function formatTime(seconds) {
  const ms=Math.round(seconds*1000);
  return String(Math.floor(ms/60000)).padStart(2,"0")+":"+
    String(Math.floor(ms/1000)%60).padStart(2,"0")+"."+String(ms%1000).padStart(3,"0");
}
const accessories=[
  {name:"Sem acessório",icon:""},
  {name:"Coroa dourada",shortName:"Coroa",placement:"head",raceOffsetX:-.07,raceOffsetY:-.12,racePixel:1/58,
    colors:["#713b26","#ffc535","#fff08e","#ff675b"],
    pixels:["1...1...1","12.121.21","122222221",".2232422.",".1222221.","..11111.."]},
  {name:"Laço coral",shortName:"Laço",placement:"neck",raceOffsetX:-.17,raceOffsetY:.11,racePixel:1/58,
    colors:["#682134","#ea4768","#ff9ba6","#fff0a8"],
    pixels:["11.....11","1321.1231","122141221",".1222221.","..11211..","..12.21..",".11...11."]},
  {name:"Lenço de corrida",shortName:"Lenço",placement:"neck",raceOffsetX:-.19,raceOffsetY:.19,racePixel:1/58,
    colors:["#173c66","#318ee0","#6de8ff","#fff2ac"],
    pixels:["...111111","..1333321","111222221","13322211.","12221121.","1111.121.",".....111."]},
  {name:"Chapéu de vaqueiro",shortName:"Vaqueiro",placement:"head",raceOffsetX:-.115,raceOffsetY:-.137,racePixel:.016,
    colors:["#582d24","#a96138","#e8a564","#6b3630","#ffd38e"],
    pixels:[
      "...11.111....",
      "..13513321...",
      "..13533321...",
      "1.13333221..1",
      "1214444441.21",
      "1331111111331",
      ".15533333321.",
      "..111111111.."
    ]},
  {name:"Chapéu de palha",shortName:"Palha",placement:"head",raceOffsetX:-.125,raceOffsetY:-.111,racePixel:.015,
    colors:["#875120","#eeb146","#fff0a0","#cf525d","#f28979"],
    pixels:[
      ".....11111.....",
      "....1333321....",
      "....1323221....",
      "...145444421...",
      "..11111111111..",
      "113333333322211",
      ".1111111111111."
    ]},
  {name:"Cartola de gala",shortName:"Cartola",placement:"head",raceOffsetX:-.095,raceOffsetY:-.15,racePixel:.016,
    colors:["#202039","#4c4568","#80709f","#a83f64","#ffe094"],
    pixels:[
      "..1111111..",
      "..1332221..",
      "..1322221..",
      "..1322221..",
      "..1322221..",
      "..1445441..",
      "11111111111",
      "13332222221",
      ".111111111."
    ]},
  {name:"Chapéu de feiticeiro",shortName:"Feiticeiro",placement:"head",raceOffsetX:-.115,raceOffsetY:-.168,racePixel:.016,
    colors:["#39225f","#7447b5","#ac7ae1","#ffc951","#70424b"],
    pixels:[
      "......111....",
      ".....1331....",
      "....13221....",
      "....1321.....",
      "...133421....",
      "...1322421...",
      "..13342221...",
      "..15554551...",
      "111111111111.",
      "1433333222221",
      ".11111111111."
    ]}
];

function drawAccessory(painter,id,x,y,size){
  const pattern=accessories[id];
  if(!pattern?.pixels) return;
  pattern.pixels.forEach((row,dy)=>{
    for(let dx=0;dx<row.length;dx++){
      if(row[dx]===".") continue;
      painter.fillStyle=pattern.colors[Number(row[dx])-1];
      painter.fillRect(x+dx*size,y+dy*size,size,size);
    }
  });
}
const defaultSetup=()=>({count:3,laps:3,team:names.map((name,skin)=>({name,skin,accessory:0}))});

function normalizeSetup(value){
  const setup=defaultSetup();
  if(!value || !Array.isArray(value.team)) return setup;
  if(Number.isInteger(value.count) && value.count>=2 && value.count<=6) setup.count=value.count;
  if(Number.isSafeInteger(value.laps) && value.laps>0) setup.laps=value.laps;
  value.team.slice(0,names.length).forEach((entry,index)=>{
    if(entry && typeof entry.name==="string" && Number.isInteger(entry.skin) && skins[entry.skin]){
      const accessory=Number.isInteger(entry.accessory) && accessories[entry.accessory] ? entry.accessory : 0;
      setup.team[index]={name:entry.name.slice(0,30),skin:entry.skin,accessory};
    }
  });
  return setup;
}

function readSetup(){
  try { return normalizeSetup(JSON.parse(localStorage.getItem("turfe-setup-v2"))); }
  catch { return defaultSetup(); }
}

function readRecord(laps){
  try {
    const time=Number(localStorage.getItem(recordKey(laps)));
    return Number.isFinite(time) && time>0 ? time : null;
  } catch { return null; }
}

function recordKey(laps){
  return "turfe-recorde-ritmo-v2-"+laps;
}

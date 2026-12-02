"use strict";

const get = id => document.getElementById(id);
const track = get("track");
const screen = track.getContext("2d");
const field = document.createElement("canvas");
field.width=track.width;
field.height=track.height;
const ctx = field.getContext("2d");
const pixelLayer = document.createElement("canvas");
pixelLayer.width=track.width;
pixelLayer.height=track.height;
const pixels = pixelLayer.getContext("2d");
screen.imageSmoothingEnabled=false;
const gallopArt=new Image();
gallopArt.src="galope-pixel.png";
const standingArt=new Image();
standingArt.src="cavalos-pixel.png";
const valleyArt=new Image();
valleyArt.src="pista-vale.png";
const coatFilters=[
  "none",
  "grayscale(1) sepia(.36) hue-rotate(193deg) saturate(1.9) brightness(.55) contrast(1.2)",
  "grayscale(1) sepia(.20) hue-rotate(188deg) saturate(1.35) brightness(1.07)",
  "saturate(1.55) hue-rotate(-14deg) brightness(.90)",
  "grayscale(1) sepia(.16) brightness(1.25) contrast(1.04)",
  "saturate(1.52) hue-rotate(-23deg) brightness(.66) contrast(1.1)"
];
const gallopSprites=coatFilters.map(()=>[]);
const strides=[];
const map = get("map").getContext("2d");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let selection=readSetup();
try {
  if(location.hash) selection=normalizeSetup(JSON.parse(decodeURIComponent(location.hash.slice(1))));
} catch {}
const {team,count}=selection;
let runners = [], ordered = [], mode = "ready", totalLaps = selection.laps;
let elapsed = 0, countdown = 3, launch = 0, last = performance.now(), hudTime = 0;
let podiumTimer;
let finishedAt=0;
const finishRunOut=.65;
const gameAudio=createTurfeAudio();
let soundOn=false;
const tone=gameAudio.tone;
const boostSchedule={firstMin:4,firstMax:9,nextMin:6,nextMax:13};
let nextBoostAt=0, boostPending=false;
let announcedLeader=null, announcedLap=1, announcedAt=-3;
let powerFlashTimer;
const powers={
  boost:{duration:2.1,delta:.065,label:"recebeu o boost",color:"#ffce4f"}
};

function activePower(runner){
  return runner && runner.finish===null && elapsed<runner.powerUntil ? powers[runner.power] : null;
}

function applyBoost(index){
  const runner=runners[index], power=powers.boost;
  if(mode!=="boost" || !runner || runner.finish!==null) return;
  boostPending=false;
  runner.power="boost";
  runner.powerUntil=elapsed+power.duration;
  get("target").selectedIndex=index;
  get("boostChoice").hidden=true;
  scheduleNextBoost();
  const status=get("powerStatus");
  status.textContent=runner.name+" "+power.label+"!";
  status.hidden=false;
  const flash=get("powerFlash");
  flash.className="boost-flash";
  flash.textContent="BOOST!";
  flash.hidden=false;
  clearTimeout(powerFlashTimer);
  powerFlashTimer=setTimeout(()=>{
    powerFlashTimer=undefined;
    flash.hidden=true;
  },850);
  gameAudio.effect("boost");
  updateMode("running");
  last=performance.now();
  setCue("JÁ!","go");
  renderHud();
  racePicture();
}

function releaseBoost(){
  if(mode!=="running" || boostPending || elapsed<nextBoostAt) return;
  boostPending=true;
  updateMode("boost");
  renderBoostChoice();
  tone(698,.12,.07,"triangle");
  tone(1047,.2,.08,"triangle",.08);
}

function renderBoostChoice(){
  const choice=get("boostChoice");
  const choices=get("boostChoices");
  choices.replaceChildren(...runners.map((runner,index)=>{
    const button=document.createElement("button");
    button.type="button";
    button.className="boost-choice-horse";
    button.disabled=runner.finish!==null;
    button.addEventListener("click",()=>applyBoost(index));

    const portrait=document.createElement("span");
    portrait.className="skin-thumbnail boost-choice-art";
    portrait.style.backgroundPosition=(runner.skin%3)*50+"% "+(runner.skin<3?0:100)+"%";
    portrait.setAttribute("aria-hidden","true");

    const name=document.createElement("strong");
    name.textContent=runner.name;
    const laneLabel=document.createElement("small");
    laneLabel.textContent=runner.finish===null ? "Raia "+(index+1) : "Chegou";
    button.append(portrait,name,laneLabel);
    return button;
  }));
  choice.hidden=false;
  choices.querySelector("button:not(:disabled)")?.focus({preventScroll:true});
}

function path(g, color, draw) {
  g.beginPath();
  draw(g);
  g.fillStyle = color;
  g.fill();
}

function oval(g, x, y, rx, ry, color, angle = 0) {
  path(g, color, p => p.ellipse(x,y,rx,ry,angle,0,Math.PI*2));
}

function stroke(g, color, width, points) {
  g.beginPath();
  g.moveTo(...points[0]);
  for (const point of points.slice(1)) g.lineTo(...point);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.stroke();
}

function horse(g, x, y, size, skin, phase, moving, number) {
  g.save();
  g.translate(x,y);
  g.scale(size,size);
  const bob = moving ? Math.sin(phase*2)*2.4 : Math.sin(phase)*.65;
  oval(g,0,4,51,7,"#180f1590");
  g.translate(0,bob);
  function leg(root, lift, far, front) {
    const swing = moving ? Math.sin(phase + lift) : far ? .34 : -.08;
    const curl = moving ? Math.max(0,Math.cos(phase + lift)) : 0;
    const knee = root + (front ? 4 : -7) + swing*16;
    const hoof = knee + (front ? -4 : 6) + swing*8 - curl*12;
    const end = 1 - curl*25 - bob*.45;
    stroke(g,far ? skin.shade : skin.coat,7,[[root,-35],[knee,-16-curl*6]]);
    stroke(g,far ? skin.shade : skin.socks,4,[[knee,-16-curl*6],[hoof,end-2]]);
    stroke(g,"#241e23",4,[[hoof-2,end],[hoof+3,end]]);
  }
  leg(-29,2.7,true,false);
  leg(27,4,true,true);
  path(g,skin.mane,p=>{
    p.moveTo(-35,-44);p.bezierCurveTo(-49,-50,-56,-39,-76,-40 + bob*2);
    p.bezierCurveTo(-61,-28,-49,-32,-36,-37);p.closePath();
  });
  const coat=g.createLinearGradient(0,-56,0,-24);
  coat.addColorStop(0,skin.coat);coat.addColorStop(1,skin.shade);
  oval(g,-5,-41,37,15,coat,-.03);
  oval(g,-28,-40,15,14,coat);
  oval(g,21,-41,14,14,coat);
  oval(g,-13,-48,24,4,"#fff4d72c",-.065);
  oval(g,25,-40,7,10,"#38232628",.24);
  if(skin === skins[4]){
    oval(g,-26,-42,12,10,"#79533b",-.3);
    oval(g,14,-36,10,8,"#79533b",.4);
  }
  if(skin === skins[2]){
    for(const [px,py,radius] of [[-30,-46,3],[-22,-39,2],[-15,-47,2],[-5,-42,3],[5,-46,2],[12,-38,2]]){
      oval(g,px,py,radius,radius*.72,"#59656848");
    }
  }
  const head = moving ? Math.sin(phase + .7)*3 : 0;
  path(g,skin.mane,p=>{
    p.moveTo(10,-47);p.quadraticCurveTo(18,-67,36,-76+head);
    p.lineTo(43,-69+head);p.lineTo(23,-45);p.closePath();
  });
  path(g,coat,p=>{
    p.moveTo(15,-38);p.quadraticCurveTo(22,-65,40,-73+head);
    p.lineTo(48,-67+head);p.quadraticCurveTo(39,-51,30,-36);p.closePath();
  });
  path(g,skin.coat,p=>{
    p.moveTo(36,-70+head);p.lineTo(36,-82+head);p.lineTo(43,-74+head);
    p.lineTo(46,-81+head);p.lineTo(48,-73+head);p.lineTo(66,-60+head);
    p.quadraticCurveTo(69,-52+head,60,-51+head);
    p.lineTo(43,-59+head);p.lineTo(36,-70+head);
  });
  if(skin===skins[3] || skin===skins[0]){
    stroke(g,skin===skins[3]?"#ffe4d1":"#f8c988",2.4,[[48,-72+head],[54,-66+head],[61,-61+head]]);
  }
  stroke(g,skin.shade,3,[[48,-69+head],[55,-56+head],[63,-54+head]]);
  oval(g,48,-66+head,2.4,2.2,"#151617");
  oval(g,48.5,-66.6+head,.75,.75,"#fff");
  oval(g,63,-57+head,1.8,1.3,skin.mane);
  leg(-32,.5,false,false);
  leg(25,1.75,false,true);
  path(g,skin.silk,p=>{p.moveTo(-23,-53);p.lineTo(8,-51);p.lineTo(4,-31);p.lineTo(-21,-31);p.closePath();});
  stroke(g,"#202823",4,[[-20,-54],[10,-53]]);
  g.fillStyle="#1d2420";g.font="bold 12px Consolas, monospace";g.textAlign="center";
  g.fillText(number,-9,-37);
  // Jockey inclinado sobre a sela.
  const lean = moving ? 10 : 3;
  stroke(g,"#272c35",7,[[-2,-62],[-12,-50],[2,-39]]);
  stroke(g,"#f4e8d8",5,[[-1,-59],[-8,-50],[5,-43]]);
  stroke(g,"#21252c",5,[[4,-42],[10,-43]]);
  stroke(g,skin.silk,12,[[-3,-62],[9+lean,-75]]);
  stroke(g,skin.silk,5,[[10+lean,-74],[23+lean,-65],[37,-65+head]]);
  stroke(g,"#392e2b",1.4,[[37,-65+head],[59,-57+head]]);
  oval(g,13+lean,-81,6,7,"#bd8c71",.2);
  oval(g,12+lean,-85,8,5,skin.silk,-.13);
  stroke(g,"#26302b",2,[[11+lean,-83],[23+lean,-83]]);
  g.restore();
}

const headAnchors=[
  [.83,.19],[.83,.20],[.85,.22],[.85,.22],
  [.83,.21],[.83,.19],[.83,.18],[.85,.17]
];

function gallopFrame(index,moving,sprinting,visualTime){
  if(!strides[index] || visualTime<strides[index].time) strides[index]={phase:2+index*3,time:visualTime};
  const stride=strides[index];
  if(moving) stride.phase+=(visualTime-stride.time)*(sprinting?28:21);
  stride.time=visualTime;
  return moving ? Math.floor(stride.phase)%8 : 2;
}

function gallopSprite(skinIndex,frame){
  const cached=gallopSprites[skinIndex][frame];
  if(cached) return cached;
  const sprite=document.createElement("canvas");
  sprite.width=192;
  sprite.height=192;
  const paint=sprite.getContext("2d");
  paint.scale(sprite.width,sprite.height);
  paint.imageSmoothingEnabled=false;

  const column=frame%4, row=Math.floor(frame/4);
  const frameW=gallopArt.naturalWidth/4, frameH=gallopArt.naturalHeight/2;
  const sourceX=Math.round(column*frameW), sourceY=Math.round(row*frameH);
  const sourceW=Math.round((column+1)*frameW)-sourceX, sourceH=Math.round((row+1)*frameH)-sourceY;
  function drawFrame(filter){
    paint.filter=filter;
    paint.drawImage(gallopArt,sourceX,sourceY,sourceW,sourceH,0,0,1,1);
    paint.filter="none";
  }
  function tintRegion(filter,points,glaze){
    paint.save();
    paint.beginPath();
    paint.moveTo(...points[0]);
    for(const point of points.slice(1)) paint.lineTo(...point);
    paint.closePath();
    paint.clip();
    drawFrame(filter);
    if(glaze){
      paint.fillStyle=glaze;
      paint.fillRect(0,0,1,1);
    }
    paint.restore();
  }

  drawFrame(coatFilters[skinIndex]);
  paint.globalCompositeOperation="source-atop";
  const [headX,headY]=headAnchors[frame];
  const mane=[[.40,.1],[headX-.08,headY-.08],[headX+.018,headY-.05],
    [headX-.045,headY+.025],[headX-.20,headY+.19],[.51,.40],[.43,.35]];
  const tail=[[0,.29],[.25,.28],[.34,.33],[.32,.41],[.24,.49],[.13,.57],[0,.59]];

  if(skinIndex===2){
    const ivory="grayscale(.96) sepia(.18) brightness(1.20)";
    tintRegion(ivory,mane);
    tintRegion(ivory,tail);
    for(const [x,y,w] of [[.35,.40,.020],[.40,.47,.020],[.46,.42,.017],[.49,.49,.022],
      [.55,.45,.019],[.58,.51,.015],[.64,.46,.016]]){
      path(paint,"#fff6dfaa",p=>{
        p.moveTo(x,y-w);p.lineTo(x+w,y-.004);p.lineTo(x+w*.6,y+w);
        p.lineTo(x-w*.6,y+w*.75);p.lineTo(x-w,y);p.closePath();
      });
    }
  }
  if(skinIndex===3 || skinIndex===5){
    const hair=skinIndex===3 ? "sepia(.57) saturate(2.4) hue-rotate(-20deg) brightness(.77)"
      : "grayscale(1) sepia(.28) hue-rotate(192deg) saturate(1.4) brightness(.52)";
    const copper=skinIndex===3 ? "#aa35235c" : null;
    tintRegion(hair,mane,copper);
    tintRegion(hair,tail,copper);
    if(skinIndex===3){
      const blaze="grayscale(.85) sepia(.12) brightness(1.45)";
      tintRegion(blaze,[[headX+.035,headY+.045],[headX+.067,headY+.06],
        [headX+.095,headY+.125],[headX+.122,headY+.155],[headX+.095,headY+.168],
        [headX+.079,headY+.12]]);
    }
  }
  if(skinIndex===4){
    const chocolate="sepia(.55) saturate(1.62) hue-rotate(-22deg) brightness(.55) contrast(1.13)";
    tintRegion(chocolate,[[.27,.36],[.32,.32],[.42,.35],[.44,.41],[.50,.43],
      [.48,.49],[.52,.55],[.46,.60],[.39,.55],[.34,.58],[.30,.52],[.27,.55],[.25,.46]]);
    tintRegion(chocolate,[[headX-.16,headY+.14],[headX-.09,headY+.13],
      [headX-.055,headY+.18],[headX-.08,headY+.25],[headX-.045,headY+.29],
      [headX-.095,headY+.39],[headX-.17,headY+.35],[headX-.155,headY+.28],[headX-.19,headY+.23]]);
    tintRegion(chocolate,[[.42,.12],[.71,.12],[.81,.19],[.75,.22],[.67,.21],[.59,.26],[.5,.25],[.44,.20]]);
    tintRegion(chocolate,[[.01,.4],[.13,.36],[.24,.34],[.30,.35],[.29,.38],
      [.21,.39],[.15,.43],[.07,.46],[0,.51]]);
    tintRegion(chocolate,[[headX-.024,headY+.020],[headX+.040,headY+.036],
      [headX+.062,headY+.082],[headX+.069,headY+.112],[headX+.03,headY+.12],
      [headX-.022,headY+.083]]);
  }

  gallopSprites[skinIndex][frame]=sprite;
  return sprite;
}

function racingHorse(x,y,index,skinIndex,moving,sprinting,accessory,visualTime){
  const skin=skins[skinIndex], size=teamSize()>4 ? 130 : 158;
  const equipment=accessories[accessory];
  if(standingArt.naturalWidth){
    const width=standingArt.naturalWidth/3, height=standingArt.naturalHeight/2;
    const standingSize=size*.9;
    const stride=Math.sin(visualTime*10+index*1.7);
    const bob=moving ? stride*2.2 : 0;
    const left=x-standingSize/2, top=y-standingSize*.88+bob;
    oval(ctx,x,y+3,size*.29,4,"#572e2655");
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(standingArt,(skinIndex%3)*width,Math.floor(skinIndex/3)*height,
      width,height,left,top,standingSize,standingSize);
    ctx.restore();
    if(moving){
      const dust=Math.max(0,stride)*.55+.18;
      for(let puff=0;puff<3;puff++){
        const drift=(visualTime*32+puff*19+index*13)%26;
        oval(ctx,left+standingSize*(.22-drift/180),y+2-drift*.32,
          (2+puff)*dust,1.7*dust,"rgba(244,194,119,"+(0.22-drift/150)+")");
      }
    }
    if(equipment.pixels){
      const neckDrop=equipment.placement==="neck"?.095:0;
      drawAccessory(ctx,accessory,left+(.85+equipment.raceOffsetX)*standingSize,
        top+(.115+equipment.raceOffsetY+neckDrop)*standingSize,standingSize*equipment.racePixel);
    }
    return;
  }
  if(!standingArt.naturalWidth) return;
  if(!gallopArt.naturalWidth){
    horse(ctx,x,y,size/173,skin,visualTime*(sprinting?24:19)+index*2,moving,index+1);
    if(equipment.pixels){
      drawAccessory(ctx,accessory,x+size*.18,y-size*(equipment.placement==="head"?.49:.31),size*equipment.racePixel);
    }
    return;
  }
  const frame=gallopFrame(index,moving,sprinting,visualTime);
  const airborne=frame===0 || frame===7;
  oval(ctx,x,y+3,size*.32,5,"#572e2648");
  oval(ctx,x+3,y+3,size*(airborne?.21:.24),3,airborne?"#4c291c36":"#4c291c75");
  const left=Math.round(x-size/2), top=Math.round(y-size*.83);
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(gallopSprite(skinIndex,frame),left,top,size,size);
  ctx.restore();
  if(equipment.pixels){
    const [headX,headY]=headAnchors[frame];
    drawAccessory(ctx,accessory,left+(headX+equipment.raceOffsetX)*size,
      top+(headY+equipment.raceOffsetY)*size,size*equipment.racePixel);
  }
}

const scenery = document.createElement("canvas");
scenery.width=940;scenery.height=435;
const scene = scenery.getContext("2d");
function texture(seed) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const random = texture(4321);
function backdrop() {
  const sky=scene.createLinearGradient(0,0,0,238);
  sky.addColorStop(0,"#3c9ee0");sky.addColorStop(.62,"#84d9ed");sky.addColorStop(1,"#dbf4d2");
  scene.fillStyle=sky;scene.fillRect(0,0,940,435);
  const glow=scene.createRadialGradient(704,130,9,704,130,179);
  glow.addColorStop(0,"#fff5a8bc");glow.addColorStop(1,"#fff4ab00");
  scene.fillStyle=glow;scene.fillRect(0,0,940,243);
  oval(scene,704,108,37,37,"#fff199");
  for(const [x,y,r] of [[102,89,25],[325,111,15],[502,69,26],[815,101,23]]){
    oval(scene,x,y,r*2.6,r*.55,"#cff6ee");
    oval(scene,x-r*.8,y-r*.32,r*.85,r*.59,"#f4fff0");
    oval(scene,x+r*.16,y-r*.55,r*1.05,r*.8,"#f4fff0");
    oval(scene,x+r*1.04,y-r*.27,r*.82,r*.52,"#e5fbef");
  }
  for(let layer=0;layer<3;layer++){
    path(scene,["#7bc4a3","#5aa181","#41806a"][layer],p=>{
      p.moveTo(0,250);
      for(let x=0;x<=960;x+=20){
        const y=158+layer*17+Math.sin(x*.011+layer)*15+Math.cos(x*.024-layer)*9+random()*7;
        p.lineTo(x,y);
      }
      p.lineTo(940,255);p.closePath();
    });
  }
  // Arquibancada, luzes e público.
  scene.fillStyle="#242a2b";scene.fillRect(0,187,432,40);
  scene.fillStyle="#372e33";scene.fillRect(0,166,432,12);
  path(scene,"#211e27",p=>{p.moveTo(0,156);p.lineTo(408,156);p.lineTo(447,168);p.lineTo(0,173);p.closePath();});
  for(let row=0;row<4;row++){
    scene.fillStyle=row%2?"#43383a":"#544449";scene.fillRect(0,178+row*9,423,7);
    for(let i=0;i<85;i++){
      const x=random()*422;
      oval(scene,x,180+row*9+random()*3,1.2,1.8,["#d6a77b","#85958c","#926d63","#26242a"][i%4]);
    }
  }
  for(let x=32;x<425;x+=62){
    stroke(scene,"#242830",4,[[x,169],[x,218]]);
    oval(scene,x+6,173,6,1.4,"#ffd8a2");
  }
  for(const x of [465,846]){
    stroke(scene,"#36313a",3,[[x,124],[x,215]]);
    stroke(scene,"#4a3a40",5,[[x-10,123],[x+10,123]]);
    for(let i=-1;i<=1;i++) oval(scene,x+i*7,123,2.5,1.7,"#fce2ab");
  }
  const grass=scene.createLinearGradient(0,201,0,435);
  grass.addColorStop(0,"#9ec45e");grass.addColorStop(1,"#5d983c");
  scene.fillStyle=grass;scene.fillRect(0,213,940,222);
  for(let i=0;i<1450;i++){
    const x=random()*940,y=214+random()*221;
    scene.fillStyle=i%2?"#c7ba712a":"#171f244c";scene.fillRect(x,y,1+random()*8,1);
  }
  for(let i=0;i<72;i++){
    const x=random()*940,y=215+random()*16;
    scene.fillStyle="#3c783e";scene.fillRect(x,y,2,6);
    scene.fillStyle=["#fff7ae","#ff9da9","#fffdf0","#caa3f3"][i%4];
    scene.fillRect(x-2,y-1,6,3);
  }
}
backdrop();

function lane(index) { return 254 + index * 120 / (teamSize()-1); }
function teamSize() { return count; }

function cameraRunner(camera, target){
  if(camera==="close") return runners[Math.max(0,target)];
  if(camera==="player") return runners[0];
  return ordered[0];
}

function drawLapGate(x,lap){
  const lastLap=lap===totalLaps;
  const text=lap===0 ? "LARGADA" : lastLap ? "CHEGADA" : "FIM DA VOLTA "+lap;
  const dark=lap===0 || lastLap ? "#263e34" : "#8a541e";
  for(let i=0;i<23;i++) for(let j=0;j<3;j++){
    ctx.fillStyle=(i+j)%2 ? dark : "#fff1bb";
    ctx.fillRect(x+8*j,242+8*i,8,8);
  }
  stroke(ctx,"#fff1bb",4,[[x+12,197],[x+12,245]]);
  ctx.fillStyle=dark;
  ctx.fillRect(x-65,190,154,26);
  ctx.fillStyle="#fff1bb";
  ctx.font="bold 15px Consolas,monospace";
  ctx.textAlign="center";
  ctx.fillText(text,x+12,209,144);
}

function racePicture() {
  ctx.drawImage(scenery,0,0);
  const finishAge=mode==="finished" ? Math.min(finishRunOut,(performance.now()-finishedAt)/1000) : 0;
  const visualTime=elapsed+(mode==="finished" && reduced.matches ? finishRunOut : finishAge);
  const moving=(mode==="running" || (mode==="finished" && finishAge<finishRunOut)) && !reduced.matches;
  const leader = ordered[0]?.distance || 0;
  const camera=get("camera").value;
  const target=Math.max(0,get("target").selectedIndex);
  const focused=cameraRunner(camera,target)?.distance ?? leader;
  const scroll = reduced.matches ? 0 : focused*330;
  if(valleyArt.naturalWidth){
    const margin=valleyArt.naturalWidth*.13;
    const drift=margin*(.5+.5*Math.sin(scroll/2200));
    ctx.drawImage(valleyArt,drift,0,valleyArt.naturalWidth-margin,valleyArt.naturalHeight,0,0,940,270);
  }
  const dirt=ctx.createLinearGradient(0,241,0,435);
  dirt.addColorStop(0,"#e8b56d");dirt.addColorStop(.18,"#d99a58");dirt.addColorStop(.62,"#c47a48");dirt.addColorStop(1,"#914a38");
  ctx.fillStyle=dirt;ctx.fillRect(0,242,940,184);
  const grain=texture(81);
  for(let i=0;i<920;i++){
    const x=(grain()*940-scroll*.85%940+940)%940,y=243+grain()*182;
    ctx.fillStyle=i%3?"#eaba8b43":"#3e24274f";ctx.fillRect(x,y,1+grain()*9,1);
  }
  ctx.fillStyle="#ffe0a158";
  for(let i=0;i<teamSize()-1;i++){
    const y=(lane(i)+lane(i+1))/2;
    for(let x=-scroll%54;x<940;x+=54) ctx.fillRect(x,y,29,2);
  }
  function rail(y,color,step) {
    for(let x=-scroll%step;x<940;x+=step) stroke(ctx,"#514741",5,[[x,y],[x,y+13]]);
    stroke(ctx,color,3,[[0,y],[940,y]]);
  }
  rail(235,"#dfba90",70);
  const base=194+Math.min(493,leader*1050);
  const pixelsPerLap=1200;
  for(let crossing=Math.floor(focused);crossing<=Math.ceil(focused);crossing++){
    const lineX=base+(crossing-focused)*pixelsPerLap+(count>4?48:58);
    if(lineX>=-90 && lineX<=track.width+65) drawLapGate(lineX,crossing);
  }
  const laneOrder=runners.map((runner,i)=>i);
  if(camera==="close" && mode!=="finished" && count>=4){
    laneOrder.splice(target,1);
    laneOrder.push(target);
  }
  const labels=laneOrder.map(i=>{
    const runner=runners[i];
    const skin=skins[runner.skin], y=lane(i);
    const runOut=runner.finish!==null ? Math.min(125,Math.max(0,visualTime-runner.finish)*145) : 0;
    const x=Math.min(854,Math.max(105,base+(runner.distance-focused)*pixelsPerLap+runOut));
    const gallop = moving && (runner.finish === null || visualTime-runner.finish < finishRunOut);
    const power=activePower(runner);
    const sprint=power===powers.boost;
    if(gallop){
      for(let p=0;p<10;p++){
        const trail=(visualTime*69+p*13)%90;
        oval(ctx,x-26-trail,y-2-Math.sin(trail/70)*9,2+trail/19,1.8,"rgba(255,184,111,"+(1-trail/90)*(sprint?.68:.27)+")");
      }
    }
    racingHorse(x,y,i,runner.skin,gallop,sprint,runner.accessory,visualTime);
    const label = runner.name.length>19 ? runner.name.slice(0,18)+"…" : runner.name;
    const labelY=y-(teamSize()>4?67:81);
    if(power && !reduced.matches){
      for(let p=0;p<6;p++){
        const angle=elapsed*6+p*Math.PI/3;
        ctx.fillStyle=power.color;
        const px=x+Math.cos(angle)*53, py=y-36+Math.sin(angle)*27;
        if(sprint){
          ctx.fillRect(px-10,py,15,3);
          ctx.fillRect(px,py-2,4,7);
        }else{
          oval(ctx,px,py,4+(p%3),4+(p%3),"#dc9dffc4");
          oval(ctx,px-1,py-2,1.5,1.5,"#fff1ff");
        }
      }
    }
    const labelX=accessories[runner.accessory].placement==="head" ? x-22 : x;
    return {label,x,y,labelX,labelY,skin,i,power};
  });
  rail(425,"#d1ae82",92);
  const close=camera==="close" && mode!=="finished";
  const zoom=close ? (count<=4 ? 1.18 : 1.06) : 1;
  const w=track.width/zoom, h=track.height/zoom;
  const subject=labels.find(label=>label.i===target);
  const viewX=close && subject ? Math.min(track.width-w,Math.max(0,subject.x-w*.42)) : 0;
  const centerY=close ? (lane(0)+lane(teamSize()-1))/2 : subject?.y-42;
  const viewY=close && subject ? Math.min(track.height-h,Math.max(0,centerY-h*.53)) : 0;
  pixels.drawImage(field,0,0);
  screen.drawImage(pixelLayer,viewX,viewY,w,h,0,0,track.width,track.height);
  const fontSize=close ? (track.clientWidth<540 ? 24 : 18) : 14;
  screen.font="bold "+fontSize+"px system-ui";
  screen.textAlign="center";
  for(const {label,labelX:worldX,labelY:worldY,skin,i,power} of labels){
    if(close && count>=4 && i!==target && !power) continue;
    const x=(worldX-viewX)*zoom, labelY=(worldY-viewY)*zoom;
    const width=screen.measureText(label).width+14;
    screen.fillStyle=i===0?"#49321e":"#234932";
    screen.fillRect(x-width/2,labelY-fontSize,width,fontSize+5);
    if(i===0){screen.fillStyle="#ffcb62";screen.fillRect(x-width/2,labelY-fontSize,3,fontSize+5);}
    screen.fillStyle=skin.silk;
    screen.fillText(label,x,labelY);
    screen.font="16px system-ui";
    if(power) screen.fillText(power===powers.boost?"⚡":"🌀",x-width/2-11,labelY+2);
    screen.font="bold "+fontSize+"px system-ui";
  }
}

function drawMap(){
  map.clearRect(0,0,240,78);
  map.beginPath();
  map.ellipse(120,40,99,24,0,0,Math.PI*2);
  map.strokeStyle="#334058";
  map.lineWidth=12;
  map.stroke();
  map.strokeStyle="#525c6b";
  map.lineWidth=1;
  map.stroke();
  stroke(map,"#ffcc83",2,[[219,33],[219,47]]);
  for(let i=runners.length-1;i>=0;i--){
    const runner=runners[i];
    const angle=(runner.distance%1)*Math.PI*2;
    const x=120+Math.cos(angle)*(99+(i%3-1)*3);
    const y=40+Math.sin(angle)*(24+(i%3-1)*3);
    oval(map,x,y,i===0?6:4,i===0?6:4,"#131925");
    oval(map,x,y,i===0?4:3,i===0?4:3,skins[runner.skin].silk);
  }
}

function standings() {
  if(mode==="ready" || mode==="countdown") return [...runners];
  return [...runners].sort((a,b)=>(a.finish??Infinity)-(b.finish??Infinity) || b.distance-a.distance);
}

function lapOf(runner){
  return Math.min(totalLaps,Math.floor(runner?.distance ?? 0)+1);
}

function renderLapBoard(runner,camera){
  const lap=lapOf(runner);
  const completed=runner?.finish!=null;
  const message=mode==="finished" ? "Prova encerrada" : completed ? "Concluiu" : "Volta "+lap+" de "+totalLaps;
  const display=get("lap");
  if(display.textContent!==message) display.textContent=message;
  get("lapHorse").textContent=runner ? (camera==="leader" ? "Líder · " : "")+runner.name : "";
  const portrait=get("lapHorseArt");
  if(runner) portrait.style.backgroundPosition=(runner.skin%3)*50+"% "+(runner.skin<3?0:100)+"%";
  get("lapBadge").hidden=lap!==totalLaps || completed || mode==="finished";
  const progress=get("lapProgress");
  if(progress) progress.value=completed ? 1 : (runner?.distance ?? 0)%1;
  const lapPass=get("lapPass");
  const showPass=mode==="finished" || (runner && Number.isFinite(runner.crossedAt) && elapsed-runner.crossedAt<2.15);
  lapPass.hidden=!showPass;
  if(showPass){
    const crossed=mode==="finished" ? totalLaps : Math.floor(runner.distance);
    const text=mode==="finished" || completed ? lapDistanceLabel(crossed) : "Volta "+crossed+" completa";
    if(lapPass.textContent!==text) lapPass.textContent=text;
  }
}

function lapDistanceLabel(laps){
  return laps+(laps===1 ? " volta completa" : " voltas completas");
}

function scheduleNextBoost(first=false){
  const min=first?boostSchedule.firstMin:boostSchedule.nextMin;
  const max=first?boostSchedule.firstMax:boostSchedule.nextMax;
  nextBoostAt=elapsed+min+Math.random()*(max-min);
}

function renderBoostDrop(){
  const seconds=Math.max(1,Math.ceil(nextBoostAt-elapsed));
  const message=mode==="boost" ? "Escolha um cavalo para receber o boost."
    : mode==="finished" ? "Prova encerrada"
    : mode==="running" || mode==="paused" ? "Próximo boost em "+seconds+" s"
    : "Primeiro boost após a largada";
  get("powerLive").textContent=message;
  const flash=get("powerFlash");
  const boostFlashVisible=mode==="boost";
  if(boostFlashVisible){
    flash.className="boost-flash";
    flash.textContent="BOOST ENCONTRADO";
    flash.hidden=false;
  }else if(!powerFlashTimer || mode!=="running") flash.hidden=true;
}

function renderHud() {
  const leader=ordered[0];
  get("clock").textContent=formatTime(elapsed);
  const lap=lapOf(leader);
  if(mode==="running" && leader){
    if(lap>announcedLap){
      get("trackNote").textContent=lap===totalLaps ? leader.name+" entrou na última volta!" : leader.name+" entrou na volta "+lap+".";
      announcedLap=lap;
      announcedAt=elapsed;
      tone(660,.17,.065,"triangle");
      if(lap===totalLaps) tone(880,.24,.06,"triangle",.12);
    }else if(leader!==announcedLeader && elapsed-announcedAt>1.4){
      get("trackNote").textContent=leader.name+" na liderança";
      announcedLeader=leader;
      announcedAt=elapsed;
    }
  }
  drawMap();
  const rankMode=mode==="finished"?"RESULTADO":mode==="ready" || mode==="countdown"?"RAIAS":mode==="paused"?"PAUSADA":mode==="boost"?"BOOST":"AO VIVO";
  get("rankMode").textContent=rankMode;
  renderBoostDrop();
  const target=get("target");
  runners.forEach((runner,i)=>{target.options[i].disabled=runner.finish!==null;});
  if(!runners[target.selectedIndex] || runners[target.selectedIndex].finish!==null){
    target.selectedIndex=runners.findIndex(runner=>runner.finish===null);
  }
  const camera=get("camera").value;
  renderLapBoard(cameraRunner(camera,target.selectedIndex),camera);
  target.disabled=mode==="finished" || mode==="boost";
  get("powerStatus").hidden=mode==="finished" || !get("powerStatus").textContent;
  const list=get("ranks");
  if(list.children.length!==runners.length){
    list.replaceChildren(...runners.map(()=>{
      const row=document.createElement("li");
      row.innerHTML='<span class="number"></span><div><strong></strong><small class="runner-lap"></small><div class="bar" aria-hidden="true"><i></i></div></div><em></em>';
      return row;
    }));
  }
  ordered.forEach((runner,index)=>{
    const row=list.children[index], percent=Math.floor(runner.distance/totalLaps*100);
    row.classList.toggle("is-target",runner===runners[target.selectedIndex]);
    row.style.setProperty("--runner",skins[runner.skin].silk);
    row.style.setProperty("--progress",percent+"%");
    row.querySelector(".number").textContent=index+1;
    row.querySelector("strong").textContent=runner.name;
    row.querySelector(".runner-lap").textContent=runner.finish===null ? "Volta "+lapOf(runner)+"/"+totalLaps : "Chegou";
    row.querySelector("em").textContent=runner.finish===null ? percent+"%" : formatTime(runner.finish);
  });
}

function prepareRunners(){
  runners=team.slice(0,count).map((entry,index)=>({
    name:entry.name.trim() || names[index],
    skin:entry.skin,
    accessory:entry.accessory,
    distance:0,
    finish:null,
    powerUntil:0,
    crossedAt:-Infinity
  }));
  get("target").replaceChildren(...runners.map((runner,i)=>new Option((i+1)+" · "+runner.name,i)));
  ordered=standings();
  renderHud();
  racePicture();
}
function updateMode(next) {
  mode=next;
  document.body.dataset.screen=next;
  const statuses={
    ready:["PRÉ-CORRIDA","Aguardando a largada"],
    countdown:["LARGADA","Preparando a largada"],
    running:["EM CORRIDA","Corrida em andamento"],
    paused:["PAUSADA","Corrida pausada"],
    boost:["BOOST","Escolha um cavalo para receber o boost"],
    finished:["ENCERRADA","Todos cruzaram a chegada"]
  };
  get("state").textContent=statuses[next][0];
  get("trackNote").textContent=statuses[next][1];
  get("pause").hidden=next!=="running" && next!=="paused";
  get("pause").textContent=next==="paused"?"Continuar":"Pausar";
  get("results").hidden=next!=="finished";
  get("boostChoice").hidden=next!=="boost";
}

function setCue(text,kind=""){
  const cue=get("cue");
  cue.textContent=text;
  cue.classList.toggle("cue-go",kind==="go");
  cue.classList.toggle("cue-paused",kind==="paused");
}

function showPodium(){
  clearTimeout(podiumTimer);
  if(!get("podium").open && !document.body.classList.contains("game-leaving")){
    get("podium").showModal();
  }
}

function finishRace() {
  finishedAt=performance.now();
  updateMode("finished");
  setCue("");
  ordered=standings();
  renderHud();
  get("trackNote").textContent=ordered[0].name+" venceu!";
  get("podiumTitle").textContent=ordered[0]===runners[0]?"Você venceu!":"Pódio da corrida";
  get("raceDistance").textContent=lapDistanceLabel(totalLaps);
  const personalTime=runners[0].finish;
  const previous=readRecord(totalLaps);
  const improved=previous===null || personalTime<previous;
  if(improved){

    try { localStorage.setItem(recordKey(totalLaps),String(personalTime)); } catch {}
  }
  const summary=get("podiumRecord");
  summary.hidden=false;
  summary.textContent=(improved?"Novo recorde pessoal":"Seu tempo")+" · "+formatTime(personalTime);
  const medals=get("medals");
  medals.replaceChildren(...ordered.slice(0,3).map((runner,i)=>{
    const row=document.createElement("li");
    const place=document.createElement("span"), identity=document.createElement("div");
    const portrait=document.createElement("span"), name=document.createElement("strong"), time=document.createElement("span");
    row.className="podium-place podium-place-"+(i+1);
    place.textContent=["🥇","🥈","🥉"][i];
    place.className="podium-medal";
    place.setAttribute("aria-label",(i+1)+"º lugar");
    name.textContent=runner.name;
    time.textContent=formatTime(runner.finish);
    portrait.className="skin-thumbnail podium-horse";
    portrait.style.backgroundPosition=(runner.skin%3)*50+"% "+(runner.skin<3?0:100)+"%";
    portrait.setAttribute("aria-hidden","true");
    identity.className="podium-runner";
    identity.append(portrait,name);
    row.append(place,identity,time);
    return row;
  }));
  [392,494,587,784].forEach((frequency,i)=>tone(frequency,.48,.075,"triangle",i*.14));
  podiumTimer=setTimeout(showPodium,1150);
}

function startRace() {
  for(const runner of runners){
    runner.speed=.101+Math.random()*.018;
    runner.phase=Math.random()*Math.PI*2;
    runner.tempo=.85+Math.random()*.8;
  }
  elapsed=0;
  boostPending=false;
  scheduleNextBoost(true);
  announcedLeader=null;
  announcedLap=1;
  announcedAt=-3;
  countdown=3;
  hudTime=0;
  clearTimeout(powerFlashTimer);
  powerFlashTimer=undefined;
  get("powerStatus").textContent="";
  get("powerStatus").hidden=true;
  get("powerFlash").hidden=true;
  last=performance.now();
  updateMode("countdown");
  window.scrollTo({top:0,behavior:"instant"});
  get("raceHeading").focus({preventScroll:true});
  setCue("3");
  tone(440,.18,.08);
  renderHud();
}
get("openMenu").addEventListener("click",()=>get("arenaMenu").showModal());
get("pause").addEventListener("click",()=>{
  const paused=mode==="running";
  last=performance.now();
  updateMode(paused?"paused":"running");
  setCue(paused?"PAUSA":launch>0?"JÁ!":"",paused?"paused":launch>0?"go":"");
  renderHud();
  racePicture();
});
get("results").addEventListener("click",showPodium);
const fullscreen=get("fullscreen");
const supportsFullscreen=Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen);

function updateArenaControl(){
  const nativeFull=Boolean(document.fullscreenElement);
  const expanded=document.body.classList.contains("arena-expanded");
  fullscreen.textContent=nativeFull ? "Sair da tela cheia" : expanded ? "Reduzir pista" : supportsFullscreen ? "Tela cheia" : "Ampliar pista";
  fullscreen.setAttribute("aria-pressed",String(nativeFull || expanded));
  racePicture();
}

fullscreen.hidden=false;
if(!supportsFullscreen) fullscreen.textContent="Ampliar pista";
fullscreen.addEventListener("click",async()=>{
  if(document.body.classList.contains("arena-expanded")){
    document.body.classList.remove("arena-expanded");
  }else if(supportsFullscreen){
    try {
      if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      if(!document.fullscreenElement) document.body.classList.add("arena-expanded");
    }
  }else document.body.classList.add("arena-expanded");
  updateArenaControl();
});
document.addEventListener("fullscreenchange",updateArenaControl);
get("camera").addEventListener("change",()=>{
  renderHud();
  racePicture();
});
get("target").addEventListener("change",()=>{
  renderHud();
  racePicture();
});
document.addEventListener("keydown",event=>{
  if(event.key==="Escape" && document.body.classList.contains("arena-expanded") && !get("podium").open){
    document.body.classList.remove("arena-expanded");
    updateArenaControl();
  }
});
const soundButton=get("sound");
const musicTrack=get("musicTrack");
const musicVolume=get("musicVolume");
try{
  const saved=JSON.parse(localStorage.getItem("turfe-audio-settings"));
  if(saved && [...musicTrack.options].some(option=>option.value===saved.track)) musicTrack.value=saved.track;
  if(saved && Number.isFinite(saved.volume)) musicVolume.value=Math.max(0,Math.min(100,saved.volume));
}catch{}

function applyAudioSettings(){
  const track=musicTrack.value;
  const volume=Number(musicVolume.value);
  gameAudio.setTrack(track);
  gameAudio.setMusicVolume(volume/100);
  musicVolume.disabled=track==="off";
  try { localStorage.setItem("turfe-audio-settings",JSON.stringify({track,volume})); } catch {}
}
applyAudioSettings();
musicTrack.addEventListener("change",applyAudioSettings);
musicVolume.addEventListener("input",applyAudioSettings);
soundButton.addEventListener("click",async()=>{
  const error=get("soundError");
  error.hidden=true;
  if(soundOn){
    gameAudio.disable();
    soundOn=false;
  }else{
    soundButton.disabled=true;
    try { soundOn=await gameAudio.enable(); } catch { soundOn=false; }
    soundButton.disabled=false;
    if(!soundOn){
      error.textContent="O navegador não liberou o áudio. Toque em Ligar som para tentar de novo.";
      error.hidden=false;
    }else{
      tone(525,.12,.05,"triangle");
    }
  }
  soundButton.setAttribute("aria-pressed",String(soundOn));
  get("soundLabel").textContent=soundOn?"Desligar som":"Ligar som";
});
let hoof=0;
function frame(now) {
  const dt=Math.max(0,Math.min((now-last)/1000,.1));
  last=now;
  if(mode==="countdown"){
    const before=Math.ceil(countdown);
    countdown-=dt;
    const after=Math.ceil(countdown);
    if(countdown<=0){
      launch=.85;
      setCue("JÁ!","go");
      tone(720,.28,.11,"triangle");
      updateMode("running");
    }else if(after!==before){
      setCue(after);
      tone(440,.18,.08);
    }
  }
  if(mode==="running"){
    elapsed+=dt;
    releaseBoost();
    if(mode!=="running"){
      renderHud();
      racePicture();
      requestAnimationFrame(frame);
      return;
    }
    if(launch>0){
      launch-=dt;
      if(launch<=0) setCue("");
    }
    for(const runner of runners){
      if(runner.finish!==null) continue;
      const completedLaps=Math.floor(runner.distance);
      const speed=Math.max(.025,runner.speed+.025*Math.sin(elapsed*runner.tempo+runner.phase)+.010*Math.sin(elapsed*2.5+runner.phase)+(activePower(runner)?.delta ?? 0));
      const step=speed*dt;
      if(step>=totalLaps-runner.distance){
        runner.finish=elapsed-dt+(totalLaps-runner.distance)/speed;
        runner.distance=totalLaps;
      }else runner.distance+=step;
      if(Math.floor(runner.distance)>completedLaps) runner.crossedAt=elapsed;
    }
    ordered=standings();
    if(soundOn && elapsed>=hoof){
      tone(52+Math.random()*25,.11,.065,"triangle");
      hoof=elapsed+.135;
    }
    if(elapsed>=hudTime){
      renderHud();
      hudTime=elapsed+.075;
    }
    if(runners.every(runner=>runner.finish!==null)){
      elapsed=Math.max(...runners.map(runner=>runner.finish));
      finishRace();
    }
    racePicture();
  }else if(mode==="finished" && !reduced.matches && now-finishedAt<(finishRunOut+.15)*1000){
    racePicture();
  }
  requestAnimationFrame(frame);
}

for(const artwork of [standingArt,gallopArt,valleyArt]){
  artwork.addEventListener("load",()=>{
    if(mode!=="running") racePicture();
  });
}
prepareRunners();
const arrivalDelay=window.turfeScene?.arrivalDelay ?? 0;
if(arrivalDelay>0) setTimeout(startRace,arrivalDelay);
else startRace();
requestAnimationFrame(frame);



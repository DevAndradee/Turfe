"use strict";

const form=document.getElementById("setup");
const countInput=document.getElementById("count");
const lapsInput=document.getElementById("laps");
const cards=document.getElementById("horses");
const record=document.getElementById("stableRecord");
const setup=readSetup();
countInput.value=setup.count;
lapsInput.value=setup.laps;

function updateSetup(){
  const laps=lapsInput.valueAsNumber;
  const valid=Number.isSafeInteger(laps) && laps>0;
  lapsInput.setCustomValidity(!lapsInput.value || valid ? "" : "Informe um número inteiro positivo de voltas.");
  setup.count=Number(countInput.value);
  setup.laps=valid ? laps : null;
  try { localStorage.setItem("turfe-setup-v2",JSON.stringify(setup)); } catch {}
  const time=valid ? readRecord(laps) : null;
  record.hidden=time===null;
  if(time!==null) record.textContent="Seu recorde em "+laps+(laps===1?" volta · ":" voltas · ")+formatTime(time);
}

const accessoryPreviews=accessories.map((accessory,id)=>{
  if(!accessory.pixels) return accessory;
  const image=document.createElement("canvas");
  image.width=Math.max(...accessory.pixels.map(row=>row.length));
  image.height=accessory.pixels.length;
  drawAccessory(image.getContext("2d"),id,0,0,1);
  return {...accessory,preview:image.toDataURL()};
});

const render=window.createTurfeGarage(cards,{
  team:setup.team,skins,accessories:accessoryPreviews,
  onEdit(index,change){
    Object.assign(setup.team[index],change);
    updateSetup();
  }
});
countInput.addEventListener("change",()=>{
  updateSetup();
  render(setup.count);
});
lapsInput.addEventListener("input",updateSetup);
window.addEventListener("pageshow",updateSetup);
form.addEventListener("submit",event=>{
  event.preventDefault();
  const empty=[...cards.querySelectorAll("input")].find(field=>!field.value.trim());
  if(empty){
    empty.setCustomValidity("Digite o nome do cavalo.");
    empty.reportValidity();
    return;
  }
  updateSetup();
  if(!form.reportValidity()) return;
  const raceUrl="corrida.html#"+encodeURIComponent(JSON.stringify(setup));
  if(window.turfeScene) window.turfeScene.go(raceUrl);
  else location.assign(raceUrl);
});

updateSetup();
render(setup.count);

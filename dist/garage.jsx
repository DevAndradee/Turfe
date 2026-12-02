import React, {useState} from "react";
import {flushSync} from "react-dom";
import {createRoot} from "react-dom/client";

function skinPosition(index) {
  return (index%3)*50+"% "+(index<3?0:100)+"%";
}

function HorseCard({index, entry, skins, accessories, onEdit}) {
  const [name, setName] = useState(entry.name);
  const [skinIndex, setSkin] = useState(entry.skin);
  const [accessory, setAccessory] = useState(entry.accessory);
  const skin = skins[skinIndex];
  const equipment = accessories[accessory];
  const equipmentLabel = "equipment-label-"+index;

  return (
    <article className={index === 0 ? "horse-card player" : "horse-card"}
      style={{"--runner":skin.silk}}>
      <div className="portrait">
        <span className="bib">{index === 0 ? "RAIA 1 · SEU CAVALO" : "RAIA "+(index+1)}</span>
        <div className="skin-art" role="img" aria-label={"Cavalo com pelagem "+skin.name}
          style={{backgroundPosition:skinPosition(skinIndex)}}>
          {accessory>0 && <img className={`horse-accessory accessory-${accessory} ${equipment.placement === "head" ? "headwear" : ""}`}
            src={equipment.preview} alt="" aria-hidden="true"/>}
        </div>
      </div>
      <div className="fields">
        <label>Nome do cavalo
          <input type="text" aria-label={"Nome do cavalo da raia "+(index+1)}
            value={name} maxLength={30} autoComplete="off" required
            onChange={event => {
              const field=event.currentTarget;
              field.setCustomValidity("");
              setName(field.value);
              onEdit(index,{name:field.value});
            }}/>
        </label>
        <div className="skin-head"><span>Pelagem</span><strong>{skin.name}</strong></div>
        <div className="swatches" role="group" aria-label={"Pelagem do cavalo da raia "+(index+1)}>
          {skins.map((option,id) => (
            <button key={option.name} type="button" title={option.name} aria-label={option.name}
              aria-pressed={id===skinIndex}
              style={{"--silk":option.silk}}
              onClick={()=>{
                setSkin(id);
                onEdit(index,{skin:id});
              }}>
              <span className="skin-thumbnail" aria-hidden="true" style={{backgroundPosition:skinPosition(id)}}/>
            </button>
          ))}
        </div>
        <div className="equipment-head">
          <span id={equipmentLabel}>Chapéus e acessórios<span className="equipment-sr-only"> da raia {index+1}</span></span>
          <strong>{equipment.name}</strong>
        </div>
        <div className="equipment-picker" role="group" aria-labelledby={equipmentLabel}>
          {accessories.map((option,id)=>({option,id}))
            .sort((a,b)=>(b.id>=4)-(a.id>=4))
            .map(({option,id})=>(
              <button key={id} type="button" title={option.name} aria-label={option.name}
                aria-pressed={id===accessory}
                onClick={()=>{
                  setAccessory(id);
                  onEdit(index,{accessory:id});
                }}>
                {option.preview ? <img src={option.preview} alt=""/> : <span aria-hidden="true" className="equipment-empty">−</span>}
                <span>{option.shortName || "Nenhum"}</span>
              </button>
            ))}
        </div>
      </div>
    </article>
  );
}

window.createTurfeGarage = (target, {team, skins, accessories, onEdit}) => {
  const root = createRoot(target);
  return count => flushSync(() => {
    root.render(team.slice(0,count).map((entry,index) => (
      <HorseCard key={index} {...{entry,index,skins,accessories,onEdit}}/>
    )));
  });
};

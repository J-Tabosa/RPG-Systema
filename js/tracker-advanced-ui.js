/* Interface compacta exclusiva do Combat Tracker Avançado. */
(function(){
  'use strict';
  const el=id=>document.getElementById(id),rules=window.AdvancedCombat,map=window.AdvancedMap,spells=window.AdvancedSpells;
  const effects=[
    ['Maldição','ti-skull','#c58de8'],['Sangramento','ti-droplet-filled','#ef5350'],['Envenenado','ti-droplet-filled','#60bd4f'],['Paralisado','ti-bolt','#eac94e'],['Atordoado','ti-spiral','#e8ad60'],['Assustado','ti-ghost','#bc91dc'],['Caído','ti-arrow-down','#c3ab80'],['Cego','ti-eye-off','#acb5cc'],['Surdo','ti-ear-off','#acb5cc'],['Encantado','ti-heart','#ec82b3'],['Agarrado','ti-hand-stop','#dbb779'],['Invisível','ti-eye-closed','#aab4c1'],['Contido','ti-lock','#c2b5a0'],['Incapacitado','ti-ban','#d98e79'],['Inconsciente','ti-zzz','#92b6dc'],['Petrificado','ti-stone','#acaaa3'],['Exaustão','ti-battery-1','#d9a65d'],['Queimando','ti-flame','#f78647'],['Congelado','ti-snowflake','#78c9ed'],['Silenciado','ti-volume-off','#b2b9c5'],['Concentração','ti-focus-2','#9abce9'],['Protegido','ti-shield','#77b7ed']
  ];
  const get=id=>combatants.find(c=>c.id===id);
  function make(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
  function glyph(icon,color){const i=make('i','ti '+icon);if(color)i.style.color=color;i.setAttribute('aria-hidden','true');return i;}
  function effectIcon(name){const [,,color]=effects.find(x=>x[0]===name)||[name,'ti-sparkles','#b8a5e4'];const icon=(effects.find(x=>x[0]===name)||[name,'ti-sparkles'])[1];return glyph(icon,color);}
  function button(icon,label,cls,fn){const b=make('button','btn sm '+cls);b.type='button';b.append(glyph(icon),document.createTextNode(' '+label));b.addEventListener('click',fn);return b;}
  let tab=null;
  function togglePanel(next){
    // Changing or closing a settings tab must end the previous drawing/alignment mode.
    map.setTool('move');spells.setCover(false);spells.cancelCast();
    tab=tab===next?null:next;
    for(const b of document.querySelectorAll('[data-map-panel]')){
      const active=b.dataset.mapPanel===tab;b.setAttribute('aria-expanded',String(active));el('mapPanel-'+b.dataset.mapPanel).hidden=!active;
    }
  }
  document.querySelectorAll('[data-map-panel]').forEach(b=>b.addEventListener('click',()=>togglePanel(b.dataset.mapPanel)));
  // Mark the active tool while its settings are open.
  function toolIndicators(){
    const states={terrain:['terrainPaint','terrainErase'],image:['mapAlign'],cover:['coverPaint'],move:['mapHand']};
    for(const [k,ids] of Object.entries(states)){const b=document.querySelector('[data-map-panel="'+k+'"]');b?.classList.toggle('tool-active',ids.some(id=>el(id).getAttribute('aria-pressed')==='true')||(k==='move'&&el('freePlacement').checked));}
  }
  const toolObserver=new MutationObserver(toolIndicators);
  ['terrainPaint','terrainErase','mapAlign','coverPaint','mapHand'].forEach(id=>toolObserver.observe(el(id),{attributes:true,attributeFilter:['aria-pressed']}));
  el('freePlacement').addEventListener('change',toolIndicators);
  let pending=null,effectId=null;
  function chooseMode(mode){
    if(!pending)return;
    pending.mode=mode;
    for(const b of el('quickCombatMode').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.quickMode===mode));
    const isSpell=mode==='spell',isDamage=pending.kind==='damage';
    el('quickAmountLabel').hidden=isSpell;
    el('quickAmount').required=!isSpell;el('quickAmount').disabled=isSpell;
    el('quickCombatApply').textContent=isSpell?'Escolher magia':'Confirmar';
    el('quickCombatHint').textContent=isSpell?'Escolha o conjurador. A magia será posicionada no mapa e os alvos definidos pela área.':isDamage?'Informe o dano final recebido e sua origem.':pending.kind==='heal'?'Informe a cura recebida e sua origem.':'Informe os pontos de vida temporários a adicionar.';
  }
  function openQuick(id,kind){
    const c=get(id);if(!c)return;
    pending={id,kind,mode:'attack'};
    el('quickCombatTitle').textContent=({damage:'Ataque',heal:'Cura',shield:'Escudo'})[kind]+' — '+c.name;
    el('quickCombatMode').hidden=kind!=='damage';
    el('quickSourceLabel').hidden=kind==='shield';
    const src=el('quickSource');src.replaceChildren();
    for(const v of combatants){const o=make('option','',v.name+(v.id===combatants[currentTurn]?.id?' · turno atual':''));o.value=v.id;src.append(o);}
    const env=make('option','','Ambiente / sem autor');env.value='';src.append(env);
    src.value=combatants[currentTurn]?.id||'';
    el('quickAmount').value='';chooseMode('attack');el('quickCombatModal').showModal();el('quickAmount').focus();
  }
  el('quickCombatMode').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>chooseMode(b.dataset.quickMode)));
  el('quickCombatCancel').addEventListener('click',()=>el('quickCombatModal').close());
  el('quickCombatModal').addEventListener('close',()=>{pending=null;});
  el('quickCombatForm').addEventListener('submit',e=>{
    e.preventDefault();if(!pending||!get(pending.id))return;
    const p={...pending},source=el('quickSource').value||null,amt=Number(el('quickAmount').value);
    if(p.mode==='spell'){
      const c=get(source);if(!c||c.dead||Number(c.hpCur)<=0){el('quickCombatHint').textContent='Selecione um conjurador vivo para continuar.';return;}
      el('quickCombatModal').close();togglePanel(tab);spells.openPicker(source);return;
    }
    if(!Number.isSafeInteger(amt)||amt<=0)return;
    el('quickCombatModal').close();
    if(p.kind==='shield')applyTempHp(p.id,amt);else rules.recordAction(source,p.id,amt,p.kind==='heal');
  });
  function openEffects(id){
    const c=get(id);if(!c)return;effectId=id;
    el('quickEffectsTitle').textContent='Efeitos — '+c.name;
    const list=el('quickEffectsList');list.replaceChildren();
    for(const [name] of [...effects,...(c.conditions||[]).filter(x=>!effects.some(v=>v[0]===x)).map(x=>[x])]){
      const l=make('label','quick-effect-option'),input=make('input');input.type='checkbox';input.value=name;input.checked=(c.conditions||[]).includes(name);l.style.setProperty('--effect-color',(effects.find(x=>x[0]===name)||[])[2]||'var(--gold)');l.append(input,effectIcon(name),make('span','',name));list.append(l);
    }
    const actions=el('quickTurnActions');actions.replaceChildren();
    for(const [key,icon,label] of [['dash','ti-run','Disparada'],['disengage','ti-shield-off','Desengajar'],['dodge','ti-shield','Esquivar']]){
      const b=button(icon,label,'action-toggle',()=>{if(rules.chooseAction(id,key)){for(const a of actions.children)a.setAttribute('aria-pressed',String(a.dataset.action===rules.action(id)));}});b.dataset.action=key;b.setAttribute('aria-pressed',String(rules.action(id)===key));b.disabled=c.dead||Number(c.hpCur)<=0;actions.append(b);
    }
    el('quickEffectsModal').showModal();
  }
  el('quickEffectsCancel').addEventListener('click',()=>el('quickEffectsModal').close());
  el('quickEffectsModal').addEventListener('close',()=>{effectId=null;});
  el('quickEffectsForm').addEventListener('submit',e=>{
    e.preventDefault();const c=get(effectId);if(!c)return;
    const chosen=[...el('quickEffectsList').querySelectorAll('input:checked')].map(x=>x.value),before=new Set(c.conditions||[]),after=new Set(chosen);
    // Use the legacy condition API so combat log and all existing integrations are preserved.
    for(const name of new Set([...before,...after]))if(before.has(name)!==after.has(name))toggleCond(c.id,name);
    el('quickEffectsModal').close();render();
  });
  function simplify(){
    [...document.querySelectorAll('#combatantList .c-card')].forEach((card,i)=>{
      const c=combatants[i];if(!c)return;
      card.querySelector('.c-meta')?.remove();card.querySelector('.conditions')?.remove();
      // Keep the movement budget element for the engine's indexed live updates, but not visible.
      const budget=card.querySelector('.move-budget');if(budget){budget.classList.add('compact-budget');budget.textContent=rules.fmt(rules.remaining(c.id))+'/'+rules.fmt(rules.maxSpeed(c.id))+' m';}
      card.querySelector('.advanced-actions')?.remove();
      const name=card.querySelector('.c-name');
      if(name){
        name.querySelectorAll('.quick-effect-icons,.badge-sm:not(.dead-banner)').forEach(x=>x.remove());
        const icons=make('span','quick-effect-icons');
        for(const cond of c.conditions||[]){const b=make('button','quick-effect-icon');b.type='button';b.title=cond;b.setAttribute('aria-label',cond+' — gerenciar efeitos');b.append(effectIcon(cond));b.addEventListener('click',()=>openEffects(c.id));icons.append(b);}
        if(icons.childNodes.length)name.append(icons);
      }
      const holder=card.querySelector('.hp-actions');if(!holder)return;
      holder.replaceChildren(button('ti-swords','Ataque','danger',()=>openQuick(c.id,'damage')),button('ti-heart','Cura','quick-heal',()=>openQuick(c.id,'heal')),button('ti-shield','Escudo','quick-shield',()=>openQuick(c.id,'shield')),button('ti-sparkles','Efeito','quick-effect',()=>openEffects(c.id)));
    });
  }
  const oldRender=render;render=function(){oldRender();simplify();toolIndicators();};
  document.addEventListener('keydown',e=>{
    if(!el('quickCombatModal').open&&!el('quickEffectsModal').open)return;
    if(e.key.toLowerCase()==='n')e.stopImmediatePropagation();
    if(e.key==='Enter'&&el('quickEffectsModal').open&&e.target.tagName!=='BUTTON'&&e.target.tagName!=='SUMMARY'){e.preventDefault();el('quickEffectsForm').requestSubmit();}
  },true);
  simplify();toolIndicators();
  // A single focus selector and explicit round counter; no turn gate on movement.
  const oldBar=renderBar;renderBar=function(){oldBar();const c=combatants[currentTurn];el('turnInfo').textContent=c?'Foco: '+c.name+' · movimento livre por rodada':'Nenhum combate ativo';};renderBar();
})();
/* Interface compacta exclusiva do Combat Tracker Avançado. */
(function(){
  'use strict';
  const el=id=>document.getElementById(id),rules=window.AdvancedCombat,map=window.AdvancedMap,spells=window.AdvancedSpells;
  const effects=[
    ['Maldição','ti-skull','#c58de8'],['Sangramento','ti-droplet-filled','#ef5350'],['Envenenado','ti-droplet-filled','#60bd4f'],['Paralisado','ti-bolt','#eac94e'],['Atordoado','ti-spiral','#e8ad60'],['Assustado','ti-ghost','#bc91dc'],['Caído','ti-arrow-down','#c3ab80'],['Cego','ti-eye-off','#acb5cc'],['Surdo','ti-ear-off','#acb5cc'],['Encantado','ti-heart','#ec82b3'],['Agarrado','ti-hand-stop','#dbb779'],['Invisível','ti-eye-closed','#aab4c1'],['Contido','ti-lock','#c2b5a0'],['Incapacitado','ti-ban','#d98e79'],['Inconsciente','ti-zzz','#92b6dc'],['Petrificado','rock','#acaaa3'],['Exaustão','ti-battery-1','#d9a65d'],['Queimando','ti-flame','#f78647'],['Congelado','ti-snowflake','#78c9ed'],['Silenciado','ti-volume-off','#b2b9c5'],['Concentração','ti-focus-2','#9abce9'],['Protegido','ti-shield','#77b7ed']
  ];
  const get=id=>combatants.find(c=>c.id===id);
  function make(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
  function glyph(icon,color){const i=icon==='rock'?make('span','rock-effect','🪨'):make('i','ti '+icon);if(color)i.style.color=color;i.setAttribute('aria-hidden','true');return i;}
  function effectIcon(name){const [,,color]=effects.find(x=>x[0]===name)||[name,'ti-sparkles','#b8a5e4'];const icon=(effects.find(x=>x[0]===name)||[name,'ti-sparkles'])[1];return glyph(icon,color);}
  function button(icon,label,cls,fn){const b=make('button','btn sm '+cls);b.type='button';if(icon)b.append(glyph(icon));if(label)b.append(document.createTextNode(icon?' '+label:label));b.addEventListener('click',fn);return b;}
  const dicePopover=el('dicePopover');
  el('diceClose').addEventListener('click',()=>{dicePopover.open=false;dicePopover.querySelector('summary').focus();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&dicePopover.open&&!document.querySelector('dialog[open]')&&!e.defaultPrevented){dicePopover.open=false;dicePopover.querySelector('summary').focus();}});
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
    const states={terrain:['terrainPaint','terrainErase','coverPaint'],image:['mapAlign'],dungeon:['dungeonWall','dungeonDoor','dungeonToggleDoor','dungeonErase','dungeonFace'],zones:['mapManual'],move:['mapHand','mapGroup']};
    for(const [k,ids] of Object.entries(states)){const b=document.querySelector('[data-map-panel="'+k+'"]');b?.classList.toggle('tool-active',ids.some(id=>el(id).getAttribute('aria-pressed')==='true')||(k==='move'&&el('freePlacement').checked));}
  }
  const toolObserver=new MutationObserver(toolIndicators);
  ['terrainPaint','terrainErase','mapAlign','coverPaint','mapHand','mapManual','mapGroup','dungeonWall','dungeonDoor','dungeonToggleDoor','dungeonErase','dungeonFace'].forEach(id=>toolObserver.observe(el(id),{attributes:true,attributeFilter:['aria-pressed']}));
  el('freePlacement').addEventListener('change',toolIndicators);
  let pending=null,effectId=null;
  function openAbility(id){const c=get(id);if(!c||c.dead||Number(c.hpCur)<=0)return;togglePanel(tab);spells.openPicker(id);}
  function openQuick(id,kind){
    const c=get(id);if(!c)return;
    pending={id,kind};
    el('quickCombatTitle').textContent=({damage:'Dano',heal:'Cura',shield:'Escudo'})[kind]+' — '+c.name;
    el('quickCombatHint').textContent=kind==='damage'?'Informe o dano final recebido e quem o causou.':kind==='heal'?'Informe a cura recebida e sua origem.':'Informe os pontos de vida temporários.';
    el('quickSourceLabel').hidden=kind==='shield';el('quickSource').disabled=kind==='shield';el('quickSourceLabel').firstChild.textContent=kind==='damage'?'Quem causou o dano?':kind==='heal'?'Quem realizou a cura?':'Origem';
    const src=el('quickSource');src.replaceChildren();
    for(const v of combatants){const o=make('option','',v.name+(v.id===combatants[currentTurn]?.id?' · turno atual':''));o.value=v.id;src.append(o);}
    const env=make('option','','Ambiente / sem autor');env.value='';src.append(env);
    src.value=combatants[currentTurn]?.id||'';
    el('quickAmount').value='';el('quickCombatModal').showModal();el('quickAmount').focus();
  }
  el('quickCombatCancel').addEventListener('click',()=>el('quickCombatModal').close());
  el('quickCombatModal').addEventListener('close',()=>{pending=null;});
  el('quickCombatForm').addEventListener('submit',e=>{
    e.preventDefault();if(!pending||!get(pending.id))return;
    const p={...pending},source=el('quickSource').value||null,amt=Number(el('quickAmount').value);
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
  function phasePin(c){
    const pin=button(null,'','phase-pin',()=>{
      map.setPhasePin(c.id,c.phaseOwner!=='all');
      refresh();
    });
    // Inline SVG also works when the icon font is unavailable offline.
    const ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    path.setAttribute('d','M7 3h10l-1 8 3 3v2H5v-2l3-3z M12 16v6');
    svg.append(path);pin.append(svg);
    pin.setAttribute('aria-label','Fixar em todas as fases — '+c.name);
    function refresh(){
      const pinned=c.phaseOwner==='all';
      pin.setAttribute('aria-pressed',String(pinned));
      pin.title=pinned?'Desafixar e manter só nesta fase':'Fixar em todas as fases com os mesmos PV e efeitos';
    }
    refresh();return pin;
  }
  // Buttons use the app's --card surface, even on custom-colored character cards.
  function luminance(hex){
    const [r,g,b]=[1,3,5].map(i=>{
      const v=parseInt(hex.slice(i,i+2),16)/255;
      return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
    });
    return .2126*r+.7152*g+.0722*b;
  }
  function actionColor(accent,background){
    if(!background)return 'var(--text)';
    const bg=luminance(background),target=bg<.179?'#ffffff':'#000000';
    for(let step=0;step<10;step++){
      const color=step?trackerBlend(accent,target,step/10):accent;
      const fg=luminance(color);
      if((Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05)>=7)return color;
    }
    return target;
  }
  function simplify(){
    const background=trackerHex(getComputedStyle(document.body).getPropertyValue('--card'));
    [...document.querySelectorAll('#combatantList .c-card')].forEach((card,i)=>{
      const c=combatants[i];if(!c)return;
      // Background, border, accent and text come from the actual saved sheet palette.
      const color=getCombatantColor(c),theme=c.type==='monster'?null:getCombatantTheme(c);
      if(CSS.supports('color',color))card.style.setProperty('--combatant-theme',color);
      if(theme){
        card.classList.add('has-sheet-theme');
        card.style.setProperty('--sheet-accent',theme.accent);
        card.style.setProperty('--sheet-action',actionColor(theme.accent,background));
        if(theme.font)card.style.setProperty('--sheet-font',theme.font);
        if(theme.palette){
          card.style.setProperty('--sheet-card',theme.palette.card);
          card.style.setProperty('--sheet-card-active',theme.palette.card2);
          card.style.setProperty('--sheet-border',theme.palette.border);
        }
      }
      const inspect=card.querySelector('.c-actions a');
      if(inspect){inspect.textContent='Inspecionar';inspect.classList.add('inspect-ficha');inspect.title='Inspecionar ficha';inspect.setAttribute('aria-label','Inspecionar ficha de '+c.name);}
      const actions=card.querySelector('.c-actions');if(actions){actions.prepend(phasePin(c));const star=button('ti-sparkles','','quick-effect effect-star',()=>openEffects(c.id));star.title='Efeitos e condições';star.setAttribute('aria-label','Gerenciar efeitos de '+c.name);if(inspect)inspect.after(star);else actions.prepend(star);}
      const meta=card.querySelector('.c-meta');if(meta){meta.classList.add('quick-stats');const level=c.advancedLevel??c.fichaLevel??null;meta.textContent='CA '+c.ac+' · Nível '+(level??'—')+' · Iniciativa '+c.init;}card.querySelector('.c-init-badge')?.remove();card.querySelector('.conditions')?.remove();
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
      const ability=button(null,'Habilidade','spell-button',()=>openAbility(c.id));ability.disabled=c.dead||Number(c.hpCur)<=0;ability.title='Magias e habilidades de '+c.name;
      holder.replaceChildren(button(null,'Dano','danger',()=>openQuick(c.id,'damage')),button(null,'Cura','quick-heal',()=>openQuick(c.id,'heal')),button(null,'Escudo','quick-shield',()=>openQuick(c.id,'shield')),ability);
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
  // Import selector: searchable across the entire collection or inside one folder.
  const search=el('quickImportSearch'),wrap=el('quickImportSearchWrap'),root=el('importModalContent');
  const normal=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const folderOf=f=>f.folder||f.pasta||'base';
  function folderLabels(){
    const labels={base:'Base',manual_monstros_expanded:'Manual dos Monstros — Expanded 5.5e',multiverso_mordenkainen:'Multiverso Mordenkainen',manual_monstros_2014:'Manual dos Monstros — 5e (2014)'};
    try{for(const p of JSON.parse(RPGStorage.getItem('rpg_monstros_pastas')||'[]'))labels[p.id]=p.nome||p.id;}catch(e){}
    return labels;
  }
  function folderButton(folder,count,labels){const b=make('button','btn quick-folder');b.type='button';b.append(glyph('ti-folder'),make('span','',labels[folder]||folder),make('small','',String(count)));b.addEventListener('click',()=>{search.value='';showMonstersInFolder(folder);});return b;}
  function renderImportResults(items,type){
    const labels=folderLabels(),q=normal(search.value),hits=items.filter(f=>normal(f.name).includes(q)).sort((a,b)=>String(a.name).localeCompare(String(b.name),'pt-BR'));
    if(!hits.length){root.append(make('p','empty-state','Nenhuma ficha encontrada.'));return;}
    for(const f of hits){
      const actual=type||(f.type==='monster'?'monster':f.type==='npc'||f.type==='neutral'?'neutral':'player');
      const color=actual==='monster'?'#c05050':resolveCombatantTheme(f)?.name||(actual==='neutral'?'#6698ce':'#4a9c2e');
      const row=make('div','fii quick-import-row'),avatar=make('div','fii-av',String(f.name||'?')[0].toUpperCase());
      avatar.dataset.portrait=String(f.id).replace(/[^a-zA-Z0-9_-]/g,'');avatar.style.color=color;avatar.style.borderColor=color;avatar.style.background=color+'22';
      const info=make('div','fii-info'),name=make('div','fii-name',f.name);name.style.color=color;info.append(name,make('div','fii-sub',[f.race||f.class,actual==='monster'?(labels[folderOf(f)]||folderOf(f)):null].filter(Boolean).join(' · ')));
      const count=combatants.filter(c=>c.fichaId===f.id&&!c.campaignNpcId).length,stats=make('span','quick-import-stats','HP '+(f.combat?.find(x=>x.id==='hpmax')?.val??20)+' · CA '+(f.combat?.find(x=>x.id==='ca')?.val??10));
      info.append(stats);if(count)info.append(make('small','quick-import-count',count+'× no combate'));
      const buttons=make('div','quick-import-buttons');
      if(count){const minus=button('ti-minus','','danger',()=>removeImportedFicha(f.id));minus.setAttribute('aria-label','Remover '+f.name);buttons.append(minus);}
      const plus=button('ti-plus','','',()=>importFicha(f.id,actual));plus.setAttribute('aria-label','Adicionar '+f.name);buttons.append(plus);row.append(avatar,info,buttons);root.append(row);
    }
  }
  function renderSelector(){
    const {screen,folderName}=lastModalState,all=loadAllFichas(),q=normal(search.value),labels=folderLabels();
    root.replaceChildren();wrap.hidden=false;el('btnBackImport').style.display=screen==='menu'?'none':'inline-block';
    if(screen==='menu'){
      el('importModalDesc').textContent='Escolha o tipo de combatente ou pesquise pelo nome.';
      if(q){renderImportResults(all);return;}
      for(const [type,icon,fn] of [['Jogadores','ti-user',showPlayersImport],['NPCs','ti-users',showNpcsImport],['Monstros','ti-ghost',showMonstersFolders]])root.append(button(icon,type,'quick-folder',()=>{search.value='';fn();}));
      return;
    }
    const monsters=all.filter(f=>f.type==='monster');
    if(screen==='folders'){
      el('importModalDesc').textContent='Coleções de monstros · pesquise em todas as pastas.';
      if(q){renderImportResults(monsters,'monster');return;}
      const folders=new Map(Object.keys(labels).map(k=>[k,0]));
      for(const f of monsters){const k=folderOf(f);folders.set(k,(folders.get(k)||0)+1);}
      for(const [k,count] of folders)root.append(folderButton(k,count,labels));
      return;
    }
    if(screen==='folder-detail'){el('importModalDesc').textContent=labels[folderName]||folderName;root.append(button('ti-arrow-left','Voltar para coleções','',()=>{search.value='';showMonstersFolders();}));renderImportResults(monsters.filter(f=>folderOf(f)===folderName),'monster');return;}
    const player=screen==='players';el('importModalDesc').textContent=player?'Fichas de jogadores':'Fichas de NPCs';
    if(!player){renderCampaignNpcPicker(root,search.value);root.append(make('h4','campaign-npc-heading','Fichas de NPC avulsas'));}
    renderImportResults(all.filter(f=>player?(f.type==='player'||!f.type):['neutral','npc'].includes(f.type)),player?'player':'neutral');
  }
  function go(screen,folderName=null){if(lastModalState.screen!==screen||lastModalState.folderName!==folderName)search.value='';lastModalState={screen,folderName};renderSelector();}
  renderImportSelection=function(){go('menu');};
  showPlayersImport=function(){go('players');};
  showNpcsImport=function(){go('npcs');};
  showMonstersFolders=function(){go('folders');};
  showMonstersInFolder=function(folder){go('folder-detail',folder);};
  refreshImportModalView=function(){renderSelector();};
  search.addEventListener('input',renderSelector);
  const main=document.querySelector('.advanced-main'),sidebar=document.querySelector('.advanced-sidebar'),split=el('sidebarResizer');
  let resize=null,preferred=365;
  try{const saved=Number(RPGStorage.getItem('rpg_tracker_sidebar_width'));if(saved>0)preferred=saved;}catch(e){}
  const desktop=()=>!matchMedia('(max-width:768px)').matches;
  function layoutSidebar(value){
    if(!desktop())return;
    const max=Math.max(260,Math.min(1000,main.clientWidth-270)),min=Math.min(260,max);
    const width=Math.round(Math.max(min,Math.min(max,value)));
    main.style.setProperty('--sidebar-width',width+'px');
    split.setAttribute('aria-valuemin',min);split.setAttribute('aria-valuemax',max);split.setAttribute('aria-valuenow',width);
  }
  function saveSidebar(){try{RPGStorage.setItem('rpg_tracker_sidebar_width',String(preferred));}catch(e){}}
  split.addEventListener('pointerdown',e=>{if(!desktop()||e.button!==0)return;resize={id:e.pointerId,x:e.clientX,width:sidebar.getBoundingClientRect().width};split.setPointerCapture(e.pointerId);document.body.classList.add('resizing-sidebar');e.preventDefault();});
  split.addEventListener('pointermove',e=>{if(resize?.id!==e.pointerId)return;layoutSidebar(resize.width+resize.x-e.clientX);preferred=sidebar.getBoundingClientRect().width;});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])split.addEventListener(type,e=>{if(resize?.id!==e.pointerId)return;resize=null;document.body.classList.remove('resizing-sidebar');saveSidebar();});
  split.addEventListener('keydown',e=>{if(!desktop()||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();layoutSidebar(e.key==='Home'?260:e.key==='End'?1000:sidebar.getBoundingClientRect().width+(e.key==='ArrowLeft'?24:-24));preferred=sidebar.getBoundingClientRect().width;saveSidebar();});
  window.addEventListener('resize',()=>layoutSidebar(preferred));layoutSidebar(preferred);

})();
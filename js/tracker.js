// ── THEME ─────────────────────────────────────────────────────────────────────
let dark = RPGStorage.getItem("rpg_theme") !== "light";
function applyTheme() {
  document.body.classList.toggle("light", !dark);
  document.getElementById("themeBtn").textContent = dark ? "☀" : "🌙";
}
function toggleTheme() {
  dark = !dark;
  RPGStorage.setItem("rpg_theme", dark ? "dark" : "light");
  applyTheme();
  render();
}
applyTheme();

// ── STORAGE ───────────────────────────────────────────────────────────────────
function loadAllFichas() {
  try {
    return JSON.parse(RPGStorage.getItem("rpg_fichas_v1")) || [];
  } catch (e) {
    return [];
  }
}

// ── STATE ─────────────────────────────────────────────────────────────────────
const CONDITIONS = [
  "Atordoado",
  "Assustado",
  "Envenenado",
  "Paralisado",
  "Caído",
  "Cego",
  "Surdo",
  "Encantado",
  "Agarrado",
  "Invisível",
];
let combatants = [],
  currentTurn = 0,
  round = 1,
  selType_ = "player",
  editId = null,
  editType_ = "player",
  logs = [],
  diceHistory = [];
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}
function hpColor(p) {
  return p > 0.5 ? "#3a8c1e" : p > 0.25 ? "#d4a843" : "#c0392b";
}

let lastModalState = { screen: "menu", folderName: null };

/* Resolve the same saved palette as the character sheet, including older exports. */
const TRACKER_ACCENT_PRESETS = [
  { name: "Dourado", gold: "#c8a86b", gold2: "#e8c98a", accent: "#d4a843" },
  { name: "Esmeralda", gold: "#4a9c6e", gold2: "#6abf90", accent: "#3a8c5e" },
  { name: "Rubi", gold: "#c84a4a", gold2: "#e87070", accent: "#b03030" },
  { name: "Safira", gold: "#4a6bc8", gold2: "#7090e8", accent: "#3a5ab0" },
  { name: "Ametista", gold: "#9a4ac8", gold2: "#bc70e8", accent: "#8030a0" },
  { name: "Prata", gold: "#9aacbe", gold2: "#c0d0e0", accent: "#8090a0" },
];
const TRACKER_BG_DARK_PRESETS = [
  { name: "Padrão", bg: "#0f0d0a", surface: "#1c1710", card: "#241e14", card2: "#2a2318", border: "#3d3320" },
  { name: "Ardósia", bg: "#0a0c10", surface: "#141820", card: "#1c2230", card2: "#222840", border: "#2a3448" },
  { name: "Floresta", bg: "#080e0a", surface: "#101a12", card: "#182418", card2: "#1e2c1e", border: "#2a3e2a" },
  { name: "Vinho", bg: "#0e0809", surface: "#1c1014", card: "#281618", card2: "#30181e", border: "#442028" },
  { name: "Névoa", bg: "#0c0c0e", surface: "#161618", card: "#202024", card2: "#28282e", border: "#383840" },
];
const TRACKER_BG_LIGHT_PRESETS = [
  { name: "Pergaminho", bg: "#f0ece0", surface: "#e4deca", card: "#f7f3e8", card2: "#ede8d8", border: "#c0a868" },
  { name: "Gelo", bg: "#e8eef4", surface: "#d8e2ec", card: "#f0f4f8", card2: "#e4eaf0", border: "#a0b8cc" },
  { name: "Menta", bg: "#e8f0ec", surface: "#d8e8dc", card: "#f0f6f2", card2: "#e4eee8", border: "#a0c4a8" },
  { name: "Rosa", bg: "#f4e8ec", surface: "#ecd8dc", card: "#faf0f2", card2: "#f0e4e8", border: "#c8a0a8" },
];
function trackerHex(value) {
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  if (/^#[0-9a-f]{3}$/i.test(v)) return "#" + [...v.slice(1)].map(x => x+x).join("");
  return null;
}
function trackerBlend(a,b,t) {
  return "#" + [1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,"0")).join("");
}
function resolveCombatantTheme(f, isDark = dark) {
  if (!f) return null;
  const c = f.colors || {};
  const accentPreset = TRACKER_ACCENT_PRESETS[c.accentIdx];
  const accent = trackerHex(c.customAccent) || accentPreset?.gold || null;
  const customBg = trackerHex(c.customBg);
  const font = trackerHex(c.customFieldFontColor);
  const legacy = trackerHex(f.bg);
  let palette = (isDark ? TRACKER_BG_DARK_PRESETS : TRACKER_BG_LIGHT_PRESETS)[c.bgIdx] || null;
  if (customBg) {
    palette = isDark
      ? {bg:customBg,surface:trackerBlend(customBg,"#ffffff",.06),card:trackerBlend(customBg,"#ffffff",.12),card2:trackerBlend(customBg,"#ffffff",.18),border:trackerBlend(customBg,"#ffffff",.25)}
      : {bg:customBg,surface:trackerBlend(customBg,"#000000",.06),card:trackerBlend(customBg,"#ffffff",.5),card2:trackerBlend(customBg,"#000000",.04),border:trackerBlend(customBg,"#000000",.2)};
  }
  if (!accent && !font && !legacy && !palette) return null;
  const gold = accent || (isDark ? "#c8a86b" : "#7a5c10");
  return {name:font || accent || legacy || gold,accent:gold,font,palette};
}
function getCombatantTheme(c) {
  return c.fichaTheme ? resolveCombatantTheme(c.fichaTheme) : null;
}
function getCombatantColor(c) {
  const theme = getCombatantTheme(c);
  if (theme && c.type !== "monster") return theme.name;
  if (c.type === "player") return trackerHex(c.customBg) || "#4a9c2e";
  if (c.type === "monster") return "#c05050";
  return "#2a5080";
}
function refreshCombatantThemes() {
  if (!combatants.some(c=>c.fichaId)) return;
  const fichas = new Map(loadAllFichas().map(f=>[f.id,f]));
  let changed = false;
  for (const c of combatants) {
    const f = fichas.get(c.fichaId);
    if (!f) continue;
    const next = {colors:f.colors || {},bg:f.bg || null};
    if (JSON.stringify(c.fichaTheme) !== JSON.stringify(next)) {
      c.fichaTheme = next;
      c.customBg = resolveCombatantTheme(f)?.name || null;
      changed = true;
    }
  }
  if (changed) render();
}
window.addEventListener("focus",refreshCombatantThemes);
window.addEventListener("rpg-storage-sync",e=>{if(e.detail.keys.includes("rpg_fichas_v1"))refreshCombatantThemes();});
window.addEventListener("storage",e=>{if(e.key==="rpg_fichas_v1" || e.key===null)refreshCombatantThemes();});

// ── LOG ───────────────────────────────────────────────────────────────────────
function addLog(t) {
  const now = new Date(),
    time =
      now.getHours().toString().padStart(2, "0") +
      ":" +
      now.getMinutes().toString().padStart(2, "0");
  logs.unshift({ time, t });
  if (logs.length > 40) logs.pop();
  renderLog();
}
function renderLog() {
  const el = document.getElementById("logEntries"),
    sec = document.getElementById("logSection");
  if (!el || !sec) return; // Advanced tracker has no visible log.
  if (!logs.length) {
    sec.style.display = "none";
    return;
  }
  sec.style.display = "block";
  el.innerHTML = logs
    .map(
      (l) =>
        `<div class="log-entry"><span class="log-time">${l.time}</span><span class="log-text">${l.t}</span></div>`
    )
    .join("");
}

// ── TYPE BUTTONS ──────────────────────────────────────────────────────────────
function selType(t) {
  selType_ = t;
  ["player", "monster", "neutral"].forEach((x) => {
    const el = document.getElementById("tp_" + x);
    if (el) el.className = "type-btn" + (x === t ? " sel " + x : " " + x);
  });
}
function selEditType(t) {
  editType_ = t;
  ["player", "monster", "neutral"].forEach((x) => {
    const el = document.getElementById("etp_" + x);
    if (el) el.className = "type-btn" + (x === t ? " sel " + x : " " + x);
  });
}

// ── ADD COMBATANT (MANUAL) ────────────────────────────────────────────────────
function addCombatant() {
  const name = document.getElementById("newName").value.trim();
  const level=document.getElementById('newEncounterLevel')?.value.trim()||null;
  const hpMax = parseInt(document.getElementById("newHpMax").value) || 20;
  const init = parseInt(document.getElementById("newInit").value) || 0;
  const ac = parseInt(document.getElementById("newAC").value) || 10;
  const qty = Math.max(
    1,
    Math.min(30, parseInt(document.getElementById("newQty").value) || 1)
  );
  if (!name) {
    document.getElementById("newName").focus();
    return;
  }
  if (qty === 1) {
    combatants.push({
      id: uid(),
      name,
      type: selType_,
      hpMax,
      hpCur: hpMax,
      hpTemp: 0,
      init,
      ac,
      conditions: [],
      dead: false,
      fichaId: null,
      fichaLevel:level,
      groupId: null,
      customBg: null,
    });
    addLog(
      `<em>${name}</em> entrou no combate (HP ${hpMax}, Init ${init}, Defesa ${ac})`
    );
  } else {
    const gid = uid();
    for (let i = 1; i <= qty; i++) {
      combatants.push({
        id: uid(),
        name: `${name} ${i}`,
        type: selType_,
        hpMax,
        hpCur: hpMax,
        hpTemp: 0,
        init,
        ac,
        conditions: [],
        dead: false,
        fichaId: null,
      fichaLevel:level,
        groupId: gid,
        customBg: null,
      });
    }
    addLog(`Grupo <em>${name}</em> ×${qty} adicionado`);
  }
  ["newName", "newHpMax", "newInit", "newAC"].forEach(
    (id) => (document.getElementById(id).value = "")
  );
  document.getElementById("newQty").value = "1";
  render();
}

// ── IMPORT MODAL (POP-UP DINÂMICO COM MEMÓRIA) ───────────────────────────────
function openImportModal(cell = null) {
  window.AdvancedMap?.setImportCell?.(cell);
  document.getElementById("importModal").style.display = "flex";

  if (lastModalState.screen === "players") {
    showPlayersImport();
  } else if (lastModalState.screen === "npcs") {
    showNpcsImport();
  } else if (lastModalState.screen === "folders") {
    showMonstersFolders();
  } else if (
    lastModalState.screen === "folder-detail" &&
    lastModalState.folderName
  ) {
    showMonstersInFolder(lastModalState.folderName);
  } else {
    renderImportSelection();
  }
}

function renderImportSelection() {
  lastModalState = { screen: "menu", folderName: null };
  document.getElementById("btnBackImport").style.display = "none";
  document.getElementById("importModalDesc").textContent =
    "Escolha o tipo de combatente para importar:";

  const container = document.getElementById("importModalContent");
  container.innerHTML = `
    <div style="display:flex; gap:12px; margin-top:10px;">
      <button class="btn primary" style="flex:1; padding: 16px; font-size: 14px; border-color:#4a9c2e" onclick="showPlayersImport()">
        <i class="ti ti-user" style="font-size:18px; display:block; margin-bottom:4px"></i> Jogador
      </button>
      <button class="btn primary" style="flex:1; padding: 16px; font-size: 14px; border-color:#2a5080" onclick="showNpcsImport()">
        <i class="ti ti-users" style="font-size:18px; display:block; margin-bottom:4px"></i> NPC
      </button>
      <button class="btn primary" style="flex:1; padding: 16px; font-size: 14px; border-color:#c05050" onclick="showMonstersFolders()">
        <i class="ti ti-ghost" style="font-size:18px; display:block; margin-bottom:4px"></i> Monstro
      </button>
    </div>
  `;
}

// Exibir Fichas de Jogadores
function showPlayersImport() {
  lastModalState = { screen: "players", folderName: null };
  document.getElementById("btnBackImport").style.display = "inline-block";
  document.getElementById("importModalDesc").textContent =
    "Selecione um Jogador para importar:";

  const todas = loadAllFichas();
  const fichas = todas.filter((f) => f.type === "player" || !f.type);
  renderImportList(fichas, "player", "#4a9c2e");
}

// Exibir Fichas de NPCs
function showNpcsImport() {
  lastModalState = { screen: "npcs", folderName: null };
  document.getElementById("btnBackImport").style.display = "inline-block";
  document.getElementById("importModalDesc").textContent =
    "Selecione um NPC para importar:";

  const todas = loadAllFichas();
  const fichas = todas.filter((f) => f.type === "neutral" || f.type === "npc");
  renderImportList(fichas, "neutral", "#2a5080");
  const container=document.getElementById("importModalContent"),panel=document.createElement("div"),heading=document.createElement("h4");
  renderCampaignNpcPicker(panel);
  heading.textContent="Fichas de NPC avulsas";heading.className="campaign-npc-heading";
  container.prepend(panel,heading);
}

// NPCs da campanha: nenhuma ficha global é criada ao importar.
let selectedNpcCampaign, npcSceneContext, campaignNpcQuery='';
function loadTrackerCampaigns(){
  try{const v=JSON.parse(RPGStorage.getItem("rpg_campanhas_v1")||"[]");return Array.isArray(v)?v.filter(c=>c&&typeof c.id==="string"):[];}catch(_){return [];}
}
function campaignForScene(campaigns){
  const scene=new URLSearchParams(location.search).get("scene");
  return scene?campaigns.find(c=>(c.sessoes||[]).some(s=>(s.cenarios||[]).some(v=>v.id===scene)))?.id||"":"";
}
function campaignNpcPortrait(campaignId,npcId){return 'campaign-atlas:'+campaignId+':people:'+npcId;}
function combatantPortrait(c){return c.fichaId||(c.campaignNpcId?campaignNpcPortrait(c.campaignId,c.campaignNpcId):'');}
function zeroNpcAttrs(){return [['for','Força'],['des','Destreza'],['con','Constituição'],['int','Inteligência'],['sab','Sabedoria'],['car','Carisma']].map(([id,label])=>({id,label,abr:id.toUpperCase(),val:0}));}
function campaignNpcRecords(c){return (Array.isArray(c?.worldbook?.npcs)?c.worldbook.npcs:[]).filter(n=>n&&typeof n.id==="string"&&typeof n.nome==="string"&&!['Grupo','Facção','Organização'].includes(n.tipo));}
function importCampaignNPC(campaignId,npcId){
  const c=loadTrackerCampaigns().find(c=>c.id===campaignId),n=campaignNpcRecords(c).find(n=>n.id===npcId);
  if(!n)return;
  const f=loadAllFichas().find(f=>f.id===n.fichaId);
  return importFicha(f?.id||null,"neutral",{campaignId,npcId,name:n.nome});
}
function renderCampaignNpcPicker(host,externalQuery){
  const campaigns=loadTrackerCampaigns(),current=campaignForScene(campaigns);
  if(npcSceneContext!==current){npcSceneContext=current;selectedNpcCampaign=current;}
  if(selectedNpcCampaign&&!campaigns.some(c=>c.id===selectedNpcCampaign))selectedNpcCampaign="";
  const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const panel=make("section","campaign-npc-picker"),heading=make("h4","campaign-npc-heading","NPCs da campanha"),controls=make("div","campaign-npc-controls"),select=make("select");
  select.setAttribute("aria-label","Campanha dos NPCs");
  for(const [value,label] of [["","Todas as campanhas"],...campaigns.map(c=>[c.id,c.nome||"Campanha"])]){const o=make("option","",label);o.value=value;select.append(o);}
  select.value=selectedNpcCampaign||"";
  const search=make("input");search.type="search";search.placeholder="Pesquisar NPC da campanha…";search.setAttribute("aria-label","Pesquisar NPC da campanha");search.value=campaignNpcQuery;
  controls.append(select);if(externalQuery===undefined)controls.append(search);
  const list=make("div","campaign-npc-list"),fold=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  panel.append(heading,controls,list);host.append(panel);
  function draw(){
    list.replaceChildren();const query=fold(externalQuery??search.value),sheets=loadAllFichas();
    for(const c of campaigns.filter(c=>!select.value||c.id===select.value)){
      const entries=campaignNpcRecords(c).filter(n=>fold(n.nome).includes(query)).sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR"));
      if(!entries.length)continue;
      list.append(make("div","campaign-npc-group",c.nome||"Campanha"));
      for(const n of entries){
        const f=sheets.find(f=>f.id===n.fichaId),row=make("div","fii campaign-npc-row"),avatar=make("div","fii-av",n.nome[0]?.toUpperCase()||"?");
        avatar.dataset.portrait=f?.id||campaignNpcPortrait(c.id,n.id);
        const info=make("div","fii-info");info.append(make("div","fii-name",n.nome));
        const group=(c.worldbook?.npcs||[]).find(v=>v.id===n.groupId)?.nome||n.grupo;
        info.append(make("div","fii-sub",[group,f?'Ficha vinculada':'NPC básico · atributos 0'].filter(Boolean).join(" · ")),
          make("div","fii-sub","HP "+(f?.combat?.find(x=>x.id==="hpmax")?.val??(f?20:5))+" · CA "+(f?.combat?.find(x=>x.id==="ca")?.val??10)));
        const count=combatants.filter(x=>x.campaignId===c.id&&x.campaignNpcId===n.id).length;
        if(count)info.append(make("small","fii-sub",count+"× no combate"));
        const actions=make("div","campaign-npc-buttons");
        if(count){const minus=make("button","btn sm danger","−");minus.type="button";minus.setAttribute("aria-label","Remover NPC "+n.nome);minus.onclick=()=>{const last=combatants.filter(x=>x.campaignId===c.id&&x.campaignNpcId===n.id).at(-1);if(last)removeImportedCombatant(last.id);};actions.append(minus);}
        const plus=make("button","btn sm","+");plus.type="button";plus.setAttribute("aria-label","Adicionar NPC "+n.nome);plus.title="Adicionar "+n.nome;plus.onclick=()=>importCampaignNPC(c.id,n.id);
        actions.append(plus);row.append(avatar,info,actions);list.append(row);
      }
    }
    if(!list.children.length)list.append(make("p","empty-state","Nenhum NPC da campanha encontrado."));
  }
  select.onchange=()=>{selectedNpcCampaign=select.value;draw();};
  search.oninput=()=>{campaignNpcQuery=search.value;draw();};
  draw();
}

// Função auxiliar para renderizar a lista de importação (Jogadores e NPCs)
function renderImportList(fichas, type, defaultColor) {
  const container = document.getElementById("importModalContent");
  if (!fichas.length) {
    container.innerHTML =
      '<div class="empty-state" style="padding:16px 0"><div class="big">📜</div>Nenhuma ficha encontrada.<br><a href="ficha.html" style="color:var(--gold)">Criar fichas →</a></div>';
    return;
  }

  container.innerHTML = fichas
    .map((f) => {
      const hpMax = (f.combat?.find((x) => x.id === "hpmax") || { val: 20 })
        .val;
      const ca = (f.combat?.find((x) => x.id === "ca") || { val: 10 }).val;
      const init = (f.combat?.find((x) => x.id === "init") || { val: 0 }).val;
      const color =
        resolveCombatantTheme(f)?.name || defaultColor;
      const instances = combatants.filter((x) => x.fichaId === f.id&&!x.campaignNpcId).length;
      const badgeText =
        instances > 0
          ? ` <span style="font-size:11px;color:var(--gold);font-weight:bold;margin-left:4px">(${instances}x)</span>`
          : "";

      return `<div class="fii" style="border: 1px solid ${color}44; background: var(--bg-panel); display: flex; justify-content: space-between; align-items: center;">
      <div style="display:flex; align-items:center; gap:10px; flex:1">
        <div class="fii-av" data-portrait="${String(f.id).replace(/[^a-zA-Z0-9_-]/g, '')}" style="background:${color}22;border-color:${color};color:${color}">${RPGSecurity.escape(f.name[0]?.toUpperCase())}</div>
        <div class="fii-info">
          <div class="fii-name" style="color:${color}">${
        f.name
      }${badgeText}</div>
          <div class="fii-sub">${[
            f.race,
            f.class,
            f.level ? "Nv " + f.level : "",
          ]
            .filter(Boolean)
            .join(" · ")}</div>
        </div>
      </div>
      <div style="display:flex; align-items:center; gap:12px">
        <div class="fii-stats" style="text-align:right"><div style="color:var(--gold);font-family:Cinzel,serif">Init ${init}</div><div style="font-size:11px;opacity:0.8">HP ${hpMax} · Defesa ${ca}</div></div>
        <div style="display:flex; gap:4px">
          ${
            instances > 0
              ? `<button class="btn sm danger" style="padding:4px 8px; font-weight:bold" title="Remover um" onclick="removeImportedFicha('${f.id}')"><i class="ti ti-minus"></i></button>`
              : ""
          }
          <button class="btn sm" style="border-color:${color}; color:${color}; padding:4px 8px; font-weight:bold" title="Adicionar" onclick="importFicha('${
        f.id
      }', '${type}')"><i class="ti ti-plus"></i></button>
        </div>
      </div>
    </div>`;
    })
    .join("");
}

// Exibir Pastas de Monstros
function showMonstersFolders() {
  lastModalState = { screen: "folders", folderName: null };
  document.getElementById("btnBackImport").style.display = "inline-block";
  document.getElementById("importModalDesc").textContent =
    "Selecione uma pasta de monstros:";

  const todas = loadAllFichas();
  const monstros = todas.filter((m) => m.type === "monster");
  const container = document.getElementById("importModalContent");

  if (!monstros.length) {
    container.innerHTML =
      '<div class="empty-state" style="padding:16px 0"><div class="big">☠</div>Nenhum monstro cadastrado como ficha.</div>';
    return;
  }

  let folders = [
    ...new Set(monstros.map((m) => m.folder || m.pasta || "Geral")),
  ];
  if (folders.length === 0) folders = ["Geral"];

  container.innerHTML =
    `<div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px;">` +
    folders
      .map((folder) => {
        const qtd = monstros.filter(
          (m) => (m.folder || m.pasta || "Geral") === folder
        ).length;
        return `<button class="btn" style="padding:12px; font-family:'Cinzel', serif; text-align:left; display:flex; align-items:center; justify-content:space-between; gap:8px" onclick="showMonstersInFolder(${RPGSecurity.jsArg(folder)})">
      <span><i class="ti ti-folder" style="color:var(--gold); margin-right:4px"></i> ${RPGSecurity.escape(folder)}</span>
      <span style="font-size:11px; opacity:0.6">(${qtd})</span>
    </button>`;
      })
      .join("") +
    `</div>`;
}

// Exibir Monstros de uma Pasta Específica
function showMonstersInFolder(folderName) {
  lastModalState = { screen: "folder-detail", folderName: folderName };
  document.getElementById("btnBackImport").style.display = "inline-block";
  document.getElementById(
    "importModalDesc"
  ).textContent = `Monstros na pasta: ${folderName}`;

  const todas = loadAllFichas();
  const monstros = todas
    .filter(
      (m) =>
        m.type === "monster" && (m.folder || m.pasta || "Geral") === folderName
    )
    .sort((a, b) =>
      a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" })
    );

  const container = document.getElementById("importModalContent");

  if (!monstros.length) {
    container.innerHTML = `<button class="btn sm" style="margin-bottom:10px" onclick="showMonstersFolders()">← Voltar para Pastas</button>
                           <div class="empty-state" style="padding:16px 0">Nenhum monstro nesta pasta.</div>`;
    return;
  }

  container.innerHTML =
    `<button class="btn sm" style="margin-bottom:10px" onclick="showMonstersFolders()">← Voltar para Pastas</button>` +
    monstros
      .map((f) => {
        const hpMax = (f.combat?.find((x) => x.id === "hpmax") || { val: 20 })
          .val;
        const ca = (f.combat?.find((x) => x.id === "ca") || { val: 10 }).val;
        const init = (f.combat?.find((x) => x.id === "init") || { val: 0 }).val;
        const color = "#c05050";
        const instances = combatants.filter((x) => x.fichaId === f.id&&!x.campaignNpcId).length;
        const badgeText =
          instances > 0
            ? ` <span style="font-size:11px;color:var(--gold);font-weight:bold;margin-left:4px">(${instances}x)</span>`
            : "";

        return `<div class="fii" style="border: 1px solid ${color}44; background: var(--bg-panel); display: flex; justify-content: space-between; align-items: center;">
      <div style="display:flex; align-items:center; gap:10px; flex:1">
        <div class="fii-av" data-portrait="${String(f.id).replace(/[^a-zA-Z0-9_-]/g, '')}" style="background:${color}22;border-color:${color};color:${color}">${RPGSecurity.escape(f.name[0]?.toUpperCase())}</div>
        <div class="fii-info">
          <div class="fii-name" style="color:${color}">${
          f.name
        }${badgeText}</div>
          <div class="fii-sub">${RPGSecurity.escape(f.race || "Monstro")}</div>
        </div>
      </div>
      <div style="display:flex; align-items:center; gap:12px">
        <div class="fii-stats" style="text-align:right"><div style="color:var(--gold);font-family:Cinzel,serif">Init ${init}</div><div style="font-size:11px;opacity:0.8">HP ${hpMax} · Defesa ${ca}</div></div>
        <div style="display:flex; gap:4px">
          ${
            instances > 0
              ? `<button class="btn sm danger" style="padding:4px 8px; font-weight:bold" title="Remover um" onclick="removeImportedFicha('${f.id}')"><i class="ti ti-minus"></i></button>`
              : ""
          }
          <button class="btn sm" style="border-color:${color}; color:${color}; padding:4px 8px; font-weight:bold" title="Adicionar" onclick="importFicha('${
          f.id
        }', 'monster')"><i class="ti ti-plus"></i></button>
        </div>
      </div>
    </div>`;
      })
      .join("");
}

// Função de importação unificada
function importFicha(id, type, npc=null) {
  if (window.AdvancedMap?.canImportAtCell?.() === false) return;
  const todas = loadAllFichas();
  const linked = todas.find((x) => x.id === id);
  const f = linked || (npc ? {name:npc.name,type:"neutral",attrs:zeroNpcAttrs(),combat:[{id:"hpmax",val:5},{id:"ca",val:10},{id:"init",val:0}]} : null);
  if (!f) return;
  const hpMax = (f.combat?.find((x) => x.id === "hpmax") || { val: 20 }).val;
  const ca = (f.combat?.find((x) => x.id === "ca") || { val: 10 }).val;
  const init = (f.combat?.find((x) => x.id === "init") || { val: 0 }).val;

  const corFicha = resolveCombatantTheme(f)?.name || null;

  const baseName = npc?.name || f.name;
  let finalName = baseName;
  const existingCopies = combatants.filter((x) => npc ? x.campaignId===npc.campaignId&&x.campaignNpcId===npc.npcId : x.fichaId===f.id&&!x.campaignNpcId);

  if (existingCopies.length > 0) {
    const firstCopy = existingCopies.find((x) => x.name === baseName);
    if (firstCopy) {
      firstCopy.name = `${baseName} 1`;
    }

    let nextNum = 1;
    const rx = new RegExp(
      `^${baseName.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&")}\\s+(\\d+)$`
    );

    existingCopies.forEach((c) => {
      const match = c.name.match(rx);
      if (match) {
        const num = parseInt(match[1]);
        if (num >= nextNum) {
          nextNum = num + 1;
        }
      }
    });

    finalName = `${baseName} ${nextNum}`;
  }

  const imported = {
    id: uid(),
    name: finalName,
    type: type,
    hpMax,
    hpCur: hpMax,
    hpTemp: 0,
    init,
    ac: ca,
    conditions: [],
    dead: false,
    fichaId: linked?.id || null,
    ...(npc?{campaignId:npc.campaignId,campaignNpcId:npc.npcId,fichaType:linked?.type||null,attrs:structuredClone(f.attrs||[])}:{}),
    fichaClass: f.class || "",
    fichaLevel: f.level ?? null,
    groupId: null,
    customBg: corFicha,
    fichaTheme: {colors:f.colors || {},bg:f.bg || null},
  };
  combatants.push(imported);
  window.AdvancedMap?.placeImported?.(imported.id);

  addLog(
    `📜 <em>${RPGSecurity.escape(finalName)}</em> importado (HP ${hpMax}, Init ${init}, Defesa ${ca})`
  );
  refreshImportModalView();
  render();
}

// Remover especificamente uma instância do modal através do botão "-"
function removeImportedFicha(fichaId) {
  const existingCopies = combatants.filter((x) => x.fichaId === fichaId&&!x.campaignNpcId);
  if (!existingCopies.length) return;
  removeImportedCombatant(existingCopies.at(-1).id);
}
function removeImportedCombatant(id){
  const lastCopy=combatants.find(x=>x.id===id);
  if(!lastCopy)return;
  const idx = combatants.findIndex((x) => x.id === lastCopy.id);
  if (idx > -1) {
    if (idx < currentTurn && combatants.length > 1)
      currentTurn = Math.max(0, currentTurn - 1);
    combatants.splice(idx, 1);
    if (currentTurn >= combatants.length) currentTurn = 0;
    addLog(`<em>${RPGSecurity.escape(lastCopy.name)}</em> removido`);
    refreshImportModalView();
    render();
  }
}

function refreshImportModalView() {
  if (lastModalState.screen === "players") {
    showPlayersImport();
  } else if (lastModalState.screen === "npcs") {
    showNpcsImport();
  } else if (
    lastModalState.screen === "folder-detail" &&
    lastModalState.folderName
  ) {
    showMonstersInFolder(lastModalState.folderName);
  }
}

// ── REMOVE ────────────────────────────────────────────────────────────────────
function removeCombatant(id) {
  const c = combatants.find((x) => x.id === id);
  if (!c || !confirm(`Remover ${c.name}?`)) return;
  const idx = combatants.findIndex((x) => x.id === id);
  if (idx < currentTurn && combatants.length > 1)
    currentTurn = Math.max(0, currentTurn - 1);
  combatants.splice(idx, 1);
  if (currentTurn >= combatants.length) currentTurn = 0;
  addLog(`<em>${RPGSecurity.escape(c.name)}</em> removido`);
  render();
}

// ── DAMAGE/HEAL/TEMP HP ───────────────────────────────────────────────────────
function applyDmg(id, amt, heal) {
  const c = combatants.find((x) => x.id === id);
  if (!c || amt <= 0) return;
  if (heal) {
    const prev = c.hpCur;
    c.hpCur = Math.min(c.hpMax, c.hpCur + amt);
    c.dead = false;
    addLog(
      `<em>${RPGSecurity.escape(c.name)}</em> curado por ${c.hpCur - prev} HP (${c.hpCur}/${
        c.hpMax
      })`
    );
  } else {
    let remainingDmg = amt;
    if ((c.hpTemp || 0) > 0) {
      if (c.hpTemp >= remainingDmg) {
        c.hpTemp -= remainingDmg;
        remainingDmg = 0;
      } else {
        remainingDmg -= c.hpTemp;
        c.hpTemp = 0;
      }
    }
    if (remainingDmg > 0) {
      c.hpCur = Math.max(0, c.hpCur - remainingDmg);
    }

    if (c.hpCur === 0 && !c.dead) {
      c.dead = true;
      addLog(`☠ <em>${RPGSecurity.escape(c.name)}</em> caiu!`);
    } else if (!c.dead)
      addLog(
        `<em>${RPGSecurity.escape(c.name)}</em> recebeu ${amt} de dano (${c.hpCur}/${c.hpMax}${
          c.hpTemp ? ` +${c.hpTemp} Temp` : ""
        })`
      );
  }
  render();
}

function applyTempHp(id, amt) {
  const c = combatants.find((x) => x.id === id);
  if (!c) return;
  c.hpTemp = (c.hpTemp || 0) + amt;
  addLog(
    `<em>${RPGSecurity.escape(c.name)}</em> recebeu ${amt} HP Temporário (Total Temp: ${c.hpTemp})`
  );
  render();
}

function getDmg(id) {
  const el = document.getElementById("dmg_" + id);
  return el ? parseInt(el.value) || 0 : 0;
}

// ── CONDITIONS ────────────────────────────────────────────────────────────────
function toggleCond(id, cond) {
  const c = combatants.find((x) => x.id === id);
  if (!c) return;
  const i = c.conditions.indexOf(cond);
  if (i > -1) {
    c.conditions.splice(i, 1);
    addLog(`<em>${RPGSecurity.escape(c.name)}</em>: "${cond}" removido`);
  } else {
    c.conditions.push(cond);
    addLog(`<em>${RPGSecurity.escape(c.name)}</em>: "${cond}" aplicado`);
  }
  render();
}

// ── EDIT ──────────────────────────────────────────────────────────────────────
function openEdit(id) {
  const c = combatants.find((x) => x.id === id);
  if (!c) return;
  editId = id;
  editType_ = c.type;
  document.getElementById("editTitle").textContent = "Editar — " + c.name;
  document.getElementById("editName").value = c.name;
  if(document.getElementById("editEncounterLevel"))document.getElementById("editEncounterLevel").value=c.fichaLevel??"";
  document.getElementById("editHpCur").value = c.hpCur;
  document.getElementById("editHpMax").value = c.hpMax;
  document.getElementById("editInit").value = c.init;
  document.getElementById("editAC").value = c.ac;
  selEditType(c.type);
  document.getElementById("editModal").style.display = "flex";
}
function saveEdit() {
  const c = combatants.find((x) => x.id === editId);
  if (!c) return;
  c.name = document.getElementById("editName").value.trim() || c.name;
  c.type = editType_;
  if(document.getElementById("editEncounterLevel"))c.fichaLevel=document.getElementById("editEncounterLevel").value.trim()||null;
  c.hpMax = parseInt(document.getElementById("editHpMax").value) || c.hpMax;
  c.hpCur = Math.min(
    parseInt(document.getElementById("editHpCur").value) || 0,
    c.hpMax
  );
  c.init = parseInt(document.getElementById("editInit").value) || c.init;
  c.ac = parseInt(document.getElementById("editAC").value) || c.ac;
  c.dead = c.hpCur === 0;
  addLog(`<em>${RPGSecurity.escape(c.name)}</em> editado`);
  closeModal("editModal");
  render();
}

// ── TURNS ─────────────────────────────────────────────────────────────────────
function nextTurn() {
  if (!combatants.length) return;
  if (!combatants.filter((x) => !x.dead).length) return;
  let att = 0;
  do {
    currentTurn = (currentTurn + 1) % combatants.length;
    if (currentTurn === 0) round++;
    att++;
  } while (combatants[currentTurn].dead && att < combatants.length * 2);
  addLog(`Turno: <em>${RPGSecurity.escape(combatants[currentTurn].name)}</em> (Rodada ${round})`);
  render();
}
function prevTurn() {
  if (!combatants.length) return;
  currentTurn = (currentTurn - 1 + combatants.length) % combatants.length;
  if (currentTurn === combatants.length - 1 && round > 1) round--;
  render();
}
function setTurn(id) {
  const i = combatants.findIndex((x) => x.id === id);
  if (i > -1) {
    currentTurn = i;
    render();
  }
}
function sortByInitiative() {
  combatants.sort((a, b) => b.init - a.init);
  currentTurn = 0;
  addLog("Iniciativa reorganizada");
  render();
}

// POP-UP / MODAL CONFIRMAÇÃO DE RESET
function confirmResetCombat() {
  document.getElementById("resetModal").style.display = "flex";
}

function resetCombat() {
  combatants = [];
  currentTurn = 0;
  round = 1;
  logs = [];
  closeModal("resetModal");
  render();
  renderLog();
}

// ── DICE ──────────────────────────────────────────────────────────────────────
function roll(sides) {
  return Math.floor(Math.random() * sides) + 1;
}
function quickRoll(sides) {
  const r = roll(sides);
  pushDice([r], sides, r, 0, 1);
}
function customRoll() {
  const qty = Math.max(
    1,
    Math.min(20, parseInt(document.getElementById("dQty").value) || 1)
  );
  const sides = parseInt(document.getElementById("dSide").value) || 20;
  const mod = parseInt(document.getElementById("dMod").value) || 0;
  const rolls = Array.from({ length: qty }, () => roll(sides));
  const total = rolls.reduce((a, b) => a + b, 0) + mod;
  pushDice(rolls, sides, total, mod, qty);
}
function rollInitAll() {
  if (!combatants.length) return;
  combatants.forEach((c) => {
    c.init = roll(20);
  });
  sortByInitiative();
  addLog("🎲 Iniciativa d20 rolada para todos");
  renderDiceArea();
}

function clearDiceHistory() {
  diceHistory = [];
  renderDiceArea();
}

function renderDiceArea() {
  const el = document.getElementById("diceArea");
  if (!el) return;
  if (!diceHistory.length) {
    el.innerHTML =
      '<span style="font-size:12px;color:var(--muted)">Nenhum dado rolado ainda.</span>';
    return;
  }
  el.innerHTML = `
    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; flex:1">
      ${diceHistory
        .map(
          (h) =>
            `<div style="display:flex;align-items:center;gap:6px">${h.chip}${h.note}</div>`
        )
        .join("")}
    </div>
    <button class="btn sm danger" style="padding: 2px 6px; font-size: 11px;" title="Limpar histórico de dados" onclick="clearDiceHistory()"><i class="ti ti-trash"></i></button>
  `;
}

function pushDice(rolls, sides, total, mod, qty) {
  const isNat20 = sides === 20 && qty === 1 && rolls[0] === 20;
  const isNat1 = sides === 20 && qty === 1 && rolls[0] === 1;
  const cls = isNat20 ? "nat20" : isNat1 ? "nat1" : "normal";
  const label = isNat20 ? " 🌟" : isNat1 ? " 💀" : "";
  const display = qty > 1 || mod !== 0 ? total : rolls[0];
  const note =
    qty > 1
      ? `[${rolls.join("+")}]${
          mod !== 0 ? (mod > 0 ? "+" : "") + mod + " =" : "="
        } ${total}`
      : mod !== 0
      ? (mod > 0 ? "+" : "") + mod + ` = ${total}`
      : "";

  diceHistory.unshift({
    chip: `<div class="roll-chip ${cls}">${display}${label}</div>`,
    note: `<span class="roll-note">d${sides}${
      qty > 1 ? "×" + qty : ""
    } ${note}</span>`,
  });
  if (diceHistory.length > 8) diceHistory.pop(); // Aumentado limite para 8 itens no histórico

  renderDiceArea();
  addLog(
    `🎲 d${sides}${qty > 1 ? "×" + qty : ""}: ${rolls.join("+")}${
      mod !== 0 ? (mod > 0 ? "+" : "") + mod : ""
    } = <em>${total}</em>${
      isNat20 ? " 🌟 NAT 20!" : isNat1 ? " 💀 NAT 1!" : ""
    }`
  );
}

// ── MODAL UTILS ───────────────────────────────────────────────────────────────
function closeModal(id) {
  if (id === 'importModal') window.AdvancedMap?.setImportCell?.(null);
  document.getElementById(id).style.display = "none";
}
["editModal", "importModal", "resetModal"].forEach((id) => {
  const el = document.getElementById(id);
  if (el)
    el.addEventListener("click", function (e) {
      if (e.target === this) closeModal(id);
    });
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeModal("editModal");
    closeModal("importModal");
    closeModal("resetModal");
  }
  if (
    e.key === "n" &&
    document.activeElement.tagName !== "INPUT" &&
    document.activeElement.tagName !== "SELECT"
  )
    nextTurn();
});

// ── MOBILE MENU ───────────────────────────────────────────────────────────────
function toggleMobMenu() {
  document.getElementById("mobNav").classList.toggle("open");
}
function closeMobMenu() {
  document.getElementById("mobNav").classList.remove("open");
}
document.addEventListener("click", (e) => {
  const nav = document.getElementById("mobNav");
  if (
    nav &&
    nav.classList.contains("open") &&
    !nav.contains(e.target) &&
    !e.target.closest("#mobMenuBtn")
  )
    closeMobMenu();
});

// ── RENDER ────────────────────────────────────────────────────────────────────
function render() {
  renderTrack();
  renderCards();
  renderBar();
  window.dispatchEvent(new Event('rpg-combat-state-change'));
}

function renderTrack() {
  const el = document.getElementById("initiativeTrack");
  const compact = document.body.classList.contains("advanced-tracker");
  if (!combatants.length) {
    el.innerHTML =
      '<div class="no-combatants">Adicione combatentes para começar</div>';
    return;
  }
  el.innerHTML = [...combatants]
    .sort((a, b) => b.init - a.init)
    .map((c) => {
      const active =
        combatants[currentTurn] && combatants[currentTurn].id === c.id;
      const pct = c.hpMax > 0 ? c.hpCur / c.hpMax : 0;
      const itemColor = getCombatantColor(c);
      const tempHpDisplay = c.hpTemp > 0 ? ` (+${c.hpTemp})` : "";
      return `<div class="init-token ${c.type}${active ? " active" : ""}${
        c.dead ? " dead" : ""
      }" onclick="setTurn('${c.id}')">
      <div class="tok-name" style="color:${itemColor}">${!compact&&combatantPortrait(c)?`<span class="tok-portrait" data-portrait="${RPGSecurity.escape(combatantPortrait(c))}" style="display:inline-flex;width:22px;height:22px;border-radius:50%;overflow:hidden;vertical-align:middle;margin-right:4px;align-items:center;justify-content:center;background:${itemColor}22">${RPGSecurity.escape(c.name[0]?.toUpperCase())}</span>`:""}${RPGSecurity.escape(c.name)}</div>
      <div class="tok-init">${c.init}</div>
      ${compact ? "" : `<div class="tok-hp" style="color:${hpColor(pct)}">${c.hpCur}/${c.hpMax}${tempHpDisplay}</div>`}
    </div>`;
    })
    .join("");
}

function renderBar() {
  const has = combatants.length > 0;
  document.getElementById("roundBadge").textContent = `Rodada ${round}`;
  const difficulty=document.getElementById("encounterDifficulty");if(difficulty)difficulty.textContent="Encontro: "+window.CampaignQoL.difficulty(combatants);
  const a = combatants[currentTurn];
  document.getElementById("turnInfo").innerHTML = a
    ? `Vez de: <span>${RPGSecurity.escape(a.name)}</span>`
    : "Nenhum combate ativo";
  document.getElementById("btnNext").disabled = !has;
  const prev = document.getElementById("btnPrev");
  if (prev) prev.disabled = !has;
}

function renderCards() {
  const el = document.getElementById("combatantList");
  if (!combatants.length) {
    el.innerHTML =
      '<div class="empty-state"><div class="big">⚔</div>Nenhum combatente ainda.<br>Adicione pelo painel à direita.</div>';
    return;
  }
  el.innerHTML = combatants
    .map((c, i) => {
      const pct = c.hpMax > 0 ? c.hpCur / c.hpMax : 0;
      const hc = hpColor(pct);
      const active = i === currentTurn;
      const conds = CONDITIONS.map((cd) => {
        const on = c.conditions.includes(cd);
        return `<span class="cond-tag ${
          on ? "active" : "inactive"
        }" onclick="toggleCond('${c.id}','${cd}')">${cd}</span>`;
      }).join("");
      const badges = [
        c.dead ? '<span class="badge-sm dead-banner">Morto</span>' : "",
        c.fichaId
          ? `<span class="badge-sm ficha-badge"><i class="ti ti-scroll"></i> ${
              c.fichaClass || "Ficha"
            } Nv${c.fichaLevel || "?"}</span>`
          : "",
        c.groupId
          ? '<span class="badge-sm group-badge"><i class="ti ti-users"></i> Grupo</span>'
          : "",
      ].join("");

      const itemColor = getCombatantColor(c);
      const tempText =
        c.hpTemp > 0
          ? `<span style="color:#2980b9; font-weight:bold; margin-left:4px">(+${c.hpTemp} Temp)</span>`
          : "";

      return `<div class="c-card${active ? " active-turn" : ""}${
        c.dead ? " dead" : ""
      }">
      <div class="c-card-top">
        <div class="c-avatar" data-portrait="${RPGSecurity.escape(combatantPortrait(c))}" style="background:${itemColor}22; border-color:${itemColor}; color:${itemColor}">${RPGSecurity.escape(c.name[0]?.toUpperCase())}</div>
        <div class="c-info">
          <div class="c-name" style="color:${itemColor}">${
        RPGSecurity.escape(c.name)
      }${badges}</div>
          <div class="c-meta">Defesa ${c.ac} · Init ${c.init} · ${
        c.type === "player"
          ? "Jogador"
          : c.type === "monster"
          ? "Monstro"
          : "NPC"
      }</div>
          ${c.campaignNpcId&&!c.fichaId?`<div class="c-meta npc-basic-attributes">${(c.attrs||zeroNpcAttrs()).map(x=>RPGSecurity.escape(x.abr)+' '+Number(x.val)).join(' · ')}</div>`:''}
        </div>
        <div class="c-init-badge">${c.init}</div>
        <div class="c-actions">
          ${c.fichaId?`<a class="btn sm" href="${(c.fichaType||c.type)==='monster'?'monstros':'ficha'}.html?id=${encodeURIComponent(c.fichaId)}" target="_blank" rel="noopener" title="Abrir ficha" aria-label="Abrir ficha"><i class="ti ti-scroll"></i></a>`:''}
          <button class="btn sm" onclick="openEdit('${
            c.id
          }')"><i class="ti ti-edit"></i></button>
          <button class="btn sm danger" onclick="removeCombatant('${
            c.id
          }')"><i class="ti ti-trash"></i></button>
        </div>
      </div>
      <div class="hp-row">
        <span style="font-family:'Cinzel',serif;font-size:10px;color:var(--muted);width:20px;flex-shrink:0">HP</span>
        <div class="hp-bar-bg"><div class="hp-bar-fill" style="width:${Math.max(
          0,
          pct * 100
        )}%;background:${hc}"></div></div>
        <div class="hp-nums" style="color:${hc}">${c.hpCur}/${
        c.hpMax
      }${tempText}</div>
      </div>
      <div class="hp-actions">
        <input class="hp-input" type="number" id="dmg_${
          c.id
        }" placeholder="Qtd" min="0">
        <button class="btn sm danger" onclick="applyDmg('${c.id}',getDmg('${
        c.id
      }'),false)"><i class="ti ti-shield-off"></i> Dano</button>
        <button class="btn sm" style="border-color:#3a8c1e;color:#3a8c1e" onclick="applyDmg('${
          c.id
        }',getDmg('${c.id}'),true)"><i class="ti ti-heart"></i> Cura</button>
        <button class="btn sm" style="border-color:#2980b9;color:#2980b9" onclick="applyTempHp('${
          c.id
        }',getDmg('${c.id}'))"><i class="ti ti-shield"></i> + Temp</button>
      </div>
      <div class="conditions">${conds}</div>
    </div>`;
    })
    .join("");
}

render();

// ── CONSTANTS & STORAGE KEYS ──────────────────────────────────────────────────
const SK_CAMPO_CAMPANHAS = "rpg_campanhas_v1";
const SK_FICHAS = "rpg_fichas_v1";

const ACCENT_PRESETS = [
  { name: "Dourado", gold: "#c8a86b", gold2: "#e8c98a", accent: "#d4a843" },
  { name: "Esmeralda", gold: "#4a9c6e", gold2: "#6abf90", accent: "#3a8c5e" },
  { name: "Rubi", gold: "#c84a4a", gold2: "#e87070", accent: "#b03030" },
  { name: "Safira", gold: "#4a6bc8", gold2: "#7090e8", accent: "#3a5ab0" },
  { name: "Ametista", gold: "#9a4ac8", gold2: "#bc70e8", accent: "#8030a0" },
  { name: "Prata", gold: "#9aacbe", gold2: "#c0d0e0", accent: "#8090a0" },
];

const BG_DARK_PRESETS = [
  {
    name: "Padrão",
    bg: "#0f0d0a",
    surface: "#1c1710",
    card: "#241e14",
    card2: "#2a2318",
    border: "#3d3320",
  },
  {
    name: "Ardósia",
    bg: "#0a0c10",
    surface: "#141820",
    card: "#1c2230",
    card2: "#222840",
    border: "#2a3448",
  },
  {
    name: "Floresta",
    bg: "#080e0a",
    surface: "#101a12",
    card: "#182418",
    card2: "#1e2c1e",
    border: "#2a3e2a",
  },
  {
    name: "Vinho",
    bg: "#0e0809",
    surface: "#1c1014",
    card: "#281618",
    card2: "#30181e",
    border: "#442028",
  },
  {
    name: "Névoa",
    bg: "#0c0c0e",
    surface: "#161618",
    card: "#202024",
    card2: "#28282e",
    border: "#383840",
  },
];

const BG_LIGHT_PRESETS = [
  {
    name: "Pergaminho",
    bg: "#f0ece0",
    surface: "#e4deca",
    card: "#f7f3e8",
    card2: "#ede8d8",
    border: "#c0a868",
  },
  {
    name: "Gelo",
    bg: "#e8eef4",
    surface: "#d8e2ec",
    card: "#f0f4f8",
    card2: "#e4eaf0",
    border: "#a0b8cc",
  },
  {
    name: "Menta",
    bg: "#e8f0ec",
    surface: "#d8e8dc",
    card: "#f0f6f2",
    card2: "#e4eee8",
    border: "#a0c4a8",
  },
  {
    name: "Rosa",
    bg: "#f4e8ec",
    surface: "#ecd8dc",
    card: "#faf0f2",
    card2: "#f0e4e8",
    border: "#c8a0a8",
  },
];

// ── INDEXEDDB FOR CAMPAIGN IMAGES ──────────────────────────────────────────────
const DB_NAME = "rpg_images_db";
const DB_VERSION = 1;
const STORE_NAME = "char_avatars";

function openImagesDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = (e) => resolve(e.target.result);
    request.onerror = (e) => reject(e.target.error);
  });
}

async function saveImageToDB(id, base64Data) {
  try {
    const db = await openImagesDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put({ id, image: base64Data });
    return new Promise((resolve) => (tx.oncomplete = () => resolve()));
  } catch (err) {
    console.error("Erro ao salvar imagem no IndexedDB", err);
  }
}

async function loadImageFromDB(id) {
  try {
    const db = await openImagesDB();
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(id);
    return new Promise((resolve) => {
      request.onsuccess = () =>
        resolve(request.result ? request.result.image : null);
      request.onerror = () => resolve(null);
    });
  } catch (err) {
    console.error("Erro ao carregar imagem do IndexedDB", err);
    return null;
  }
}

async function deleteImageFromDB(id) {
  try {
    const db = await openImagesDB();
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    return new Promise((resolve) => (tx.oncomplete = () => resolve()));
  } catch (err) {
    console.error("Erro ao deletar imagem do IndexedDB", err);
  }
}

// ── CONTROLE E DROPDOWN DE TEMA IGUAL À FICHA ────────────────────────────────
let dark = RPGStorage.getItem("rpg_theme") !== "light";
let themeMenuOpen = false;

function applyGlobalTheme() {
  document.body.classList.toggle("light", !dark);
  const optDark = document.getElementById("optDark");
  const optLight = document.getElementById("optLight");
  if (optDark) optDark.classList.toggle("active", dark);
  if (optLight) optLight.classList.toggle("active", !dark);
}

function setTheme(t) {
  dark = t === "dark";
  RPGStorage.setItem("rpg_theme", t);
  applyGlobalTheme();
  applyCampanhaColors();
}

function toggleThemeMenu() {
  themeMenuOpen = !themeMenuOpen;
  const dropdown = document.getElementById("themeDropdown");
  if (dropdown) dropdown.classList.toggle("open", themeMenuOpen);
}

document.addEventListener("click", (e) => {
  const wrap = document.getElementById("themeMenuWrap");
  if (themeMenuOpen && wrap && !wrap.contains(e.target)) {
    themeMenuOpen = false;
    const dropdown = document.getElementById("themeDropdown");
    if (dropdown) dropdown.classList.remove("open");
  }
});

// ── COLOR INJECTION DA CAMPANHA ───────────────────────────────────────────────
function getCampanhaAtiva() {
  return campanhas.find((c) => c.id === campanhaAtivaId);
}

function applyCampanhaColors() {
  const c = getCampanhaAtiva();
  if (!c || !c.colors) {
    injectStyle("");
    renderAccentPresets(undefined);
    renderBgPresets(undefined);
    return;
  }

  const col = c.colors;
  let gold, gold2, accent;
  if (col.customAccent) {
    gold = col.customAccent;
    gold2 = lighten(col.customAccent, 30);
    accent = col.customAccent;
  } else if (col.accentIdx !== undefined) {
    const p = ACCENT_PRESETS[col.accentIdx];
    gold = p.gold;
    gold2 = p.gold2;
    accent = p.accent;
  } else {
    gold = "#c8a86b";
    gold2 = "#e8c98a";
    accent = "#d4a843";
  }

  let bg, surface, card, card2, border;
  const presets = dark ? BG_DARK_PRESETS : BG_LIGHT_PRESETS;
  if (col.customBg) {
    const base = col.customBg;
    if (dark) {
      bg = base;
      surface = blendHex(base, "#ffffff", 0.06);
      card = blendHex(base, "#ffffff", 0.12);
      card2 = blendHex(base, "#ffffff", 0.18);
      border = blendHex(base, "#ffffff", 0.25);
    } else {
      bg = base;
      surface = blendHex(base, "#000000", 0.06);
      card = blendHex(base, "#ffffff", 0.5);
      card2 = blendHex(base, "#000000", 0.04);
      border = blendHex(base, "#000000", 0.2);
    }
  } else if (col.bgIdx !== undefined) {
    const p = presets[col.bgIdx];
    bg = p.bg;
    surface = p.surface;
    card = p.card;
    card2 = p.card2;
    border = p.border;
  } else {
    bg = null;
  }

  let customFieldStyle = "";
  if (col.customFieldFontColor) {
    customFieldStyle = `
      .form-field label, .panel-title, .color-row-label { color: ${col.customFieldFontColor} !important; }
      #richTextEditor { color: ${col.customFieldFontColor} !important; }
    `;
  }

  const bgVars = bg
    ? `--bg:${bg};--surface:${surface};--card:${card};--card2:${card2};--border:${border};`
    : "";
  injectStyle(
    `:root{--gold:${gold};--gold2:${gold2};--accent:${accent};${bgVars}} ${customFieldStyle}`
  );

  if (document.getElementById("customAccent"))
    document.getElementById("customAccent").value = gold.slice(0, 7);
  if (document.getElementById("customBg")) {
    if (col.customBg)
      document.getElementById("customBg").value = col.customBg.slice(0, 7);
    else
      document.getElementById("customBg").value = (bg || "#0f0d0a").slice(0, 7);
  }
  if (document.getElementById("customFieldFontColor")) {
    document.getElementById("customFieldFontColor").value =
      col.customFieldFontColor || (dark ? "#ffffff" : "#111111");
  }

  renderAccentPresets(col.accentIdx);
  renderBgPresets(col.bgIdx);
}

function injectStyle(css) {
  let el = document.getElementById("campanhaStyle");
  if (!el) {
    el = document.createElement("style");
    el.id = "campanhaStyle";
    document.head.appendChild(el);
  }
  el.textContent = css;
}

function lighten(hex, amt) {
  let r = parseInt(hex.slice(1, 3), 16),
    g = parseInt(hex.slice(3, 5), 16),
    b = parseInt(hex.slice(5, 7), 16);
  r = Math.min(255, r + amt);
  g = Math.min(255, g + amt);
  b = Math.min(255, b + amt);
  return "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

function blendHex(hex, with2, t) {
  const a = hex.slice(1),
    b = with2.slice(1);
  const r = Math.round(
    parseInt(a.slice(0, 2), 16) * (1 - t) + parseInt(b.slice(0, 2), 16) * t
  );
  const g = Math.round(
    parseInt(a.slice(2, 4), 16) * (1 - t) + parseInt(b.slice(2, 4), 16) * t
  );
  const bv = Math.round(
    parseInt(a.slice(4, 6), 16) * (1 - t) + parseInt(b.slice(4, 6), 16) * t
  );
  return (
    "#" +
    [r, g, bv]
      .map((x) => Math.max(0, Math.min(255, x)).toString(16).padStart(2, "0"))
      .join("")
  );
}

function renderAccentPresets(activeIdx) {
  const el = document.getElementById("accentPresets");
  if (!el) return;
  el.innerHTML = ACCENT_PRESETS.map(
    (p, i) =>
      `<div class="color-preset${
        activeIdx === i ? " active" : ""
      }" style="background:${p.gold}" onclick="setAccentPreset(${i})" title="${
        p.name
      }"></div>`
  ).join("");
}

function renderBgPresets(activeIdx) {
  const el = document.getElementById("bgPresets");
  if (!el) return;
  const presets = dark ? BG_DARK_PRESETS : BG_LIGHT_PRESETS;
  el.innerHTML = presets
    .map(
      (p, i) =>
        `<div class="color-preset${
          activeIdx === i ? " active" : ""
        }" style="background:${p.bg};border:2px solid ${
          p.border
        }" onclick="setBgPreset(${i})" title="${p.name}"></div>`
    )
    .join("");
}

function updCampanha(fn) {
  const c = getCampanhaAtiva();
  if (!c) return;
  if (!c.colors) c.colors = {};
  fn(c);
  saveCampanhas();
  applyCampanhaColors();
}

function setAccentPreset(i) {
  updCampanha((c) => {
    c.colors.accentIdx = i;
    delete c.colors.customAccent;
  });
}
function setCustomAccent(val) {
  updCampanha((c) => {
    c.colors.customAccent = val;
    delete c.colors.accentIdx;
  });
}
function setBgPreset(i) {
  updCampanha((c) => {
    c.colors.bgIdx = i;
    delete c.colors.customBg;
  });
}
function setCustomBg(val) {
  updCampanha((c) => {
    c.colors.customBg = val;
    delete c.colors.bgIdx;
  });
}
function setCustomFieldFontColor(val) {
  updCampanha((c) => {
    c.colors.customFieldFontColor = val;
  });
}
function resetColors() {
  updCampanha((c) => {
    c.colors = {};
  });
  toast("Cores salvas da campanha restauradas!");
}

// ── CONTROLE DO MENU HAMBÚRGUER MOBILE ────────────────────────────────────────
function toggleMobMenu() {
  const mobNav = document.getElementById("mobNav");
  if (mobNav) mobNav.classList.toggle("open");
}

function closeMobMenu() {
  const mobNav = document.getElementById("mobNav");
  if (mobNav) mobNav.classList.remove("open");
}

// ── MODAL DE NAVEGAÇÃO ────────────────────────────────────────────────────────
let targetDestinationUrl = "";

function confirmarNavegacao(nomeItem, urlDestino) {
  targetDestinationUrl = urlDestino;
  const textElem = document.getElementById("mNavConfirmText");
  if (textElem)
    textElem.textContent = `Deseja sair e abrir a página de ${nomeItem}?`;

  const btnElem = document.getElementById("mNavConfirmBtn");
  if (btnElem) {
    btnElem.onclick = function () {
      window.location.href = targetDestinationUrl;
    };
  }

  const modal = document.getElementById("mNavConfirm");
  if (modal) modal.style.display = "flex";
}

// ── STATE & HELPERS ───────────────────────────────────────────────────────────
let campanhas = loadCampanhas(),campanhasBase=RPGStorage.getItem(SK_CAMPO_CAMPANHAS);
let campanhaAtivaId = null;
let sessaoAtivaId = null;

function uid() {
  return (
    "camp_" + Date.now().toString(36) + Math.random().toString(36).slice(2)
  );
}
function loadCampanhas() {
  try {
    return JSON.parse(RPGStorage.getItem(SK_CAMPO_CAMPANHAS)) || [];
  } catch (e) {
    return [];
  }
}
function saveCampanhas() {
  const previous=campanhasBase,next=JSON.stringify(campanhas);campanhasBase=next;const task=RPGStorage.setItemFrom(SK_CAMPO_CAMPANHAS,next,previous);task.catch(()=>{if(campanhasBase===next)campanhasBase=previous;});return task;
}
function getFichasGerais() {
  try {
    return JSON.parse(RPGStorage.getItem(SK_FICHAS)) || [];
  } catch (e) {
    return [];
  }
}
function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

// ── EXPORTAR E IMPORTAR CAMPANHA JSON ─────────────────────────────────────────
function exportarCampanhaCompleta(id) {
  const c=campanhas.find(x=>x.id===id);
  if(c) void window.CampaignBackup.exportComplete(c);
}

async function exportarCampanhaJSON(id) {
  const c = campanhas.find((x) => x.id === id);
  if (!c) return;

  const coverImg = await loadImageFromDB(c.id);
  const atlasImage = await loadImageFromDB("campaign-atlas:"+c.id);
  const atlasNodeImages=[],atlasPoiImages=[],peopleImages=[];
  for(const r of window.CampaignPeople.records(c)){const image=await loadImageFromDB(window.CampaignPeople.photoKey(c.id,r.id));if(RPGSecurity.image(image))peopleImages.push({id:r.id,atlasImageBase64:image});}
  for(const n of window.CampaignAtlas.graphFor(c).nodes){
    const image=await loadImageFromDB(window.CampaignAtlas.imageKey(c.id,n.id));
    if(RPGSecurity.image(image))atlasNodeImages.push({id:n.id,atlasImageBase64:image});
    for(const p of window.CampaignAtlas.pointsOf(n)){
      const photo=await loadImageFromDB(window.CampaignAtlas.poiImageKey(c.id,n.id,p.id));
      if(RPGSecurity.image(photo))atlasPoiImages.push({nodeId:n.id,id:p.id,atlasImageBase64:photo});
    }
  }
  const dataExport = {
    ...c,
    coverImgBase64: coverImg || null,
    ...(atlasImage ? {atlasImageBase64:atlasImage} : {}),
    ...(atlasNodeImages.length ? {atlasNodeImages} : {}),
    ...(atlasPoiImages.length ? {atlasPoiImages} : {}),
    ...(peopleImages.length ? {peopleImages} : {}),
  };

  const jsonStr = JSON.stringify(dataExport, null, 2);
  if(new Blob([jsonStr]).size>RPGSecurity.MAX_JSON){toast("Exportação acima de 32 MB. Reduza o tamanho das imagens antes de exportar.");return;}
  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `${c.nome.replace(/[^a-zA-Z0-9_-]/g, "_")}_Campanha.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast("Campanha exportada como JSON!");
}

async function importarCampanhaJSON(e) {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value='';
  try {
    const header = new Uint8Array(await file.slice(0,4).arrayBuffer());
    const isZip = header[0]===80 && header[1]===75 && header[2]===3 && header[3]===4;
    if(isZip || /\.zip$/i.test(file.name)){
      if(!window.CampaignBackup?.importComplete)throw Error('Importador ZIP indisponível. Atualize a página com Ctrl+F5.');
      await window.CampaignBackup.importComplete(file);return;
    }
  } catch(err){alert('Falha ao abrir campanha: '+(err.message||err));return;}
  try { RPGSecurity.file(file); } catch(err) { alert(err.message); return; }

  const reader = new FileReader();
  reader.onload = async (evt) => {
    try {
      const data = RPGSecurity.parse(evt.target.result,{richText:true});
      if (typeof data.nome !== 'string' || !data.nome.trim() || (data.sessoes!==undefined&&!Array.isArray(data.sessoes))) {
        toast("JSON inválido: Nome da campanha não encontrado.");
        return;
      }

      data.id = uid(); // Gera novo ID para evitar conflitos
      for(const session of data.sessoes||[]){if(!session||typeof session!=='object')throw Error('Sessão inválida.');session.id=uid();session.texto=limparHTMLColado(String(session.texto||''),true);for(const scene of session.cenarios||[])scene.id=uid();}
      const imgData = data.coverImgBase64;
      delete data.coverImgBase64;
      const atlasImage = data.atlasImageBase64;
      delete data.atlasImageBase64;
      const atlasNodeImages = data.atlasNodeImages;
      delete data.atlasNodeImages;
      const nodeIds=new Set(window.CampaignAtlas.graphFor(data).nodes.map(n=>n.id));
      if(Array.isArray(atlasNodeImages))for(const item of atlasNodeImages){if(item&&nodeIds.has(item.id)&&RPGSecurity.image(item.atlasImageBase64))await window.CampaignAtlas.writeImage(data.id,item.id,item.atlasImageBase64);}
      const atlasPoiImages=data.atlasPoiImages;
      delete data.atlasPoiImages;
      const validPoints=new Map(window.CampaignAtlas.graphFor(data).nodes.map(n=>[n.id,new Set(window.CampaignAtlas.pointsOf(n).map(p=>p.id))]));
      if(Array.isArray(atlasPoiImages))for(const item of atlasPoiImages){if(item&&validPoints.get(item.nodeId)?.has(item.id)&&RPGSecurity.image(item.atlasImageBase64))await window.CampaignAtlas.writePoiImage(data.id,item.nodeId,item.id,item.atlasImageBase64);}
      const peopleImages=data.peopleImages;delete data.peopleImages;
      const peopleIds=new Set(window.CampaignPeople.records(data).map(r=>r.id));
      if(Array.isArray(peopleImages))for(const item of peopleImages){if(item&&peopleIds.has(item.id)&&RPGSecurity.image(item.atlasImageBase64))await window.CampaignPeople.writePhoto(data.id,item.id,item.atlasImageBase64);}
      if(atlasImage) await window.CampaignWorldbook.writeAtlas(data.id,atlasImage);

      if (imgData) {
        await saveImageToDB(data.id, imgData);
      }

      campanhas.push(data);
      try{await saveCampanhas();}catch(err){campanhas.pop();throw err;}
      toast("Campanha importada com sucesso!");
      renderHubCampanhas();
    } catch (err) {
      console.error(err);
      const detail=err?.name==='QuotaExceededError'?'Espaço de armazenamento local insuficiente. Exporte seus dados antes de liberar espaço.':(err?.message||String(err));
      alert("Falha ao importar campanha: "+detail);
    }
  };
  reader.onerror=()=>alert('Não foi possível ler o arquivo. Faça o download novamente.');
  reader.readAsText(file);
}

// ── INICIALIZAÇÃO ─────────────────────────────────────────────────────────────
async function initCampanhas() {
  applyGlobalTheme();
  const q=new URLSearchParams(location.search),id=q.get('id'),c=campanhas.find(v=>v.id===id);
  if(q.get('view')==='base'){renderBasePortal(c);return;}
  if(!c){await renderHubCampanhas();return;}
  const chapter=q.get('chapter');if(c.sessoes?.some(v=>v.id===chapter))sessaoAtivaId=chapter;
  await abrirCampanha(id);
  const npc=q.get('npc'),tab=q.get('tab'),record=q.get('record');
  if(npc&&c.worldbook?.npcs?.some(v=>v.id===npc)){window.CampaignWorldbook?.openRecord('npcs',npc);return;}
  if(['quests','eventos','atlas','diario','base'].includes(tab))window.CampaignWorldbook?.openRecord(tab,record);
}

function renderBasePortal(c){
  if(window.getAppScope?.()!=='player')window.setAppScope?.('player');
  campanhaAtivaId=c?.id??null;
  applyCampanhaColors();
  const {el}=window.CampaignQoL,host=document.getElementById('campanhaMainApp'),head=el('div',undefined,'worldbook-head');
  head.append(el('h2',c?.nome||'Bases das campanhas'));
  if(c){
    const back=el('a','Escolher campanha','btn sm');
    back.href='campanha.html?view=base';head.append(back);
    const content=el('section',undefined,'worldbook-content');
    host.replaceChildren(head,content);
    window.CampaignBase.mount(content,c);
    return;
  }
  const links=el('div',undefined,'base-portal-links');
  for(const campaign of campanhas){
    const link=el('a',campaign.nome,'btn');
    link.href='campanha.html?'+new URLSearchParams({view:'base',id:campaign.id});
    links.append(link);
  }
  if(!links.children.length)links.append(el('p','Nenhuma campanha está disponível neste navegador.','worldbook-muted'));
  host.replaceChildren(head,links);
}

// ── TELA 1: HUB DE CAMPANHAS ──────────────────────────────────────────────────
let campaignViewVersion=0;
async function renderHubCampanhas() {
  const version=++campaignViewVersion;
  if(!RPGStorage.pending&&JSON.stringify(campanhas)===(campanhasBase??'[]')){campanhas=loadCampanhas();campanhasBase=RPGStorage.getItem(SK_CAMPO_CAMPANHAS);}
  clearNPCMentions();
  window.CampaignWorldbook?.reset();
  campanhaAtivaId = null;
  sessaoAtivaId = null;
  applyCampanhaColors();

  const container = document.getElementById("campanhaMainApp");
  if (!container) return;

  const importExportActions = `
    <div style="display:flex; gap:8px; align-items:center;">
      <label class="btn sm" style="cursor:pointer; margin:0;" title="Importar backup ZIP completo ou JSON antigo">
        <i class="ti ti-upload"></i> Importar campanha
        <input type="file" accept=".zip,.json,application/zip,application/json" style="display:none;" onchange="importarCampanhaJSON(event)">
      </label>
      <button class="btn primary" onclick="abrirModalNovaCampanha()"><i class="ti ti-plus"></i> Nova Campanha</button>
    </div>
  `;

  if (campanhas.length === 0) {
    container.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px;">
        <h2 style="font-family:'Cinzel', serif; margin:0;"><i class="ti ti-map-pins"></i> Minhas Campanhas</h2>
        ${importExportActions}
      </div>
      <div class="empty-state" style="padding: 80px 0; text-align: center;">
        <div class="big" style="font-size: 48px;">🗺️</div>
        <h3>Nenhuma Campanha Encontrada</h3>
        <p style="color:var(--muted); margin-bottom: 16px;">Crie sua primeira história ou importe uma existente.</p>
        <button class="btn primary" onclick="abrirModalNovaCampanha()"><i class="ti ti-plus"></i> Nova Campanha</button>
      </div>`;
    return;
  }

  const cardsHtml = await Promise.all(
    campanhas.map(async (c) => {
      const coverImg = await loadImageFromDB(c.id);
      return `
      <div class="campanha-card" style="border:1px solid var(--border); border-radius:8px; overflow:hidden; background:var(--card); cursor:pointer; transition: transform 0.2s;" onclick="abrirCampanha('${
        c.id
      }')">
        <div style="height:140px; background:var(--surface); display:flex; align-items:center; justify-content:center; overflow:hidden;">
          ${
            coverImg
              ? `<img src="${coverImg}" style="width:100%; height:100%; object-fit:cover;">`
              : `<i class="ti ti-map" style="font-size:48px; color:var(--muted);"></i>`
          }
        </div>
        <div style="padding:16px;">
          <h3 style="margin:0 0 8px 0; color:var(--gold); font-family:'Cinzel', serif;">${RPGSecurity.escape(c.nome)}</h3>
          <p style="font-size:13px; color:var(--muted); height:38px; overflow:hidden; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; line-height:1.4;">${RPGSecurity.escape(c.descricao || "Sem descrição.")}</p>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; border-top:1px solid var(--border); padding-top:8px;">
            <span style="font-size:12px; color:var(--muted);">${
              (c.participantes || []).length
            } Participante(s)</span>
            <div onclick="event.stopPropagation();" style="display:flex; gap:2px;">
              <button class="btn xs link" onclick="exportarCampanhaCompleta('${
                c.id
              }')" title="Backup completo ZIP"><i class="ti ti-download"></i></button>
              <button class="btn xs link" onclick="editarCampanhaModal('${
                c.id
              }')" title="Editar"><i class="ti ti-edit"></i></button>
              <button class="btn xs link danger" onclick="excluirCampanha('${
                c.id
              }')" title="Excluir"><i class="ti ti-trash"></i></button>
            </div>
          </div>
        </div>
      </div>`;
    })
  );

  if(version!==campaignViewVersion)return;
  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; flex-wrap:wrap; gap:10px;">
      <h2 style="font-family:'Cinzel', serif; margin:0;"><i class="ti ti-map-pins"></i> Minhas Campanhas</h2>
      ${importExportActions}
    </div>
    <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap:16px;">
      ${cardsHtml.join("")}
    </div>`;
}

// ── MODAL DE CRIAÇÃO / EDIÇÃO ─────────────────────────────────────────────────
let tempCampanhaImgBase64 = null;

function abrirModalNovaCampanha() {
  tempCampanhaImgBase64 = null;
  document.getElementById("mCampTitle").textContent = "Nova Campanha";
  document.getElementById("cEditId").value = "";
  document.getElementById("cNome").value = "";
  document.getElementById("cDesc").value = "";
  renderSeletorParticipantes([]);
  document.getElementById("mCampanha").style.display = "flex";
}

async function editarCampanhaModal(id) {
  const c = campanhas.find((x) => x.id === id);
  if (!c) return;

  tempCampanhaImgBase64 = await loadImageFromDB(c.id);
  document.getElementById("mCampTitle").textContent = "Editar Campanha";
  document.getElementById("cEditId").value = c.id;
  document.getElementById("cNome").value = c.nome;
  document.getElementById("cDesc").value = c.descricao || "";

  renderSeletorParticipantes(c.participantes || []);
  document.getElementById("mCampanha").style.display = "flex";
}

function renderSeletorParticipantes(selecionadosIds = []) {
  const container = document.getElementById("cParticipantesContainer");
  const todasFichas = getFichasGerais().filter(
    (f) => f.type === "player" || !f.type
  );

  if (todasFichas.length === 0) {
    container.innerHTML = `<div style="font-size:13px; color:var(--muted); font-style:italic;">Nenhuma ficha de jogador cadastrada no sistema.</div>`;
    return;
  }

  container.innerHTML = todasFichas
    .map((f) => {
      const checked = selecionadosIds.includes(f.id) ? "checked" : "";
      const isSelectedClass = checked ? "selected" : "";
      const nomeFicha = f.name || f.nome || "Jogador Sem Nome";
      return `
      <div class="selection-item ${isSelectedClass}">
        <div class="part-left">
          <input type="checkbox" class="chk-part" value="${
            f.id
          }" ${checked} onchange="this.closest('.selection-item').classList.toggle('selected', this.checked)">
          <span class="item-title">
            <i class="ti ti-user"></i> ${nomeFicha} 
            <small style="color:var(--muted); font-weight:normal;">(${
              f.race || "Sem Raça"
            } · ${f.class || "Sem Classe"})</small>
          </span>
        </div>
        <button class="btn xs" type="button" onclick="confirmarNavegacao(${RPGSecurity.jsArg(nomeFicha)}, '../pages/ficha.html?id=${
        f.id
      }')">
          <i class="ti ti-external-link"></i>
        </button>
      </div>`;
    })
    .join("");
}

function processarUploadFotoCampanha(e) {
  const file = e.target.files[0];
  if (!file) return;
  try{RPGSecurity.imageFile(file);}catch(err){alert(err.message);return;}
  const reader = new FileReader();
  reader.onload = (evt) => {
    tempCampanhaImgBase64 = evt.target.result;
    toast("Imagem anexada!");
  };
  reader.readAsDataURL(file);
}

async function salvarCampanha() {
  const id = document.getElementById("cEditId").value;
  const nome = document.getElementById("cNome").value.trim();
  const desc = document.getElementById("cDesc").value.trim();

  if (!nome) {
    toast("O nome da campanha é obrigatório!");
    return;
  }

  const checkboxes = document.querySelectorAll(".chk-part:checked");
  const participantes = Array.from(checkboxes).map((cb) => cb.value);

  let campId = id;
  if (id) {
    const c = campanhas.find((x) => x.id === id);
    if (c) {
      c.nome = nome;
      c.descricao = desc;
      c.participantes = participantes;
    }
  } else {
    campId = uid();
    campanhas.push({
      id: campId,
      nome,
      descricao: desc,
      participantes,
      colors: {},
      sessoes: [],
    });
  }

  if (tempCampanhaImgBase64) {
    await saveImageToDB(campId, tempCampanhaImgBase64);
  }

  try{await saveCampanhas();}catch(e){toast(e.message);return;}
  fecharModal("mCampanha");
  toast(id ? "Campanha atualizada!" : "Campanha criada!");

  if (campanhaAtivaId === campId) {
    abrirCampanha(campId);
  } else {
    renderHubCampanhas();
  }
}

async function excluirCampanha(id) {
  if (
    !confirm(
      "Deseja realmente excluir esta campanha? Esta ação não pode ser desfeita."
    )
  )
    return;
  const removedCampaign=campanhas.find(x=>x.id===id);
  campanhas = campanhas.filter((x) => x.id !== id);
  try{await saveCampanhas();}catch(e){campanhas=loadCampanhas();campanhasBase=RPGStorage.getItem(SK_CAMPO_CAMPANHAS);toast(e.message);return;}
  for(const n of window.CampaignAtlas.graphFor(removedCampaign).nodes){
    await deleteImageFromDB(window.CampaignAtlas.imageKey(id,n.id));
    for(const p of window.CampaignAtlas.pointsOf(n))await deleteImageFromDB(window.CampaignAtlas.poiImageKey(id,n.id,p.id));
  }
  for(const r of window.CampaignPeople.records(removedCampaign))await deleteImageFromDB(window.CampaignPeople.photoKey(id,r.id));
  await deleteImageFromDB(id);
  await deleteImageFromDB("campaign-atlas:"+id);
  await deleteImageFromDB(window.CampaignBase.imageKey(id));
  toast("Campanha excluída.");
  renderHubCampanhas();
}

// ── TELA 2: PÁGINA INTERNA DA CAMPANHA (3 COLUNAS) ───────────────────────────
async function abrirCampanha(id) {
  const version=++campaignViewVersion;
  campanhaAtivaId = id;
  const c = campanhas.find((x) => x.id === id);
  if (!c) return renderHubCampanhas();

  applyCampanhaColors();

  if (!c.sessoes) c.sessoes = [];
  if (c.sessoes.length === 0) {
    c.sessoes.push({
      id: uid(),
      titulo: "Sessão 1",
      subtitulo: "O Início",
      texto: "",
      monstrosVinculados: [],
    });
    saveCampanhas();
  }

  if (!sessaoAtivaId || !c.sessoes.some((s) => s.id === sessaoAtivaId)) {
    sessaoAtivaId = c.sessoes[0].id;
  }

  const playersHtml=await renderJogadoresCampanhaHTML(c);if(version!==campaignViewVersion||campanhaAtivaId!==id)return;
  const sAtiva = c.sessoes.find((x) => x.id === sessaoAtivaId);

  const container = document.getElementById("campanhaMainApp");
  container.innerHTML = `
    <!-- HEADER DA CAMPANHA -->
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
      <button class="btn sm" onclick="renderHubCampanhas()"><i class="ti ti-arrow-left"></i> Voltar para Campanhas</button>
      <h2 style="font-family:'Cinzel', serif; margin:0; color:var(--gold); font-size: 22px;">${RPGSecurity.escape(c.nome)}</h2>
      <div class="qol-actions">
        <button class="btn xs" onclick="CampaignChapterQoL.search(getCampanhaAtiva())"><i class="ti ti-search"></i> Buscar</button>
        <button class="btn xs" onclick="exportarCampanhaCompleta('${
          c.id
        }')" title="Exportar campanha completa com fichas, imagens e cenários"><i class="ti ti-download"></i> BACKUP ZIP</button>
        <button class="btn xs" onclick="exportarCampanhaJSON('${c.id}')" title="Exportação simples, sem fichas e estados dos cenários"><i class="ti ti-file-export"></i> JSON</button>
        <button class="btn xs" onclick="editarCampanhaModal('${
          c.id
        }')"><i class="ti ti-settings"></i> Configurações</button>
      </div>
    </div>

    <div id="campaignWorldbook"></div>

    <div id="campaignSessionWorkspace" class="campanha-workspace">
      <!-- PAINEL ESQUERDO: SESSÕES E JOGADORES -->
      <div class="campanha-sidebar-left">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <strong style="font-size:12px; text-transform:uppercase; color:var(--gold); font-family:'Cinzel',serif;">Sessões / Pastas</strong>
          <div style="display:flex;gap:4px;flex-wrap:wrap"><button class="btn xs" onclick="CampaignPartial.choose()" title="Importar apenas um capítulo ou seção"><i class="ti ti-file-import"></i> Importar</button><button class="btn xs" onclick="adicionarSessao()"><i class="ti ti-plus"></i> Nova</button></div>
        </div>
        <div id="listaSessoesContainer" style="display:flex; flex-direction:column; gap:6px; margin-bottom:20px;">
          ${renderListaSessoesHTML(c)}
        </div>

        <strong style="font-size:12px; text-transform:uppercase; color:var(--gold); font-family:'Cinzel',serif; display:block; margin-bottom:10px;">Jogadores da Campanha</strong>
        <div id="listaJogadoresCampanha" style="display:flex; flex-direction:column; gap:8px;">
          ${playersHtml}
        </div>
      </div>

      <!-- PAINEL CENTRAL: EDITOR DE HISTÓRIA -->
      <div id="editorSessaoContainer" class="campanha-editor-main">
        ${renderWorkspaceSessao(c)}
      </div>

      <!-- PAINEL DIREITO: AMEAÇAS DA SESSÃO -->
      <div class="campanha-sidebar-right">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <h4 style="font-family:'Cinzel',serif; margin:0; color:var(--gold); font-size:13px;"><i class="ti ti-skull"></i> Ameaças na Sessão</h4>
          <button class="btn xs primary" onclick="abrirModalImportarMonstro()"><i class="ti ti-plus"></i> Add</button>
        </div>
        <div id="monstrosSessaoContainer" style="display:flex; flex-direction:column; gap:8px;">
          ${renderMonstrosSessaoHTML(sAtiva)}
        </div>
      </div>
    </div>`;
  window.CampaignWorldbook?.mount(c);window.CampaignChapterQoL?.bindRows();
  refreshNPCMentions();
}

async function atualizarDescricaoCampanha(val) {
  const c = getCampanhaAtiva();
  if (c) {
    c.descricao = val;
    try{await saveCampanhas();}catch(e){toast(e.message);return;}
    toast("Descrição da campanha atualizada.");
  }
}

function renderListaSessoesHTML(c) {
  return c.sessoes
    .map((s) => {
      const ativa = s.id === sessaoAtivaId;
      return `
      <div class="qol-session-row" draggable="true" data-session-id="${RPGSecurity.escape(s.id)}" onclick="selecionarSessao(${RPGSecurity.jsArg(s.id)})" style="padding:8px 10px; border-radius:4px; background:${
        ativa ? "rgba(200,168,107,0.18)" : "transparent"
      }; border:1px solid ${
        ativa ? "var(--gold)" : "transparent"
      }; cursor:pointer; display:flex; justify-content:space-between; align-items:center;">
        <button type="button" class="qol-session-grip" title="Arraste para reordenar ou use as setas do teclado" aria-label="Reordenar ${RPGSecurity.escape(s.titulo || "Sem Título")}" aria-keyshortcuts="ArrowUp ArrowDown" onclick="event.stopPropagation()"><i class="ti ti-grip-vertical" aria-hidden="true"></i></button>
        <span style="font-size:14px; font-weight:${
          ativa ? "bold" : "normal"
        }; color:${
        ativa ? "var(--gold)" : "inherit"
      }; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${RPGSecurity.escape(s.titulo || "Sem Título")}</span>
        ${
          c.sessoes.length > 1
            ? `<i class="ti ti-x" style="font-size:14px; color:var(--red2);" onclick="event.stopPropagation(); excluirSessao(${RPGSecurity.jsArg(s.id)})"></i>`
            : ""
        }
      </div>`;
    })
    .join("");
}

async function renderJogadoresCampanhaHTML(c) {
  const todasFichas = getFichasGerais();
  const vinculadas = todasFichas.filter((f) =>
    (c.participantes || []).includes(f.id)
  );

  if (vinculadas.length === 0)
    return `<div style="font-size:13px; color:var(--muted); font-style:italic;">Nenhum participante.</div>`;

  const html = await Promise.all(
    vinculadas.map(async (f) => {
      const avatar = await loadImageFromDB(f.id);
      const nomeFicha = f.name || f.nome || "Jogador Sem Nome";
      return `
      <div class="selection-item" style="padding: 6px 8px;" onclick="confirmarNavegacao(${RPGSecurity.jsArg(nomeFicha)}, '../pages/ficha.html?id=${
        f.id
      }')">
        <div style="display:flex; align-items:center; gap:8px; overflow:hidden;">
          ${
            avatar
              ? `<img src="${avatar}" style="width:28px; height:28px; border-radius:50%; object-fit:cover;">`
              : `<i class="ti ti-user" style="font-size:16px;"></i>`
          }
          <div style="overflow:hidden;">
            <div style="font-size:13px; font-weight:bold; white-space:nowrap; text-overflow:ellipsis; overflow:hidden;">${RPGSecurity.escape(nomeFicha)}</div>
            <div style="font-size:11px; color:var(--muted);">${
              RPGSecurity.escape(f.class || "Classe")
            } · Nv ${RPGSecurity.escape(f.level || 1)}</div>
          </div>
        </div>
        <i class="ti ti-external-link" style="font-size: 14px; color: var(--muted);"></i>
      </div>`;
    })
  );

  return html.join("");
}

function renderWorkspaceSessao(c) {
  const s = c.sessoes.find((x) => x.id === sessaoAtivaId);
  if (!s) return "Selecione uma sessão.";

  return `
    <div style="display:flex; flex-direction:column; gap:12px; height:100%;">
      <div class="qol-actions"><button type="button" class="btn sm" onclick="CampaignChapterQoL.exportChapter()"><i class="ti ti-file-export"></i> Exportar capítulo</button><button type="button" class="btn sm" onclick="CampaignChapterQoL.printChapter()"><i class="ti ti-file-type-pdf"></i> PDF / imprimir</button><button type="button" class="btn sm" onclick="CampaignChapterQoL.history()"><i class="ti ti-history"></i> Histórico</button></div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr)); gap:12px;">
        <div class="form-field" style="margin:0;">
          <label style="font-size:13px;">Título da Sessão</label>
          <input type="text" id="sTituloInput" value="${RPGSecurity.escape(s.titulo || "")}" onchange="atualizarDadosSessao()" placeholder="Ex: Ato I: As Ruínas" style="font-size:14px; padding:8px;">
        </div>
        <div class="form-field" style="margin:0;">
          <label style="font-size:13px;">Subtítulo</label>
          <input type="text" id="sSubtituloInput" value="${RPGSecurity.escape(s.subtitulo || "")}" onchange="atualizarDadosSessao()" placeholder="Ex: Onde as sombras espreitam..." style="font-size:14px; padding:8px;">
        </div>
      </div>

      <section id="sceneList" class="session-scenes"><div class="session-scenes-head"><strong id="sceneListTitle">Cenários da sessão</strong><button type="button" class="btn sm" onclick="criarCenarioSessao()">+ Criar cenário</button></div><div class="session-scenes-scroll" role="region" aria-labelledby="sceneListTitle" tabindex="0"><table class="session-scenes-table" aria-labelledby="sceneListTitle"><colgroup><col><col class="scene-action-col"><col class="scene-action-col"><col class="scene-action-col"></colgroup><thead><tr><th scope="col">Cenário</th><th scope="col" colspan="3" class="scene-actions-title">Ações</th></tr></thead><tbody>${(s.cenarios||[]).map((scene,i)=>`<tr><th scope="row" class="scene-name">${String(scene.nome).replace(/[&<>"\x27]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","\x27":"&#39;"}[c]))}</th><td><button type="button" class="btn sm primary" onclick="abrirCenarioSessao(${i},'run')">Jogar</button></td><td><button type="button" class="btn sm" onclick="abrirCenarioSessao(${i},'prepare')">Editar</button></td><td><button type="button" class="btn sm" onclick="excluirCenarioSessao(${i})">Excluir</button></td></tr>`).join("") || '<tr><td colspan="4" class="scene-empty">Nenhum cenário cadastrado.</td></tr>'}</tbody></table></div></section>
      <!-- BARRA DE FERRAMENTAS DO EDITOR ENRIQUECIDO -->
      <div class="campaign-editor-toolbar" onmousedown="salvarSelecaoEditor()">
        <div class="editor-tool-group editor-tool-selects">
          <label class="editor-tool-field">
            <span>Estilo</span>
            <select aria-label="Estilo do parágrafo" onchange="aplicarFormatoBloco(this.value); this.selectedIndex=0">
              <option value="">Escolher</option>
              <option value="p">Texto normal</option>
              <option value="h1">Título</option>
              <option value="h2">Subtítulo</option>
              <option value="h3">Seção</option>
              <option value="blockquote">Citação</option>
            </select>
          </label>
          <label class="editor-tool-field"><span>Fonte</span><select aria-label="Família da fonte" onchange="aplicarFamiliaFonte(this.value);this.selectedIndex=0"><option value="">Escolher</option><option value="Crimson Text" style="font-family:'Crimson Text'">Crimson Text</option><option value="Cinzel" style="font-family:'Cinzel'">Cinzel</option><option value="Georgia" style="font-family:'Georgia'">Georgia</option><option value="Times New Roman" style="font-family:'Times New Roman'">Times New Roman</option><option value="Arial" style="font-family:'Arial'">Arial</option><option value="Verdana" style="font-family:'Verdana'">Verdana</option><option value="Trebuchet MS" style="font-family:'Trebuchet MS'">Trebuchet MS</option><option value="Courier New" style="font-family:'Courier New'">Courier New</option></select></label>
          <label class="editor-tool-field">
            <span>Tamanho</span>
            <select aria-label="Tamanho da fonte" onchange="aplicarTamanhoFonte(this.value); this.selectedIndex=0">
              <option value="">Fonte</option>
              <option value="12px">12 px</option>
              <option value="14px">14 px</option>
              <option value="16px">16 px</option>
              <option value="18px">18 px</option>
              <option value="20px">20 px</option>
              <option value="24px">24 px</option>
              <option value="28px">28 px</option>
              <option value="32px">32 px</option>
              <option value="40px">40 px</option>
            </select>
          </label>
          <label class="editor-tool-field">
            <span>Entre letras</span>
            <select aria-label="Espaçamento entre letras" onchange="aplicarEspacamentoLetras(this.value); this.selectedIndex=0">
              <option value="">Padrão</option>
              <option value="0px">0 px</option>
              <option value="0.5px">0,5 px</option>
              <option value="1px">1 px</option>
              <option value="1.5px">1,5 px</option>
              <option value="2px">2 px</option>
              <option value="3px">3 px</option>
            </select>
          </label>
          <label class="editor-tool-field">
            <span>Entre linhas</span>
            <select aria-label="Espaçamento entre linhas" onchange="aplicarEspacamentoLinhas(this.value); this.selectedIndex=0">
              <option value="">Padrão</option>
              <option value="1">Simples</option>
              <option value="1.25">1,25</option>
              <option value="1.5">1,5</option>
              <option value="1.75">1,75</option>
              <option value="2">Duplo</option>
            </select>
          </label>
        </div>

        <div class="editor-tool-group" aria-label="Histórico do texto"><button type="button" class="editor-tool-btn" onmousedown="event.preventDefault()" onclick="sessionUndo(false)" title="Desfazer (Ctrl+Z)"><i class="ti ti-arrow-back-up"></i></button><button type="button" class="editor-tool-btn" onmousedown="event.preventDefault()" onclick="sessionUndo(true)" title="Refazer (Ctrl+Shift+Z)"><i class="ti ti-arrow-forward-up"></i></button></div>
        <div class="editor-tool-group" aria-label="Formatação do texto">
          <button type="button" class="editor-tool-btn" onmousedown="event.preventDefault();salvarSelecaoEditor()" onclick="execCmd('bold')" title="Negrito"><b>B</b></button>
          <button type="button" class="editor-tool-btn" onmousedown="event.preventDefault();salvarSelecaoEditor()" onclick="execCmd('italic')" title="Itálico"><i>I</i></button>
          <button type="button" class="editor-tool-btn" onmousedown="event.preventDefault();salvarSelecaoEditor()" onclick="execCmd('underline')" title="Sublinhado"><u>U</u></button>
          <button type="button" class="editor-tool-btn" onmousedown="event.preventDefault();salvarSelecaoEditor()" onclick="execCmd('strikeThrough')" title="Tachado"><s>S</s></button>
        </div>

        <div class="editor-tool-group" aria-label="Cores do texto">
          <label class="editor-color-tool" title="Cor do texto selecionado">
            <i class="ti ti-letter-a"></i>
            <input type="color" id="editorColorPicker" value="#c8a86b" aria-label="Cor do texto selecionado" oninput="aplicarCorTexto(this.value)">
          </label>
          <label class="editor-color-tool" title="Marca-texto">
            <i class="ti ti-highlight"></i>
            <input type="color" id="editorHighlightPicker" value="#755f20" aria-label="Cor de destaque do texto" oninput="aplicarDestaqueTexto(this.value)">
          </label>
        </div>

        <div class="editor-tool-group" aria-label="Alinhamento e listas">
          <button type="button" class="editor-tool-btn" onmousedown="event.preventDefault();salvarSelecaoEditor()" onclick="execCmd('justifyLeft')" title="Alinhar à esquerda"><i class="ti ti-align-left"></i></button>
          <button type="button" class="editor-tool-btn" onmousedown="event.preventDefault();salvarSelecaoEditor()" onclick="execCmd('justifyCenter')" title="Centralizar"><i class="ti ti-align-center"></i></button>
          <button type="button" class="editor-tool-btn" onmousedown="event.preventDefault();salvarSelecaoEditor()" onclick="execCmd('justifyRight')" title="Alinhar à direita"><i class="ti ti-align-right"></i></button>
          <button type="button" class="editor-tool-btn" onmousedown="event.preventDefault();salvarSelecaoEditor()" onclick="execCmd('justifyFull')" title="Justificar"><i class="ti ti-align-justified"></i></button>
          <button type="button" class="editor-tool-btn" onmousedown="event.preventDefault();salvarSelecaoEditor()" onclick="execCmd('insertUnorderedList')" title="Lista com marcadores"><i class="ti ti-list"></i></button>
          <button type="button" class="editor-tool-btn" onmousedown="event.preventDefault();salvarSelecaoEditor()" onclick="execCmd('insertOrderedList')" title="Lista numerada"><i class="ti ti-list-numbers"></i></button>
          <button type="button" class="editor-tool-btn" onmousedown="event.preventDefault();salvarSelecaoEditor()" onclick="limparFormatacaoEditor()" title="Limpar formatação"><i class="ti ti-clear-formatting"></i></button>
        </div>
      </div>
      <div class="campaign-editor-paste-hint"><i class="ti ti-clipboard-text"></i> Textos colados são normalizados para manter títulos, listas e ênfases sem trazer fontes ou espaçamentos externos.</div>

      <!-- ÁREA DE TEXTO ENRIQUECIDO EXPANDIDA -->
      <div id="richTextEditor" class="campaign-rich-editor" contenteditable="true" role="textbox" aria-multiline="true" data-placeholder="Escreva a história desta sessão..." onbeforeinput="sessionBeforeInput(event)" onkeydown="sessionKeydown(event)" oncontextmenu="sessionContext(event)" onclick="sessionLinkClick(event)" oninput="atualizarDadosSessao(event)" oncompositionend="atualizarDadosSessao()" onpaste="tratarColagemEditor(event)" onmouseup="salvarSelecaoEditor()" onkeyup="salvarSelecaoEditor()" onfocus="salvarSelecaoEditor()">
        ${limparHTMLColado(s.texto || "", true)}
      </div>
    </div>`;
}

// ── MANIPULAÇÃO DE SESSÕES E TEXTO ──────────────────────────────────────────
function selecionarSessao(id) {
  sessaoAtivaId = id;
  const c = campanhas.find((x) => x.id === campanhaAtivaId);
  if (c) abrirCampanha(c.id);
}

async function adicionarSessao() {
  const c = campanhas.find((x) => x.id === campanhaAtivaId);
  if (!c) return;

  const nova = {
    id: uid(),
    titulo: `Sessão ${c.sessoes.length + 1}`,
    subtitulo: "",
    texto: "",
    monstrosVinculados: [],
  };

  c.sessoes.push(nova);
  sessaoAtivaId = nova.id;
  try{await saveCampanhas();}catch(e){toast(e.message);return;}
  abrirCampanha(c.id);
  toast("Nova sessão adicionada!");
}

async function excluirSessao(id) {
  const c = campanhas.find((x) => x.id === campanhaAtivaId);
  if (!c || c.sessoes.length <= 1) return;

  if (confirm("Excluir esta sessão?")) {
    c.sessoes = c.sessoes.filter((x) => x.id !== id);
    sessaoAtivaId = c.sessoes[0].id;
    try{await saveCampanhas();}catch(e){toast(e.message);return;}
    abrirCampanha(c.id);
    toast("Sessão removida.");
  }
}

let selecaoEditorSalva = null;
const sessionFonts=["Crimson Text","Cinzel","Georgia","Times New Roman","Arial","Verdana","Trebuchet MS","Courier New"];
const sessionHistories=new WeakMap();
let sessionFormatTransaction=false;
function createSessionHistory(initial,limit=60){
  let current=initial,undo=[],redo=[];
  return {record(value){if(value===current)return false;undo.push(current);if(undo.length>limit)undo.shift();current=value;redo=[];return true;},step(forward=false){const from=forward?redo:undo,to=forward?undo:redo;if(!from.length)return null;to.push(current);current=from.pop();return current;}};
}
function sessionHistory(editor=getRichTextEditor()){
  if(!editor)return null;
  if(!sessionHistories.has(editor))sessionHistories.set(editor,createSessionHistory(sessionNarrativeHTML(editor)));
  return sessionHistories.get(editor);
}
function sessionBeforeInput(e){
  const editor=e.currentTarget;
  sessionHistory(editor);
  if(e.inputType?.startsWith('format'))removeNPCMentionMarks(editor);
  if(e.inputType==='historyUndo'||e.inputType==='historyRedo'){e.preventDefault();sessionUndo(e.inputType==='historyRedo');}
}
function sessionKeydown(e){
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();e.stopPropagation();sessionUndo(e.shiftKey||e.key.toLowerCase()==='y');}
}
function sessionUndo(forward){
  const editor=getRichTextEditor(),history=sessionHistory(editor);if(!editor||!history)return;
  const value=history.step(forward);if(value===null)return;
  editor.innerHTML=value;editor.focus();const range=document.createRange();range.selectNodeContents(editor);range.collapse(false);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);selecaoEditorSalva=range.cloneRange();atualizarDadosSessao();
}
function validSessionRef(v){return typeof v==='string'&&/^(?:npc|sheet):[A-Za-z0-9_-]{1,160}$/.test(v);}
function npcMentionIndex(npcs){
  const fold=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
  const byName=new Map();
  for(const npc of npcs||[]){
    if(!npc||['Grupo','Facção','Organização'].includes(npc.tipo)||!validSessionRef('npc:'+npc.id))continue;
    const key=fold(npc.nome).trim();if(!key)continue;
    if(!byName.has(key))byName.set(key,new Set());byName.get(key).add(npc.id);
  }
  const names=[...byName.keys()].sort((a,b)=>b.length-a.length);
  const escape=v=>v.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
  const re=names.length?new RegExp('(?<![\\p{L}\\p{N}\\p{M}_])(?:'+names.map(escape).join('|')+')(?![\\p{L}\\p{N}\\p{M}_])','gu'):null;
  return function matches(text){
    if(!re)return [];
    let flat='',map=[],ends=[],offset=0;
    for(const ch of text){const f=fold(ch),end=offset+ch.length;if(!f&&ends.length)ends[ends.length-1]=end;
      for(let j=0;j<f.length;j++){map.push(offset);ends.push(end);}flat+=f;offset=end;}
    const out=[];re.lastIndex=0;
    for(const m of flat.matchAll(re)){const ids=byName.get(m[0]);if(ids.size!==1)continue;out.push({start:map[m.index],end:ends[m.index+m[0].length-1],id:[...ids][0]});}
    return out;
  };
}
let npcMentionRanges=[],npcMentionEditor=null;
function clearNPCMentions(){
  npcMentionRanges=[];npcMentionEditor=null;
}
function stripNPCMentionMark(span){
  span.removeAttribute('data-npc-mention');
  if(!span.attributes.length)span.replaceWith(...span.childNodes);
}
function sessionNarrativeHTML(editor){
  if(!editor.querySelector('[data-npc-mention]'))return editor.innerHTML;
  const copy=editor.cloneNode(true);
  copy.querySelectorAll('[data-npc-mention]').forEach(stripNPCMentionMark);
  return copy.innerHTML;
}
// Record caret positions in text and element boundaries, treating mention spans as transparent.
function walkNarrativePositions(parent,visit){
  let position=0;
  function walk(node){
    if(node.nodeType===Node.TEXT_NODE){
      visit(node,position,node.length);
      position+=node.length;
      return;
    }
    for(let i=0;i<=node.childNodes.length;i++){
      visit(node,position,0,i);
      const child=node.childNodes[i];
      if(!child)break;
      const boundary=child.nodeType===Node.ELEMENT_NODE&&!(child.hasAttribute('data-npc-mention')&&child.attributes.length===1);
      if(boundary)position++;
      walk(child);
      if(boundary)position++;
    }
  }
  walk(parent);
}
function preserveNarrativeSelection(editor,update){
  const selection=window.getSelection(),saved=selecaoEditorSalva,points=[];
  function point(node,offset){
    const result={node,offset,score:-1};
    points.push(result);
    return result;
  }
  const active=editor.contains(selection?.anchorNode)&&editor.contains(selection.focusNode);
  const remembered=selecaoPertenceAoEditor(saved,editor);
  const anchor=active?point(selection.anchorNode,selection.anchorOffset):null;
  const focus=active?point(selection.focusNode,selection.focusOffset):null;
  const start=remembered?point(saved.startContainer,saved.startOffset):null;
  const end=remembered?point(saved.endContainer,saved.endOffset):null;
  if(points.length)walkNarrativePositions(editor,(node,position,length,index)=>{
    for(const p of points){
      if(p.node!==node||(index!==undefined&&p.offset!==index))continue;
      p.position=position+(index===undefined?p.offset:0);
      p.atStart=p.offset===0;
    }
  });
  update();
  if(!points.length)return;
  walkNarrativePositions(editor,(node,position,length,index)=>{
    for(const p of points){
      const offset=p.position-position;
      if(!(offset>=0&&offset<=length))continue;
      const text=index===undefined;
      const score=node===p.node&&(!text||offset===p.offset)?3:text&&(offset===0)===p.atStart?2:text?1:0;
      if(score>p.score){p.score=score;p.target=node;p.targetOffset=text?offset:index;}
    }
  });
  if(anchor?.target&&focus?.target)selection.setBaseAndExtent(anchor.target,anchor.targetOffset,focus.target,focus.targetOffset);
  if(start?.target&&end?.target){saved.setStart(start.target,start.targetOffset);saved.setEnd(end.target,end.targetOffset);}
}
function removeNPCMentionMarks(editor){
  if(!editor)return;
  const marks=editor.querySelectorAll('[data-npc-mention]');
  if(marks.length)preserveNarrativeSelection(editor,()=>{marks.forEach(stripNPCMentionMark);editor.normalize();});
}
function findNPCMentions(editor,matches){
  const mentions=[],pieces=new Map();
  const blocks='P,DIV,H1,H2,H3,H4,H5,H6,LI,TD,TH,BLOCKQUOTE,PRE,UL,OL,TABLE,TR,TBODY,THEAD'.split(',');
  let run=[],value='';
  function flush(){
    if(!run.length)return;
    for(const m of matches(value)){
      const ref='npc:'+m.id,range=document.createRange();
      let i=run.findIndex(v=>m.start<v.end);
      range.setStart(run[i].node,m.start-run[i].start);
      for(;i<run.length&&run[i].start<m.end;i++){
        const {node,start,end}=run[i];
        const piece={start:Math.max(m.start,start)-start,end:Math.min(m.end,end)-start,ref};
        if(!pieces.has(node))pieces.set(node,[]);
        pieces.get(node).push(piece);
        range.setEnd(node,piece.end);
      }
      mentions.push({range,ref});
    }
    run=[];value='';
  }
  function walk(node){
    if(node.nodeType===Node.TEXT_NODE){if(node.data.length){run.push({node,start:value.length,end:value.length+node.data.length});value+=node.data;}return;}
    if(node.nodeType!==Node.ELEMENT_NODE)return;
    if(node.hasAttribute('data-rpg-ref')||node.tagName==='BR'||node.tagName==='HR'){flush();return;}
    const block=blocks.includes(node.tagName);if(block)flush();for(const child of node.childNodes)walk(child);if(block)flush();
  }
  for(const child of editor.childNodes)walk(child);flush();
  return {mentions,pieces};
}
function refreshNPCMentions(){
  const editor=getRichTextEditor(),c=getCampanhaAtiva();
  clearNPCMentions();if(!editor||!c||!window.CampaignPeople)return;
  const matches=npcMentionIndex(window.CampaignPeople.records(c));
  let {mentions,pieces}=findNPCMentions(editor,matches);
  const stale=[...editor.querySelectorAll('[data-npc-mention]')].filter(span=>{
    const node=span.firstChild,parts=pieces.get(node);
    if(span.childNodes.length!==1||parts?.length!==1)return true;
    const [part]=parts;
    if(part.start!==0||part.end!==node.length||part.ref!==span.dataset.npcMention)return true;
    pieces.delete(node);
    return false;
  });
  if(stale.length||pieces.size){
    preserveNarrativeSelection(editor,()=>{
      stale.forEach(stripNPCMentionMark);
      for(const [node,parts] of pieces){
        for(const part of parts.reverse()){
          if(part.end<node.length)node.splitText(part.end);
          const text=part.start?node.splitText(part.start):node;
          const span=document.createElement('span');span.dataset.npcMention=part.ref;
          text.before(span);span.append(text);
        }
      }
      editor.normalize();
    });
    ({mentions}=findNPCMentions(editor,matches));
  }
  npcMentionEditor=editor;npcMentionRanges=mentions;
}
function mentionAtEvent(e){
  if(!npcMentionEditor?.isConnected||!npcMentionEditor.contains(e.target))return null;
  const caret=document.caretRangeFromPoint?.(e.clientX,e.clientY);
  for(const m of npcMentionRanges){
    if(caret&&m.range.comparePoint(caret.startContainer,caret.startOffset)!==0)continue;
    for(const rect of m.range.getClientRects())if(e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom)return m;
  }
  return null;
}
function openSessionReference(ref){
  if(!validSessionRef(ref))return;
  const [kind,id]=ref.split(':');
  if(kind==='npc'){window.CampaignPeople.openProfile(getCampanhaAtiva(),id);return;}
  const f=getFichasGerais().find(v=>v.id===id);if(!f){toast('Ficha não encontrada.');return;}
  window.open((f.type==='monster'?'monstros.html':'ficha.html')+'?id='+encodeURIComponent(id),'_blank','noopener');
}
function sessionLinkClick(e){
  if(!window.getSelection()?.isCollapsed)return;
  const node=e.target.closest?.('[data-rpg-ref]'),ref=node?.dataset.rpgRef||mentionAtEvent(e)?.ref;
  if(!validSessionRef(ref))return;e.preventDefault();openSessionReference(ref);
}
function sessionContext(e){
  const editor=getRichTextEditor(),selection=window.getSelection(),range=selection?.rangeCount?selection.getRangeAt(0):null,existing=e.target.closest?.('[data-rpg-ref]'),mention=existing?null:mentionAtEvent(e);
  if(!editor||(!existing&&!mention&&(!range||range.collapsed||!selecaoPertenceAoEditor(range,editor))))return;
  e.preventDefault();sessionHistory(editor);
  const saved=(mention?.range||range)?.cloneRange();
  const linkRange=()=>{if(existing){const r=document.createRange();r.selectNode(existing);return r;}return saved;};
  referenceMenu(e,existing?.dataset.rpgRef||mention?.ref,()=>sessionLinkPicker(editor,linkRange(),existing),
    existing?()=>{existing.replaceWith(...existing.childNodes);atualizarDadosSessao();}:null);
}
let dismissReferenceMenu;
function referenceMenu(e,ref,pick,remove){
  dismissReferenceMenu?.();
  const menu=document.createElement('div'),owner=e.target.closest('dialog[open]')||document.body;
  menu.className='session-link-menu';
  const dismiss=()=>{
    menu.remove();document.removeEventListener('pointerdown',outside,true);
    document.removeEventListener('keydown',escapeMenu,true);
    owner.removeEventListener('close',dismiss);dismissReferenceMenu=null;
  };
  dismissReferenceMenu=dismiss;
  owner.addEventListener('close',dismiss,{once:true});
  const outside=ev=>{if(!menu.contains(ev.target))dismiss();};
  const escapeMenu=ev=>{if(ev.key==='Escape'){ev.preventDefault();dismiss();}};
  const button=(label,fn)=>{const n=document.createElement('button');n.type='button';n.className='btn sm';n.textContent=label;n.onclick=()=>{dismiss();fn();};menu.append(n);};
  if(ref)button('Abrir ficha / NPC',()=>openSessionReference(ref));
  button(ref?'Alterar vínculo':e.target.closest('#richTextEditor')?'Vincular ficha ou NPC':'Vincular NPC, ficha ou monstro',pick);
  if(remove)button('Remover vínculo',remove);
  button('Cancelar',()=>{});
  owner.append(menu);
  const rect=menu.getBoundingClientRect();menu.style.left=Math.max(4,Math.min(e.clientX,innerWidth-rect.width-4))+'px';menu.style.top=Math.max(4,Math.min(e.clientY,innerHeight-rect.height-4))+'px';
  document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escapeMenu,true);
}
function sessionLinkPicker(editor,range,existing){
  if(!range||!selecaoPertenceAoEditor(range,editor))return;
  const c=getCampanhaAtiva(),session=sessaoAtivaId;
  pickCampaignReference(c,(ref,d,el)=>{
    if(!editor.isConnected||getCampanhaAtiva()!==c||sessaoAtivaId!==session||!selecaoPertenceAoEditor(range,editor))return d.close();
    sessionHistory(editor);
    if(existing?.isConnected){existing.dataset.rpgRef=ref;}
    else{
      // Keep links inline: a selection spanning paragraphs must be split by the author.
      const block=n=>(n.nodeType===3?n.parentElement:n).closest('p,div,h1,h2,h3,h4,h5,h6,li,td,th,blockquote,pre');
      if(block(range.startContainer)!==block(range.endContainer)){toast('Selecione um nome ou trecho dentro de um único parágrafo.');return;}
      const fragment=range.cloneContents();if(fragment.querySelector('[data-rpg-ref]')||(range.startContainer.parentElement?.closest('[data-rpg-ref]'))){toast('Remova o vínculo anterior antes de vincular este trecho.');return;}
      const span=el('span');span.dataset.rpgRef=ref;span.append(range.extractContents());range.insertNode(span);
    }
    d.close();atualizarDadosSessao();
  });
}
function pickCampaignReference(c,choose){
  const d=document.createElement('dialog');d.className='worldbook-dialog session-link-dialog';
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const q=el('input');q.type='search';q.placeholder='Pesquisar NPC, ficha ou monstro…';q.setAttribute('aria-label','Pesquisar ficha ou NPC');
  const select=el('select');select.setAttribute('aria-label','Tipo de referência');
  for(const [v,t] of [['all','Todos'],['npc','NPCs da campanha'],['sheet','Fichas de personagens'],['monster','Monstros']]){
    const option=el('option','',t);option.value=v;select.append(option);
  }
  const list=el('div','worldbook-picker'),controls=el('div','worldbook-controls');controls.append(q,select);
  const items=[...window.CampaignPeople.records(c).filter(v=>!['Grupo','Facção','Organização'].includes(v.tipo)).map(v=>({ref:'npc:'+v.id,name:v.nome,type:'NPC da campanha'})),...getFichasGerais().filter(v=>v&&typeof v.id==='string').map(v=>({ref:'sheet:'+v.id,name:v.name||v.nome||'Sem nome',type:v.type==='monster'?'Monstro':'Ficha'}))].filter(v=>validSessionRef(v.ref));
  const norm=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
  const category=item=>item.ref.startsWith('npc:')?'npc':item.type==='Monstro'?'monster':'sheet';
  function draw(){list.replaceChildren();const matches=items.filter(v=>(select.value==='all'||category(v)===select.value)&&norm(v.name).includes(norm(q.value.trim())));for(const v of matches.slice(0,150)){const row=el('div','worldbook-picker-row'),btn=el('button','btn sm','Vincular');btn.type='button';btn.onclick=()=>choose(v.ref,d,el);row.append(el('span','',v.name+' · '+v.type),btn);list.append(row);}if(!matches.length)list.append(el('p','worldbook-muted','Nenhum resultado.'));if(matches.length>150)list.append(el('p','worldbook-muted','Refine a pesquisa para encontrar outras fichas.'));}
  q.addEventListener('input',draw);select.addEventListener('change',draw);const close=el('button','btn sm','Cancelar');close.type='button';close.onclick=()=>d.close();d.append(el('h3','','Vincular NPC, ficha ou monstro'),controls,list,close);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});draw();d.showModal();
}
function aplicarFamiliaFonte(value){if(sessionFonts.includes(value))execCmd('fontName',value);}


function getRichTextEditor() {
  return document.getElementById("richTextEditor");
}

function selecaoPertenceAoEditor(range, editor = getRichTextEditor()) {
  return Boolean(editor && range && editor.contains(range.commonAncestorContainer));
}

function selecaoSobrepoeNode(range, node) {
  const nodeRange = document.createRange();
  nodeRange.selectNodeContents(node);
  return range.compareBoundaryPoints(Range.END_TO_START, nodeRange) < 0
    && range.compareBoundaryPoints(Range.START_TO_END, nodeRange) > 0;
}

function salvarSelecaoEditor() {
  const editor = getRichTextEditor();
  const selecao = window.getSelection();
  if (!editor || !selecao || !selecao.rangeCount) return;
  sessionHistory(editor);
  const range = selecao.getRangeAt(0);
  if (selecaoPertenceAoEditor(range, editor)) selecaoEditorSalva = range.cloneRange();
}

function restaurarSelecaoEditor() {
  const editor = getRichTextEditor();
  if (!editor) return null;
  sessionHistory(editor);
  editor.focus({ preventScroll: true });
  if (!selecaoEditorSalva || !selecaoPertenceAoEditor(selecaoEditorSalva, editor)) return null;
  const selecao = window.getSelection();
  selecao.removeAllRanges();
  selecao.addRange(selecaoEditorSalva);
  return selecaoEditorSalva;
}

function execCmd(command, value = null) {
  restaurarSelecaoEditor();
  removeNPCMentionMarks(getRichTextEditor());
  document.execCommand("styleWithCSS", false, true);
  const aplicado = document.execCommand(command, false, value);
  salvarSelecaoEditor();
  atualizarDadosSessao();
  return aplicado;
}

function aplicarFormatoBloco(tag) {
  if (!tag) return;
  const editor = getRichTextEditor();
  const range = restaurarSelecaoEditor();
  if (!editor || !range) return;

  const seletorBloco = "p,div,h1,h2,h3,h4,blockquote,pre";
  const blocos = new Set();
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (!node.textContent.trim()) continue;
    try {
      if (selecaoSobrepoeNode(range, node)) {
        const bloco = node.parentElement.closest(seletorBloco);
        if (bloco && editor.contains(bloco)) blocos.add(bloco);
      }
    } catch (error) {}
  }

  if (!blocos.size) {
    const origem = range.startContainer.nodeType === Node.TEXT_NODE
      ? range.startContainer.parentElement
      : range.startContainer;
    const bloco = origem?.closest?.(seletorBloco);
    if (bloco && editor.contains(bloco)) blocos.add(bloco);
  }

  if (!blocos.size) {
    toast("Posicione o cursor em um parágrafo para aplicar este estilo.");
    return;
  }

  const blocosFormatados = [...blocos].map((bloco) => {
    if (bloco.tagName.toLowerCase() === tag) return bloco;
    const novoBloco = document.createElement(tag);
    novoBloco.style.cssText = bloco.style.cssText;
    while (bloco.firstChild) novoBloco.appendChild(bloco.firstChild);
    bloco.replaceWith(novoBloco);
    return novoBloco;
  });

  const novaSelecao = document.createRange();
  novaSelecao.setStart(blocosFormatados[0], 0);
  const ultimoBloco = blocosFormatados[blocosFormatados.length - 1];
  novaSelecao.setEnd(ultimoBloco, ultimoBloco.childNodes.length);
  const selecao = window.getSelection();
  selecao.removeAllRanges();
  selecao.addRange(novaSelecao);
  selecaoEditorSalva = novaSelecao.cloneRange();
  atualizarDadosSessao();
}

function aplicarCorTexto(color) {
  execCmd("foreColor", color);
}

function aplicarDestaqueTexto(color) {
  restaurarSelecaoEditor();
  removeNPCMentionMarks(getRichTextEditor());
  document.execCommand("styleWithCSS", false, true);
  if (!document.execCommand("hiliteColor", false, color)) {
    document.execCommand("backColor", false, color);
  }
  salvarSelecaoEditor();
  atualizarDadosSessao();
}

function aplicarEstiloInline(cssProperty, value) {
  const editor = getRichTextEditor();
  const range = restaurarSelecaoEditor();
  if (!editor || !range || range.collapsed) {
    toast("Selecione um trecho do texto para aplicar esta formatação.");
    return;
  }

  removeNPCMentionMarks(editor);
  const marcador = `rpg-editor-${Date.now()}`;
  sessionFormatTransaction=true;
  try {
  document.execCommand("styleWithCSS", false, false);
  document.execCommand("fontName", false, marcador);
  document.execCommand("styleWithCSS", false, true);

  const marcados = editor.querySelectorAll(`font[face="${marcador}"], span[style*="${marcador}"]`);
  marcados.forEach((elemento) => {
    const span = document.createElement("span");
    span.style.setProperty(cssProperty, value);
    while (elemento.firstChild) span.appendChild(elemento.firstChild);
    elemento.replaceWith(span);
  });
  } finally {sessionFormatTransaction=false;}

  salvarSelecaoEditor();
  atualizarDadosSessao();
}

function aplicarTamanhoFonte(value) {
  if (value) aplicarEstiloInline("font-size", value);
}

function aplicarEspacamentoLetras(value) {
  if (value) aplicarEstiloInline("letter-spacing", value);
}

function aplicarEspacamentoLinhas(value) {
  if (!value) return;
  const editor = getRichTextEditor();
  const range = restaurarSelecaoEditor();
  if (!editor || !range) return;
  const seletorBloco = "p,div,h1,h2,h3,h4,li,blockquote,pre";
  const blocos = new Set();
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (!node.textContent.trim()) continue;
    try {
      if (selecaoSobrepoeNode(range, node)) {
        const bloco = node.parentElement.closest(seletorBloco);
        if (bloco && editor.contains(bloco)) blocos.add(bloco);
      }
    } catch (error) {}
  }
  if (!blocos.size) {
    const origem = range.startContainer.nodeType === Node.TEXT_NODE
      ? range.startContainer.parentElement
      : range.startContainer;
    const bloco = origem?.closest?.(seletorBloco);
    if (bloco && editor.contains(bloco)) blocos.add(bloco);
  }
  blocos.forEach((bloco) => bloco.style.lineHeight = value);
  salvarSelecaoEditor();
  atualizarDadosSessao();
}

function limparFormatacaoEditor() {
  execCmd("removeFormat");
}

function limparHTMLColado(html, preserveStyles=false) {
  const documento = new DOMParser().parseFromString(html, "text/html");
  const tagsPermitidas = new Set([
    "P", "DIV", "BR", "H1", "H2", "H3", "H4", "UL", "OL", "LI",
    "BLOCKQUOTE", "STRONG", "B", "EM", "I", "U", "S", "CODE", "PRE",
    "HR", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "SPAN", "FONT", "H5", "H6"
  ]);
  const tagsBloqueadas = new Set(["SCRIPT", "STYLE", "LINK", "META", "IMG", "SVG", "IFRAME", "OBJECT", "EMBED"]);

  function limparNode(node) {
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent);
    if (node.nodeType !== Node.ELEMENT_NODE || tagsBloqueadas.has(node.tagName)) return null;
    const fragmento = document.createDocumentFragment();
    [...node.childNodes].forEach((filho) => {
      const limpo = limparNode(filho);
      if (limpo) fragmento.appendChild(limpo);
    });
    if (!tagsPermitidas.has(node.tagName)) return fragmento;
    if(node.hasAttribute('data-npc-mention')&&(!preserveStyles||node.attributes.length===1))return fragmento;
    const tag = node.tagName === "DIV" ? "p" : node.tagName.toLowerCase();
    const elemento = document.createElement(tag);
    if(preserveStyles){for(const prop of ['color','backgroundColor','fontSize','fontWeight','fontStyle','textDecoration','textAlign','letterSpacing','lineHeight','fontFamily']){const value=node.style?.[prop];if(value&&!/url\s*\(|[<>]/i.test(value))elemento.style[prop]=value;}}
    if(preserveStyles&&node.tagName==='FONT'&&sessionFonts.includes(node.getAttribute('face')))elemento.style.fontFamily=node.getAttribute('face');
    if(preserveStyles&&tag==='span'&&validSessionRef(node.getAttribute('data-rpg-ref')))elemento.dataset.rpgRef=node.getAttribute('data-rpg-ref');
    elemento.appendChild(fragmento);
    return elemento;
  }

  const container = document.createElement("div");
  [...documento.body.childNodes].forEach((node) => {
    const limpo = limparNode(node);
    if (limpo) container.appendChild(limpo);
  });
  return container.innerHTML;
}

function textoPlanoParaHTML(texto) {
  const escapar = (valor) => String(valor)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return texto.replace(/\r\n?/g, "\n").split(/\n{2,}/)
    .map((bloco) => `<p>${escapar(bloco).replaceAll("\n", "<br>") || "<br>"}</p>`)
    .join("");
}

function inserirHTMLNaSelecao(html) {
  const editor = getRichTextEditor();
  const selecao = window.getSelection();
  if (!editor || !selecao || !selecao.rangeCount) return;
  const range = selecao.getRangeAt(0);
  if (!selecaoPertenceAoEditor(range, editor)) return;
  range.deleteContents();
  const fragmento = range.createContextualFragment(html);
  const ultimo = fragmento.lastChild;
  range.insertNode(fragmento);
  if (ultimo) {
    range.setStartAfter(ultimo);
    range.collapse(true);
    selecao.removeAllRanges();
    selecao.addRange(range);
  }
}

function tratarColagemEditor(event) {
  event.preventDefault();
  const html = event.clipboardData?.getData("text/html") || "";
  const texto = event.clipboardData?.getData("text/plain") || "";
  const conteudo = html ? limparHTMLColado(html) : textoPlanoParaHTML(texto);
  sessionHistory();
  inserirHTMLNaSelecao(conteudo);
  salvarSelecaoEditor();
  atualizarDadosSessao();
  toast("Texto colado com a formatação normalizada.");
}

function atualizarDadosSessao(event) {
  if(sessionFormatTransaction||event?.isComposing)return;
  const c = campanhas.find((x) => x.id === campanhaAtivaId);
  if (!c) return;
  const s = c.sessoes.find((x) => x.id === sessaoAtivaId);
  if (!s) return;

  const editor=getRichTextEditor();
  const text=sessionNarrativeHTML(editor);
  const title=document.getElementById("sTituloInput").value,subtitle=document.getElementById("sSubtituloInput").value;
  if(s.titulo!==title||s.subtitulo!==subtitle||s.texto!==text)s.historico=CampaignQoL.checkpoint(s);
  s.titulo=title;s.subtitulo=subtitle;
  sessionHistory(editor).record(text);
  s.texto = text;
  refreshNPCMentions();

  saveCampanhas();

  const lista = document.getElementById("listaSessoesContainer");
  if (lista) lista.innerHTML = renderListaSessoesHTML(c);
}

// ── VINCULAÇÃO E IMPORTAÇÃO DE MONSTROS ───────────────────────────────────────
function renderMonstrosSessaoHTML(s) {
  if (!s)
    return `<div style="font-size:13px; color:var(--muted); font-style:italic;">Selecione uma sessão.</div>`;
  const todasFichas = getFichasGerais();
  const vinculados = todasFichas.filter((f) =>
    (s.monstrosVinculados || []).includes(f.id)
  );

  if (vinculados.length === 0) {
    return `<div style="font-size:12px; color:var(--muted); font-style:italic;">Nenhuma ameaça importada nesta sessão.</div>`;
  }

  return vinculados
    .map((m) => {
      const nome = m.name || m.nome || "Sem Nome";
      const isMonstro = m.type === "monster";
      const isNpc = m.type === "neutral" || m.type === "npc";
      const cor = isMonstro ? "var(--red2)" : isNpc ? "#2a5080" : "#4a9c2e";
      const pagina = isMonstro ? "monstros" : "ficha";
      const subtitulo = isMonstro
        ? `${m.race || "Criatura"} · ND ${m.level || "-"}`
        : `${m.race || "Sem Raça"} · ${m.class || "Sem Classe"}`;
      return `
      <div class="selection-item" style="padding: 6px 8px;">
        <div style="cursor:pointer; flex:1; min-width:0;" onclick="confirmarNavegacao(${RPGSecurity.jsArg(nome)}, '../pages/${pagina}.html?id=${m.id}')">
          <strong style="font-size:13px; display:block; color:${cor}; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${nome}</strong>
          <small style="color:var(--muted); font-size:11px;">${subtitulo}</small>
        </div>
        <button class="btn xs link danger" onclick="desvincularMonstro('${m.id}')" title="Remover da sessão"><i class="ti ti-x"></i></button>
      </div>`;
    })
    .join("");
}

let lastImportModalStateCamp = { screen: "menu", folderName: null };

function abrirModalImportarMonstro() {
  document.getElementById("mImportMonstro").style.display = "flex";

  if (lastImportModalStateCamp.screen === "jogadores") {
    showJogadoresImportCamp();
  } else if (lastImportModalStateCamp.screen === "npcs") {
    showNpcsImportCamp();
  } else if (lastImportModalStateCamp.screen === "folders") {
    showMonstrosFoldersCamp();
  } else if (
    lastImportModalStateCamp.screen === "folder-detail" &&
    lastImportModalStateCamp.folderName
  ) {
    showMonstrosInFolderCamp(lastImportModalStateCamp.folderName);
  } else {
    renderImportSelecaoCamp();
  }
}

function renderImportSelecaoCamp() {
  lastImportModalStateCamp = { screen: "menu", folderName: null };
  const container = document.getElementById("mListaMonstrosImport");
  container.innerHTML = `
    <div style="font-size:13px; color:var(--muted); margin-bottom:10px;">Escolha o tipo de ameaça/personagem para importar:</div>
    <div class="threat-picker-types">
      <button class="btn primary" style="flex:1; padding:16px; font-size:14px; border-color:#4a9c2e" onclick="showJogadoresImportCamp()">
        <i class="ti ti-user" style="font-size:18px; display:block; margin-bottom:4px"></i> Jogador
      </button>
      <button class="btn primary" style="flex:1; padding:16px; font-size:14px; border-color:#2a5080" onclick="showNpcsImportCamp()">
        <i class="ti ti-users" style="font-size:18px; display:block; margin-bottom:4px"></i> NPC
      </button>
      <button class="btn primary" style="flex:1; padding:16px; font-size:14px; border-color:#c05050" onclick="showMonstrosFoldersCamp()">
        <i class="ti ti-ghost" style="font-size:18px; display:block; margin-bottom:4px"></i> Monstro
      </button>
    </div>`;
}

function btnVoltarImportCamp(texto, onclick) {
  return `<button class="btn sm" style="margin-bottom:10px;" onclick="${onclick}"><i class="ti ti-arrow-left"></i> ${texto}</button>`;
}

function showJogadoresImportCamp() {
  lastImportModalStateCamp = { screen: "jogadores", folderName: null };
  const todasFichas = getFichasGerais();
  const fichas = todasFichas.filter((f) => f.type === "player" || !f.type);
  const container = document.getElementById("mListaMonstrosImport");
  container.innerHTML =
    btnVoltarImportCamp("Voltar", "renderImportSelecaoCamp()") +
    `<div style="font-size:13px; color:var(--muted); margin-bottom:8px;">Selecione um Jogador para importar:</div>` +
    renderListaImportacaoCamp(fichas, "#4a9c2e", "Jogador");
}

function showNpcsImportCamp() {
  lastImportModalStateCamp = { screen: "npcs", folderName: null };
  const todasFichas = getFichasGerais();
  const fichas = todasFichas.filter(
    (f) => f.type === "neutral" || f.type === "npc"
  );
  const container = document.getElementById("mListaMonstrosImport");
  container.innerHTML =
    btnVoltarImportCamp("Voltar", "renderImportSelecaoCamp()") +
    `<div style="font-size:13px; color:var(--muted); margin-bottom:8px;">Selecione um NPC para importar:</div>` +
    renderListaImportacaoCamp(fichas, "#2a5080", "NPC");
}

function threatFolders(fichas,pastas,query=''){
  const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
  const groups=new Map(),seen=new Set(),q=norm(query).trim();
  for(const f of Array.isArray(pastas)?pastas:[])if(f&&typeof f.id==='string'&&typeof f.nome==='string')groups.set(f.id,{id:f.id,nome:f.nome,monstros:[]});
  for(const m of Array.isArray(fichas)?fichas:[]){
    if(!m||m.type!=='monster'||typeof m.id!=='string'||seen.has(m.id))continue;
    seen.add(m.id);
    const id=String(m.folder||m.pasta||'base');
    if(!groups.has(id))groups.set(id,{id,nome:id==='base'?'Base':id,monstros:[]});
    if(!q||[m.name,m.nome,m.nameOriginal].some(n=>norm(n).includes(q)))groups.get(id).monstros.push(m);
  }
  const result=[...groups.values()].filter(g=>g.monstros.length);
  for(const g of result)g.monstros.sort((a,b)=>String(a.name||a.nome||'').localeCompare(String(b.name||b.nome||''),'pt-BR',{sensitivity:'base'}));
  return result;
}
function showMonstrosFoldersCamp(){renderThreatPicker(null);}
function showMonstrosInFolderCamp(folderName){renderThreatPicker(folderName);}
function renderThreatPicker(folderName){
  lastImportModalStateCamp={screen:folderName?'folder-detail':'folders',folderName};
  const container=document.getElementById('mListaMonstrosImport');
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const button=(label,fn,cls='btn sm')=>{const n=el('button',cls,label);n.type='button';n.addEventListener('click',fn);return n;};
  const fichas=getFichasGerais();
  let pastas=[];try{const p=JSON.parse(RPGStorage.getItem('rpg_monstros_pastas')||'[]');if(Array.isArray(p))pastas=p.filter(v=>v&&typeof v.id==='string'&&typeof v.nome==='string');}catch(_){}
  if(window.RPGMonsterCollections)pastas=window.RPGMonsterCollections.ensureFolders(pastas,fichas.map(f=>f?.folder));
  const all=threatFolders(fichas,pastas);
  const controls=el('div','threat-picker-controls'),back=button(folderName?'← Voltar para pastas':'← Voltar',folderName?showMonstrosFoldersCamp:renderImportSelecaoCamp);
  const search=el('input','threat-picker-search');search.type='search';search.placeholder='Pesquisar monstro em todas as pastas…';search.setAttribute('aria-label','Pesquisar monstro em todas as pastas');search.autocomplete='off';
  const caption=el('p','threat-picker-caption'),list=el('div','threat-picker-list');list.setAttribute('aria-label','Pastas e monstros');
  controls.append(back,search,caption);container.replaceChildren(controls,list);
  const currentSession=()=>campanhas.find(c=>c.id===campanhaAtivaId)?.sessoes.find(s=>s.id===sessaoAtivaId);
  const isLinked=id=>(currentSession()?.monstrosVinculados||[]).includes(id);
  function row(m){
    const r=el('div','threat-picker-row'),info=el('div','threat-picker-info'),name=m.name||m.nome||'Sem nome';
    info.append(el('strong','threat-picker-name',name),el('small','threat-picker-meta',(m.race||'Criatura')+' · ND '+(m.level??'—')));
    const actions=el('div','threat-picker-actions'),view=button('Ver',()=>confirmarNavegacao(name,'../pages/monstros.html?id='+encodeURIComponent(m.id)),'btn xs');
    const add=button(isLinked(m.id)?'Vinculado':'+ Importar',()=>{vincularMonstro(m.id);if(isLinked(m.id)){add.textContent='Vinculado';add.disabled=true;}},'btn xs primary');
    add.disabled=isLinked(m.id);actions.append(view,add);r.append(info,actions);return r;
  }
  function appendGroup(g,showTitle){
    const section=el('section','threat-picker-group');if(showTitle)section.append(el('h4','threat-picker-group-name',g.nome+' ('+g.monstros.length+')'));
    const rows=el('div','threat-picker-rows');section.append(rows);
    let offset=0;const more=button('Mostrar mais',()=>appendPage(),'btn sm threat-picker-more');
    function appendPage(){for(const m of g.monstros.slice(offset,offset+80))rows.append(row(m));offset+=80;more.hidden=offset>=g.monstros.length;more.textContent='Mostrar mais ('+Math.max(0,g.monstros.length-offset)+')';}
    section.append(more);appendPage();list.append(section);
  }
  function draw(){
    list.replaceChildren();const q=search.value.trim();
    if(q){
      const groups=threatFolders(fichas,pastas,q),total=groups.reduce((n,g)=>n+g.monstros.length,0);
      caption.textContent=total+' monstro(s) encontrado(s) em '+groups.length+' pasta(s).';
      for(const g of groups)appendGroup(g,true);
    }else if(folderName){
      const g=all.find(v=>v.id===folderName);caption.textContent=(g?.nome||folderName)+' · '+(g?.monstros.length||0)+' monstro(s).';if(g)appendGroup(g,false);
    }else{
      caption.textContent='Selecione uma pasta de monstros:';
      for(const g of all){const folder=button('',()=>showMonstrosInFolderCamp(g.id),'btn threat-picker-folder');
        const i=el('i','ti ti-folder');i.setAttribute('aria-hidden','true');folder.append(i,el('span','threat-picker-folder-name',g.nome),el('small','threat-picker-count',String(g.monstros.length)));list.append(folder);}
    }
    if(!list.children.length)list.append(el('p','threat-picker-caption',q?'Nenhum monstro encontrado.':'Nenhum monstro cadastrado nesta seleção.'));
    list.scrollTop=0;
  }
  search.addEventListener('input',draw);draw();
}

function renderListaImportacaoCamp(fichas, corPadrao, rotulo) {
  if (fichas.length === 0) {
    return `<div style="font-size:13px; color:var(--muted); font-style:italic;">Nenum${
      rotulo === "NPC" ? "" : "a"
    } ${rotulo.toLowerCase()} encontrad${
      rotulo === "NPC" ? "o" : "a"
    } no sistema.</div>`;
  }

  return fichas
    .map((m) => {
      const nome = m.name || m.nome || rotulo;
      const cor =
        (m.colors && m.colors.customFieldFontColor) || m.bg || corPadrao;
      return `
      <div class="selection-item">
        <span class="item-title" style="color:${cor}; font-size:13px;">
          <i class="ti ${
            rotulo === "Monstro" ? "ti-skull" : "ti-user"
          }"></i> ${nome} 
          <small style="color:var(--muted); font-weight:normal; font-size:11px;">(${
            m.race || rotulo
          }${m.level ? " - ND " + m.level : ""})</small>
        </span>
        <div style="display:flex; gap:4px;">
          <button class="btn xs" type="button" onclick="confirmarNavegacao(${RPGSecurity.jsArg(nome)}, '../pages/${
        rotulo === "Monstro" ? "monstros" : "ficha"
      }.html?id=${m.id}')">
            <i class="ti ti-external-link"></i> Ver
          </button>
          <button class="btn xs primary" type="button" onclick="vincularMonstro('${
            m.id
          }')">
            <i class="ti ti-plus"></i> Importar
          </button>
        </div>
      </div>`;
    })
    .join("");
}

function vincularMonstro(monstroId) {
  const c = campanhas.find((x) => x.id === campanhaAtivaId);
  if (!c) return;
  const s = c.sessoes.find((x) => x.id === sessaoAtivaId);
  if (!s) return;

  if (!s.monstrosVinculados) s.monstrosVinculados = [];
  if (!s.monstrosVinculados.includes(monstroId)) {
    s.monstrosVinculados.push(monstroId);
    saveCampanhas();
    toast("Importado para a sessão!");

    document.getElementById("monstrosSessaoContainer").innerHTML =
      renderMonstrosSessaoHTML(s);
  } else {
    toast("Já vinculado a esta sessão.");
  }
}

function desvincularMonstro(monstroId) {
  const c = campanhas.find((x) => x.id === campanhaAtivaId);
  if (!c) return;
  const s = c.sessoes.find((x) => x.id === sessaoAtivaId);
  if (!s) return;

  s.monstrosVinculados = (s.monstrosVinculados || []).filter(
    (id) => id !== monstroId
  );
  saveCampanhas();
  document.getElementById("monstrosSessaoContainer").innerHTML =
    renderMonstrosSessaoHTML(s);
  toast("Monstro removido da sessão.");
}

function fecharModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.style.display = "none";
}

// ── INITIALIZATION ────────────────────────────────────────────────────────────
window.addEventListener("rpg-storage-loaded",initCampanhas,{once:true});

function sessaoCenariosAtual(){return getCampanhaAtiva()?.sessoes.find(x=>x.id===sessaoAtivaId);}
async function criarCenarioSessao(){const s=sessaoCenariosAtual();if(!s)return;const nome=await RPGDialog.prompt("Nome do cenário:");if(!nome?.trim())return;(s.cenarios||=[]).push({id:uid(),nome:nome.trim()});await saveCampanhas();abrirCenarioSessao(s.cenarios.length-1,"prepare");}
function abrirCenarioSessao(i,mode){
 const scene=sessaoCenariosAtual()?.cenarios?.[i];
 if(!scene)return;
 const query=new URLSearchParams({scene:scene.id,mode});
 if(mode==='run')query.set('start','choose');
 location.href='tracker-advanced.html?'+query;
}
async function excluirCenarioSessao(i){const s=sessaoCenariosAtual();if(!s||!confirm("Excluir este cenário da sessão?"))return;s.cenarios.splice(i,1);try{await saveCampanhas();}catch(e){toast(e.message);return;}selecionarSessao(sessaoAtivaId);}

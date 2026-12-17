// ── THEME ─────────────────────────────────────────────────────────────────────
let dark = RPGStorage.getItem('rpg_theme') !== 'light';
function applyTheme(){ 
  const body = document.body;
  const themeBtn = document.getElementById('themeBtn');
  if(body) body.classList.toggle('light', !dark); 
  if(themeBtn) themeBtn.textContent = dark ? '☀' : '🌙'; 
}
function toggleTheme(){ dark = !dark; RPGStorage.setItem('rpg_theme', dark ? 'dark' : 'light'); applyTheme(); }
applyTheme();

// ── MOBILE MENU ───────────────────────────────────────────────────────────────
function toggleMobMenu(){ document.getElementById('mobNav').classList.toggle('open'); }
function closeMobMenu(){ document.getElementById('mobNav').classList.remove('open'); }

// ── INDEXEDDB FOR IMAGES ──────────────────────────────────────────────────────
const DB_NAME = 'rpg_images_db';
const DB_VERSION = 1;
const STORE_NAME = 'char_avatars';

function openImagesDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = (e) => resolve(e.target.result);
    request.onerror = (e) => reject(e.target.error);
  });
}

async function saveImageToDB(id, base64Data) {
  try {
    const db = await openImagesDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put({ id, image: base64Data });
    return await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Transação abortada'));});
  } catch (err) {
    console.error("Erro ao salvar imagem no IndexedDB", err); throw err;
  }
}

async function loadImageFromDB(id) {
  try {
    const db = await openImagesDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(id);
    return new Promise((resolve) => {
      request.onsuccess = () => resolve(request.result ? request.result.image : null);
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
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    return await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Transação abortada'));});
  } catch (err) {
    console.error("Erro ao deletar imagem do IndexedDB", err); throw err;
  }
}

// ── STORAGE & STATE ───────────────────────────────────────────────────────────
const SK_FICHAS = 'rpg_fichas_v1';
const SK_PASTAS = 'rpg_monstros_pastas';

let monstros = [];
let pastas = [];
let pastaAtiva = 'base'; 
let ordenacaoAtiva = 'nome'; 
let monsterSelecionadoId = null;
let acoesTemporarias = []; 
let atributosTemporarios = []; 
let autoSaveInterval = null;
let mudouSemSalvar = false;
let editandoMonstroId = null;
let equipamentosTemporarios = [], magiasTemporarias = [];

// Inicializa pastas e monstros do banco local IndexedDB
// ── INICIALIZAÇÃO ─────────────────────────────────────────────────────────────
async function inicializar(){
  await carregarMonstros();
  carregarPastas();

  // ── CAPTURA O ID PASSADO NA URL SE EXISTIR ──────────────────────────────────
  const urlParams = new URLSearchParams(window.location.search);
  const targetId = urlParams.get('id');

  if (targetId) {
    const monstroAlvo = monstros.find(m => m.id === targetId);
    if (monstroAlvo) {
      monsterSelecionadoId = targetId;
      // Garante que a pasta ativa seja a pasta do monstro selecionado
      pastaAtiva = monstroAlvo.folder || 'base';
    }
  }

  renderizarPastas();
  await renderizarListaMonstros();
  configurarFechamentoPopup();

  // Se um monstro válido veio via URL, renderiza o visualizador dele imediatamente
  if (monsterSelecionadoId) {
    visualizarMonstro(monsterSelecionadoId);
  }
}

let monsterEditBase=null, pastaEmEdicao=null;
const nomeNormalizadoPasta = nome => nome.normalize('NFD').replace(/\p{M}/gu,'').trim().toLocaleLowerCase('pt-BR');

function carregarPastas(){
  let salvas;
  try{salvas=JSON.parse(RPGStorage.getItem(SK_PASTAS)||'null');}catch(_){}
  pastas=RPGMonsterCollections.ensureFolders(salvas,monstros.map(m=>m.folder));
  if(!pastas.some(p=>p.id===pastaAtiva))pastaAtiva='base';
}

function criarNovaPasta(pasta=null){
  pastaEmEdicao=pasta?.id??null;
  const input=document.getElementById('newFolderName');
  input.value=pasta?.nome??'';
  document.getElementById('folderDialogTitle').textContent=pasta?'Renomear pasta':'Criar nova pasta';
  document.getElementById('saveFolderButton').textContent=pasta?'Salvar nome':'Criar pasta';
  document.getElementById('mPasta').showModal();
  input.focus();
}

async function confirmarCriarPasta(event){
  event.preventDefault();
  const nome=document.getElementById('newFolderName').value.trim();
  if(!nome){toast('Informe um nome para a pasta.');return;}
  const original=pastaEmEdicao,id=original??uid(),save=document.getElementById('saveFolderButton');
  save.disabled=true;
  try{
    await RPGStorage.mutate([SK_PASTAS,SK_FICHAS],current=>{
      const fichas=JSON.parse(current.get(SK_FICHAS)||'[]');
      const folders=RPGMonsterCollections.ensureFolders(JSON.parse(current.get(SK_PASTAS)||'null'),fichas.map(f=>f?.folder));
      if(folders.some(p=>p.id!==id&&nomeNormalizadoPasta(p.nome)===nomeNormalizadoPasta(nome)))throw Error('Já existe uma pasta com esse nome.');
      if(original&&!folders.some(p=>p.id===original))throw Error('A pasta já foi removida.');
      const next=original?folders.map(p=>p.id===id?{...p,nome}:p):[...folders,{id,nome}];
      return [[SK_PASTAS,JSON.stringify(next)]];
    });
    if(!original)pastaAtiva=id;
    carregarPastas();
    document.getElementById('mPasta').close();
    renderizarPastas();
    filtrarMonstros();
    toast(original?'Pasta renomeada.':'Pasta criada.');
  }catch(e){toast(e.message);}finally{save.disabled=false;}
}

async function excluirPasta(pasta){
  const base=pastas.find(p=>p.id==='base');
  if(pasta.id==='base'||!await RPGDialog.confirm('Excluir a pasta “'+pasta.nome+'”? As criaturas serão movidas para “'+base.nome+'”.'))return;
  if(!await finishMonsterDraft())return;
  try{
    await RPGStorage.mutate([SK_PASTAS,SK_FICHAS],current=>{
      const fichas=JSON.parse(current.get(SK_FICHAS)||'[]');
      const folders=RPGMonsterCollections.ensureFolders(JSON.parse(current.get(SK_PASTAS)||'null'),fichas.map(f=>f?.folder));
      const next=fichas.map(f=>f?.folder===pasta.id&&(f.type==='monster'||f.folder==='monster')
        ?{...f,type:'monster',folder:'base'}:f);
      return [[SK_PASTAS,JSON.stringify(folders.filter(p=>p.id!==pasta.id))],[SK_FICHAS,JSON.stringify(next)]];
    });
    await carregarMonstros();
    carregarPastas();
    renderizarPastas();
    filtrarMonstros();
    toast('Pasta excluída.');
  }catch(e){toast(e.message);}
}

function renderizarPastas(){
  const container=document.getElementById('foldersList');
  if(!container)return;
  const scroll=container.scrollTop, counts=new Map();
  for(const m of monstros)counts.set(m.folder,(counts.get(m.folder)||0)+1);
  container.replaceChildren(...pastas.map(p=>{
    const row=document.createElement('div'),select=document.createElement('button');
    row.className='folder-item';
    row.classList.toggle('active',p.id===pastaAtiva);
    select.type='button';
    select.className='folder-select';
    select.setAttribute('aria-pressed',String(p.id===pastaAtiva));
    select.innerHTML='<i class="ti ti-folder" aria-hidden="true"></i>';
    const name=document.createElement('span');
    name.textContent=p.nome+(p.collection?' ('+(counts.get(p.id)||0)+')':'');
    select.append(name);
    select.onclick=()=>selecionarPasta(p.id);
    row.append(select);
    const controls=document.createElement('div');
    controls.className='folder-controls';
    for(const [label,icon,action] of [
      ['Renomear','ti-pencil',()=>criarNovaPasta(p)],
      ...(p.id==='base'?[]:[['Excluir','ti-trash',()=>excluirPasta(p)]])
    ]){
      const b=document.createElement('button');
      b.type='button';
      b.className='btn xs folder-action';
      b.title=label+' pasta';
      b.setAttribute('aria-label',label+' pasta '+p.nome);
      b.innerHTML='<i class="ti '+icon+'" aria-hidden="true"></i>';
      b.onclick=action;
      controls.append(b);
    }
    row.append(controls);
    return row;
  }));
  container.scrollTop=scroll;
}

function selecionarPasta(id){
  pastaAtiva=id;
  renderizarPastas();
  filtrarMonstros();
}

async function carregarMonstros(){
  try {
    let todasFichas = JSON.parse(RPGStorage.getItem(SK_FICHAS)) || [];
    
    if (!todasFichas.some(f=>f.type==="monster"||f.folder==="monster") && !localStorage.getItem("rpg_bestiary_initialized_v1")) {
      try {
        const response = await fetch('../data/inimigos.json');
        if (response.ok) {
          const dados = await response.json();
          if (dados && dados.monstros) {
            dados.monstros.forEach(m => {
              m.type = 'monster';
              m.folder = m.folder || 'base';
              todasFichas.push(m);
            });
            await RPGStorage.mutate([SK_FICHAS],current=>{const all=JSON.parse(current.get(SK_FICHAS)||"[]");if(all.some(f=>f.type==="monster"||f.folder==="monster"))return [];const ids=new Set(all.map(f=>f.id));return [[SK_FICHAS,JSON.stringify([...all,...dados.monstros.filter(f=>!ids.has(f.id))])]];});localStorage.setItem("rpg_bestiary_initialized_v1","1");todasFichas=JSON.parse(RPGStorage.getItem(SK_FICHAS)||"[]");
          }
        }
      } catch (err) {
        console.warn("Não foi possível carregar ../data/inimigos.json automaticamente.");
      }
    }
    
    monstros = todasFichas.filter(f => f.type === 'monster' || f.folder === 'monster');
    if(monstros.length)try{localStorage.setItem('rpg_bestiary_initialized_v1','1');}catch(_){}
    monstros.forEach(m => {
      m.type = 'monster';
      if(!m.folder) m.folder = 'base';
    });
  } catch(e) {
    monstros = [];
  }
}

async function salvarListaCompletaNoStorage(novaFicha, silencioso = false){
  try {
    const todasFichas = JSON.parse(RPGStorage.getItem(SK_FICHAS)) || [];
    const idx = todasFichas.findIndex(f => f.id === novaFicha.id);
    const previous=JSON.stringify(todasFichas.map(f=>f.id===novaFicha.id&&monsterEditBase?.id===f.id?monsterEditBase:f));
    if(idx > -1) {
      todasFichas[idx] = novaFicha;
    } else {
      todasFichas.push(novaFicha);
    }
    await RPGStorage.setItemFrom(SK_FICHAS,JSON.stringify(todasFichas),previous);monsterEditBase=JSON.parse(JSON.stringify(novaFicha));
    await carregarMonstros();filtrarMonstros();
    if (!silencioso) toast("Monstro salvo!");
  } catch(e) {
    toast("Erro ao salvar monstro: "+e.message);throw e;
  }
}

async function excluirMonstro(id){
  if(!confirm("Tem certeza que deseja apagar este monstro do bestiário?")) return;
  try {
    await RPGStorage.flush();await RPGIntegrity.deleteSheet(id);
    
    await deleteImageFromDB(id);
    await deleteImageFromDB(id + '_full');

    toast("Monstro removido.");
    monsterSelecionadoId = null;
    await inicializar();
    document.getElementById('bestiaryMain').innerHTML = `
      <div class="empty-state">
        <div class="big">💀</div>
        <h3>Nenhum Monstro Selecionado</h3>
        <p>Selecione uma criatura na lista lateral para ler sua ficha.</p>
      </div>`;
  } catch(e){
    toast("Erro ao excluir: "+e.message);
  }
}

function uid(){ return 'm_' + Date.now().toString(36) + Math.random().toString(36).slice(2); }
function toast(msg){ 
  const t = document.createElement('div'); 
  t.className = 'toast'; 
  t.textContent = msg; 
  document.body.appendChild(t); 
  setTimeout(() => t.remove(), 2400); 
}

function mod(v){ return Math.floor((v - 10) / 2); }
function fmod(v){ const m = mod(v); return (m >= 0 ? '+' : '') + m; }

function avaliarND(nivel) {
  if (!nivel) return 0;
  const str = String(nivel).trim();
  if (str.includes('/')) {
    const partes = str.split('/');
    const num = parseFloat(partes[0]);
    const den = parseFloat(partes[1]);
    if (den !== 0) return num / den;
  }
  const valor = parseFloat(str);
  return isNaN(valor) ? 0 : valor;
}

// ── SISTEMA DE POPUP DO FILTRO ────────────────────────────────────────────────
function toggleFilterPopup(event) {
  event.stopPropagation();
  const popup = document.getElementById('filterPopup');
  popup.classList.toggle('show');
}

function selecionarOrdenacao(criterio) {
  ordenacaoAtiva = criterio;
  document.getElementById('filterPopup').classList.remove('show');
  renderizarListaMonstros();
  toast(`Ordenado por: ${criterio === 'nome' ? 'Nome' : criterio === 'nivel' ? 'Nível' : 'Tipo'}`);
}

function configurarFechamentoPopup() {
  document.addEventListener('click', function(event) {
    const popup = document.getElementById('filterPopup');
    const btn = document.getElementById('filterPopupBtn');
    if (popup && !popup.contains(event.target) && event.target !== btn && !btn.contains(event.target)) {
      popup.classList.remove('show');
    }
  });
}

// ── LISTAGEM FILTRADA E ORDENADA ───────────────────────────────────────────────
let monsterListVersion=0,monsterViewVersion=0,monsterPortraitObserver=null;
async function renderizarListaMonstros(filtrados = monstros){
  const version=++monsterListVersion;
  const container = document.getElementById('monsterList');
  if(!container) return;

  let monstrosParaExibir = filtrados.filter(m => (m.folder || 'base') === pastaAtiva);
  document.getElementById('countMonstros').textContent = monstrosParaExibir.length;

  if(monstrosParaExibir.length === 0){
    container.innerHTML = `<div style="text-align:center;color:var(--muted);font-style:italic;padding:15px;font-size:13px">Nenhuma criatura nesta pasta.</div>`;
    return;
  }

  monstrosParaExibir.sort((a, b) => {
    if (ordenacaoAtiva === 'nivel') {
      const ndA = avaliarND(a.level);
      const ndB = avaliarND(b.level);
      if (ndA !== ndB) return ndA - ndB;
    } else if (ordenacaoAtiva === 'tipo') {
      const tipoA = (a.race || '').trim().toLowerCase();
      const tipoB = (b.race || '').trim().toLowerCase();
      if (tipoA !== tipoB) return tipoA.localeCompare(tipoB, 'pt');
    }
    const nomeA = (a.name || '').trim().toLowerCase();
    const nomeB = (b.name || '').trim().toLowerCase();
    return nomeA.localeCompare(nomeB, 'pt');
  });

  const itemsHtml = monstrosParaExibir.map(m => {
    const nd = m.level ? `ND ${m.level}` : 'ND -';
    const activeClass = m.id === monsterSelecionadoId ? 'active' : '';
    const avContent = `<div class="lazy-monster-portrait" data-portrait="${RPGMonsterCollections.esc(m.id)}" style="width:32px;height:32px;border-radius:50%;background:var(--border);color:var(--gold);display:flex;align-items:center;justify-content:center;font-weight:bold;margin-right:8px;font-size:12px;"><i class="ti ti-skull"></i></div>`;

    return `
      <div class="monster-card-item ${activeClass}" onclick="visualizarMonstro('${m.id}')" style="display:flex;align-items:center;">
        ${avContent}
        <div class="m-item-info" style="flex:1;">
          <span class="m-item-name">${RPGMonsterCollections.esc(m.name)}</span>
          <span class="m-item-meta">${RPGMonsterCollections.esc(m.race || 'Monstro')} · ${nd}</span>
        </div>
        <div class="m-item-actions" onclick="event.stopPropagation()">
          <button class="btn xs link" onclick="editarMonstro('${m.id}')" style="color:var(--gold)"><i class="ti ti-edit"></i></button>
          <button class="btn xs link" onclick="excluirMonstro('${m.id}')" style="color:var(--red2)"><i class="ti ti-trash"></i></button>
        </div>
      </div>
    `;
  });

  if(version!==monsterListVersion)return;container.innerHTML = itemsHtml.join('');
  monsterPortraitObserver?.disconnect();const load=async el=>{try{const src=await loadImageFromDB(el.dataset.portrait);if(version!==monsterListVersion||!el.isConnected||!RPGSecurity.image(src))return;const img=document.createElement('img');img.src=src;img.alt='';img.decoding='async';img.style.cssText='width:100%;height:100%;border-radius:50%;object-fit:cover';el.replaceChildren(img);}catch(_){}};
  monsterPortraitObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){monsterPortraitObserver.unobserve(e.target);void load(e.target);}},{rootMargin:'150px'}):null;for(const el of container.querySelectorAll('.lazy-monster-portrait'))if(monsterPortraitObserver)monsterPortraitObserver.observe(el);else void load(el);
}

function filtrarMonstros(){
  const query = document.getElementById('monsterSearch').value.toLowerCase().trim();
  if(!query) {
    renderizarListaMonstros(monstros);
    return;
  }
  const filtrados = monstros.filter(m => m.name.toLowerCase().includes(query) || (m.race && m.race.toLowerCase().includes(query)));
  renderizarListaMonstros(filtrados);
}

// ── LEITOR DE FICHA (VISUALIZADOR EM DUAS COLUNAS) ───────────────────────────
async function visualizarMonstro(id){
  if(!await finishMonsterDraft())return;
  const version=++monsterViewVersion;desativarAutoSalvamento();
  monsterSelecionadoId = id;
  renderizarListaMonstros();
  const m = monstros.find(x => x.id === id);
  if(!m) return;

  const avatarImg = await loadImageFromDB(m.id);
  const fullBodyImg = await loadImageFromDB(m.id + '_full');
  if(version!==monsterViewVersion)return;

  const container = document.getElementById('bestiaryMain');

  const habs = m.habilidades || [];
  const traits = habs.filter(h => h.level === 'trait');
  const actions = habs.filter(h => h.level === 'action');
  const reactions = habs.filter(h => h.level === 'reaction');
  const legendaries = habs.filter(h => h.level === 'legendary');
  const extraSections=[['bonus','Ações bônus'],['lair','Ações de covil'],['mythic','Ações míticas']];
  const safe=RPGMonsterCollections.esc;

  const getCombatVal = (lbl) => m.combat.find(c => c.label === lbl || c.id === lbl)?.val || 0;
  const ca = getCombatVal('ca');
  const hp = getCombatVal('hpmax');
  const vel = getCombatVal('vel') || '9m';

  container.innerHTML = `
    <div class="monster-sheet-read">
      <div class="sheet-actions-header no-print" style="justify-content: space-between;">
        <div style="display: flex; gap: 8px;">
          <button class="btn" onclick="editarMonstro('${m.id}')"><i class="ti ti-edit"></i> Editar Monstro</button>
          <button class="btn primary" onclick="window.print()"><i class="ti ti-printer"></i> Imprimir Ficha</button>
        </div>
        <div>
          <button class="btn outline sm" onclick="exportarFichaJSON('${m.id}')" title="Baixar cópia do monstro"><i class="ti ti-download"></i> Exportar Monstro</button>
        </div>
      </div>

      <!-- CONTAINER DAS DUAS COLUNAS -->
      <div class="monster-read-content">
        
        <!-- COLUNA DA ESQUERDA (Título, Status, Atributos e Ações) -->
        <div class="monster-read-details">
          
          <div style="display:flex; align-items:center; gap:16px; margin-bottom:12px;">
            ${avatarImg ? `<img src="${avatarImg}" style="width:64px;height:64px;border-radius:50%;object-fit:cover;border:2px solid var(--gold);">` : ''}
            <div>
              <h2 class="dnd-red-title" style="margin:0;">${RPGMonsterCollections.esc(m.name)}</h2>
              <div class="dnd-meta-line">${normalizarTamanhoMonstro(m.tamanho||m.size)} · ${RPGMonsterCollections.esc(m.race || 'Monstro')} · ${RPGMonsterCollections.esc(m.alignment || 'Neutro')} — ND ${safe(m.level??'—')}</div>
            </div>
          </div>
          
          <hr class="dnd-divider">

          <div class="dnd-stat-block">
            <div><strong>Classe de Armadura:</strong> ${ca}</div>
            <div><strong>Pontos de Vida:</strong> ${hp}</div>
            <div><strong>Deslocamento:</strong> ${vel}</div>
          </div>

          <hr class="dnd-divider">

          <table class="dnd-attr-table">
            <thead>
              <tr>
                ${(m.attrs || []).map(a => `<th>${a.abr}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              <tr>
                ${(m.attrs || []).map(a => `<td>${a.val} (${fmod(a.val)})</td>`).join('')}
              </tr>
            </tbody>
          </table>

          <hr class="dnd-divider">

          <!-- TEXTO DAS AÇÕES (Ficarão do lado esquerdo da arte, como nas linhas amarelas) -->
          ${m.backstory ? `<div class="dnd-desc-item" style="font-style:italic;margin-top:10px">${m.backstory}</div>` : ''}

          ${traits.length > 0 ? `
            <div class="dnd-section">
              ${traits.map(t => `<div class="dnd-desc-item"><strong>${safe(t.name)}.</strong> ${safe(t.desc)}</div>`).join('')}
            </div>
          ` : ''}

          ${actions.length > 0 ? `
            <div class="dnd-section">
              <div class="dnd-section-title">Ações</div>
              ${actions.map(t => `<div class="dnd-desc-item"><strong>${safe(t.name)}.</strong> ${safe(t.desc)}</div>`).join('')}
            </div>
          ` : ''}

          ${reactions.length > 0 ? `
            <div class="dnd-section">
              <div class="dnd-section-title">Reações</div>
              ${reactions.map(t => `<div class="dnd-desc-item"><strong>${safe(t.name)}.</strong> ${safe(t.desc)}</div>`).join('')}
            </div>
          ` : ''}

          ${legendaries.length > 0 ? `
            <div class="dnd-section">
              <div class="dnd-section-title">Ações Lendárias</div>
              ${legendaries.map(t => `<div class="dnd-desc-item"><strong>${safe(t.name)}.</strong> ${safe(t.desc)}</div>`).join('')}
            </div>
          ` : ''}

          ${extraSections.map(([type,label])=>{const list=habs.filter(h=>h.level===type);return list.length?`<div class="dnd-section"><div class="dnd-section-title">${label}</div>${list.map(t=>`<div class="dnd-desc-item"><strong>${safe(t.name)}.</strong> ${safe(t.desc)}</div>`).join('')}</div>`:'';}).join('')}
          ${RPGMonsterCollections.sourceHtml(m)}
          ${MonsterLoadout.readHtml(m)}
          <div class="dnd-section">
            <div class="dnd-section-title">Comportamento &amp; Ecologia</div>
            ${m.notes ? `<div class="dnd-desc-item" style="white-space: pre-line;">${safe(m.notes)}</div>` : ''}
            <div class="monster-habitats">
              <h3>Habitats no Atlas</h3>
              <div id="monsterHabitatList"></div>
              <button class="btn sm no-print" type="button" id="monsterHabitatButton"><i class="ti ti-map-pin" aria-hidden="true"></i> Adicionar ou editar habitats</button>
            </div>
          </div>

          ${m.traits ? `
            <div class="dnd-section">
              <div class="dnd-section-title">Drops &amp; Saque (Tesouros)</div>
              <div class="dnd-desc-item" style="white-space: pre-line;"><i class="ti ti-gift" style="color:var(--gold)"></i> ${m.traits}</div>
            </div>
          ` : ''}
        </div>

        <!-- COLUNA DA DIREITA (O Box Vermelho com a Arte) -->
        ${fullBodyImg ? `
          <div class="monster-read-art">
            <img src="${fullBodyImg}" alt="${m.name}">
          </div>
        ` : ''}

      </div>
    </div>
  `;
  const habitatList=container.querySelector('#monsterHabitatList');
  const drawHabitats=()=>CampaignBestiaryQoL.renderHabitats(habitatList,m);
  const preferredCampaign=new URLSearchParams(location.search).get('campaign');
  container.querySelector('#monsterHabitatButton').onclick=()=>CampaignBestiaryQoL.habitat(null,m,drawHabitats,preferredCampaign);
  drawHabitats();
}

// ── IMPORTAR E EXPORTAR MONSTRO ──────────────────────────────────────────────
async function exportarFichaJSON(id){
  const m = monstros.find(x => x.id === id);
  if(!m) return;

  const exportData = JSON.parse(JSON.stringify(m));
  const avatarImg = await loadImageFromDB(m.id);
  const fullBodyImg = await loadImageFromDB(m.id + '_full');

  if (avatarImg) exportData.characterImg = avatarImg;
  if (fullBodyImg) exportData.fullBodyImg = fullBodyImg;

  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(exportData, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", `${m.name.toLowerCase().replace(/\s+/g, '_')}_ficha.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

function importarMonstroJSON(event) {
  const file = event.target.files[0];
  if (!file) return;
  try { RPGSecurity.file(file); } catch(err) { alert(err.message); return; }

  const reader = new FileReader();
  reader.onload = async function(e) {
    try {
      const dados = RPGSecurity.parse(e.target.result);
      if(dados?.schema===RPGMonsterCollections.schema){
        const counts=RPGMonsterCollections.validate(dados);
        const localized=dados.localization?.locale==='pt-BR'&&[1,2].includes(dados.localization?.version);
        if(!confirm(localized?'Importar '+dados.monstros.length+' criaturas e atualizar nomes e campos traduzidos ainda iguais aos originais? Personalizações, imagens e estatísticas serão preservadas.':'Importar '+dados.monstros.length+' criaturas das coleções locais? Fichas existentes com o mesmo ID serão preservadas.'))return;
        const result=await RPGMonsterCollections.importLocal(dados);
        pastas=result.folders;
        pastaAtiva=Object.keys(counts)[0]||'base';
        await carregarMonstros();renderizarPastas();await renderizarListaMonstros();
        toast(result.added+' monstros adicionados; '+(result.updated||0)+' atualizados; '+result.skipped+' existentes preservados.');return;
      }
      
      if (dados && dados.monstros && Array.isArray(dados.monstros)) {
        let importadosContador = 0;
        const todasFichas = JSON.parse(RPGStorage.getItem(SK_FICHAS)) || [];
        
        for (const m of dados.monstros) {
          const novoId = m.id || uid();
          
          if (m.characterImg) {
            await saveImageToDB(novoId, m.characterImg);
            delete m.characterImg;
          }
          if (m.fullBodyImg) {
            await saveImageToDB(novoId + '_full', m.fullBodyImg);
            delete m.fullBodyImg;
          }

          const novoMonstro = {
            ...m,
            id: novoId,
            type: 'monster',
            folder: pastaAtiva
          };

          const idx = todasFichas.findIndex(f => f.id === novoMonstro.id);
          if (idx > -1) {
            todasFichas[idx] = novoMonstro;
          } else {
            todasFichas.push(novoMonstro);
          }
          importadosContador++;
        }

        await RPGStorage.setItem(SK_FICHAS, JSON.stringify(todasFichas));
        
        await carregarMonstros();
        renderizarPastas();
        renderizarListaMonstros();

        toast(`${importadosContador} monstros importados na pasta ativa!`);
      } 
      else if (dados && typeof dados === 'object') {
        const novoId = dados.id || uid();

        if (dados.characterImg) {
          await saveImageToDB(novoId, dados.characterImg);
          delete dados.characterImg;
        }
        if (dados.fullBodyImg) {
          await saveImageToDB(novoId + '_full', dados.fullBodyImg);
          delete dados.fullBodyImg;
        }

        dados.id = novoId;
        dados.type = 'monster';
        dados.folder = pastaAtiva;
        
        await salvarListaCompletaNoStorage(dados);
        toast(`Ficha de "${dados.name}" importada com sucesso!`);
        visualizarMonstro(dados.id);
      } else {
        toast("Erro: Arquivo JSON de monstro inválido.");
      }
    } catch (err) {
      console.error(err);
      toast(err?.name==='QuotaExceededError'?'Armazenamento local insuficiente. Nenhuma ficha existente foi substituída.':'Erro ao processar o arquivo JSON: '+String(err?.message||err));
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

// ── CRIADOR / EDITOR ─────────────────────────────────────────────────────────
async function abrirCriadorNovo(){
  if(!await finishMonsterDraft())return;
  editandoMonstroId = uid();
  equipamentosTemporarios=[];magiasTemporarias=[];
  acoesTemporarias = [];
  atributosTemporarios = [
    { label: 'Força', abr: 'FOR', val: 10 },
    { label: 'Destreza', abr: 'DES', val: 10 },
    { label: 'Constituição', abr: 'CON', val: 10 },
    { label: 'Inteligência', abr: 'INT', val: 10 },
    { label: 'Sabedoria', abr: 'SAB', val: 10 },
    { label: 'Carisma', abr: 'CAR', val: 10 }
  ];
  mostrarFormulario();
}

async function editarMonstro(id){
  if(!await finishMonsterDraft())return;
  const m = monstros.find(x => x.id === id);
  if(!m) return;
  editandoMonstroId = id;monsterEditBase=JSON.parse(JSON.stringify(m));
  equipamentosTemporarios=RPGCatalogo.clone(m.equipment||[]);
  magiasTemporarias=RPGCatalogo.clone(m.spells||[]);
  
  acoesTemporarias = (m.habilidades || []).map(h => ({
    ...RPGCatalogo.clone(h),
    name: h.name,
    type: h.level,
    desc: h.desc
  }));

  atributosTemporarios = (m.attrs || []).map(a => ({
    label: a.label || a.abr,
    abr: a.abr,
    val: a.val
  }));

  mostrarFormulario(m);
}

function normalizarTamanhoMonstro(value){
  const k=String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  return ({miudo:'Miúdo',tiny:'Miúdo',pequeno:'Pequeno',small:'Pequeno',medio:'Médio',medium:'Médio',grande:'Grande',large:'Grande',enorme:'Enorme',huge:'Enorme',imenso:'Imenso',colossal:'Imenso',gargantuan:'Imenso',gigantesco:'Imenso'})[k]||'Médio';
}
async function mostrarFormulario(mon = null){
  const version=++monsterViewVersion;
  const container = document.getElementById('bestiaryMain');
  const getCombatVal = (lbl, def) => mon ? (mon.combat.find(c => c.label === lbl || c.id === lbl)?.val || def) : def;

  const currentId = mon ? mon.id : editandoMonstroId;
  const avatarImg = currentId ? await loadImageFromDB(currentId) : null;
  const fullBodyImg = currentId ? await loadImageFromDB(currentId + '_full') : null;
  if(version!==monsterViewVersion)return;

  container.innerHTML = `
    <form class="monster-creator-form" id="creatorForm" onsubmit="event.preventDefault();">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom:16px;">
        <h2 class="section-title" style="font-size:18px;margin:0;">
          <i class="ti ti-edit"></i> ${mon ? 'Editar Ameaça' : 'Criar Nova Ameaça'}
        </h2>
        <span id="saveBadge" style="font-size: 11px; color: var(--gold); font-style: italic; font-weight: bold;">Rascunho pronto</span>
      </div>

      <!-- ÍCONE DO MONSTRO -->
      <div style="display:flex; align-items:center; gap:16px; margin-bottom:16px; border-bottom:1px solid var(--border); padding-bottom:12px;">
        <div id="monsterAvatarPreview" style="width:56px; height:56px; border-radius:50%; border:2px dashed var(--gold); display:flex; align-items:center; justify-content:center; overflow:hidden; cursor:pointer; background:var(--card);" onclick="document.getElementById('mAvatarFileInput').click()" title="Alterar Ícone">
          ${avatarImg ? `<img src="${avatarImg}" style="width:100%;height:100%;object-fit:cover;">` : '<i class="ti ti-skull" style="font-size:24px;color:var(--muted)"></i>'}
        </div>
        <div>
          <label style="font-weight:bold; font-size:12px; display:block; margin-bottom:4px;">Ícone do Monstro (Avatar)</label>
          <button type="button" class="btn xs" onclick="document.getElementById('mAvatarFileInput').click()"><i class="ti ti-upload"></i> Escolher Ícone</button>
          <button id="monsterAvatarRemove" type="button" class="btn xs danger" onclick="removerAvatarMonstro()" ${avatarImg?'':'hidden'}><i class="ti ti-trash"></i></button>
          <input type="file" id="mAvatarFileInput" accept="image/*" style="display:none" onchange="uploadAvatarMonstro(event)">
        </div>
      </div>

      <!-- PAINEL SUPERIOR COM DUAS COLUNAS: FORMULÁRIO À ESQUERDA, ARTE À DIREITA -->
      <div class="monster-editor-layout">
        <div class="monster-editor-fields">
          <div class="form-grid-4">
            <div class="form-field">
              <label>Nome do Monstro</label>
              <input type="text" id="mFormName" value="${RPGMonsterCollections.esc(mon?.name||'')}" placeholder="Ex: Dragão Vermelho">
            </div>
            <div class="form-field">
              <label>Tamanho</label>
              <select id="mFormSize">
                ${['Miúdo','Pequeno','Médio','Grande','Enorme','Imenso'].map(size=>`<option value="${size}" ${normalizarTamanhoMonstro(mon?.tamanho||mon?.size)===size?'selected':''}>${size}</option>`).join('')}
              </select>
            </div>
            <div class="form-field">
              <label>Tipo de Criatura</label>
              <input type="text" id="mFormRace" value="${RPGMonsterCollections.esc(mon?.race||'Monstro')}" placeholder="Morto-vivo, Construto...">
            </div>
            <div class="form-field">
              <label>Alinhamento</label>
              <input type="text" id="mFormAlignment" value="${RPGMonsterCollections.esc(mon?.alignment||'Neutro')}" placeholder="Caótico e Mau...">
            </div>
          </div>

          <div class="form-grid-4">
            <div class="form-field">
              <label>Nível de Desafio (ND)</label>
              <input type="text" id="mFormND" value="${mon ? (mon.level??'') : '1'}" placeholder="1/4, 5, 20...">
            </div>
            <div class="form-field">
              <label>CA</label>
              <input type="number" id="mFormCA" value="${getCombatVal('ca', 10)}">
            </div>
            <div class="form-field">
              <label>HP Máximo</label>
              <input type="number" id="mFormHP" value="${getCombatVal('hpmax', 15)}">
            </div>
            <div class="form-field">
              <label>Velocidade</label>
              <input type="text" id="mFormVel" value="${getCombatVal('vel', '9m')}" placeholder="9m, voo 18m">
            </div>
          </div>
        </div>

        <!-- QUADRO DA ARTE À DIREITA DO FORMULÁRIO -->
        <div class="monster-editor-art-box">
          <label style="font-weight:bold; font-size:11px; display:block; margin-bottom:6px; color:var(--gold);">ARTE DA CRIATURA</label>
          <div id="monsterBodyPreview" style="height: 140px; width: 100%; overflow: hidden; display: flex; justify-content: center; align-items: center; margin-bottom: 8px;">
            ${fullBodyImg ? `<img src="${fullBodyImg}" style="max-height: 100%; max-width: 100%; border-radius: 6px; object-fit: contain;">` : '<span style="color:var(--muted); font-size:11px; font-style:italic;">Sem arte definida</span>'}
          </div>
          <div style="display:flex; justify-content:center; gap:6px;">
            <button type="button" class="btn xs" onclick="document.getElementById('mFullBodyFileInput').click()"><i class="ti ti-photo"></i> Carregar</button>
            <button id="monsterBodyRemove" type="button" class="btn xs danger" onclick="removerFullBodyMonstro()" ${fullBodyImg?'':'hidden'}><i class="ti ti-trash"></i></button>
          </div>
          <input type="file" id="mFullBodyFileInput" accept="image/*" style="display:none" onchange="uploadFullBodyMonstro(event)">
        </div>
      </div>

      <!-- ATRIBUTOS -->
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px">
        <div class="form-field" style="margin:0"><label>Atributos Customizados</label></div>
        <button type="button" class="btn sm" onclick="adicionarNovoAtributoInput()"><i class="ti ti-plus"></i> Novo Atributo</button>
      </div>
      
      <div class="form-grid-6" id="atributosContainer"></div>

      <div class="form-row">
        <div class="form-field">
          <label>Comportamento, Táticas e Hábitos</label>
          <textarea id="mFormBehavior" rows="3" placeholder="Foge se HP cair abaixo de 50%...">${RPGSecurity.escape(mon?.notes||'')}</textarea>
        </div>
        <div class="form-field">
          <label>Drops (Itens, Moedas, Materiais)</label>
          <textarea id="mFormDrops" rows="3" placeholder="3x Presas Afiadas (10 PO)...">${RPGMonsterCollections.esc(mon?.traits||'')}</textarea>
        </div>
      </div>

      <div class="form-field">
        <label>Descrição Física / Lore</label>
        <textarea id="mFormBackstory" rows="2" placeholder="Aparência física da criatura...">${RPGSecurity.escape(mon?.backstory||'')}</textarea>
      </div>

      <div id="monsterLoadoutEditor"></div>
      <!-- HABILIDADES E AÇÕES -->
      <div style="border-top: 1px solid var(--border); padding-top:16px; margin-top:20px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px">
          <h4 class="section-title" style="margin:0">Ações e Características</h4>
          <button type="button" class="btn sm" onclick="abrirModalAcao()"><i class="ti ti-plus"></i> Adicionar Ação</button>
        </div>
        <div class="added-actions-preview" id="actionsPreview"></div>
      </div>

      <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:24px; border-top: 1px solid var(--border); padding-top:18px">
        <button type="button" class="btn" onclick="cancelarCriador()">Cancelar / Voltar</button>
        <button type="button" class="btn primary" onclick="salvarCriatura(false)"><i class="ti ti-device-floppy"></i> Salvar e Visualizar</button>
      </div>
    </form>
  `;
  
  sincronizarEExibirAtributosNoForm();
  renderizarVisualizacaoAcoes();
  MonsterLoadout.renderEditor();
  ativarAutoSalvamento();

  const form = document.getElementById('creatorForm');
  form.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
      e.preventDefault();
      marcarComoAlterado();
    }
  });

  form.addEventListener('input', marcarComoAlterado);
  form.addEventListener('change', marcarComoAlterado);
}

// ── UPLOAD/REMOÇÃO DE IMAGENS DO MONSTRO ──────────────────────────────────────
// Atualiza exclusivamente a imagem, sem reconstruir o formulário.
function atualizarPreviewMonstro(full,src){
  const preview=document.getElementById(full?'monsterBodyPreview':'monsterAvatarPreview');
  const remove=document.getElementById(full?'monsterBodyRemove':'monsterAvatarRemove');
  if(!preview)return;
  preview.replaceChildren();
  if(src){const img=document.createElement('img');img.src=src;img.alt=full?'Arte da criatura':'Ícone da criatura';img.style.cssText=full?'max-height:100%;max-width:100%;border-radius:6px;object-fit:contain':'width:100%;height:100%;object-fit:cover';preview.append(img);}
  else if(full){const span=document.createElement('span');span.textContent='Sem arte definida';span.style.cssText='color:var(--muted);font-size:11px;font-style:italic';preview.append(span);}
  else{const i=document.createElement('i');i.className='ti ti-skull';i.style.cssText='font-size:24px;color:var(--muted)';preview.append(i);}
  if(remove)remove.hidden=!src;
}
const monsterImageVersions={avatar:0,full:0};
function uploadImagemMonstro(event,full){
  const file=event.target.files[0];if(!file)return;
  event.target.value='';
  const id=editandoMonstroId||(editandoMonstroId=uid()),form=document.getElementById('creatorForm'),key=full?'full':'avatar',version=++monsterImageVersions[key];
  try{RPGSecurity.imageFile(file);}catch(err){toast(err.message);return;}
  const reader=new FileReader();
  reader.onerror=()=>toast('Não foi possível ler a imagem.');
  reader.onload=async e=>{
    const src=e.target.result;
    if(typeof src!=='string'||!/^data:image\/(?:png|jpeg|jpg|webp|gif|bmp|avif);base64,/i.test(src)){toast('Formato de imagem não suportado. Use PNG, JPG, WebP ou GIF.');return;}
    if(editandoMonstroId!==id||version!==monsterImageVersions[key]||document.getElementById('creatorForm')!==form)return;
    try{
      await saveImageToDB(id+(full?'_full':''),src);
      if(editandoMonstroId!==id||version!==monsterImageVersions[key]||document.getElementById('creatorForm')!==form)return;
      atualizarPreviewMonstro(full,src);marcarComoAlterado();toast(full?'Arte corporal carregada!':'Ícone carregado!');
    }catch(e){toast('Erro ao salvar a imagem. Os dados do formulário foram mantidos.');}
  };
  reader.readAsDataURL(file);
}
async function removerImagemMonstro(full){
  const id=editandoMonstroId,form=document.getElementById('creatorForm'),key=full?'full':'avatar';
  if(!id||!confirm(full?'Remover a arte desta criatura?':'Remover o ícone desta criatura?'))return;
  const version=++monsterImageVersions[key];
  try{await deleteImageFromDB(id+(full?'_full':''));if(editandoMonstroId===id&&version===monsterImageVersions[key]&&document.getElementById('creatorForm')===form){atualizarPreviewMonstro(full,null);marcarComoAlterado();toast('Imagem removida.');}}catch(e){toast('Erro ao remover a imagem.');}
}
function uploadAvatarMonstro(event){uploadImagemMonstro(event,false);}
function uploadFullBodyMonstro(event){uploadImagemMonstro(event,true);}
function removerAvatarMonstro(){return removerImagemMonstro(false);}
function removerFullBodyMonstro(){return removerImagemMonstro(true);}

// ── REALTIME AUTOSAVE ────────────────────────────────────────────────
let monsterDraftRevision=0,monsterDraftTask=null;
function marcarComoAlterado(){
  mudouSemSalvar=true;monsterDraftRevision++;
  const badge=document.getElementById('saveBadge');if(badge)badge.textContent='Alterações pendentes…';
  ativarAutoSalvamento();
}
function ativarAutoSalvamento(){desativarAutoSalvamento();if(mudouSemSalvar)autoSaveInterval=setTimeout(()=>{autoSaveInterval=null;void salvarCriaturaSilenciosamente();},1200);}
function desativarAutoSalvamento(){if(autoSaveInterval){clearTimeout(autoSaveInterval);autoSaveInterval=null;}}
async function salvarCriaturaSilenciosamente(){
  if(monsterDraftTask)return monsterDraftTask;
  const nome=document.getElementById('mFormName')?.value.trim();if(!nome)return false;
  const version=monsterDraftRevision,badge=document.getElementById('saveBadge');if(badge)badge.textContent='Salvando…';
  monsterDraftTask=(async()=>{try{await comporESalvarObjetoMonstro(true);if(version===monsterDraftRevision){mudouSemSalvar=false;if(badge?.isConnected)badge.textContent='✓ Rascunho salvo no IndexedDB';}return true;}catch(e){if(badge?.isConnected)badge.textContent='Falha ao salvar — rascunho mantido';return false;}finally{monsterDraftTask=null;if(version!==monsterDraftRevision&&mudouSemSalvar)ativarAutoSalvamento();}})();
  return monsterDraftTask;
}
async function finishMonsterDraft(){if(monsterDraftTask)await monsterDraftTask;if(!mudouSemSalvar)return true;desativarAutoSalvamento();return await salvarCriaturaSilenciosamente()&&!mudouSemSalvar;}
window.addEventListener('beforeunload',e=>{if(mudouSemSalvar){e.preventDefault();e.returnValue='';}});
async function cancelarCriador(){
  if(monsterDraftTask)await monsterDraftTask;monsterViewVersion++;
  if(mudouSemSalvar){
    if(!confirm("Você possui rascunhos não publicados. Deseja mesmo sair e descartar?")) return;
  }
  desativarAutoSalvamento();
  mudouSemSalvar = false;
  document.getElementById('bestiaryMain').innerHTML = `
    <div class="empty-state">
      <div class="big">💀</div>
      <h3>Nenhum Monstro Selecionado</h3>
      <p>Selecione uma criatura na lista lateral para ler sua ficha ou crie uma nova ameaça.</p>
    </div>`;
  editandoMonstroId = null;
}

// ── MANIPULAÇÃO DINÂMICA DE ATRIBUTOS NO EDITOR ──────────────────────────────
function sincronizarEExibirAtributosNoForm(){
  const container = document.getElementById('atributosContainer');
  if(!container) return;

  container.innerHTML = atributosTemporarios.map((attr, index) => `
    <div class="attr-input-box">
      <button type="button" class="remove-attr-btn" onclick="removerAtributoInput(${index})" title="Remover Atributo"><i class="ti ti-trash"></i></button>
      <input type="text" class="attr-lbl-input" id="albl_${index}" value="${RPGSecurity.escape(attr.abr)}" oninput="atualizarLabelAtributo(${index}, this.value)" placeholder="SIGLA">
      <input type="number" class="attr-val-input" id="aval_${index}" value="${attr.val}" oninput="atualizarValorAtributo(${index}, this.value)">
    </div>
  `).join('');
}

function adicionarNovoAtributoInput(){
  atributosTemporarios.push({ label: 'Atributo', abr: 'NOVO', val: 10 });
  sincronizarEExibirAtributosNoForm();
  marcarComoAlterado();
}

function removerAtributoInput(index){
  atributosTemporarios.splice(index, 1);
  sincronizarEExibirAtributosNoForm();
  marcarComoAlterado();
}

function atualizarLabelAtributo(index, value){
  atributosTemporarios[index].abr = value.toUpperCase().slice(0, 5); 
  atributosTemporarios[index].label = value;
}

function atualizarValorAtributo(index, value){
  atributosTemporarios[index].val = parseInt(value) || 0;
}

// ── MODAL DE ADICIONAR AÇÕES NO EDITOR ───────────────────────────────────────
function abrirModalAcao(){
  document.getElementById('actionName').value = '';
  document.getElementById('actionDesc').value = '';
  document.getElementById('actionType').value = 'trait';
  document.getElementById('mAction').style.display = 'flex';
}

function fecharModalAcao(){
  document.getElementById('mAction').style.display = 'none';
}

function salvarAcaoCustomizada(){
  const nome = document.getElementById('actionName').value.trim();
  const desc = document.getElementById('actionDesc').value.trim();
  const tipo = document.getElementById('actionType').value;

  if(!nome || !desc) {
    toast("Preencha o nome e a descrição!");
    return;
  }

  acoesTemporarias.push({ name: nome, type: tipo, desc: desc });
  fecharModalAcao();
  renderizarVisualizacaoAcoes();
  marcarComoAlterado();
}

function removerAcaoTemp(index){
  acoesTemporarias.splice(index, 1);
  renderizarVisualizacaoAcoes();
  marcarComoAlterado();
}

// ── COMPILADOR DE FICHA DE MONSTRO ───────────────────────────────────────────
async function comporESalvarObjetoMonstro(silencioso = false) {
  const nome = document.getElementById('mFormName').value.trim();
  const tamanho = document.getElementById('mFormSize').value;
  const race = document.getElementById('mFormRace').value.trim() || 'Monstro';
  const alignment = document.getElementById('mFormAlignment').value.trim() || 'Neutro';
  const level = document.getElementById('mFormND').value.trim() || (monstros.find(x=>x.id===editandoMonstroId)?.statblock ? null : '1');
  
  const backstory = document.getElementById('mFormBackstory').value.trim();
  const behavior = document.getElementById('mFormBehavior').value.trim();
  const drops = document.getElementById('mFormDrops').value.trim();

  const ca = parseInt(document.getElementById('mFormCA').value) || 10;
  const hp = parseInt(document.getElementById('mFormHP').value) || 10;
  const vel = document.getElementById('mFormVel').value.trim() || '9m';

  const desAttr = atributosTemporarios.find(a => a.abr === 'DES' || a.abr === 'AGI' || a.abr === 'DESLOC');
  const initMod = desAttr ? mod(desAttr.val) : 0;

  if (!editandoMonstroId) {
    editandoMonstroId = uid();
  }

  const previous=monstros.find(x=>x.id===editandoMonstroId)||{};
  const novaFichaMonstro = {
    ...previous,
    id: editandoMonstroId,
    name: nome,
    tamanho: tamanho,       
    race: race,             
    alignment: alignment,   
    class: previous.class||'Monstro',
    level: level, 
    background: 'Ameaça',
    type: 'monster',
    folder: pastaAtiva, 
    profBonus: 2,
    xp: 0,
    colors: {},
    attrs: atributosTemporarios.map((a, idx) => ({
      id: a.abr.toLowerCase() + '_' + idx,
      label: a.label,
      abr: a.abr,
      val: a.val
    })),
    skills: [],
    combat: [
      { id: 'ca', label: 'CA', val: ca },
      { id: 'init', label: 'Iniciativa', val: initMod },
      { id: 'vel', label: 'Velocidade', val: vel },
      { id: 'hpmax', label: 'HP Máx', val: hp },
      { id: 'hpcur', label: 'HP Atual', val: hp }
    ],
    habilidades: acoesTemporarias.map(a => ({
      ...a,
      id: a.id || uid(),
      name: a.name,
      level: a.type,
      desc: a.desc,
      uses: a.uses ?? 0,
      usesSpent: a.usesSpent ?? 0
    })),
    equipment: RPGCatalogo.clone(equipamentosTemporarios),
    spells: RPGCatalogo.clone(magiasTemporarias),
    traits: drops,      
    notes: behavior,    
    backstory: backstory,
  };

  await salvarListaCompletaNoStorage(novaFichaMonstro, silencioso);
  return novaFichaMonstro.id;
}

function renderizarVisualizacaoAcoes(){
  const container = document.getElementById('actionsPreview');
  if(!container) return;

  if(acoesTemporarias.length === 0){
    container.innerHTML = `<div style="text-align:center;color:var(--muted);font-style:italic;font-size:12px;padding:10px">Nenhuma habilidade criada ainda.</div>`;
    return;
  }

  const badgeMap = { trait: 'Passiva', action: 'Ação', reaction: 'Reação', legendary: 'Lendária', bonus:'Ação bônus',lair:'Covil',mythic:'Mítica' };

  container.innerHTML = acoesTemporarias.map((a, i) => `
    <div class="action-preview-item">
      <div>
        <strong>[${badgeMap[a.type]}] ${RPGMonsterCollections.esc(a.name)}:</strong> 
        <span style="color:var(--muted)">${RPGMonsterCollections.esc(a.desc)}</span>
      </div>
      <button type="button" class="btn xs link" onclick="removerAcaoTemp(${i})" style="color:var(--red2)"><i class="ti ti-trash"></i></button>
    </div>
  `).join('');
}

async function salvarCriatura(silencioso = false){
  const nome = document.getElementById('mFormName').value.trim();
  if(!nome){
    toast("O campo Nome é obrigatório!");
    document.getElementById('mFormName').focus();
    return;
  }

  desativarAutoSalvamento();
  if(monsterDraftTask)await monsterDraftTask;
  const version=monsterDraftRevision;let idSalvo;try{idSalvo=await comporESalvarObjetoMonstro(silencioso);}catch(_){mudouSemSalvar=true;return;}
  if(version!==monsterDraftRevision){ativarAutoSalvamento();return;}mudouSemSalvar=false;
  
  if (!silencioso) {
    toast("Monstro atualizado!");
    visualizarMonstro(idSalvo);
  }
}

inicializar();

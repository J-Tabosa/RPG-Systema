/* Reusable encounter drafts and party-relative difficulty estimates. */
(function () {
  'use strict';

  const xpByCr = {
    '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, 1: 200, 2: 450, 3: 700,
    4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900,
    11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000,
    17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000,
    23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000,
    29: 135000, 30: 155000,
  };
  const thresholds = [
    [25,50,75,100], [50,100,150,200], [75,150,225,400], [125,250,375,500],
    [250,500,750,1100], [300,600,900,1400], [350,750,1100,1700],
    [450,900,1400,2100], [550,1100,1600,2400], [600,1200,1900,2800],
    [800,1600,2400,3600], [1000,2000,3000,4500], [1100,2200,3400,5100],
    [1250,2500,3800,5700], [1400,2800,4300,6400], [1600,3200,4800,7200],
    [2000,3900,5900,8800], [2100,4200,6300,9500], [2400,4900,7300,10900],
    [2800,5700,8500,12700],
  ];
  // Invert the encounter budget: recommend the lowest uniform party level
  // whose Hard budget can cover this fight, holding the selected party size fixed.
  function recommendedPartyLevel(adjusted, size) {
    const index = thresholds.findIndex(level => adjusted <= level[2] * size);
    return index < 0 ? '>20' : index + 1;
  }
  const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  function parseCr(value) {
    const match = /^(?:(?:nd|cr|challenge(?: rating)?|nivel de desafio|desafio)\b\s*:?\s*)?(\d+(?:[.,]\d+|\s*[/⁄]\s*\d+)?)(?=\s|\(|$)/.exec(
      normalize(value).replaceAll('⅛', '1/8').replaceAll('¼', '1/4').replaceAll('½', '1/2'),
    );
    if (!match) return null;
    const raw = match[1].replace(/\s/g, '').replace('⁄', '/').replace(',', '.');
    const cr = ({'0.125':'1/8', '0.25':'1/4', '0.5':'1/2'})[raw] ?? raw;
    return Object.hasOwn(xpByCr, cr) ? cr : null;
  }
  function crOf(monster) {
    const source = monster?.statblock?.challenge;
    return [source, monster?.nd, monster?.cr, monster?.level].map(parseCr).find(cr => cr !== null) ?? null;
  }
  function monsterXp(cr, monster) {
    if (cr === null) return null;
    // ND 0 creatures without effective attacks are worth 0 XP.
    if (cr === '0' && /(?:^|\D)0\s*(?:xp|px)\b/i.test(String(monster?.statblock?.challenge ?? ''))) return 0;
    return xpByCr[cr];
  }
  function parseParty(value) {
    const s = String(value ?? '').trim();
    if (!s) return [];
    const parts = s.split(/[,;\s]+/);
    return parts.length <= 50 && parts.every(x => /^(?:[1-9]|1\d|20)$/.test(x)) ? parts.map(Number) : null;
  }
  const quantity = value => Math.max(1, Math.min(50, Math.trunc(Number(value)) || 1));
  function estimate(entries, levels) {
    const budget = Array.isArray(levels) ? thresholds[0].map((_, i) => levels.reduce((sum, level) => sum + thresholds[level - 1][i], 0)) : null;
    let base = 0, counted = 0, unknown = 0, total = 0;
    for (const entry of entries) {
      const qty = quantity(entry.qty);
      total += qty;
      if (!Number.isFinite(entry.xp)) { unknown += qty; continue; }
      base += entry.xp * qty;
      if (!entry.ignore) counted += qty;
    }
    let step = counted < 2 ? 1 : counted === 2 ? 2 : counted <= 6 ? 3 : counted <= 10 ? 4 : counted <= 14 ? 5 : 6;
    if (levels?.length && counted) step += levels.length < 3 ? 1 : levels.length >= 6 ? -1 : 0;
    const multiplier = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5][step];
    const adjusted = base * multiplier;
    const ratings = ['Fácil', 'Médio', 'Difícil', 'Mortal'];
    let rating = total && !unknown && levels?.length ? 'Abaixo de fácil' : null;
    if (rating !== null) for (let i = 0; i < budget.length; i++) if (adjusted >= budget[i]) rating = ratings[i];
    const recommendedLevel = rating === null ? null : recommendedPartyLevel(adjusted, levels.length);
    return {base, adjusted, multiplier, unknown, total, rating, budget, recommendedLevel};
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = {parseCr, crOf, monsterXp, parseParty, estimate};
    return;
  }

  const el = id => document.getElementById(id);
  const dialog = el('encounterPlanner');
  const key = 'rpg_tracker_encounters_v1';
  const fmt = value => Number(value).toLocaleString('pt-BR');
  const nameSort = (a,b) => a.name.localeCompare(b.name, 'pt-BR');
  const builtInFolder = 'Bestiário do sistema';
  const manualFolders = {
    base:'Base', manual_monstros_2014:'Manual dos Monstros (2014)',
    multiverso_mordenkainen:'Multiverso Mordenkainen', manual_monstros_expanded:'Manual dos Monstros — Expanded 5.5e',
  };
  let catalog = new Map(), builtIns = [], builtInLoad = null, draft = new Map(), activeId = '', presets = [];
  const make = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  function button(text, onClick, label) {
    const node = make('button', text, 'btn sm');
    node.type = 'button';
    if (label) node.setAttribute('aria-label', label);
    node.addEventListener('click', onClick);
    return node;
  }
  const notify = text => { el('encounterFeedback').textContent = text; };
  const folderOf = monster => monster?.encounterSource || monster?.folder || monster?.pasta || 'base';
  function folderNames() {
    const names = {...manualFolders};
    try {
      for (const folder of JSON.parse(localStorage.getItem('rpg_monstros_pastas') || '[]')) names[folder.id] = folder.nome || folder.id;
    } catch (_) {}
    return names;
  }
  function refreshCatalog() {
    catalog = new Map(builtIns.map(f => [f.id, {...f, encounterSource:builtInFolder, type:'monster'}]));
    for (const f of loadAllFichas()) if (f?.type === 'monster' && typeof f.name === 'string') catalog.set(f.id,f);
    const select = el('encounterCollection'), previous = select.value, names = folderNames();
    select.replaceChildren(new Option('Todas as coleções', ''));
    const folders = [...new Set([...catalog.values()].map(folderOf))].sort((a,b) => (names[a] || a).localeCompare(names[b] || b, 'pt-BR'));
    folders.forEach(folder => select.add(new Option(names[folder] || folder, folder)));
    if (folders.includes(previous)) select.value = previous;
  }
  function renderResults() {
    const list = el('encounterResults'), q = normalize(el('encounterSearch').value);
    const names = folderNames(), collection = el('encounterCollection').value;
    const hits = [...catalog.values()].filter(f => (!collection || folderOf(f) === collection) &&
      normalize(f.name + ' ' + (names[folderOf(f)] || folderOf(f))).includes(q)).sort(nameSort);
    const rows = hits.slice(0, 40).map(f => {
      const row = make('div', null, 'encounter-row'), cr = crOf(f);
      row.append(make('strong', f.name), make('small', (names[folderOf(f)] || folderOf(f)) + ' · ND ' + (cr ?? 'não informado')),
        button('Adicionar', () => {
          const existing = draft.get(f.id);
          draft.set(f.id, existing ? {...existing, qty:quantity(existing.qty + 1)} : {id:f.id, name:f.name, cr, qty:1, ignore:false});
          renderDraft();
        }, 'Adicionar ' + f.name));
      return row;
    });
    if (!hits.length) rows.push(make('p', 'Nenhum monstro encontrado.', 'report-muted'));
    if (hits.length > 40) rows.push(make('p', fmt(hits.length) + ' resultados. Refine a busca para ver os demais.', 'report-muted'));
    list.replaceChildren(...rows);
  }
  function refreshEstimate() {
    const levels = parseParty(el('encounterParty').value);
    const result = estimate([...draft.values()].map(item => ({...item, xp:monsterXp(item.cr, catalog.get(item.id))})), levels);
    const bits = !result.total ? ['Adicione inimigos para calcular a dificuldade.'] : [fmt(result.total) + ' inimigo(s)'];
    if (result.total) {
      if (result.unknown) bits.push(fmt(result.unknown) + ' sem ND válido. Informe o ND para concluir.');
      else if (levels?.length) {
        const group = levels.length === 1 ? '1 jogador' : fmt(levels.length) + ' jogadores';
        const level = result.recommendedLevel;
        const recommendation = level === '>20'
          ? 'ND do combate: acima de 20 (estimado). O combate supera a faixa recomendada para ' + group + ' no nível 20.'
          : 'ND do combate: ' + level + ' (estimado). Recomendado para ' + group + ' de nível ' + level + '.';
        bits.unshift(recommendation, 'Para seu grupo: ' + result.rating);
      }
      else bits.push(levels === null ? 'Informe níveis válidos (1 a 20).' : 'Informe os níveis do grupo para calcular a dificuldade.');
    }
    if (levels?.length) bits.push(fmt(levels.length) + (levels.length === 1 ? ' jogador' : ' jogadores'));
    if (result.total > 50) bits.push('Máximo de 50 inimigos por adição ao tracker.');
    el('encounterDifficulty').textContent = bits.filter(Boolean).join(' · ');
    el('startEncounter').disabled = !result.total || result.total > 50 || [...draft.keys()].some(id => !catalog.has(id));
    el('saveEncounter').disabled = !result.total;
    return result;
  }
  function renderDraft() {
    const list = el('encounterSelected');
    const rows = [...draft.values()].map(item => {
      const row = make('div', null, 'encounter-row'), grid = make('div', null, 'encounter-row-grid');
      const qty = make('input'), cr = make('select'), ignore = make('input');
      qty.type = 'number'; qty.min = '1'; qty.max = '50'; qty.value = item.qty;
      qty.setAttribute('aria-label', 'Quantidade de ' + item.name);
      qty.addEventListener('input', () => { item.qty = quantity(qty.value); refreshEstimate(); });
      qty.addEventListener('change', () => { qty.value = item.qty; });
      cr.setAttribute('aria-label', 'ND de ' + item.name);
      cr.append(new Option('Sem ND', ''));
      Object.keys(xpByCr).sort((a,b) => { const value = k => k.includes('/') ? 1 / Number(k.slice(2)) : Number(k); return value(a)-value(b); })
        .forEach(value => cr.append(new Option(value,value)));
      cr.value = item.cr ?? '';
      cr.addEventListener('change', () => { item.cr = cr.value || null; refreshEstimate(); });
      ignore.type = 'checkbox'; ignore.checked = item.ignore;
      ignore.addEventListener('change', () => { item.ignore = ignore.checked; refreshEstimate(); });
      const qtyLabel = make('label','Quantidade'), crLabel = make('label','ND'), ignoreLabel = make('label');
      qtyLabel.append(qty); crLabel.append(cr); ignoreLabel.append(ignore, 'Não contar no multiplicador');
      grid.append(qtyLabel,crLabel);
      row.append(make('strong',item.name));
      if (!catalog.has(item.id)) row.append(make('small','Ficha indisponível neste navegador. Reimporte o bestiário para usar.'));
      row.append(grid, ignoreLabel, button('Remover', () => { draft.delete(item.id); renderDraft(); }, 'Remover ' + item.name));
      return row;
    });
    list.replaceChildren(...(rows.length ? rows : [make('p','Nenhum inimigo selecionado.','report-muted')]));
    refreshEstimate();
  }

  function refreshPresets() {
    const select = el('encounterPresets');
    select.replaceChildren(new Option('Novo encontro',''));
    for (const p of [...presets].sort(nameSort)) select.add(new Option(p.name, p.id));
    select.value = activeId;
    el('deleteEncounter').hidden = !activeId;
  }
  function readPresets() {
    const data = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(data) ? data.filter(p => typeof p?.name === 'string' && typeof p.id === 'string' && Array.isArray(p.entries)) : [];
  }
  function persist(next) {
    try { localStorage.setItem(key, JSON.stringify(next)); } catch (_) { notify('Não foi possível salvar neste navegador.'); return false; }
    presets = next;
    return true;
  }
  function useCurrentParty() {
    const players = combatants.filter(c => c.type === 'player');
    const levels = players.map(c => String(c.advancedLevel ?? c.fichaLevel ?? ''));
    if (!levels.length || levels.some(level => !/^(?:[1-9]|1\d|20)$/.test(level))) return false;
    el('encounterParty').value = levels.join(', ');
    return true;
  }
  function setPreset(id) {
    const p = presets.find(entry => entry.id === id);
    activeId = p?.id || '';
    const entries = (p?.entries || []).filter(item => typeof item?.id === 'string').map(item => ({
      id:item.id, name:String(item.name ?? item.id), cr:parseCr(item.cr), qty:quantity(item.qty), ignore:!!item.ignore,
    }));
    draft = new Map(entries.map(item => [item.id, item]));
    el('encounterName').value = p?.name || '';
    el('encounterParty').value = p?.party || '';
    if (!p) useCurrentParty();
    notify('');
    refreshPresets(); renderDraft();
  }
  el('openEncounterPlanner').addEventListener('click', () => {
    try { presets = readPresets(); } catch (_) { presets = []; }
    if (activeId && !presets.some(p => p.id === activeId)) activeId = '';
    refreshCatalog(); refreshPresets(); renderResults(); renderDraft();
    if (!el('encounterParty').value) { useCurrentParty(); refreshEstimate(); }
    notify('');
    dialog.showModal();
    if (!builtInLoad) builtInLoad = fetch('../data/inimigos.json').then(response => {
      if (!response.ok) throw Error('bestiário indisponível');
      return response.json();
    }).then(data => {
      builtIns = Array.isArray(data.monstros) ? data.monstros : [];
      refreshCatalog(); renderResults(); renderDraft();
    }).catch(() => { builtInLoad = null; notify('O bestiário padrão não carregou. As coleções locais continuam disponíveis.'); });
  });
  el('encounterPresets').addEventListener('change', () => setPreset(el('encounterPresets').value));
  el('encounterSearch').addEventListener('input', renderResults);
  el('encounterCollection').addEventListener('change', renderResults);
  el('encounterParty').addEventListener('input', refreshEstimate);
  el('encounterUseParty').addEventListener('click', () => {
    notify(useCurrentParty() ? 'Grupo copiado do tracker.' : 'Adicione jogadores com nível 1 a 20 no tracker ou digite os níveis aqui.');
    refreshEstimate();
  });
  el('saveEncounter').addEventListener('click', () => {
    const name = el('encounterName').value.trim();
    if (!name || !draft.size) { notify('Informe um nome e adicione inimigos para salvar.'); el('encounterName').focus(); return; }
    const id = activeId || uid();
    const next = [...presets.filter(p => p.id !== id), {id, name, party:el('encounterParty').value, entries:[...draft.values()]}];
    if (persist(next)) { activeId = id; refreshPresets(); notify('Encontro salvo neste navegador.'); }
  });
  el('deleteEncounter').addEventListener('click', () => {
    if (activeId && confirm('Excluir este encontro salvo? O combate atual não será alterado.') && persist(presets.filter(p => p.id !== activeId))) {
      setPreset(''); notify('Encontro excluído.');
    }
  });
  el('startEncounter').addEventListener('click', () => {
    const result = refreshEstimate();
    if (!result.total || result.total > 50 || [...draft.keys()].some(id => !catalog.has(id))) return;
    if (combatants.length && !confirm('Adicionar ' + result.total + ' inimigo(s) ao combate atual, sem remover ninguém?')) return;
    // Register only the selected default sheets not already in the user's bestiary,
    // so movement, abilities and inspection use the same fichaId path as normal imports.
    const available = loadAllFichas();
    const ids = new Set(available.map(f => f.id));
    const missing = [...draft.keys()].filter(id => !ids.has(id)).map(id => {
      const {encounterSource, ...sheet} = catalog.get(id);
      return {...sheet, folder:sheet.folder || 'base'};
    });
    if (missing.length) {
      try { localStorage.setItem('rpg_fichas_v1', JSON.stringify([...available, ...missing])); }
      catch (_) { notify('Não foi possível registrar as fichas padrão no bestiário. Nenhum inimigo foi adicionado.'); return; }
    }
    for (const item of draft.values()) {
      const f = catalog.get(item.id);
      for (let i = 0; i < item.qty; i++) appendFichaCombatant(f,'monster');
    }
    render(); dialog.close();
  });
  el('closeEncounter').addEventListener('click', () => dialog.close());
  // The tracker hotkey n advances a round. Don't let it operate behind this dialog.
  dialog.addEventListener('keydown', e => { if (e.key.toLowerCase() === 'n') e.stopPropagation(); });
}());

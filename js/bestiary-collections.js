/* Coleções locais: o código é público, os arquivos dos livros pertencem ao usuário. */
(function(){
  'use strict';
  const schema='rpg-systema-bestiario-v1';
  const folders=[
    {id:'manual_monstros_expanded',nome:'Manual dos Monstros — Expanded 5.5e',collection:true},
    {id:'multiverso_mordenkainen',nome:'Multiverso Mordenkainen',collection:true},
    {id:'manual_monstros_2014',nome:'Manual dos Monstros — 5e (2014)',collection:true}
  ];
  const allowed=new Set(folders.map(f=>f.id));
  const keys=['ca','hpmax','hpcur','vel','init'];
  const sizes=new Set(['Miúdo','Pequeno','Médio','Grande','Enorme','Imenso']);
  function ensureFolders(list,requiredIds=[]){
    const next=Array.isArray(list)?list.filter(f=>f&&typeof f.id==='string'&&typeof f.nome==='string'):folders.map(f=>({...f}));
    if(!next.some(x=>x.id==='base'))next.unshift({id:'base',nome:'Base'});
    const required=new Set(requiredIds);
    for(const folder of folders)if(required.has(folder.id)&&!next.some(x=>x.id===folder.id))next.push({...folder});
    return next;
  }
  function validate(pack){
    if(!pack||pack.schema!==schema||!Array.isArray(pack.monstros)||!pack.monstros.length)throw Error('Pacote de coleção inválido.');
    const ids=new Set(),counts={};
    for(const m of pack.monstros){
      if(!m||typeof m.id!=='string'||!allowed.has(m.folder)||!m.id.startsWith(m.folder+'-')||!/^[a-z0-9_-]+$/.test(m.id)||ids.has(m.id)||typeof m.name!=='string'||!m.name.trim()||m.type!=='monster'||!sizes.has(m.tamanho))throw Error('Registro inválido ou duplicado: '+String(m?.name||'sem nome'));
      if(!Array.isArray(m.attrs)||m.attrs.length!==6||m.attrs.some(a=>!Number.isInteger(a.val)||a.val<0||a.val>30)||!Array.isArray(m.combat)||keys.some(k=>!m.combat.some(c=>c.id===k))||!Array.isArray(m.habilidades)||!Array.isArray(m.spells)||!Array.isArray(m.equipment))throw Error('Ficha incompleta: '+m.name);
      const number=k=>m.combat.find(c=>c.id===k)?.val;
      if(!Number.isInteger(number('ca'))||!Number.isInteger(number('hpmax'))||number('hpmax')<1||!Number.isInteger(number('hpcur'))||!Number.isInteger(number('init'))||typeof number('vel')!=='string')throw Error('Estatísticas inválidas: '+m.name);
      if(!m.statblock?.source||!Number.isInteger(m.statblock?.page)||m.statblock.page<1)throw Error('Fonte ausente: '+m.name);
      ids.add(m.id);counts[m.folder]=(counts[m.folder]||0)+1;
    }
    return counts;
  }
  // Version 2 also updates descriptions only when their source fingerprint matches.
  // Avoid duplicating the full English text in (globalThis.RPGStorage||localStorage).
  function textHash(s){
    let h=2166136261;
    for(const ch of String(s??''))h=Math.imul(h^ch.codePointAt(0),16777619)>>>0;
    return h.toString(16).padStart(8,'0');
  }
  function cleanLocalization(row){
    for(const h of row.habilidades||[])delete h.descOriginalHash;
    return row;
  }
  // IDs, statistics, custom edits and IndexedDB portraits are preserved.
  function applyLocalization(old,incoming){
    if(old.type!=='monster'||old.folder!==incoming.folder||old.statblock?.source!==incoming.statblock?.source||old.statblock?.page!==incoming.statblock?.page)return old;
    const row=JSON.parse(JSON.stringify(old));
    let changed=false;
    function update(target,source,key){
      if(typeof source?.[key+'Original']!=='string'||typeof source[key]!=='string'||target[key]!==source[key+'Original']||target[key]===source[key])return;
      target[key+'Original']=source[key+'Original'];target[key]=source[key];changed=true;
    }
    for(const k of ['name','race','alignment'])update(row,incoming,k);
    const abilities=new Map(incoming.habilidades.map(h=>[h.id,h]));
    for(const h of row.habilidades||[]){
      const source=abilities.get(h.id);if(!source)continue;
      update(h,source,'name');
      const sameDescription=h.desc===source.desc||!!(source.descOriginalHash&&textHash(h.desc)===source.descOriginalHash);
      if(sameDescription&&!h.area&&source.area?.forma&&source.alcance?.tipo){
        for(const k of ['area','alcance','geometriaStatus','trajetoria'])if(source[k]!==undefined)h[k]=JSON.parse(JSON.stringify(source[k]));
        changed=true;
      }
      if(typeof source.desc==='string'&&source.descOriginalHash&&textHash(h.desc)===source.descOriginalHash&&h.desc!==source.desc){
        h.desc=source.desc;changed=true;
      }
    }
    for(const e of row.equipment||[]){
      const matches=incoming.equipment.filter(x=>x.nameOriginal===e.name);
      if(matches.length===1)update(e,matches[0],'name');
    }
    return changed?row:old;
  }
  function merge(pack,existing,oldFolders){
    const counts=validate(pack),list=Array.isArray(existing)?existing.slice():[],index=new Map(list.map((m,i)=>[m.id,i]));
    let added=0,skipped=0,updated=0;
    const localized=pack.localization?.locale==='pt-BR'&&[1,2].includes(pack.localization?.version);
    for(const m of pack.monstros){
      if(index.has(m.id)){const i=index.get(m.id),next=localized?applyLocalization(list[i],m):list[i];if(next!==list[i]){list[i]=next;updated++;}else skipped++;continue;}
      const row=cleanLocalization(JSON.parse(JSON.stringify(m)));
      // Keep the structured mechanics and provenance in (globalThis.RPGStorage||localStorage), not duplicate raw source text.
      if(row.statblock)delete row.statblock.originalText;
      index.set(row.id,list.length);list.push(row);added++;
    }
    return {list,folders:ensureFolders(oldFolders,Object.keys(counts)),added,skipped,updated,counts};
  }
  function importLocal(pack,storage=(globalThis.RPGStorage||localStorage)){
    let original=storage.getItem('rpg_fichas_v1'),originalFolders=storage.getItem('rpg_monstros_pastas');
    const result=merge(pack,JSON.parse(original||'[]'),JSON.parse(originalFolders||'null'));
    if(typeof storage.commit==='function')return storage.commit([['rpg_fichas_v1',JSON.stringify(result.list)],['rpg_monstros_pastas',JSON.stringify(result.folders)]],[['rpg_fichas_v1',original],['rpg_monstros_pastas',originalFolders]]).then(()=>result);
    // Write the large collection first; if it exceeds browser quota, no existing data is replaced.
    storage.setItem('rpg_fichas_v1',JSON.stringify(result.list));
    try{storage.setItem('rpg_monstros_pastas',JSON.stringify(result.folders));}
    catch(e){if(original===null)storage.removeItem('rpg_fichas_v1');else storage.setItem('rpg_fichas_v1',original);throw e;}
    return result;
  }
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function sourceHtml(m){
    const s=m.statblock;if(!s)return '';
    const fields=[['Fonte',s.source+' · página PDF '+s.page],['Tipo original',s.originalType],['CA original',s.armor],['Dados de vida',s.hitPoints],['Deslocamento original',s.speed],['Iniciativa original',s.initiative],['Nível de desafio',s.challenge],['Salvaguardas',s.saves],['Perícias',s.skills],['Vulnerabilidades',s.vulnerabilities],['Resistências',s.resistances],['Imunidades',s.immunities],['Imunidades a condições',s.conditionImmunities],['Sentidos',s.senses],['Idiomas',s.languages],['Equipamento original',s.gear],['Modificadores de salvaguarda',s.savingThrowModifiers?Object.entries(s.savingThrowModifiers).map(([k,v])=>k+' '+v).join(', '):''],['Conjuração da fonte',s.spellcastingText]];
    return '<div class="dnd-section"><div class="dnd-section-title">Dados da fonte</div>'+fields.filter(x=>x[1]).map(([k,v])=>'<div class="dnd-desc-item"><strong>'+esc(k)+':</strong> '+esc(v)+'</div>').join('')+(s.audit?.length?'<p class="loadout-empty">Atenção: importação do livro. Revise a página original quando indicado no relatório de extração.</p>':'')+'</div>';
  }
  window.RPGMonsterCollections={schema,folders,ensureFolders,validate,merge,importLocal,sourceHtml,esc};
})();

/* Editor de equipamentos e grimório do bestiário: sem geração aleatória. */
(function(){
  const el=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const circle=l=>Number(l)?Number(l)+'º nível':'Truques';
  const group=spells=>Array.from({length:10},(_,i)=>({i,list:spells.map((s,index)=>({s,index})).filter(x=>Number(x.s.level||0)===i)})).filter(x=>x.list.length);
  const itemList=items=>items.map((s,i)=>`<div class="monster-loadout-row"><span><strong>${esc(s.name)}</strong><small>${esc(s.cat||'Item')} · ${esc(s.weight||0)} kg</small></span><label>Qtd. <input aria-label="Quantidade de ${esc(s.name)}" type="number" min="1" value="${esc(s.qty||1)}" onchange="MonsterLoadout.qty(${i},this.value)"></label><label><input type="checkbox" ${s.equipped!==false?'checked':''} onchange="MonsterLoadout.equip(${i},this.checked)"> Equipado</label><button type="button" class="btn xs" onclick="MonsterLoadout.remove('item',${i})">Remover</button></div>`).join('');
  const spellsHtml=(spells,editable)=>group(spells).map(({i,list})=>`<details class="monster-spell-folder" open><summary>${circle(i)} · ${list.length}</summary>${list.map(({s,index})=>`<div class="monster-loadout-row"><span><strong>${esc(s.name)}</strong><small>${esc([s.school,s.cast,s.range,s.aoe,s.duration].filter(Boolean).join(' · '))}</small></span><button class="btn xs" type="button" onclick="MonsterLoadout.inspect(${index},${editable})">Inspecionar</button>${editable?`<button class="btn xs" type="button" onclick="MonsterLoadout.remove('spell',${index})">Remover</button>`:''}</div>`).join('')}</details>`).join('');
  function renderEditor(){
    const root=el('monsterLoadoutEditor');if(!root)return;
    root.innerHTML=`<section class="monster-loadout"><div class="monster-loadout-head"><h4 class="section-title">Equipamentos</h4><button class="btn sm" type="button" onclick="MonsterLoadout.open('item')">+ Importar do glossário</button><button class="btn sm" type="button" onclick="MonsterLoadout.manual('item')">+ Personalizado</button></div>${itemList(equipamentosTemporarios)||'<p class="loadout-empty">Nenhum equipamento.</p>'}</section>
      <section class="monster-loadout"><div class="monster-loadout-head"><h4 class="section-title">Magias conhecidas</h4><button class="btn sm" type="button" onclick="MonsterLoadout.open('spell')">+ Importar do glossário</button><button class="btn sm" type="button" onclick="MonsterLoadout.manual('spell')">+ Personalizada</button></div>${spellsHtml(magiasTemporarias,true)||'<p class="loadout-empty">Nenhuma magia cadastrada.</p>'}</section>`;
  }
  function readHtml(m){
    const items=m.equipment||[],spells=m.spells||[];
    return `<div class="dnd-section"><div class="dnd-section-title">Equipamentos</div>${items.map(s=>`<div class="dnd-desc-item"><strong>${esc(s.name)}</strong> × ${esc(s.qty||1)} · ${s.equipped===false?'Guardado':'Equipado'}${s.desc?' — '+esc(s.desc):''}</div>`).join('')||'<p class="loadout-empty">Nenhum equipamento.</p>'}</div>
      <div class="dnd-section"><div class="dnd-section-title">Magias conhecidas</div>${spellsHtml(spells,false)||'<p class="loadout-empty">Nenhuma magia cadastrada.</p>'}</div>`;
  }
  function dirty(){marcarComoAlterado();renderEditor();}
  function remove(type,i){if(!confirm('Remover este registro?'))return;(type==='item'?equipamentosTemporarios:magiasTemporarias).splice(i,1);dirty();}
  function qty(i,v){if(equipamentosTemporarios[i]){equipamentosTemporarios[i].qty=Math.max(1,Math.trunc(Number(v)||1));dirty();}}
  function equip(i,v){if(equipamentosTemporarios[i]){equipamentosTemporarios[i].equipped=v;dirty();}}
  let request=0,kind='',entries=[],draft=null;
  async function open(type){
    const id=++request;kind=type;draft=el('creatorForm');entries=[];
    el('monsterCatalogTitle').textContent=type==='item'?'Importar equipamentos':'Importar magias';
    el('monsterCatalogSearch').value='';el('monsterCatalogFilter').innerHTML='<option value="">Todos</option>';
    el('monsterCatalogList').textContent='Carregando glossário…';el('monsterCatalogModal').showModal();
    try{const data=await(type==='item'?RPGCatalogo.getItens():RPGCatalogo.getMagias());
      if(id!==request||!el('monsterCatalogModal').open||el('creatorForm')!==draft)return;
      entries=data;
      el('monsterCatalogFilter').innerHTML='<option value="">Todos</option>'+(type==='spell'?Array.from({length:10},(_,i)=>`<option value="${i}">${circle(i)}</option>`).join(''):[...new Set(data.map(s=>s.categoria))].map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join(''));
      renderCatalog();
    }catch(e){el('monsterCatalogList').textContent='Não foi possível carregar o glossário.';}
  }
  function renderCatalog(){
    const q=RPGCaster.norm(el('monsterCatalogSearch').value),f=el('monsterCatalogFilter').value;
    const hits=entries.filter(s=>RPGCaster.norm(s.nome).includes(q)&&(!f||String(kind==='spell'?s.nivel:s.categoria)===f));
    el('monsterCatalogList').innerHTML=hits.slice(0,100).map(s=>{const i=entries.indexOf(s),exists=kind==='spell'&&magiasTemporarias.some(x=>x.catalogId===s.id||RPGCaster.norm(x.name)===RPGCaster.norm(s.nome)&&Number(x.level||0)===Number(s.nivel||0));
      return `<div class="monster-loadout-row"><span><strong>${esc(s.nome)}</strong><small>${esc(kind==='spell'?circle(s.nivel)+' · '+RPGCatalogo.formatRange(s.alcance):s.categoria)}</small></span><button type="button" class="btn xs" ${exists?'disabled':''} onclick="MonsterLoadout.add(${i})">${exists?'Importada':'Importar'}</button></div>`;}).join('')+(hits.length>100?'<p>Mostrando 100 resultados. Refine a pesquisa.</p>':'')||'Nenhum resultado.';
  }
  function add(i){
    if(el('creatorForm')!==draft||!entries[i])return;
    const s=entries[i];
    if(kind==='item'){const old=equipamentosTemporarios.find(x=>x.catalogId===s.id);if(old)old.qty=(Number(old.qty)||1)+1;else equipamentosTemporarios.push(RPGCaster.toItem(s));}
    else {if(magiasTemporarias.some(x=>x.catalogId===s.id||RPGCaster.norm(x.name)===RPGCaster.norm(s.nome)&&Number(x.level||0)===Number(s.nivel||0)))return;magiasTemporarias.push(RPGCaster.toSpell(s));}
    dirty();renderCatalog();
  }
  let manualKind='';
  function manual(type){
    manualKind=type;draft=el('creatorForm');el('monsterManualTitle').textContent=type==='item'?'Equipamento personalizado':'Magia personalizada';
    el('monsterManualFields').innerHTML=type==='item'?'<label>Categoria<input id="monsterManualCat" value="Equipamento"></label><label>Peso (kg)<input id="monsterManualWeight" type="number" min="0" step="any" value="0"></label><label>Quantidade<input id="monsterManualQty" type="number" min="1" value="1"></label>':'<label>Nível<input id="monsterManualLevel" type="number" min="0" max="9" value="0"></label><label>Escola<input id="monsterManualSchool"></label><label>Conjuração<input id="monsterManualCast"></label><label>Alcance<input id="monsterManualRange"></label><label>Área<input id="monsterManualArea"></label><label>Duração<input id="monsterManualDuration"></label>';
    el('monsterManualName').value='';el('monsterManualDesc').value='';el('monsterManualModal').showModal();
  }
  function saveManual(){
    if(el('creatorForm')!==draft)return;
    const name=el('monsterManualName').value.trim(),desc=el('monsterManualDesc').value.trim();if(!name){el('monsterManualName').focus();return;}
    if(manualKind==='item')equipamentosTemporarios.push({name,desc,cat:el('monsterManualCat').value,weight:Math.max(0,Number(el('monsterManualWeight').value)||0),qty:Math.max(1,Math.trunc(Number(el('monsterManualQty').value)||1)),equipped:true});
    else magiasTemporarias.push({name,desc,manualDescription:true,level:Math.max(0,Math.min(9,Math.trunc(Number(el('monsterManualLevel').value)||0))),school:el('monsterManualSchool').value,cast:el('monsterManualCast').value,range:el('monsterManualRange').value,aoe:el('monsterManualArea').value,duration:el('monsterManualDuration').value});
    el('monsterManualModal').close();dirty();
  }
  let inspectVersion=0;
  async function inspect(i,editable){
    const m=monstros.find(x=>x.id===monsterSelecionadoId),s=(editable?magiasTemporarias:m?.spells||[])[i];if(!s)return;
    const ver=++inspectVersion;
    el('monsterInspectTitle').textContent=s.name;el('monsterInspectMeta').textContent=[circle(s.level),s.school,s.cast,s.range,s.aoe,s.duration].filter(Boolean).join(' · ');el('monsterInspectBody').textContent=s.desc||s.descricaoCompleta||'Sem descrição.';el('monsterInspectModal').showModal();
    if(s.manualDescription)return;
    try{const list=await RPGCatalogo.getMagias(),sp=list.find(x=>x.id===s.catalogId)||list.filter(x=>RPGCaster.norm(x.nome)===RPGCaster.norm(s.name)&&Number(x.nivel)===Number(s.level||0)).reduce((a,x)=>a===undefined?x:null,undefined);if(sp&&ver===inspectVersion&&el('monsterInspectModal').open)el('monsterInspectBody').textContent=RPGCatalogo.formatSpellDescription(sp);}catch(e){}
  }
  window.MonsterLoadout={renderEditor,readHtml,remove,qty,equip,open,renderCatalog,add,manual,saveManual,inspect};
})();
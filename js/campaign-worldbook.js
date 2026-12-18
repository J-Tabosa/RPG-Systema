/* Campaign worldbook: campaign-local data, never changes session or character records. */
(function(root){
'use strict';
const schema={
 quests:{label:'Quests',icon:'ti-flag',single:'quest',hint:'Organize objetivos, recompensas e o progresso das missões.',fields:[['nome','Título'],['status','Status',['Disponível','Em andamento','Concluída','Fracassada']],['tipo','Tipo',['Principal','Secundária','Pessoal']],['objetivo','Objetivo','area'],['recompensa','Recompensa'],['notas','Anotações','area']]},
 eventos:{label:'Eventos',icon:'ti-calendar-event',single:'evento',hint:'Rumores e acontecimentos opcionais.'},
 atlas:{label:'Atlas Mundial',icon:'ti-map',single:'local',hint:'Construa seu mundo conectando cidades, regiões e áreas por direção.',fields:[['nome','Nome do local'],['tipo','Tipo',['Cidade','Região','Vila','Masmorra','Ponto de interesse','Outro']],['regiao','Região / território'],['notas','Descrição','area']]},
 diario:{label:'Diário da Campanha',icon:'ti-book',single:'registro',hint:'Registre os acontecimentos da campanha em ordem cronológica.',fields:[['nome','Título'],['data','Data no universo'],['sessao','Sessão / capítulo'],['horario','Horário (HH:MM)'],['notas','Acontecimentos','area']]},
 npcs:{label:'NPCs e Grupos',icon:'ti-users',single:'registro',hint:'Organize personagens, organizações, facções e suas relações.',fields:[['nome','Nome'],['tipo','Tipo',['NPC','Grupo','Facção','Organização']],['relacao','Relação',['Aliado','Neutro','Hostil','Desconhecido']],['local','Localização'],['grupo','Afiliação / grupo'],['notas','Descrição e relações','area']]},
 base:{label:'Base',icon:'ti-home-2',single:'base',hint:'Base de operações'},
 bestiario:{label:'Bestiário',icon:'ti-skull',single:'criatura',hint:'Catálogo de criaturas desta campanha, incluindo ameaças vinculadas aos capítulos.'}
};
const array=x=>Array.isArray(x)?x:[];
function dataFor(c){const w=c?.worldbook;return w&&typeof w==='object'&&!Array.isArray(w)?w:{};}
function collectBestiary(c,fichas){
 const ids=new Set(array(dataFor(c).bestiario).filter(x=>typeof x==='string'));for(const n of array(dataFor(c).atlasNodes||dataFor(c).atlas)){for(const id of array(n.encontros))ids.add(id);for(const p of array(n.pontosInteresse))for(const id of array(p.encontros))ids.add(id);}
 for(const key of ['quests','eventos'])for(const q of array(dataFor(c)[key]))for(const id of array(q.monstrosVinculados))ids.add(id);
 for(const s of array(c?.sessoes))for(const id of array(s?.monstrosVinculados))ids.add(id);
 return array(fichas).filter(f=>f&&f.type==='monster'&&ids.has(f.id));
}
function normalize(c){
 const old=dataFor(c),out={};
 for(const key of ['quests','eventos','atlas','diario','npcs'])out[key]=array(old[key]).filter(x=>x&&typeof x==='object'&&typeof x.id==='string'&&typeof x.nome==='string');
 out.bestiario=[...new Set(array(old.bestiario).filter(x=>typeof x==='string'))];
 return {...old,...out};
}
// Keep the same folder IDs and display names as Monstropedia, including custom folders.
function monsterFolders(fichas,folders,query=''){
 const map=new Map(),norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR'),q=norm(query).trim();
 for(const f of array(folders))if(f&&typeof f.id==='string'&&typeof f.nome==='string'&&!map.has(f.id))map.set(f.id,{id:f.id,nome:f.nome,monsters:[]});
 if(!map.has('base'))map.set('base',{id:'base',nome:'Base',monsters:[]});
 const seen=new Set();
 for(const f of array(fichas)){if(!f||f.type!=='monster'||typeof f.id!=='string'||seen.has(f.id))continue;seen.add(f.id);
   const id=typeof f.folder==='string'&&f.folder?f.folder:'base';
   if(!map.has(id))map.set(id,{id,nome:id,monsters:[]});
   map.get(id).monsters.push(f);
 }
 return [...map.values()].map(g=>({...g,total:g.monsters.length,monsters:g.monsters.filter(f=>!q||[f.name,f.nome,f.nameOriginal].some(v=>norm(v).includes(q)))})).filter(g=>!q||g.monsters.length);
}
function atlasKey(id){return 'campaign-atlas:'+id;}
if(typeof module!=='undefined'&&module.exports){module.exports={normalize,collectBestiary,atlasKey,monsterFolders};return;}
let bestiarySort='name',bestiaryLocation='';const journalSync=new Set();
let portraitObserver=null,disposeAtlas=null,peopleView=null,disposeQuests=null,disposeBase=null;
let current=null,active='sessoes',host=null,workspace=null,content=null,nav=null,version=0,query='',filter='Todos';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function button(label,fn,icon,cls='btn sm'){const b=el('button',cls);b.type='button';if(icon){const i=el('i','ti '+icon);i.setAttribute('aria-hidden','true');b.append(i,document.createTextNode(' '));}b.append(document.createTextNode(label));b.addEventListener('click',fn);return b;}
function persist(next){
 if(!current||getCampanhaAtiva()!==current)return false;
 const old=current.worldbook;current.worldbook=next;
 try{saveCampanhas();return true;}catch(e){if(old===undefined)delete current.worldbook;else current.worldbook=old;toast('Não foi possível salvar. Verifique o espaço de armazenamento.');return false;}
}
function change(key,items){return persist({...normalize(current),[key]:items});}
function records(key){return normalize(current)[key];}
function reset(){disposeQuests?.();disposeQuests=null;peopleView?.dispose();peopleView=null;disposeAtlas?.();disposeAtlas=null;disposeBase?.();disposeBase=null;portraitObserver?.disconnect();portraitObserver=null;current=null;active='sessoes';query='';filter='Todos';version++;}
function selectTab(key){active=key;query='';filter='Todos';render();}
function editNPC(c,id){
 if(current!==c||!host?.isConnected)return;
 if(active!=='npcs')selectTab('npcs');
 peopleView?.editNPC(id);
}
function mount(c){
 if(current?.id!==c.id){active='sessoes';query='';filter='Todos';}
 current=c;host=document.getElementById('campaignWorldbook');workspace=document.getElementById('campaignSessionWorkspace');
 if(!host||!workspace)return;
 nav=el('nav','worldbook-nav');nav.setAttribute('aria-label','Ferramentas da campanha');
 for(const [key,label,icon] of [['sessoes','Sessões','ti-folders'],...Object.entries(schema).map(([k,v])=>[k,v.label,v.icon])]){
   const b=button(label,()=>selectTab(key),icon,'worldbook-tab');b.dataset.worldTab=key;nav.append(b);
 }
 content=el('section','worldbook-content');content.setAttribute('aria-label','Conteúdo da campanha');
 host.replaceChildren(nav,content);render();
}
function render(){
 if(!current||!host?.isConnected)return;
 disposeQuests?.();disposeQuests=null;peopleView?.dispose();peopleView=null;disposeAtlas?.();disposeAtlas=null;disposeBase?.();disposeBase=null;
 portraitObserver?.disconnect();portraitObserver=null;
 const ticket=++version;workspace.hidden=active!=='sessoes';content.hidden=active==='sessoes';
 for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.worldTab===active));
 content.classList.toggle('worldbook-atlas-view',active==='atlas');
 content.replaceChildren();
 if(active==='sessoes')return;
 if(active==='atlas'){disposeAtlas=root.CampaignAtlas.mount(content,current,persist);return;}
 if(active==='npcs'){peopleView=root.CampaignPeople.mount(content,current,persist);return;}
 if(active==='quests'){disposeQuests=root.CampaignQuests.mount(content,current,persist);return;}
 if(active==='eventos'){disposeQuests=root.CampaignQuests.mountEvents(content,current,persist);return;}
 if(active==='resumo'){
   content.append(el('h3','','Descrição e resumo da campanha'));
   const t=el('textarea','worldbook-summary');t.value=current.descricao||'';t.placeholder='Premissa, regras da casa e história base da campanha…';
   t.setAttribute('aria-label','Descrição da campanha');
   t.addEventListener('change',()=>{const old=current.descricao;current.descricao=t.value;try{saveCampanhas();toast('Resumo salvo.');}catch(e){current.descricao=old;t.value=old||'';toast('Não foi possível salvar o resumo.');}});
   content.append(t);return;
 }
 if(active==='base'){disposeBase=root.CampaignBase.mount(content,current,true);return;}
 if(active==='diario'){root.CampaignCalendar.mount(content,current,render);const c=current;if(!c.worldbook?.diarioReconciliado&&!journalSync.has(c.id)){journalSync.add(c.id);void root.CampaignQoL.update(c,v=>{v.worldbook={...root.CampaignQoL.reconcileJournal(v.worldbook||{}),diarioReconciliado:true};}).then(()=>{if(current===c&&active==='diario')render();}).catch(e=>toast(e.message)).finally(()=>journalSync.delete(c.id));}}
 const key=active,cfg=schema[key],head=el('div','worldbook-head'),titles=el('div');
 titles.append(el('h3','',cfg.label),el('p','worldbook-muted',cfg.hint));head.append(titles);
 head.append(button(key==='bestiario'?'Vincular criatura':'+ Novo '+cfg.single,()=>key==='bestiario'?pickMonster():editRecord(key),key==='bestiario'?'ti-plus':null,'btn primary'));
 content.append(head);

 const controls=el('div','worldbook-controls'),search=el('input');search.type='search';search.placeholder='Pesquisar…';search.value=query;search.setAttribute('aria-label','Pesquisar '+cfg.label);
 const list=el('div','worldbook-list');
 search.addEventListener('input',()=>{query=search.value;renderList(key,list);});controls.append(search);
 if(key==='quests'||key==='npcs'){
   const sel=el('select');sel.setAttribute('aria-label','Filtrar '+cfg.label);
   for(const v of ['Todos',...(key==='quests'?cfg.fields[1][2]:cfg.fields[1][2])]){const o=el('option','',v);o.value=v;sel.append(o);}
   sel.value=filter;sel.addEventListener('change',()=>{filter=sel.value;renderList(key,list);});controls.append(sel);
 }
 if(key==='bestiario'){const order=el('select'),place=el('select');order.setAttribute('aria-label','Ordenar criaturas');for(const [v,t] of [['name','Ordem alfabética'],['nd','ND crescente'],['ndDesc','ND decrescente']]){const o=el('option','',t);o.value=v;order.append(o);}order.value=bestiarySort;order.onchange=()=>{bestiarySort=order.value;renderList(key,list);};const o=el('option','','Todas as localizações');o.value='';place.append(o);for(const n of root.CampaignAtlas.graphFor(current).nodes){const o=el('option','',n.nome);o.value=n.id;place.append(o);}place.value=bestiaryLocation;place.onchange=()=>{bestiaryLocation=place.value;renderList(key,list);};controls.append(order,place);}
 content.append(controls,list);renderList(key,list);
}
const matches=values=>values.some(x=>String(x??'').toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')));
function renderList(key,list){
 portraitObserver?.disconnect();portraitObserver=null;
 list.replaceChildren();
 list.classList.toggle('worldbook-bestiary',key==='bestiario');
 if(key==='bestiario'){
   const all=collectBestiary(current,getFichasGerais()),manual=new Set(records(key)),jobs=new Map();
   if(typeof IntersectionObserver==='function')portraitObserver=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){portraitObserver?.unobserve(e.target);const job=jobs.get(e.target);jobs.delete(e.target);job?.();}},{rootMargin:'240px'});
   const cr=f=>{const v=String(f.level??'0').split('/');return Number(v[0])/(Number(v[1])||1);};
   for(const f of all.filter(f=>matches([f.name,f.nome,f.race,f.level,...root.CampaignQoL.locations(current,f.id).map(v=>v.name)])&&(!bestiaryLocation||root.CampaignQoL.locations(current,f.id).some(v=>v.nodeId===bestiaryLocation))).sort((a,b)=>bestiarySort==='nd'?cr(a)-cr(b):bestiarySort==='ndDesc'?cr(b)-cr(a):String(a.name).localeCompare(String(b.name),'pt-BR'))){
     const card=el('article','worldbook-card creature-card'),info=el('div','creature-info'),top=el('div','creature-title');
     const name=f.name||f.nome||'Criatura';const title=el('h4','',name);title.title=name;top.append(title,el('span','worldbook-tag','ND '+(f.level??'—')));info.append(top);
     const race=el('p','worldbook-muted creature-line',f.race||'Criatura');race.title=race.textContent;info.append(race);
     const linked=array(current.sessoes).filter(s=>array(s.monstrosVinculados).includes(f.id));
     const sessions=el('p','worldbook-muted creature-line',linked.length?'Sessões: '+linked.map(s=>s.titulo||'Sessão').join(', '):'Vínculo manual');sessions.title=sessions.textContent;info.append(sessions);const places=root.CampaignQoL.locations(current,f.id);if(places.length)info.append(el('p','worldbook-muted creature-line','Habitat: '+places.map(v=>v.name).join(', ')));
     const actions=el('div','worldbook-actions creature-actions');
     actions.append(button('Ver ficha',()=>confirmarNavegacao(name,'monstros.html?'+new URLSearchParams({id:f.id,campaign:current.id})),'ti-external-link'));
     actions.append(button('Habitat',()=>root.CampaignBestiaryQoL.habitat(current,f,render),'ti-map-pin'));
     if(manual.has(f.id)){const unlink=button('×',()=>{if(confirm('Remover vínculo manual? Ameaças das sessões serão preservadas.')&&change(key,records(key).filter(id=>id!==f.id)))render();});unlink.title='Desvincular';unlink.setAttribute('aria-label','Desvincular '+name);actions.append(unlink);}
     info.append(actions);
     const thumb=el('div','creature-thumb');thumb.append(el('i','ti ti-skull'));thumb.setAttribute('aria-label','Sem imagem');
     card.append(info,thumb);list.append(card);
     // Reuse the portrait from the creature sheet; full art is a fallback.
     const load=()=>{(async()=>{let src=await loadImageFromDB(f.id);if(!RPGSecurity.image(src))src=await loadImageFromDB(f.id+'_full');if(!RPGSecurity.image(src))src=[f.characterImg,f.fullBodyImg].find(RPGSecurity.image);if(!thumb.isConnected||!RPGSecurity.image(src))return;const img=el('img');img.alt=name;img.decoding='async';img.addEventListener('load',()=>{if(thumb.isConnected){thumb.replaceChildren(img);thumb.removeAttribute('aria-label');}},{once:true});img.src=src;})().catch(()=>{});};
     if(portraitObserver){jobs.set(thumb,load);portraitObserver.observe(thumb);}else load();

   }
 }else if(key==='diario'){
   renderDiary(list,records(key).filter(r=>matches(Object.values(r))));
 }else{
   const cfg=schema[key],items=records(key).filter(r=>matches(Object.values(r))&&(filter==='Todos'||(key==='quests'?r.status:r.tipo)===filter));
   for(const r of (key==='diario'?[...items].reverse():items)){
     const card=el('article','worldbook-card'),top=el('div','worldbook-card-head');top.append(el('h4','',r.nome));
     if(r.status||r.tipo)top.append(el('span','worldbook-tag',r.status||r.tipo));card.append(top);
     for(const [field,label] of cfg.fields.slice(1)){if(field==='status'||(field==='tipo'&&!r.status)||!r[field])continue;const p=el('p','worldbook-detail');p.append(el('strong','',label+': '),document.createTextNode(r[field]));card.append(p);}
     const actions=el('div','worldbook-actions');actions.append(button('Editar',()=>editRecord(key,r),'ti-pencil'));
     if(key==='atlas'&&Number.isFinite(r.x)&&Number.isFinite(r.y))actions.append(el('span','worldbook-tag','No mapa'));
     actions.append(button('Excluir',()=>{if(confirm('Excluir '+r.nome+'?')&&change(key,records(key).filter(x=>x.id!==r.id)))render();},'ti-trash','btn sm danger'));card.append(actions);list.append(card);
   }
 }
 if(!list.children.length)list.append(el('p','worldbook-empty',query?'Nenhum resultado encontrado.':'Nenhum registro nesta seção.'));
}
function renderDiary(list,items){
 const Q=root.CampaignQoL,groups=new Map(),time=r=>r.horario||(Number.isInteger(r.horaMundo)?String(r.horaMundo%24).padStart(2,'0')+':00':String(r.data||'').match(/ · (\d{2}:\d{2})$/)?.[1]||'—');
 for(const r of items){const date=String(r.data||'Data não registrada').replace(/ · \d{2}:\d{2}$/,'');if(!groups.has(date))groups.set(date,[]);groups.get(date).push(r);}
 const wrapper=el('div','qol-diary');const dayKey=rows=>{const hs=rows.map(r=>r.horaMundo).filter(Number.isInteger);return hs.length?Math.floor(Math.min(...hs)/24):null;};
 const days=[...groups.entries()].sort((a,b)=>{const x=dayKey(a[1]),y=dayKey(b[1]);if(x!==null&&y!==null)return y-x;if(x!==null)return -1;if(y!==null)return 1;const parse=s=>{const m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);return m?Number(m[3])*10000+Number(m[2])*100+Number(m[1]):0;};return parse(b[0])-parse(a[0]);});
 for(const [date,rows] of days){const day=el('section','qol-diary-day'),label=el('header','qol-diary-date',date),body=el('div','qol-diary-entries');label.append(el('div','worldbook-muted',rows.length+' registro(s)'));day.append(label,body);
 for(const r of [...rows].sort((a,b)=>time(a).localeCompare(time(b)))){const item=el('article','qol-diary-entry');item.dataset.recordId=r.id;const main=el('div'),actions=el('div','qol-actions');main.append(root.CampaignReferences.read(el('h4'),'diario',r,'nome'));if(r.sessao||r.sessaoId)main.append(el('small','qol-diary-session','Sessão: '+(array(current.sessoes).find(s=>s.id===r.sessaoId)?.titulo||r.sessao||'Não informada')));if(r.tipo)main.append(el('span','worldbook-tag',r.tipo));if(r.recuperado)main.append(el('small','qol-diary-session','Registro recuperado de uma missão/evento anterior.'));if(r.notas)main.append(root.CampaignReferences.read(el('p'),'diario',r,'notas'));actions.append(button('Editar',()=>editRecord('diario',r),'ti-pencil'),button('Excluir',async()=>{if(await RPGDialog.confirm('Excluir este registro do diário?')&&change('diario',records('diario').filter(x=>x.id!==r.id))){try{await RPGStorage.flush();render();}catch(e){toast(e.message);}}},'ti-trash','btn sm danger'));item.append(el('time','qol-diary-time',time(r)),main,actions);body.append(item);}
 wrapper.append(day);}
 if(days.length)list.append(wrapper);
}
function dialog(title){
 const d=el('dialog','worldbook-dialog');d.append(el('h3','',title));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});return d;
}
function editRecord(key,r=null,pin=null){
 const cfg=schema[key],d=dialog((r?'Editar ':'Novo ')+cfg.single),form=el('form','worldbook-form'),inputs={};
 for(const [field,label,kind] of cfg.fields){
   const l=el('label','',label),input=Array.isArray(kind)?el('select'):el(kind==='area'?'textarea':'input');
   if(Array.isArray(kind))for(const v of kind){const o=el('option','',v);o.value=v;input.append(o);}
   else input.maxLength=kind==='area'?20000:240;
   if(field==='nome')input.required=true;
   if(r?.[field]!==undefined)input.value=r[field];if(key==='diario'){const cal=root.CampaignQoL.calendar(current.worldbook?.calendario),stamp=root.CampaignQoL.stamp(cal);if(field==='data')input.value=r?String(r.data||'').replace(/ · \\d{2}:\\d{2}$/,''):stamp.split(' · ')[0];if(field==='sessao')input.value=r?.sessao||(!r?root.CampaignQoL.sessionContext(current).sessao||'':'');if(field==='horario'){input.type='time';input.value=r?.horario||(Number.isInteger(r?.horaMundo)?String(r.horaMundo%24).padStart(2,'0')+':00':r?String(r.data||'').match(/ · (\d{2}:\d{2})$/)?.[1]||'':stamp.split(' · ')[1]);}}inputs[field]=input;l.append(input);form.append(l);
 }
 const actions=el('div','worldbook-actions');actions.append(button('Cancelar',()=>d.close()));
 const save=el('button','btn primary','Salvar');save.type='submit';actions.append(save);form.append(actions);
 const campaign=current;
 const attachRefs=key==='diario'?root.CampaignReferences.edit(r,{nome:inputs.nome,notas:inputs.notas}):null;
 form.addEventListener('submit',async e=>{e.preventDefault();if(campaign!==current)return d.close();const values=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value.trim()]));if(!values.nome)return;const updated={...r,id:r?.id||uid(),...values,...(pin||{})};if(key==='diario'){attachRefs(updated);if(!r){const context=root.CampaignQoL.sessionContext(current);if(values.sessao===context.sessao)updated.sessaoId=context.sessaoId||'';}else if(values.sessao!==r.sessao)updated.sessaoId='';if(r&&values.data!==String(r.data||'').split(' · ')[0]||!r)updated.horaMundo=null;if(r?.recuperado&&values.data&&values.data!=='Data não registrada')updated.recuperado=false;}const items=records(key);if(change(key,r?items.map(x=>x.id===r.id?updated:x):[...items,updated])){try{await RPGStorage.flush();}catch(err){toast(err.message);return;}d.close();render();}});
 d.append(form);d.showModal();
}
function createMonsterFolderPicker(all, rowAction, searchLabel='Pesquisar criatura', extraMeta=()=>''){
 const search=el('input');search.type='search';search.placeholder='Pesquisar criatura em todas as pastas…';search.setAttribute('aria-label',searchLabel);
 const list=el('div','worldbook-picker monster-folder-picker'),expanded=new Set(),limits=new Map();
 let saved;try{saved=JSON.parse(RPGStorage.getItem('rpg_monstros_pastas')||'null');}catch(_){}
 const folders=root.RPGMonsterCollections.ensureFolders(saved,all.map(f=>f?.folder)),pageSize=100;
 const status=el('p','worldbook-muted');
 const originalFoldState=new Set();
 function draw(){
   const scroll=list.scrollTop;
   list.replaceChildren();
   const q=search.value.trim(),groups=monsterFolders(all,folders,q);
   status.textContent=groups.reduce((n,g)=>n+g.monsters.length,0)+' criatura(s) '+(q?'encontrada(s)':'disponível(is)')+' · '+groups.length+' pasta(s)';
   for(const g of groups){
     const folder=el('section','monster-picker-folder'),open=expanded.has(g.id);
     const toggle=button('',()=>{
       open?expanded.delete(g.id):expanded.add(g.id);
       draw();
       const next=list.querySelector('[data-folder-id="'+CSS.escape(g.id)+'"]');
       next?.focus({preventScroll:true});
       if(!open)next?.nextElementSibling?.firstElementChild?.scrollIntoView({block:'nearest'});
     },null,'monster-picker-toggle');
     toggle.dataset.folderId=g.id;
     toggle.setAttribute('aria-expanded',String(open));toggle.append(el('i','ti '+(open?'ti-chevron-down':'ti-chevron-right')),el('i','ti '+(open?'ti-folder-open':'ti-folder')),el('strong','',g.nome),el('span','worldbook-muted',q?g.monsters.length+'/'+g.total:String(g.total)));folder.append(toggle);
     if(open){
       const body=el('div','monster-picker-body'),limit=limits.get(g.id)||pageSize;
       for(const f of g.monsters.slice(0,limit)){
         const row=el('div','worldbook-picker-row'),info=el('div','monster-picker-name'),name=el('strong','',f.name||f.nome||'Criatura');info.append(name,el('span','worldbook-muted','ND '+(f.level??'—')+extraMeta(f)));
         row.append(info,rowAction(f));body.append(row);
       }
       if(!g.monsters.length)body.append(el('p','worldbook-muted','Nenhuma criatura nesta pasta.'));
       if(g.monsters.length>limit)body.append(button('Mostrar mais ('+Math.min(pageSize,g.monsters.length-limit)+')',()=>{limits.set(g.id,limit+pageSize);draw();},null,'btn sm monster-picker-more'));
       folder.append(body);
     }
     list.append(folder);
   }
   if(!groups.length)list.append(el('p','worldbook-empty','Nenhuma criatura encontrada.'));
   list.scrollTop=scroll;
 }
 let searching=false;
 search.addEventListener('input',()=>{const q=search.value.trim();limits.clear();if(q){if(!searching){originalFoldState.clear();expanded.forEach(id=>originalFoldState.add(id));}expanded.clear();monsterFolders(all,folders,q).forEach(g=>expanded.add(g.id));searching=true;}else if(searching){expanded.clear();originalFoldState.forEach(id=>expanded.add(id));searching=false;}draw();});
 draw();
 return {search,status,list,refresh:draw,expandAll:()=>{monsterFolders(all,folders,search.value).forEach(g=>expanded.add(g.id));draw();},collapseAll:()=>{expanded.clear();draw();}};
}
function pickMonster(){
 const d=dialog('Vincular criaturas do sistema'),campaign=current,actions=el('div','worldbook-actions');
 const existing=new Set(records('bestiario')),sessionIds=new Set(array(campaign.sessoes).flatMap(s=>array(s.monstrosVinculados)));
 const picker=createMonsterFolderPicker(getFichasGerais(),f=>{
   const b=button(existing.has(f.id)?'Vinculado':sessionIds.has(f.id)?'Vincular também':'Vincular',()=>{
     if(campaign!==current||getCampanhaAtiva()!==campaign)return d.close();
     if(records('bestiario').includes(f.id))return;
     if(change('bestiario',[...records('bestiario'),f.id])){existing.add(f.id);b.textContent='Vinculado';b.disabled=true;render();}
   });
   b.disabled=existing.has(f.id);return b;
 },'Pesquisar criatura',f=>sessionIds.has(f.id)?' · Vinculada à sessão':'');
 actions.append(button('Expandir todas',picker.expandAll,'ti-folder-open'),button('Recolher todas',picker.collapseAll,'ti-folder'),button('Fechar',()=>d.close()));
 d.append(picker.search,picker.status,actions,picker.list);d.showModal();
}
async function writeAtlas(id,image){
 const db=await openImagesDB();
 try{await new Promise((resolve,reject)=>{const tx=db.transaction(STORE_NAME,'readwrite');tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error||Error('Falha ao salvar mapa.'));const store=tx.objectStore(STORE_NAME);if(image)store.put({id:atlasKey(id),image});else store.delete(atlasKey(id));});}finally{db.close();}
}
function openRecord(key,id){if(!current||key!=='sessoes'&&!schema[key])return;selectTab(key);if(key==='npcs'&&id){root.CampaignPeople.openProfile(current,id);return;}if(!id)return;const record=records(key).find(v=>v.id===id);if(!record)return;requestAnimationFrame(()=>{const element=[...content.querySelectorAll('[data-record-id]')].find(n=>n.dataset.recordId===id);if(element){const details=element.querySelector('details');if(details)details.open=true;const title=element.querySelector('.quest-title');if(title)title.click();else if(key==='eventos'){const toggle=element.querySelector('button[aria-expanded=false]');toggle?.click();}element.scrollIntoView({block:'center'});return;}const input=content.querySelector('input[type=search]');if(input){input.value=record.nome;input.dispatchEvent(new Event('input',{bubbles:true}));}});}
root.CampaignWorldbook={mount,reset,atlasKey,writeAtlas,editNPC,openRecord,createMonsterFolderPicker};
})(typeof window==='undefined'?globalThis:window);

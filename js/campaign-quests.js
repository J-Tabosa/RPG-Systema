/* Campaign quest tree. Types and parent references are independent of status. */
(function(root){
'use strict';
const arr=x=>Array.isArray(x)?x:[],types=['Principal','Secundária','Subquest','Pessoal'],statuses=['Disponível','Em andamento','Concluída','Fracassada'];
function normalize(c){
 const seen=new Set(),raw=arr(c?.worldbook?.quests).filter(q=>q&&typeof q.id==='string'&&typeof q.nome==='string'&&!seen.has(q.id)&&seen.add(q.id));
 const list=raw.map(q=>({...q,tipo:types.includes(q.tipo)?q.tipo:'Principal',parentId:typeof q.parentId==='string'?q.parentId:''}));
 const byId=new Map(list.map(q=>[q.id,q]));
 return list.map(q=>{const p=byId.get(q.parentId);return {...q,parentId:validParent(q.tipo,p,q.id)?q.parentId:''};});
}
function validParent(type,parent,id){
 if(!parent||parent.id===id)return false;
 return type==='Secundária'?parent.tipo==='Principal':type==='Subquest'?['Principal','Secundária','Pessoal'].includes(parent.tipo):false;
}
function depth(q,byId){if(q.tipo==='Principal')return 0;if(q.tipo==='Subquest')return byId.get(q.parentId)?.tipo==='Principal'?1:byId.has(q.parentId)?2:1;return 1;}
function rows(list,search='',status='Todos',collapsed=new Set()){
 const byId=new Map(list.map(q=>[q.id,q])),children=new Map(),visible=new Set(),q=String(search).toLocaleLowerCase('pt-BR').trim(),filtered=!!q||status!=='Todos';
 for(const item of list){const key=item.parentId||'';if(!children.has(key))children.set(key,[]);children.get(key).push(item);}
 for(const item of list){if((status==='Todos'||item.status===status)&&(!q||[item.nome,item.objetivo,item.notas,item.recompensa,item.tipo].some(v=>String(v||'').toLocaleLowerCase('pt-BR').includes(q)))){let cur=item;while(cur&&!visible.has(cur.id)){visible.add(cur.id);cur=byId.get(cur.parentId);}}}
 const result=[];function visit(item){if(!visible.has(item.id))return;const kids=(children.get(item.id)||[]).filter(v=>visible.has(v.id));result.push({item,depth:depth(item,byId),hasChildren:kids.length>0,expanded:kids.length>0&&(filtered||!collapsed.has(item.id))});if(filtered||!collapsed.has(item.id))for(const child of kids)visit(child);}
 const roots=children.get('')||[];for(const item of roots.filter(v=>v.tipo==='Principal'))visit(item);for(const item of roots.filter(v=>v.tipo!=='Principal'))visit(item);
 return result;
}
function removeQuest(list,id){return list.filter(q=>q.id!==id).map(q=>q.parentId===id?{...q,parentId:'',tipo:q.tipo==='Subquest'?'Secundária':q.tipo}:q);}
function canChangeType(list,id,type){return list.filter(q=>q.parentId===id).every(q=>validParent(q.tipo,{id,tipo:type},q.id));}
if(typeof module!=='undefined'&&module.exports){module.exports={types,statuses,normalize,validParent,depth,rows,removeQuest,canChangeType};return;}
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function btn(label,fn,cls='btn sm',icon){const b=el('button',cls);b.type='button';if(icon){const i=el('i','ti '+icon);i.setAttribute('aria-hidden','true');b.append(i);}if(label)b.append(document.createTextNode(label));b.addEventListener('click',fn);return b;}
function icon(label,fn,name,cls='quest-icon'){const b=btn('',fn,cls,name);b.title=label;b.setAttribute('aria-label',label);return b;}
const refs=root.CampaignReferences;
function linkedTitle(button,kind,record){
 const title=refs.read(el('span'),kind,record,'nome');
 button.append(title);
 button.addEventListener('click',e=>{
   const selection=window.getSelection();
   if(!selection?.isCollapsed&&selection?.containsNode(title,true))e.stopImmediatePropagation();
 },true);
}
function modal(title){const d=el('dialog','worldbook-dialog quest-dialog');d.append(el('h3','',title));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});return d;}
function field(form,label,kind,value='',opts=[]){const l=el('label','',label),input=el(kind==='select'?'select':kind==='area'?'textarea':'input');if(kind==='select'){for(const [v,t] of opts){const o=el('option','',t);o.value=v;input.append(o);}}else input.maxLength=kind==='area'?20000:240;input.setAttribute('aria-label',label);input.value=value;l.append(input);form.append(l);return input;}
function monsterLinks(host,ids){
 const list=arr(getFichasGerais()),section=el('section','quest-detail quest-monster-links');section.append(el('strong','','Fichas de monstros'));
 for(const id of arr(ids)){const f=list.find(v=>v.id===id);const b=btn(f?(f.name||f.nome||id)+' · ND '+(f.level??'—'):'Ficha indisponível: '+id,()=>{if(f)window.open('monstros.html?id='+encodeURIComponent(id),'_blank','noopener');});b.disabled=!f;section.append(b);}
 if(!arr(ids).length)section.append(el('p','worldbook-muted','Nenhuma ficha vinculada.'));host.append(section);
}
function reveal(host,id){
 const row=Array.from(host.querySelectorAll('[data-record-id]')).find(n=>n.dataset.recordId===id);
 row?.querySelector('button.quest-title,td:first-child button')?.focus({preventScroll:true});
 row?.scrollIntoView({block:'nearest'});
}
function mountEvents(host,c,persist){
 const expanded=new Set(),states=['Disponível','Em andamento','Concluída','Fracassada','Não ocorreu'];
 const Q=root.CampaignQoL,calendar=root.CampaignCalendar;
 let disposed=false,editing=null,saving=false;
 const alive=()=>!disposed&&host.isConnected&&getCampanhaAtiva()===c;
 const records=()=>arr(c.worldbook?.eventos).filter(e=>e&&typeof e.id==='string'&&typeof e.nome==='string');
 const head=el('div','worldbook-head'),titles=el('div'),create=btn('Novo evento',()=>begin(null),'btn primary','ti-plus');
 titles.append(el('h3','','Eventos'),el('p','worldbook-muted','Rumores e acontecimentos opcionais que podem ser acionados na mesa.'));
 const actions=el('div','worldbook-actions');
 const upload=btn('Importar evento',()=>root.CampaignTaskJSON.choose(c,'eventos',()=>alive()&&!editing,id=>{
   search.value='';expanded.add(id);draw();reveal(body,id);
 }),'btn sm','ti-upload');
 actions.append(upload,create);head.append(titles,actions);
 const search=el('input'),controls=el('div','worldbook-controls'),body=el('div','qol-table-wrap event-table-wrap');
 search.type='search';search.placeholder='Pesquisar eventos…';search.setAttribute('aria-label','Pesquisar eventos');
 controls.append(search);host.append(head,controls,body);
 search.oninput=draw;
 const matches=e=>[e.nome,e.objetivo,e.notas,e.recompensa,e.gatilho].some(v=>
   String(v||'').toLocaleLowerCase('pt-BR').includes(search.value.trim().toLocaleLowerCase('pt-BR')));
 const stamp=hour=>Number.isInteger(hour)?Q.stamp(c.worldbook.calendario,hour):'—';

 function begin(original){
   if(editing||!alive())return;
   const entry=original||{id:uid(),nome:'',status:'Disponível'};
   editing={entry,original,snapshot:JSON.stringify(original)};
   draw();
   editing.title.focus({preventScroll:true});
   editing.title.scrollIntoView({block:'nearest'});
 }

 function finish(saved){
   const {entry,original}=editing;
   editing=null;saving=false;
   if(saved){
     expanded.add(entry.id);
     if(!matches(saved))search.value='';
   }
   draw();
   const row=Array.from(body.querySelectorAll('[data-record-id]')).find(r=>r.dataset.recordId===entry.id);
   const target=row?.querySelector('button')||create;
   target.focus({preventScroll:true});
   if(saved||original)target.scrollIntoView({block:'nearest'});
 }

 async function submit(){
   if(!editing||saving||!alive())return;
   const draft=editing;
   const {entry,title,status,objective,notes,reward,links,readCalendar}=draft;
   title.setCustomValidity(title.value.trim()?'':'Informe o título do evento.');
   if(!title.reportValidity()||!draft.grid.reportValidity())return;
   try{
     const next=draft.attachRefs({...entry,nome:title.value.trim(),status:status.value,objetivo:objective.value,
       notas:notes.value,recompensa:reward.value,monstrosVinculados:links(),...readCalendar()});
     saving=true;draft.row.inert=true;draft.grid.inert=true;
     await Q.update(c,fresh=>{
       const old=arr(fresh.worldbook?.eventos).find(v=>v.id===entry.id);
       if(JSON.stringify(old||null)!==draft.snapshot)
         throw Error('O evento foi alterado em outra aba. Confira a versão atual antes de salvar.');
       fresh.worldbook=Q.transition(fresh.worldbook,'eventos',next,old,Q.sessionContext(fresh));
     });
     if(alive())finish(next);
   }catch(err){
     saving=false;draft.row.inert=false;draft.grid.inert=false;
     draft.error.textContent=err.message;draft.error.scrollIntoView({block:'nearest'});
   }
 }

 function editorActions(){
   const bar=el('div','qol-actions');
   bar.append(btn('Salvar',submit,'btn sm primary','ti-check'),btn('Cancelar',()=>{if(!saving)finish(null);},'btn sm'));
   return bar;
 }

 function cell(text,label){
   const td=el('td','',text);
   if(label)td.dataset.label=label;
   return td;
 }

 function detailsRow(grid){
   const tr=el('tr','event-details'),td=cell();td.colSpan=5;td.append(grid);tr.append(td);return tr;
 }

 function buildEditor(draft){
   const e=draft.entry,row=el('tr','event-row event-editing'),count=cell('','Ameaças'),due=cell(stamp(e.prazoHora),'Prazo');
   row.dataset.recordId=e.id;
   const name=cell(),state=cell(),actions=cell();
   const title=field(name,'Título','text',e.nome),status=field(state,'Status','select',e.status||'Disponível',states.map(v=>[v,v]));
   title.required=true;title.oninput=()=>title.setCustomValidity('');
   actions.append(editorActions());row.append(name,state,due,count,actions);
   const grid=el('form','qol-event-layout event-editor'),story=el('section','qol-box qol-event-story'),side=el('aside','qol-event-side');
   grid.onsubmit=ev=>ev.preventDefault();
   function area(parent,label,value){
     const wrap=el('section','qol-box');parent.append(wrap);
     return field(wrap,label,'area',value||'');
   }
   const notes=field(story,'Acontecimentos e testes','area',e.notas||'');
   const objective=area(side,'Objetivo',e.objetivo),reward=area(side,'Recompensas',e.recompensa);
   const readCalendar=calendar.fields(side,c.worldbook,e,'eventos');
   draft.attachRefs=refs.edit(e,{nome:title,notas:notes,objetivo:objective,recompensa:reward,gatilho:readCalendar.trigger});
   side.addEventListener('input',()=>{
     try{due.textContent=stamp(readCalendar().prazoHora);}catch(_){due.textContent='Prazo inválido';}
   });
   const links=Q.monsterField(side,e.monstrosVinculados,'Fichas de monstros',{
     compact:true,onCount:n=>{count.textContent=String(n);}
   });
   const footer=el('div','event-editor-footer'),error=el('span','event-error');error.setAttribute('role','alert');
   footer.append(error,editorActions());grid.append(story,side,footer);
   Object.assign(draft,{row,grid,title,status,notes,objective,reward,links,readCalendar,error,detail:detailsRow(grid)});
 }

 function readDetails(e){
   const grid=el('div','qol-event-layout'),story=el('section','qol-box qol-event-story'),side=el('aside','qol-event-side');
   story.append(el('h4','','Acontecimentos e testes'),e.notas?refs.read(el('p','worldbook-detail qol-event-text'),'eventos',e,'notas'):el('p','worldbook-detail qol-event-text','—'));
   for(const [key,label] of [['objetivo','Objetivo'],['recompensa','Recompensas']]){
     const section=el('section','qol-box');
     section.append(el('h4','',label),e[key]?refs.read(el('p','worldbook-detail'),'eventos',e,key):el('p','worldbook-detail','—'));side.append(section);
   }
   calendar.details(side,c.worldbook,e,'eventos');
   const threats=el('section','qol-box qol-event-threats');
   monsterLinks(threats,e.monstrosVinculados);side.append(threats);grid.append(story,side);
   side.append(btn('Exportar evento',()=>root.CampaignTaskJSON.download(c,'eventos',e.id),'btn sm','ti-download'));
   return detailsRow(grid);
 }

 async function erase(e){
   if(editing||!alive())return;
   if(Q.taskReferenced?.(c.worldbook,'eventos',e.id)){alert('Evento vinculado a uma dependência.');return;}
   if(!await RPGDialog.confirm('Excluir '+e.nome+'?')||!alive()||editing)return;
   if(persist({...c.worldbook,eventos:records().filter(v=>v.id!==e.id)})){
     try{await RPGStorage.flush();expanded.delete(e.id);draw();}catch(err){toast(err.message);}
   }
 }

 function draw(){
   upload.disabled=create.disabled=!!editing;
   const table=el('table','qol-table event-table'),thead=el('thead'),hr=el('tr'),tbody=el('tbody');
   for(const v of ['Evento','Status','Prazo','Ameaças','Ações'])hr.append(el('th','',v));
   thead.append(hr);table.append(thead,tbody);
   const items=records();
   if(editing&&!editing.original)items.unshift(editing.entry);
   for(const e of items){
     if(editing?.entry.id===e.id){
       if(!editing.row)buildEditor(editing);
       tbody.append(editing.row,editing.detail);continue;
     }
     if(!matches(e))continue;
     const row=el('tr','event-row'),name=cell(),actions=cell(),bar=el('div','qol-actions');
     row.dataset.recordId=e.id;
     const open=expanded.has(e.id);
     const toggle=btn('',()=>{open?expanded.delete(e.id):expanded.add(e.id);draw();},'btn sm',open?'ti-chevron-down':'ti-chevron-right');
     linkedTitle(toggle,'eventos',e);toggle.setAttribute('aria-expanded',String(open));name.append(toggle);
     const edit=btn('Editar',()=>begin(e),'btn sm','ti-pencil'),del=btn('Excluir',()=>erase(e),'btn sm danger','ti-trash');
     const download=icon('Exportar evento '+e.nome,()=>root.CampaignTaskJSON.download(c,'eventos',e.id),'ti-download','btn sm');
     download.disabled=edit.disabled=del.disabled=!!editing;
     bar.append(edit,download,del);actions.append(bar);
     let state=e.status||'Disponível';
     try{if(state==='Disponível'&&Q.dependencies(c.worldbook,e,'eventos').length)state='Bloqueado';}catch(_){}
     row.append(name,cell(state,'Status'),cell(stamp(e.prazoHora),'Prazo'),cell(String(arr(e.monstrosVinculados).length),'Ameaças'),actions);
     tbody.append(row);if(open)tbody.append(readDetails(e));
   }
   if(!tbody.children.length){
     const tr=el('tr'),td=cell('Nenhum evento encontrado.');td.colSpan=5;tr.append(td);tbody.append(tr);
   }
   body.replaceChildren(table);
 }
 draw();return ()=>{disposed=true;};
}
function mount(host,c,persist){
 let list=normalize(c),disposed=false,query='',status='Todos';const collapsed=new Set();
 const alive=()=>!disposed&&host.isConnected&&getCampanhaAtiva()===c;
 function save(next){if(!alive())return false;const ok=persist({...c.worldbook,quests:next});if(ok)list=normalize(c);return ok;}
 const head=el('div','worldbook-head'),titles=el('div'),actions=el('div','worldbook-actions');titles.append(el('h3','','Quests'),el('p','worldbook-muted','Missões principais, secundárias e seus objetivos internos.'));actions.append(btn('Importar missão',()=>root.CampaignTaskJSON.choose(c,'quests',alive,id=>{
   list=normalize(c);query=search.value='';status=filter.value='Todos';
   const byId=new Map(list.map(x=>[x.id,x]));
   for(let item=byId.get(id);item;item=byId.get(item.parentId))collapsed.delete(item.id);
   draw();reveal(tree,id);
 }),'btn sm','ti-upload'),btn('+ Principal',()=>edit(null,'Principal'),'btn primary','ti-plus'),btn('+ Secundária',()=>edit(null,'Secundária'),'btn sm','ti-plus'));head.append(titles,actions);
 const controls=el('div','worldbook-controls'),search=el('input'),filter=el('select');search.type='search';search.placeholder='Pesquisar quests…';search.setAttribute('aria-label','Pesquisar quests');filter.setAttribute('aria-label','Filtrar status');for(const s of ['Todos',...statuses]){const o=el('option','',s);o.value=s;filter.append(o);}controls.append(search,filter,icon('Expandir todas',()=>{collapsed.clear();draw();},'ti-folder-open','btn sm'),icon('Recolher todas',()=>{list.forEach(q=>collapsed.add(q.id));draw();},'ti-folder','btn sm'));
 const tree=el('div','quest-tree');tree.setAttribute('aria-label','Árvore de quests');host.append(head,controls,tree);search.addEventListener('input',()=>{query=search.value;draw();});filter.addEventListener('change',()=>{status=filter.value;draw();});
 function draw(){
  tree.replaceChildren();
  for(const {item:q,depth:d,hasChildren,expanded} of rows(list,query,status,collapsed)){
   const row=el('div','quest-row');row.dataset.recordId=q.id;row.dataset.depth=String(d);row.dataset.type=q.tipo;row.dataset.status=q.status||'Disponível';
   const guide=el('div','quest-indent');for(let i=0;i<d;i++)guide.append(el('span','quest-guide'));row.append(guide);
   if(hasChildren){const toggle=icon((expanded?'Recolher ':'Expandir ')+q.nome,()=>{expanded?collapsed.add(q.id):collapsed.delete(q.id);draw();},expanded?'ti-chevron-down':'ti-chevron-right','quest-toggle');toggle.setAttribute('aria-expanded',String(expanded));row.append(toggle);}else row.append(el('span','quest-toggle-spacer'));
   const main=btn('',()=>details(q),'quest-title');main.append(el('i','ti '+(q.tipo==='Principal'?'ti-flag':q.tipo==='Subquest'?'ti-list-check':'ti-flag-2')));linkedTitle(main,'quests',q);main.title=q.nome;row.append(main,el('span','quest-type',q.tipo),el('span','quest-status',q.status||'Disponível'));
   const tools=el('div','quest-tools');if(q.tipo!=='Subquest')tools.append(icon('Adicionar subquest a '+q.nome,()=>edit(null,'Subquest',q.id),'ti-plus'));tools.append(icon('Editar '+q.nome,()=>edit(q),'ti-pencil'),icon('Exportar missão '+q.nome,()=>root.CampaignTaskJSON.download(c,'quests',q.id),'ti-download'),icon('Excluir '+q.nome,()=>erase(q),'ti-x','quest-icon quest-delete'));row.append(tools);tree.append(row);
  }
  if(!tree.children.length)tree.append(el('p','worldbook-empty',query||status!=='Todos'?'Nenhuma quest encontrada.':'Nenhuma quest cadastrada. Crie uma quest principal ou secundária.'));
 }
 async function erase(q){if(root.CampaignQoL.taskReferenced(c.worldbook,'quests',q.id)){alert('Quest vinculada a uma dependência.');return false;}const children=list.filter(v=>v.parentId===q.id);if(!await RPGDialog.confirm('Excluir '+q.nome+'?'+(children.length?' As quests filhas serão preservadas e desvinculadas.':'')))return false;if(!save(removeQuest(list,q.id)))return false;try{await RPGStorage.flush();}catch(e){toast(e.message);return false;}draw();return true;}
 function details(q){openQuest(q,false);}
 function edit(r=null,initialType='Principal',initialParent=''){openQuest(r,true,initialType,initialParent);}
 function openQuest(r,beginEditing,initialType='Principal',initialParent=''){
  const Q=root.CampaignQoL,calendar=root.CampaignCalendar;
  const d=modal('Quest');d.classList.add('quest-detail-dialog');
  let heading=d.querySelector('h3');const content=el('div','quest-detail-content');d.append(content);
  function setHeading(title){const next=el('h3','',title);heading.replaceWith(next);heading=next;}
  let record=r,saving=false;
  d.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
  const current=()=>normalize(c).find(q=>q.id===record?.id);
  function showDetails(){
   record=current()||record;
   setHeading(record.nome);refs.read(heading,'quests',record,'nome');
   content.replaceChildren();
   content.append(el('p','worldbook-muted',record.tipo+' · '+(record.status||'Disponível')));
   const parent=normalize(c).find(v=>v.id===record.parentId);
   if(parent)content.append(el('p','worldbook-muted','Vinculada a: '+parent.nome));
   for(const [key,label] of [['objetivo','Objetivo'],['recompensa','Recompensa'],['notas','Anotações']]){
    const section=el('section','quest-detail');
    section.append(el('strong','',label),record[key]?refs.read(el('p','worldbook-detail'),'quests',record,key):el('p','worldbook-muted','—'));
    content.append(section);
   }
   calendar.details(content,c.worldbook,record,'quests');
   monsterLinks(content,record.monstrosVinculados);
   const bar=el('div','worldbook-actions'),editButton=btn('Editar',showEditor,'btn sm','ti-pencil');
   bar.append(editButton,btn('Exportar missão',()=>root.CampaignTaskJSON.download(c,'quests',record.id),'btn sm','ti-download'));
   if(record.tipo!=='Subquest')bar.append(btn('+ Subquest',()=>{d.close();edit(null,'Subquest',record.id);},'btn sm'));
   bar.append(btn('Fechar',()=>d.close()));content.append(bar);
   return editButton;
  }
  function showEditor(){
   if(saving||!alive())return;
   const raw=arr(c.worldbook?.quests).find(q=>q.id===record?.id);
   if(record&&!raw){toast('Quest indisponível.');return;}
   record=current()||record;
   const original=record,snapshot=JSON.stringify(raw||null),id=original?.id||uid();
   // Replace the read-only content, not the dialog; all modifications stay in a draft.
   setHeading(original?'Editar quest':'Nova quest');
   content.replaceChildren();
   const form=el('form','worldbook-form quest-inline-editor event-editor'),name=field(form,'Título','text',original?.nome||'');
   name.required=true;
   const meta=el('div','quest-edit-meta');form.append(meta);
   const type=field(meta,'Tipo','select',original?.tipo||initialType,types.map(t=>[t,t]));
   const state=field(meta,'Status','select',original?.status||'Disponível',statuses.map(s=>[s,s]));
   const parent=field(form,'Quest superior','select','',[['','Nenhuma']]),hint=el('p','worldbook-muted');form.append(hint);
   let preferred=original?.parentId||initialParent;
   function parents(){
    const prev=preferred||parent.value;parent.replaceChildren();
    const optional=el('option','',type.value==='Subquest'?'Selecione a quest superior':'Nenhuma (independente)');optional.value='';parent.append(optional);
    for(const q of normalize(c).filter(q=>validParent(type.value,q,id))){const o=el('option','',q.nome+' · '+q.tipo);o.value=q.id;parent.append(o);}
    parent.value=Array.from(parent.options).some(o=>o.value===prev)?prev:'';
    parent.required=type.value==='Subquest';parent.parentElement.hidden=type.value==='Principal'||type.value==='Pessoal';
    hint.textContent=type.value==='Subquest'?'A subquest pertence a uma quest principal, secundária ou pessoal.':type.value==='Secundária'?'A secundária pode ser independente ou organizada sob uma principal.':'';
    hint.hidden=!hint.textContent;preferred='';
   }
   type.addEventListener('change',parents);parents();
   function area(label,value){
    const section=el('section','quest-detail');form.append(section);
    return field(section,label,'area',value||'');
   }
   const objective=area('Objetivo',original?.objetivo),reward=area('Recompensa',original?.recompensa),notes=area('Anotações',original?.notas);
   const extra=calendar.fields(form,c.worldbook,original,'quests');
   const links=Q.monsterField(form,original?.monstrosVinculados,'Fichas de monstros',{compact:true});
   const attachRefs=refs.edit(original,{nome:name,objetivo:objective,recompensa:reward,notas:notes,gatilho:extra.trigger});
   const footer=el('div','quest-edit-footer'),bar=el('div','worldbook-actions'),error=el('p','event-error');error.setAttribute('role','alert');
   const cancel=btn('Cancelar',()=>{if(!saving){if(original)showDetails().focus();else d.close();}});
   const submit=el('button','btn primary','Salvar alterações');submit.type='submit';
   bar.append(cancel,submit);footer.append(error,bar);form.append(footer);content.append(form);
   // Fit the initial text without sacrificing manual vertical resizing.
   for(const input of form.querySelectorAll('textarea')){
    const fit=()=>{if(input.scrollHeight>input.clientHeight)input.style.height=Math.min(input.scrollHeight+4,Math.max(280,window.innerHeight*.72))+'px';};
    requestAnimationFrame(fit);input.addEventListener('input',fit);
   }
   name.addEventListener('input',()=>name.setCustomValidity(''));
   form.addEventListener('submit',async e=>{
    e.preventDefault();if(saving||!alive())return;
    name.setCustomValidity(name.value.trim()?'':'Informe o título da quest.');
    if(!form.reportValidity())return;
    const parentId=parent.value;
    try{
     const next=attachRefs({...original,id,nome:name.value.trim(),tipo:type.value,parentId,status:state.value,objetivo:objective.value,recompensa:reward.value,notas:notes.value,monstrosVinculados:links(),...extra()});
     saving=true;form.inert=true;error.textContent='';
     await Q.update(c,fresh=>{
      const old=arr(fresh.worldbook?.quests).find(x=>x.id===id);
      if(JSON.stringify(old||null)!==snapshot)throw Error('A quest foi alterada em outra aba. Confira a versão atual antes de salvar.');
      const freshList=normalize(fresh),p=freshList.find(x=>x.id===parentId);
      if((parentId&&!validParent(type.value,p,id))||(type.value==='Subquest'&&!parentId))throw Error('Selecione uma quest superior válida.');
      if(!canChangeType(freshList,id,type.value))throw Error('Reorganize as quests filhas antes de alterar o tipo.');
      fresh.worldbook=Q.transition(fresh.worldbook,'quests',next,old,Q.sessionContext(fresh));
     });
     saving=false;
     if(!alive()){d.close();return;}
     list=normalize(c);record=list.find(x=>x.id===id);collapsed.delete(parentId);
     const p=list.find(x=>x.id===parentId);if(p?.parentId)collapsed.delete(p.parentId);
     draw();showDetails().focus({preventScroll:true});
    }catch(err){saving=false;form.inert=false;error.textContent=err.message;error.scrollIntoView({block:'nearest'});}
   });
   requestAnimationFrame(()=>name.focus({preventScroll:true}));
  }
  // Show first so textarea sizing and focus work for both creation and editing.
  d.showModal();if(beginEditing)showEditor();else showDetails();
 }
 draw();return ()=>{disposed=true;};
}
root.CampaignQuests={mount,mountEvents,types,statuses,normalize,validParent,canChangeType};
})(typeof window==='undefined'?globalThis:window);

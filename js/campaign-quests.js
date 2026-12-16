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
if(typeof module!=='undefined'&&module.exports){module.exports={normalize,validParent,depth,rows,removeQuest,canChangeType};return;}
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function btn(label,fn,cls='btn sm',icon){const b=el('button',cls);b.type='button';if(icon){const i=el('i','ti '+icon);i.setAttribute('aria-hidden','true');b.append(i);}if(label)b.append(document.createTextNode(label));b.addEventListener('click',fn);return b;}
function icon(label,fn,name,cls='quest-icon'){const b=btn('',fn,cls,name);b.title=label;b.setAttribute('aria-label',label);return b;}
function modal(title){const d=el('dialog','worldbook-dialog quest-dialog');d.append(el('h3','',title));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});return d;}
function field(form,label,kind,value='',opts=[]){const l=el('label','',label),input=el(kind==='select'?'select':kind==='area'?'textarea':'input');if(kind==='select'){for(const [v,t] of opts){const o=el('option','',t);o.value=v;input.append(o);}}else input.maxLength=kind==='area'?20000:240;input.value=value;l.append(input);form.append(l);return input;}
function mount(host,c,persist){
 let list=normalize(c),disposed=false,query='',status='Todos';const collapsed=new Set();
 const alive=()=>!disposed&&host.isConnected&&getCampanhaAtiva()===c;
 function save(next){if(!alive())return false;const ok=persist({...c.worldbook,quests:next});if(ok)list=normalize(c);return ok;}
 const head=el('div','worldbook-head'),titles=el('div'),actions=el('div','worldbook-actions');titles.append(el('h3','','Quests'),el('p','worldbook-muted','Missões principais, secundárias e seus objetivos internos.'));actions.append(btn('+ Principal',()=>edit(null,'Principal'),'btn primary','ti-plus'),btn('+ Secundária',()=>edit(null,'Secundária'),'btn sm','ti-plus'));head.append(titles,actions);
 const controls=el('div','worldbook-controls'),search=el('input'),filter=el('select');search.type='search';search.placeholder='Pesquisar quests…';search.setAttribute('aria-label','Pesquisar quests');filter.setAttribute('aria-label','Filtrar status');for(const s of ['Todos',...statuses]){const o=el('option','',s);o.value=s;filter.append(o);}controls.append(search,filter,icon('Expandir todas',()=>{collapsed.clear();draw();},'ti-folder-open','btn sm'),icon('Recolher todas',()=>{list.forEach(q=>collapsed.add(q.id));draw();},'ti-folder','btn sm'));
 const tree=el('div','quest-tree');tree.setAttribute('aria-label','Árvore de quests');host.append(head,controls,tree);search.addEventListener('input',()=>{query=search.value;draw();});filter.addEventListener('change',()=>{status=filter.value;draw();});
 function draw(){
  tree.replaceChildren();
  for(const {item:q,depth:d,hasChildren,expanded} of rows(list,query,status,collapsed)){
   const row=el('div','quest-row');row.dataset.depth=String(d);row.dataset.type=q.tipo;row.dataset.status=q.status||'Disponível';
   const guide=el('div','quest-indent');for(let i=0;i<d;i++)guide.append(el('span','quest-guide'));row.append(guide);
   if(hasChildren){const toggle=icon((expanded?'Recolher ':'Expandir ')+q.nome,()=>{expanded?collapsed.add(q.id):collapsed.delete(q.id);draw();},expanded?'ti-chevron-down':'ti-chevron-right','quest-toggle');toggle.setAttribute('aria-expanded',String(expanded));row.append(toggle);}else row.append(el('span','quest-toggle-spacer'));
   const main=btn('',()=>details(q),'quest-title');main.append(el('i','ti '+(q.tipo==='Principal'?'ti-flag':q.tipo==='Subquest'?'ti-list-check':'ti-flag-2')),el('span','',q.nome));main.title=q.nome;row.append(main,el('span','quest-type',q.tipo),el('span','quest-status',q.status||'Disponível'));
   const tools=el('div','quest-tools');if(q.tipo!=='Subquest')tools.append(icon('Adicionar subquest a '+q.nome,()=>edit(null,'Subquest',q.id),'ti-plus'));tools.append(icon('Editar '+q.nome,()=>edit(q),'ti-pencil'),icon('Excluir '+q.nome,()=>erase(q),'ti-x','quest-icon quest-delete'));row.append(tools);tree.append(row);
  }
  if(!tree.children.length)tree.append(el('p','worldbook-empty',query||status!=='Todos'?'Nenhuma quest encontrada.':'Nenhuma quest cadastrada. Crie uma quest principal ou secundária.'));
 }
 function erase(q){const children=list.filter(v=>v.parentId===q.id);if(!confirm('Excluir '+q.nome+'?'+(children.length?' As quests filhas serão preservadas e desvinculadas.':'')))return false;if(!save(removeQuest(list,q.id)))return false;draw();return true;}
 function details(q){const d=modal(q.nome);d.append(el('p','worldbook-muted',q.tipo+' · '+(q.status||'Disponível')));const parent=list.find(v=>v.id===q.parentId);if(parent)d.append(el('p','worldbook-muted','Vinculada a: '+parent.nome));for(const [key,label] of [['objetivo','Objetivo'],['recompensa','Recompensa'],['notas','Anotações']])if(q[key]){const section=el('div','quest-detail');section.append(el('strong','',label),el('p','worldbook-detail',q[key]));d.append(section);}const bar=el('div','worldbook-actions');bar.append(btn('Editar',()=>{d.close();edit(q);},'btn sm','ti-pencil'));if(q.tipo!=='Subquest')bar.append(btn('+ Subquest',()=>{d.close();edit(null,'Subquest',q.id);},'btn sm'));bar.append(btn('Fechar',()=>d.close()));d.append(bar);d.showModal();}
 function edit(r=null,initialType='Principal',initialParent=''){
  const d=modal(r?'Editar quest':'Nova quest'),form=el('form','worldbook-form'),name=field(form,'Título','text',r?.nome||'');name.required=true;
  const type=field(form,'Tipo','select',r?.tipo||initialType,types.map(t=>[t,t])),parent=field(form,'Quest superior','select','',[['','Nenhuma']]);
  const hint=el('p','worldbook-muted');form.append(hint);let preferred=r?.parentId||initialParent;
  function parents(){const prev=preferred||parent.value;parent.replaceChildren();const optional=el('option','',type.value==='Subquest'?'Selecione a quest superior':'Nenhuma (independente)');optional.value='';parent.append(optional);for(const q of list.filter(q=>validParent(type.value,q,r?.id))){const o=el('option','',q.nome+' · '+q.tipo);o.value=q.id;parent.append(o);}parent.value=Array.from(parent.options).some(o=>o.value===prev)?prev:'';parent.required=type.value==='Subquest';parent.parentElement.hidden=type.value==='Principal'||type.value==='Pessoal';hint.textContent=type.value==='Subquest'?'A subquest pertence a uma quest principal, secundária ou pessoal.':type.value==='Secundária'?'A secundária é uma missão independente; pode ser organizada sob uma principal.':'Quest principal na raiz; quest pessoal no primeiro nível.';preferred='';}
  type.addEventListener('change',parents);parents();
  const state=field(form,'Status','select',r?.status||'Disponível',statuses.map(s=>[s,s])),objective=field(form,'Objetivo','area',r?.objetivo||''),reward=field(form,'Recompensa','text',r?.recompensa||''),notes=field(form,'Anotações','area',r?.notas||'');
  const bar=el('div','worldbook-actions'),submit=el('button','btn primary','Salvar');submit.type='submit';bar.append(btn('Cancelar',()=>d.close()),submit);form.append(bar);
  form.addEventListener('submit',e=>{e.preventDefault();if(!alive()||!name.value.trim())return;const id=r?.id||uid(),p=list.find(q=>q.id===parent.value),parentId=validParent(type.value,p,id)?p.id:'';if(type.value==='Subquest'&&!parentId){toast('Selecione a quest superior.');return;}if(r&&!canChangeType(list,id,type.value)){toast('Reorganize as quests filhas antes de alterar o tipo.');return;}const next={...r,id,nome:name.value.trim(),tipo:type.value,parentId,status:state.value,objetivo:objective.value.trim(),recompensa:reward.value.trim(),notas:notes.value.trim()};if(save(r?list.map(q=>q.id===id?next:q):[...list,next])){collapsed.delete(parentId);if(p?.parentId)collapsed.delete(p.parentId);d.close();draw();}});d.append(form);d.showModal();
 }
 draw();return ()=>{disposed=true;};
}
root.CampaignQuests={mount};
})(typeof window==='undefined'?globalThis:window);

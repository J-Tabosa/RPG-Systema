/* Campaign worldbook: campaign-local data, never changes session or character records. */
(function(root){
'use strict';
const schema={
 quests:{label:'Quests',icon:'ti-flag',single:'quest',hint:'Organize objetivos, recompensas e o progresso das missões.',fields:[['nome','Título'],['status','Status',['Disponível','Em andamento','Concluída','Fracassada']],['tipo','Tipo',['Principal','Secundária','Pessoal']],['objetivo','Objetivo','area'],['recompensa','Recompensa'],['notas','Anotações','area']]},
 atlas:{label:'Atlas Mundial',icon:'ti-map',single:'local',hint:'Registre cidades, regiões e pontos de interesse no mapa do mundo.',fields:[['nome','Nome do local'],['tipo','Tipo',['Cidade','Região','Vila','Masmorra','Ponto de interesse','Outro']],['regiao','Região / território'],['notas','Descrição','area']]},
 diario:{label:'Diário da Campanha',icon:'ti-book',single:'registro',hint:'Registre os acontecimentos da campanha em ordem cronológica.',fields:[['nome','Título'],['data','Data no universo / sessão'],['notas','Acontecimentos','area']]},
 npcs:{label:'NPCs e Grupos',icon:'ti-users',single:'registro',hint:'Organize personagens, organizações, facções e suas relações.',fields:[['nome','Nome'],['tipo','Tipo',['NPC','Grupo','Facção','Organização']],['relacao','Relação',['Aliado','Neutro','Hostil','Desconhecido']],['local','Localização'],['grupo','Afiliação / grupo'],['notas','Descrição e relações','area']]},
 bestiario:{label:'Bestiário',icon:'ti-skull',single:'criatura',hint:'Catálogo de criaturas desta campanha, incluindo ameaças vinculadas aos capítulos.'}
};
const array=x=>Array.isArray(x)?x:[];
function dataFor(c){const w=c?.worldbook;return w&&typeof w==='object'&&!Array.isArray(w)?w:{};}
function collectBestiary(c,fichas){
 const ids=new Set(array(dataFor(c).bestiario).filter(x=>typeof x==='string'));
 for(const s of array(c?.sessoes))for(const id of array(s?.monstrosVinculados))ids.add(id);
 return array(fichas).filter(f=>f&&f.type==='monster'&&ids.has(f.id));
}
function normalize(c){
 const old=dataFor(c),out={};
 for(const key of ['quests','atlas','diario','npcs'])out[key]=array(old[key]).filter(x=>x&&typeof x==='object'&&typeof x.id==='string'&&typeof x.nome==='string');
 out.bestiario=[...new Set(array(old.bestiario).filter(x=>typeof x==='string'))];
 return {...old,...out};
}
function atlasKey(id){return 'campaign-atlas:'+id;}
if(typeof module!=='undefined'&&module.exports){module.exports={normalize,collectBestiary,atlasKey};return;}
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
function reset(){current=null;active='sessoes';query='';filter='Todos';version++;}
function mount(c){
 if(current?.id!==c.id){active='sessoes';query='';filter='Todos';}
 current=c;host=document.getElementById('campaignWorldbook');workspace=document.getElementById('campaignSessionWorkspace');
 if(!host||!workspace)return;
 nav=el('nav','worldbook-nav');nav.setAttribute('aria-label','Ferramentas da campanha');
 for(const [key,label,icon] of [['sessoes','Sessões','ti-folders'],['resumo','Resumo','ti-file-description'],...Object.entries(schema).map(([k,v])=>[k,v.label,v.icon])]){
   const b=button(label,()=>{active=key;query='';filter='Todos';render();},icon,'worldbook-tab');b.dataset.worldTab=key;nav.append(b);
 }
 content=el('section','worldbook-content');content.setAttribute('aria-label','Conteúdo da campanha');
 host.replaceChildren(nav,content);render();
}
function render(){
 if(!current||!host?.isConnected)return;
 const ticket=++version;workspace.hidden=active!=='sessoes';content.hidden=active==='sessoes';
 for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.worldTab===active));
 content.replaceChildren();
 if(active==='sessoes')return;
 if(active==='resumo'){
   content.append(el('h3','','Descrição e resumo da campanha'));
   const t=el('textarea','worldbook-summary');t.value=current.descricao||'';t.placeholder='Premissa, regras da casa e história base da campanha…';
   t.setAttribute('aria-label','Descrição da campanha');
   t.addEventListener('change',()=>{const old=current.descricao;current.descricao=t.value;try{saveCampanhas();toast('Resumo salvo.');}catch(e){current.descricao=old;t.value=old||'';toast('Não foi possível salvar o resumo.');}});
   content.append(t);return;
 }
 const key=active,cfg=schema[key],head=el('div','worldbook-head'),titles=el('div');
 titles.append(el('h3','',cfg.label),el('p','worldbook-muted',cfg.hint));head.append(titles);
 head.append(button(key==='bestiario'?'Vincular criatura':'+ Novo '+cfg.single,()=>key==='bestiario'?pickMonster():editRecord(key),key==='bestiario'?'ti-plus':null,'btn primary'));
 content.append(head);
 if(key==='atlas')renderAtlas(ticket);
 const controls=el('div','worldbook-controls'),search=el('input');search.type='search';search.placeholder='Pesquisar…';search.value=query;search.setAttribute('aria-label','Pesquisar '+cfg.label);
 const list=el('div','worldbook-list');
 search.addEventListener('input',()=>{query=search.value;renderList(key,list);});controls.append(search);
 if(key==='quests'||key==='npcs'){
   const sel=el('select');sel.setAttribute('aria-label','Filtrar '+cfg.label);
   for(const v of ['Todos',...(key==='quests'?cfg.fields[1][2]:cfg.fields[1][2])]){const o=el('option','',v);o.value=v;sel.append(o);}
   sel.value=filter;sel.addEventListener('change',()=>{filter=sel.value;renderList(key,list);});controls.append(sel);
 }
 content.append(controls,list);renderList(key,list);
}
const matches=values=>values.some(x=>String(x??'').toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')));
function renderList(key,list){
 list.replaceChildren();
 if(key==='bestiario'){
   const all=collectBestiary(current,getFichasGerais()),manual=new Set(records(key));
   for(const f of all.filter(f=>matches([f.name,f.nome,f.race,f.level]))){
     const card=el('article','worldbook-card'),top=el('div','worldbook-card-head');
     const name=f.name||f.nome||'Criatura';top.append(el('h4','',name),el('span','worldbook-tag','ND '+(f.level??'—')));card.append(top,el('p','worldbook-muted',f.race||'Criatura'));
     const linked=array(current.sessoes).filter(s=>array(s.monstrosVinculados).includes(f.id));
     if(linked.length)card.append(el('p','worldbook-muted','Sessões: '+linked.map(s=>s.titulo||'Sessão').join(', ')));
     const actions=el('div','worldbook-actions');
     actions.append(button('Ver ficha',()=>confirmarNavegacao(name,'monstros.html?'+new URLSearchParams({id:f.id})),'ti-external-link'));
     if(manual.has(f.id))actions.append(button('Desvincular',()=>{if(confirm('Remover vínculo manual? Ameaças das sessões serão preservadas.')&&change(key,records(key).filter(id=>id!==f.id)))render();},'ti-x'));
     card.append(actions);list.append(card);
   }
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
   if(r?.[field]!==undefined)input.value=r[field];inputs[field]=input;l.append(input);form.append(l);
 }
 const actions=el('div','worldbook-actions');actions.append(button('Cancelar',()=>d.close()));
 const save=el('button','btn primary','Salvar');save.type='submit';actions.append(save);form.append(actions);
 const campaign=current;
 form.addEventListener('submit',e=>{e.preventDefault();if(campaign!==current)return d.close();const values=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value.trim()]));if(!values.nome)return;const updated={...r,id:r?.id||uid(),...values,...(pin||{})};const items=records(key);if(change(key,r?items.map(x=>x.id===r.id?updated:x):[...items,updated])){d.close();render();}});
 d.append(form);d.showModal();
}
function pickMonster(){
 const d=dialog('Vincular criaturas do sistema'),search=el('input');search.type='search';search.placeholder='Pesquisar criatura…';search.setAttribute('aria-label','Pesquisar criatura');const list=el('div','worldbook-picker');const campaign=current;
 function draw(){list.replaceChildren();const q=search.value.toLowerCase(),existing=new Set(records('bestiario'));const all=getFichasGerais().filter(f=>f.type==='monster'&&String(f.name||f.nome||'').toLowerCase().includes(q));for(const f of all.slice(0,150)){const row=el('div','worldbook-picker-row');row.append(el('span','',(f.name||f.nome||'Criatura')+' · ND '+(f.level??'—')));const b=button(existing.has(f.id)?'Vinculado':'Vincular',()=>{if(campaign!==current)return d.close();if(change('bestiario',[...records('bestiario'),f.id])){draw();render();}});b.disabled=existing.has(f.id);row.append(b);list.append(row);}if(!all.length)list.append(el('p','worldbook-empty','Nenhuma criatura encontrada.'));if(all.length>150)list.append(el('p','worldbook-muted','Refine a pesquisa para ver mais resultados.'));}
 search.addEventListener('input',draw);d.append(search,list,button('Fechar',()=>d.close()));draw();d.showModal();
}
async function writeAtlas(id,image){
 const db=await openImagesDB();
 try{await new Promise((resolve,reject)=>{const tx=db.transaction(STORE_NAME,'readwrite');tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error||Error('Falha ao salvar mapa.'));const store=tx.objectStore(STORE_NAME);if(image)store.put({id:atlasKey(id),image});else store.delete(atlasKey(id));});}finally{db.close();}
}
function renderAtlas(ticket){
 const c=current,box=el('section','worldbook-atlas'),actions=el('div','worldbook-actions'),input=el('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.hidden=true;
 const upload=button('Importar mapa mundial',()=>input.click(),'ti-upload');
 actions.append(upload,input);box.append(actions);content.append(box);
 const stage=el('div','worldbook-map-stage');box.append(stage,el('p','worldbook-muted','Clique no mapa para cadastrar um local. Os marcadores abrem seus registros.'));
 input.addEventListener('change',async()=>{const f=input.files[0];if(!f)return;upload.disabled=true;try{RPGSecurity.imageFile(f);if(f.size>6*1024*1024)throw Error('Use uma imagem de até 6 MB.');const image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(f);});if(!RPGSecurity.image(image))throw Error('Imagem inválida.');if(current!==c)return;await writeAtlas(c.id,image);if(current===c&&active==='atlas')render();}catch(e){toast(e.message||'Erro ao importar mapa.');}finally{upload.disabled=false;}});
 loadImageFromDB(atlasKey(c.id)).then(src=>{
   if(ticket!==version||current!==c||!stage.isConnected)return;
   if(!RPGSecurity.image(src)){stage.append(el('p','worldbook-empty','Importe uma imagem do seu mundo para posicionar cidades e locais.'));return;}
   actions.append(button('Remover mapa',async()=>{if(!confirm('Remover a imagem do atlas? Os registros dos locais serão mantidos.'))return;try{await writeAtlas(c.id,null);if(current===c&&active==='atlas')render();}catch(e){toast('Não foi possível remover o mapa.');}},'ti-trash'));
   const surface=el('div','worldbook-map'),img=el('img');img.alt='Mapa mundial da campanha';img.src=src;surface.append(img);stage.append(surface);
   img.addEventListener('click',e=>{const rect=img.getBoundingClientRect();if(rect.width&&rect.height)editRecord('atlas',null,{x:Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width)),y:Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height))});});
   for(const r of records('atlas'))if(Number.isFinite(r.x)&&Number.isFinite(r.y)&&r.x>=0&&r.x<=1&&r.y>=0&&r.y<=1){const p=button('●',()=>editRecord('atlas',r),null,'worldbook-pin');p.title=r.nome;p.setAttribute('aria-label',r.nome);p.style.left=(r.x*100)+'%';p.style.top=(r.y*100)+'%';surface.append(p);}
 });
}
root.CampaignWorldbook={mount,reset,atlasKey,writeAtlas};
})(typeof window==='undefined'?globalThis:window);

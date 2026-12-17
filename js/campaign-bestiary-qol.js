(function(root){
'use strict';
const Q=root.CampaignQoL,{el,button,modal,field,arr,fold}=Q;
const CAMPAIGNS='rpg_campanhas_v1',SHEETS='rpg_fichas_v1';
const placeKey=(node,point)=>JSON.stringify([node.id,point?.id??null]);

function campaigns(value=RPGStorage.getItem(CAMPAIGNS)){
 return arr(JSON.parse(value||'[]')).filter(c=>c&&typeof c.id==='string'&&typeof c.nome==='string');
}
function nodePlaces(node){
 return [{key:placeKey(node),record:node},...node.pontosInteresse.map(point=>({key:placeKey(node,point),point,record:point}))];
}
function writeHabitats(c,monsterId,initial,selected,name){
 const atlas=root.CampaignAtlas,graph=atlas.graphFor(c),all=graph.nodes.flatMap(nodePlaces),known=new Set(all.map(p=>p.key));
 const edits=new Map();
 for(const key of initial)if(!selected.has(key))edits.set(key,false);
 for(const key of selected)if(!initial.has(key)){
   if(!known.has(key))throw Error('Um dos locais não está mais no Atlas. Reabra a lista de habitats.');
   edits.set(key,true);
 }
 const matching=name?all.filter(p=>fold(p.record.nome)===fold(name)):[];
 if(matching.length>1)throw Error('Há mais de um local com esse nome. Selecione o local na lista.');
 if(matching.length===1)edits.set(matching[0].key,true);
 function update(record,key){
   if(!edits.has(key))return record;
   const existing=arr(record.encontros);
   const encontros=edits.get(key)?[...new Set([...existing,monsterId])]:existing.filter(id=>id!==monsterId);
   return {...record,encontros};
 }
 const atlasNodes=graph.nodes.map(node=>({
   ...update(node,placeKey(node)),
   pontosInteresse:node.pontosInteresse.map(point=>update(point,placeKey(node,point)))
 }));
 if(name&&!matching.length){
   atlasNodes.push({id:crypto.randomUUID(),nome:name,tipo:'Outro',...atlas.openPosition(atlasNodes),encontros:[monsterId],pontosInteresse:[]});
 }
 c.worldbook={...c.worldbook,atlasNodes,atlasLinks:graph.links};
}

function renderHabitats(host,monster){
 const list=el('ul',undefined,'monster-habitat-list');
 for(const c of campaigns()){
   for(const location of Q.locations(c,monster.id)){
     const item=el('li'),link=el('a',c.nome+' · '+location.name);
     link.href='campanha.html?'+new URLSearchParams({id:c.id,tab:'atlas'});
     link.target='_blank';link.rel='noopener';
     item.append(link);list.append(item);
   }
 }
 host.replaceChildren(list.children.length?list:el('p','Nenhum habitat vinculado.','worldbook-muted'));
}

async function habitat(c,monster,refresh,preferredCampaign=''){
 try{if(!c)await RPGStorage.refresh();}catch(e){alert(e.message);return;}
 const available=c?[c]:campaigns();
 const title='Habitats · '+(monster.name||monster.nome||'Criatura');
 const d=modal(title),form=el('form',undefined,'worldbook-form');
 if(!available.length){
   const link=el('a','Abrir Gestor de Campanhas','btn sm');
   link.href='campanha.html';
   d.append(el('p','Crie uma campanha para adicionar habitats ao Atlas.'),link,button('Fechar',()=>d.close()));
   d.showModal();
   return;
 }
 const options=available.map(v=>[v.id,v.nome]);
 const defaultId=c?.id||(available.some(v=>v.id===preferredCampaign)?preferredCampaign:available.length===1?available[0].id:'');
 const campaignSelect=c?null:field(form,'Campanha','select',defaultId,[['','Selecione uma campanha'],...options]);
 if(campaignSelect)campaignSelect.required=true;
 const editor=el('section',undefined,'habitat-editor');
 const search=field(editor,'Buscar local existente','search');
 const list=el('div',undefined,'qol-encounter-list');
 editor.append(list);
 const name=field(editor,'Criar ou vincular pelo nome','text');
 name.maxLength=240;
 name.placeholder='Nome de um local no Atlas';
 const actions=el('div',undefined,'worldbook-actions');
 const save=el('button','Salvar habitats','btn primary');
 save.type='submit';
 actions.append(button('Cancelar',()=>d.close()),save);
 form.append(editor,actions);
 d.append(form);

 let openCampaign,groups,initial,selected;
 function draw(){
   const query=fold(search.value);
   list.replaceChildren();
   for(const node of groups.nodes){
     const entries=nodePlaces(node);
     const matches=entries.filter(entry=>fold(node.nome+' '+(node.regiao||'')+' '+entry.record.nome).includes(query));
     if(!matches.length)continue;
     const box=el('section',undefined,'qol-box');
     if(!matches.includes(entries[0]))box.append(el('h4',node.nome));
     for(const entry of matches){
       const label=el('label',undefined,'people-checkbox habitat-option'),check=el('input');
       check.type='checkbox';check.checked=selected.has(entry.key);
       check.onchange=()=>{if(check.checked)selected.add(entry.key);else selected.delete(entry.key);};
       if(entry.point)label.classList.add('habitat-point');
       label.append(check,document.createTextNode(entry.record.nome));
       box.append(label);
     }
     list.append(box);
   }
   if(!list.children.length)list.append(el('p',groups.nodes.length?'Nenhum local encontrado.':'Nenhum local cadastrado no Atlas.','worldbook-muted'));
 }
 function selectCampaign(){
   openCampaign=c||available.find(v=>v.id===campaignSelect.value);
   editor.hidden=!openCampaign;
   save.disabled=!openCampaign;
   if(!openCampaign)return;
   groups=root.CampaignAtlas.graphFor(openCampaign);
   initial=new Set(groups.nodes.flatMap(nodePlaces).filter(p=>arr(p.record.encontros).includes(monster.id)).map(p=>p.key));
   selected=new Set(initial);
   search.value='';name.value='';
   draw();
 }
 if(campaignSelect)campaignSelect.onchange=selectCampaign;
 search.oninput=draw;
 selectCampaign();
 form.onsubmit=async e=>{
   e.preventDefault();
   if(!openCampaign||save.disabled)return;
   const campaignId=openCampaign.id,locationName=name.value.trim();
   save.disabled=true;
   if(campaignSelect)campaignSelect.disabled=true;
   const apply=(target,sheets)=>{
     if(!sheets.some(f=>f?.id===monster.id&&(f.type==='monster'||f.folder==='monster')))throw Error('A ficha da criatura foi removida.');
     writeHabitats(target,monster.id,initial,selected,locationName);
   };
   try{
     if(c)await Q.update(c,apply);
     else await RPGStorage.mutate([CAMPAIGNS,SHEETS],current=>{
       const all=arr(JSON.parse(current.get(CAMPAIGNS)||'[]')),target=all.find(v=>v?.id===campaignId);
       if(!target)throw Error('A campanha foi removida.');
       apply(target,arr(JSON.parse(current.get(SHEETS)||'[]')));
       return [[CAMPAIGNS,JSON.stringify(all)]];
     });
     d.close();
     refresh();
   }catch(err){alert(err.message);}
   finally{
     save.disabled=false;
     if(campaignSelect)campaignSelect.disabled=false;
   }
 };
 d.showModal();
}

root.CampaignBestiaryQoL={habitat,renderHabitats};
})(window);

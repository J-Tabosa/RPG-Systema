/* One event or one quest branch. External records stay in the campaign. */
(function(root){
'use strict';
const node=typeof module!=='undefined'&&module.exports;
const Q=node?require('./campaign-qol.js'):root.CampaignQoL;
const quests=node?require('./campaign-quests.js'):root.CampaignQuests;
const security=node?require('./security.js'):root.RPGSecurity;
const formats={quests:'RPG-Systema-quest',eventos:'RPG-Systema-event'};
const labels={quests:'missão',eventos:'evento'};
const fields=['nome','objetivo','recompensa','notas','gatilho'];
const idOK=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(v);
const check=(ok,message)=>{if(!ok)throw Error(message);};

function branch(list,id){
 const start=list.find(x=>x.id===id);
 if(!start)return [];
 const out=[start],children=new Map();
 for(const item of list){
   if(!item.parentId)continue;
   if(!children.has(item.parentId))children.set(item.parentId,[]);
   children.get(item.parentId).push(item);
 }
 // normalize() enforces the allowed levels before traversal.
 for(const parent of out)out.push(...(children.get(parent.id)||[]));
 return out;
}

// Allow only editor fields, even when a future campaign adds private metadata.
function record(item,kind){
 check(idOK(item?.id)&&typeof item.nome==='string'&&item.nome.trim(),'Registro sem ID ou título válido.');
 const result={id:item.id};
 for(const key of fields){
   if(item[key]===undefined)continue;
   check(typeof item[key]==='string','Texto inválido em '+key+'.');
   result[key]=item[key];
 }
 if(kind==='quests'){
   check(quests.types.includes(item.tipo),'Tipo de missão inválido.');
   result.tipo=item.tipo;
   result.parentId=item.parentId??'';
   check(result.parentId===''||idOK(result.parentId),'ID da missão superior inválido.');
 }
 if(item.status!==undefined){
   check(quests.statuses.includes(item.status)||(kind==='eventos'&&item.status==='Não ocorreu'),'Status inválido.');
   result.status=item.status;
 }
 if(item.prazoHora!==undefined){
   check(item.prazoHora===null||(Number.isSafeInteger(item.prazoHora)&&item.prazoHora>=0),'Prazo inválido.');
   result.prazoHora=item.prazoHora;
 }
 if(item.npcId!==undefined){
   check(item.npcId===''||idOK(item.npcId),'ID de NPC inválido.');
   result.npcId=item.npcId;
 }
 for(const key of ['monstrosVinculados','dependencias','vinculosTexto']){
   if(item[key]===undefined)continue;
   check(Array.isArray(item[key]),'Lista inválida em '+key+'.');
   result[key]=item[key].map(x=>{
     if(key==='monstrosVinculados'){
       check(idOK(x),'ID de monstro inválido.');
       return x;
     }
     if(key==='dependencias'){
       check(idOK(x?.id)&&Object.hasOwn(formats,x.tipo)&&['concluida','naoConcluida'].includes(x.modo),'Dependência inválida.');
       return {tipo:x.tipo,id:x.id,modo:x.modo};
     }
     check(fields.includes(x?.campo)&&typeof x.ref==='string'&&/^(npc|sheet):[A-Za-z0-9_-]{1,160}$/.test(x.ref)&&
       Number.isSafeInteger(x.inicio)&&Number.isSafeInteger(x.fim)&&x.inicio>=0&&x.fim>x.inicio&&
       typeof x.texto==='string'&&x.texto.length===x.fim-x.inicio,'Referência de texto inválida.');
     const {campo,ref,inicio,fim,texto}=x;
     return {campo,ref,inicio,fim,texto};
   });
 }
 return result;
}

function pack(w,kind,id){
 const items=kind==='quests'?branch(quests.normalize({worldbook:w}),id):Q.arr(w.eventos).filter(x=>x.id===id);
 check(items.length,'Registro indisponível.');
 return {format:formats[kind],version:1,[kind]:items.map(x=>record(x,kind))};
}

function parse(text,kind){
 const data=security.parse(text.replace(/^\uFEFF/,''));
 check(data.format===formats[kind]&&data.version===1&&Array.isArray(data[kind])&&data[kind].length,
   'Escolha um JSON de '+labels[kind]+' exportado nesta aba.');
 const items=data[kind].map(x=>record(x,kind)),byId=new Map(items.map(x=>[x.id,x]));
 check(items.length===byId.size,'Há IDs repetidos no arquivo.');
 if(kind==='eventos')check(items.length===1,'Importe somente um evento por vez.');
 else{
   const [first,...children]=items;
   check(!byId.has(first.parentId)&&children.every(x=>quests.validParent(x.tipo,byId.get(x.parentId),x.id)),
     'O arquivo deve começar pela missão e conter apenas as suas descendentes.');
 }
 return items;
}

function resolveLinks(item,w,sheets,warnings){
 const warn=label=>{warnings.add(item.nome+' — '+label);return false;};
 const npc=id=>Q.arr(w.npcs).some(n=>n.id===id)||warn('NPC ausente ('+id+')');
 const sheet=(id,monster=false)=>sheets.some(f=>f.id===id&&(!monster||f.type==='monster'))||warn('Ficha ausente ('+id+')');
 if(item.npcId&&!npc(item.npcId))item.npcId='';
 if(item.monstrosVinculados)item.monstrosVinculados=item.monstrosVinculados.filter(id=>sheet(id,true));
 if(item.dependencias)item.dependencias=item.dependencias.filter(d=>
   Q.arr(w[d.tipo]).some(x=>x.id===d.id)||warn('Dependência ausente ('+d.id+')'));
 if(!item.vinculosTexto)return;
 const keep=[];
 for(const link of item.vinculosTexto){
   const [type,id]=link.ref.split(':');
   if(!(type==='npc'?npc(id):sheet(id)))continue;
   const text=item[link.campo]||'';
   let {inicio,fim}=link;
   if(text.slice(inicio,fim)!==link.texto){
     // An external edit may have moved the mention. Never guess between matches.
     inicio=text.indexOf(link.texto);
     if(inicio<0||inicio!==text.lastIndexOf(link.texto)){warn('Trecho alterado ou ambíguo “'+link.texto+'”');continue;}
     fim=inicio+link.texto.length;
   }
   if(keep.some(x=>x.campo===link.campo&&x.inicio<fim&&inicio<x.fim)){warn('Trechos sobrepostos em '+link.campo);continue;}
   keep.push({...link,inicio,fim});
 }
 item.vinculosTexto=keep;
}

// Build the entire candidate graph before validating dependencies, including forward links.
function plan(w,kind,items,sheets,{ids=new Map(),parentId=items[0].parentId,meta={}}={}){
 const list=Q.arr(w[kind]),existing=new Map(list.map(x=>[x.id,x])),warnings=new Set();
 const map=id=>ids.get(id)||id;
 const allowed=new Set((kind==='quests'?branch(quests.normalize({worldbook:w}),items[0].id):[]).map(x=>x.id));
 const incoming=items.map((item,i)=>{
   const id=map(item.id),old=existing.get(id);
   check(!old||(!ids.size&&(!i||allowed.has(id))),'Um ID pertence a outra missão. Importe como cópia.');
   const next={...old,...item,id,status:old?.status||item.status||'Disponível'};
   if(kind==='quests')next.parentId=i?map(item.parentId):parentId;
   if(item.dependencias)next.dependencias=item.dependencias.map(d=>d.tipo===kind?{...d,id:map(d.id)}:d);
   return next;
 });
 const changes=new Map(incoming.map(x=>[x.id,x]));
 check(changes.size===items.length,'IDs de destino repetidos.');
 const merged=list.map(x=>changes.get(x.id)||x).concat(incoming.filter(x=>!existing.has(x.id)));
 let result={...w,[kind]:merged};
 for(const item of incoming){
   if(kind==='quests'){
     const parent=merged.find(x=>x.id===item.parentId);
     check((!item.parentId&&item.tipo!=='Subquest')||quests.validParent(item.tipo,parent,item.id),'Selecione uma missão superior válida.');
     check(quests.canChangeType(merged,item.id,item.tipo),'A mudança de tipo deixaria missões filhas sem vínculo.');
   }
   resolveLinks(item,result,sheets,warnings);
 }
 for(const item of incoming){
   // Already staged in merged. Use the normal rules for activation and journal entries.
   result=Q.transition(result,kind,item,existing.get(item.id)||{},meta);
 }
 return {worldbook:result,incoming,warnings:[...warnings]};
}

if(node){module.exports={pack,parse,plan};return;}
function download(c,kind,id){
 try{
   const data=pack(c.worldbook,kind,id);
   // Enforce the same file limits and content rules in both directions.
   const json=JSON.stringify(data,null,2);
   security.file(new Blob([json]));parse(json,kind);
   const slug=Q.fold(data[kind][0].nome).replace(/[^a-z0-9]+/g,'-').slice(0,90).replace(/^-|-$/g,'');
   Q.download(data,(kind==='quests'?'missao-':'evento-')+(slug||id)+'.json');
 }catch(err){toast(err.message);}
}

function choose(c,kind,alive,onDone){
 const input=Q.el('input');
 input.type='file';input.accept='.json,application/json';
 input.onchange=async()=>{
   const file=input.files[0];if(!file)return;
   try{
     security.file(file);
     const items=parse(await file.text(),kind);
     if(alive())preview(c,kind,items,alive,onDone);
   }catch(err){toast(err instanceof SyntaxError?'JSON inválido. Confira o arquivo.':err.message);}
 };
 input.click();
}

function preview(c,kind,items,alive,onDone){
 const w=c.worldbook||{},list=Q.arr(w[kind]),first=items[0];
 const d=Q.modal('Importar '+labels[kind]),form=Q.el('div',undefined,'worldbook-form task-import');
 const existing=new Map(list.map(x=>[x.id,x])),conflict=items.some(x=>existing.has(x.id));
 const copies=new Map(items.map(x=>[x.id,uid()]));
 const mode=conflict?Q.field(form,'IDs já cadastrados','select','update',[
   ['update','Atualizar os existentes e manter o progresso'],['copy','Criar uma cópia com novos IDs']]):null;
 let parent;
 if(kind==='quests'&&['Secundária','Subquest'].includes(first.tipo)){
   const options=quests.normalize(c).filter(x=>quests.validParent(first.tipo,x,first.id));
   parent=Q.field(form,'Missão superior','select',first.parentId,[['',first.tipo==='Subquest'?'Selecione uma missão':'Independente'],...options.map(x=>[x.id,x.nome])]);
   if(!parent.value)parent.value='';
 }
 const summary=Q.el('div',undefined,'qol-box'),warning=Q.el('div',undefined,'event-error'),actions=Q.el('div',undefined,'worldbook-actions');
 warning.setAttribute('role','alert');
 const cancel=Q.button('Cancelar',()=>d.close()),ok=Q.button('Importar',commit,'ti-upload');
 actions.append(cancel,ok);form.append(summary,warning,actions);d.append(form);
 let saving=false,options,shown;
 d.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
 function refresh(){
   const copy=mode?.value==='copy';
   options={ids:copy?copies:new Map(),parentId:parent?.value};
   summary.replaceChildren();warning.replaceChildren();ok.disabled=true;
   for(const item of items){
     const old=!copy&&existing.get(item.id);
     const detail=Q.el('details');
     const title=(old?'Atualizar':'Adicionar')+' · '+(old&&old.nome!==item.nome?old.nome+' → ':'')+item.nome;
     detail.append(Q.el('summary',title),Q.el('small','Status após importar · '+(old?.status||item.status||'Disponível')));
     for(const [key,label] of [['objetivo','Objetivo'],['gatilho','Gatilho'],['notas','Anotações'],['recompensa','Recompensa']]){
       if(item[key]||old?.[key])detail.append(Q.el('strong',label),Q.el('p',(item[key]??old?.[key])||'—','worldbook-detail'));
     }
     summary.append(detail);
   }
   try{
     shown=plan(w,kind,items,getFichasGerais(),options);
     if(shown.warnings.length){
       warning.append(Q.el('strong','Estes vínculos serão removidos. O texto será mantido.'));
       for(const message of shown.warnings)warning.append(Q.el('p',message));
     }
     ok.textContent=shown.warnings.length?'Importar sem esses vínculos':copy?'Criar cópia':conflict?'Confirmar atualização':'Importar';
     ok.disabled=false;
   }catch(err){warning.textContent=err.message;}
 }
 async function commit(){
   if(saving||!alive()||ok.disabled)return;
   saving=true;form.inert=true;
   try{
     await Q.update(c,(fresh,sheets)=>{
       const world=fresh.worldbook||{};
       const latest=new Map(Q.arr(world[kind]).map(x=>[x.id,x]));
       const match=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
       const error='A campanha mudou. Abra o arquivo novamente para conferir a prévia.';
       check(alive()&&shown.incoming.every(x=>match(existing.get(x.id),latest.get(x.id))),error);
       const next=plan(world,kind,items,sheets,{...options,meta:Q.sessionContext(fresh)});
       check(match(next.warnings,shown.warnings)&&match(next.incoming,shown.incoming),error);
       fresh.worldbook=next.worldbook;
     });
   }catch(err){saving=false;form.inert=false;warning.textContent=err.message;return;}
   d.close();
   if(alive()){onDone(shown.incoming[0].id);toast('Importação concluída.');}
 }
 form.addEventListener('change',refresh);refresh();d.showModal();
}
root.CampaignTaskJSON={download,choose};
})(typeof window==='undefined'?globalThis:window);

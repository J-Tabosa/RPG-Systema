/* Portable campaign backup. Only associated records; imports are independent copies. */
(function(root){
'use strict';
const arr=x=>Array.isArray(x)?x:[],copy=x=>JSON.parse(JSON.stringify(x)),safe=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(x);
function sheetReferences(c,scenes=[]){
 const references=new Map(),sceneNames=new Map();
 function add(id,label,session){
   if(!safe(id))return;
   if(!references.has(id))references.set(id,[]);
   references.get(id).push({label,session});
 }
 for(const id of arr(c.participantes))add(id,'Participantes da campanha');
 for(const token of arr(c.worldbook?.base?.tokens))if(token?.kind==='player')add(token.refId,'Personagem no mapa da base');
 for(const id of arr(c.worldbook?.bestiario))add(id,'Bestiário da campanha');
 for(const n of arr(c.worldbook?.atlasNodes||c.worldbook?.atlas)){for(const id of arr(n.encontros))add(id,'Encontro comum: '+n.nome);for(const p of arr(n.pontosInteresse))for(const id of arr(p.encontros))add(id,'Encontro comum: '+n.nome+' / '+p.nome);}
 for(const key of ['quests','eventos'])for(const q of arr(c.worldbook?.[key]))for(const id of arr(q.monstrosVinculados))add(id,(key==='quests'?'Quest ':'Evento ')+q.nome);
 for(const key of ['quests','eventos','diario'])for(const row of arr(c.worldbook?.[key])){
   for(const link of arr(row.vinculosTexto))if(typeof link?.ref==='string'&&link.ref.startsWith('sheet:'))
     add(link.ref.slice(6),'Vínculo no texto de “'+row.nome+'”');
 }
 for(const s of arr(c.sessoes)){
   const sessionName=s.titulo||s.id;
   for(const id of arr(s.monstrosVinculados))add(id,'Ameaça na sessão “'+sessionName+'”');
   const storyIds=new Set();
   for(const text of [s.texto,...arr(s.historico).map(v=>v.texto)])for(const m of String(text||'').matchAll(/data-rpg-ref="sheet:([A-Za-z0-9_-]{1,160})"/g))storyIds.add(m[1]);
   for(const id of storyIds)add(id,'Vínculo no texto da sessão “'+sessionName+'”',s);
   for(const v of arr(s.cenarios))sceneNames.set(v.id,[sessionName,v.nome||v.id]);
 }
 for(const r of arr(c.worldbook?.npcs)){
   add(r.fichaId,'NPC “'+r.nome+'”');
   if(r.leaderType==='sheet')add(r.leaderId,'Líder do grupo “'+r.nome+'”');
 }
 for(const {id,mode,state} of scenes){
   const place=sceneNames.get(id);
   const location=place?' no cenário “'+place[1]+'” da sessão “'+place[0]+'”':' no cenário'+(id?' '+id:'');
   const phase=mode==='template'?' (preparação)':mode==='run'?' (em jogo)':'';
   for(const v of arr(state.combatants))add(v.fichaId,'Combatente “'+v.name+'”'+location+phase);
 }
 return references;
}
function refs(c,states=[]){return [...sheetReferences(c,states.map(state=>({state}))).keys()];}
function remap(c,states,ids,newId){
 const campaign=copy(c),map=id=>ids.get(id)||id,sceneIds=new Map();
 campaign.id=newId();campaign.participantes=arr(campaign.participantes).map(map);
 for(const s of arr(campaign.sessoes)){s.id=newId();s.monstrosVinculados=arr(s.monstrosVinculados).map(map);if(typeof s.texto==='string')s.texto=s.texto.replace(/data-rpg-ref="sheet:([A-Za-z0-9_-]{1,160})"/g,(_,id)=>'data-rpg-ref="sheet:'+map(id)+'"');for(const v of arr(s.historico))if(typeof v.texto==='string')v.texto=v.texto.replace(/data-rpg-ref="sheet:([A-Za-z0-9_-]{1,160})"/g,(_,id)=>'data-rpg-ref="sheet:'+map(id)+'"');for(const scene of arr(s.cenarios)){const old=scene.id;scene.id=newId();sceneIds.set(old,scene.id);}}
 if(campaign.worldbook){const w=campaign.worldbook;for(const n of arr(w.atlasNodes||w.atlas)){if(Array.isArray(n.encontros))n.encontros=n.encontros.map(map);for(const p of arr(n.pontosInteresse))if(Array.isArray(p.encontros))p.encontros=p.encontros.map(map);}for(const key of ['quests','eventos'])for(const q of arr(w[key]))if(Array.isArray(q.monstrosVinculados))q.monstrosVinculados=q.monstrosVinculados.map(map);if(Array.isArray(w.bestiario))w.bestiario=w.bestiario.map(map);for(const r of arr(w.npcs)){if(r.fichaId)r.fichaId=map(r.fichaId);if(r.leaderType==='sheet'&&r.leaderId)r.leaderId=map(r.leaderId);for(const t of arr(r.loja?.transacoes))if(t.jogadorId)t.jogadorId=map(t.jogadorId);}}
 for(const key of ['quests','eventos','diario'])for(const row of arr(campaign.worldbook?.[key])){
   for(const link of arr(row.vinculosTexto))if(typeof link?.ref==='string'&&link.ref.startsWith('sheet:'))
     link.ref='sheet:'+map(link.ref.slice(6));
 }
 for(const token of arr(campaign.worldbook?.base?.tokens))if(token?.kind==='player')token.refId=map(token.refId);
 for(const s of states)for(const v of arr(s.state.combatants))if(v.fichaId)v.fichaId=map(v.fichaId);
 return {campaign,sceneIds};
}
function sceneIds(c){return arr(c.sessoes).flatMap(s=>arr(s.cenarios).map(v=>v.id));}
function validateState(s){
 validateMap(s);
 if(s.phases!==undefined||s.phaseIndex!==undefined){
   if(!Array.isArray(s.phases)||!Number.isInteger(s.phaseIndex)||s.phaseIndex<0||s.phaseIndex>=s.phases.length)throw Error('Fase inicial inválida.');
   for(const [index,slot] of s.phases.entries()){
     if(!slot||typeof slot.name!=='string'||slot.name.length>48)throw Error('Nome de fase inválido.');
     if(index===s.phaseIndex){
       if(slot.layout!==undefined)throw Error('Mapa duplicado na fase ativa.');
       continue;
     }
     if(!slot.layout||slot.layout.phases||slot.layout.combatants||slot.layout.combatState)throw Error('Mapa de fase inválido.');
     validateMap({...slot.layout,combatants:[]});
   }
 }
 return s;
}
function validateMap(s){
 const n=s?.settings;if(!n||!['square','hex'].includes(n.type)||!Number.isInteger(n.cols)||!Number.isInteger(n.rows)||n.cols<1||n.rows<1||n.cols>Math.floor(Number.MAX_SAFE_INTEGER/320)||n.rows>Math.floor(Number.MAX_SAFE_INTEGER/320)||!Number.isFinite(n.size)||n.size<12||n.size>160||!Number.isFinite(n.meters)||n.meters<.1||n.meters>1000||!Array.isArray(s.combatants)||!Array.isArray(s.positions)||s.combatants.length>10000)throw Error('Estado de cenário inválido.');
 if(s.combatants.some(v=>!v||!safe(v.id)||typeof v.name!=='string'||!['monster','player','neutral','npc','enemy','ally'].includes(v.type)))throw Error('Combatente inválido.');
 if(s.positions.some(v=>!Array.isArray(v)||v.length!==2||!safe(v[0])||!Number.isInteger(v[1]?.col)||!Number.isInteger(v[1]?.row)))throw Error('Posições inválidas.');
 if(s.image&&(!Number.isFinite(s.image.w)||!Number.isFinite(s.image.h)||s.image.w<=0||s.image.h<=0||s.image.w>100000||s.image.h>100000||!Number.isFinite(s.image.scale)||s.image.scale<=0||!Number.isFinite(s.image.x)||!Number.isFinite(s.image.y)))throw Error('Dimensões de mapa inválidas.');
 return s;
}
if(typeof module!=='undefined'&&module.exports){module.exports={refs,sheetReferences,remap,sceneIds,validateState};return;}
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true}),ZIP=root.RPGBackupZip,sec=root.RPGSecurity;
const MIME=/^image\/(png|jpeg|webp|gif|bmp|avif)$/i;
let busy=false;
function readArray(key){const data=JSON.parse((globalThis.RPGStorage||localStorage).getItem(key)||'[]');if(!Array.isArray(data))throw Error('Armazenamento inválido: '+key);return data;}
function fresh(){return 'backup_'+crypto.randomUUID().replaceAll('-','');}
function openScenes(){return new Promise((res,rej)=>{const r=indexedDB.open('rpg_scenarios',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('scenes'))r.result.createObjectStore('scenes');};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
async function get(dbFn,store,key){const db=await dbFn();try{return await new Promise((res,rej)=>{const t=db.transaction(store,'readonly'),r=t.objectStore(store).get(key);t.oncomplete=()=>res(r.result);t.onerror=t.onabort=()=>rej(t.error||Error('Falha ao ler banco local.'));});}finally{db.close();}}
async function batch(dbFn,store,rows,remove=false){if(!rows.length)return;const db=await dbFn();try{await new Promise((res,rej)=>{const t=db.transaction(store,'readwrite'),s=t.objectStore(store);t.oncomplete=res;t.onabort=t.onerror=()=>rej(t.error||Error('Falha ao gravar banco local.'));try{for(const [key,value] of rows){if(remove)s.delete(key);else if(store==='scenes')s.add(value,key);else s.add({id:key,image:value});}}catch(e){t.abort();rej(e);}});}finally{db.close();}}
async function checkMap(source,meta){const owns=source instanceof Blob,url=owns?URL.createObjectURL(source):source;try{const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(Error('Imagem de mapa corrompida.'));i.src=url;});if(img.naturalWidth!==meta.w||img.naturalHeight!==meta.h)throw Error('Dimensões do mapa não correspondem ao arquivo.');}finally{if(owns)URL.revokeObjectURL(url);}}
const readPhoto=async key=>(await get(openImagesDB,STORE_NAME,key))?.image;
function campaignPhotoKeys(c){
 const keys=[c.id,'campaign-atlas:'+c.id,'campaign-atlas:'+c.id+':base:map'];
 for(const n of root.CampaignAtlas.graphFor(c).nodes){keys.push(root.CampaignAtlas.imageKey(c.id,n.id));for(const p of root.CampaignAtlas.pointsOf(n))keys.push(root.CampaignAtlas.poiImageKey(c.id,n.id,p.id));}
 for(const r of root.CampaignPeople.records(c))keys.push(root.CampaignPeople.photoKey(c.id,r.id));return [...new Set(keys)];
}
function download(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function jsonBytes(v){const text=JSON.stringify(v),b=enc.encode(text);if(b.length>sec.MAX_JSON)throw Error('Um registro do backup excede 32 MB.');return b;}
function confirmPartialBackup(missing,references){
 const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
 const dialog=el('dialog','','worldbook-dialog backup-missing-dialog');
 const title=el('h3',missing.length===1?'1 ficha vinculada ausente':missing.length+' fichas vinculadas ausentes');
 title.id='backupMissingTitle';dialog.setAttribute('aria-labelledby',title.id);
 const message=el('p',missing.length===1?'Esta ficha está ausente neste navegador.':'Estas fichas estão ausentes neste navegador.');
 const list=el('ul','','backup-missing-list'),linksBySession=new Map();
 function sourceText(id,source){
   if(!source.session)return source.label;
   if(!linksBySession.has(source.session)){
     const template=el('template'),labels=new Map();
     template.innerHTML=String(source.session.texto||'');
     for(const link of template.content.querySelectorAll('[data-rpg-ref^="sheet:"]')){
       const sheetId=link.dataset.rpgRef.slice(6),label=link.textContent.trim().replace(/\s+/g,' ').slice(0,120);
       if(!label)continue;
       if(!labels.has(sheetId))labels.set(sheetId,new Set());
       labels.get(sheetId).add('“'+label+'”');
     }
     linksBySession.set(source.session,labels);
   }
   const labels=linksBySession.get(source.session).get(id);
   return labels?.size?source.label+' · '+[...labels].join(', '):source.label;
 }
 for(const id of missing){
   const row=el('li'),identifier=el('p','ID da ficha '),sources=el('ul');
   identifier.append(el('code',id));
   const labels=new Set(references.get(id).map(source=>sourceText(id,source)));
   for(const label of labels)sources.append(el('li',label));
   row.append(identifier,sources);list.append(row);
 }
 const actions=el('form','','worldbook-actions');
 actions.method='dialog';
 const cancel=el('button','Cancelar','btn'),proceed=el('button','Exportar mesmo assim','btn primary');
 cancel.type=proceed.type='submit';cancel.value='cancel';proceed.value='export';cancel.autofocus=true;
 actions.append(cancel,proceed);dialog.append(title,message,list,actions);
 return new Promise(resolve=>{
   dialog.addEventListener('close',()=>{dialog.remove();resolve(dialog.returnValue==='export');},{once:true});
   document.body.append(dialog);dialog.showModal();
 });
}
async function exportComplete(c){
 if(busy)return;busy=true;try{
 const entries=[],manifest={format:'RPG-Systema-campaign',version:1,campaign:'campaign.json',sheets:[],scenes:[],photos:[],missing:[],folders:[]};
 let total=0;function add(name,bytes){total+=bytes.length+name.length*2+80;if(total>ZIP.LIMIT)throw Error('Backup acima de 512 MB.');entries.push([name,bytes]);return name;}
 function json(name,v){const bytes=jsonBytes(v);sec.parse(dec.decode(bytes),{richText:name==='campaign.json'});return add(name,bytes);}
 async function photo(key,inline){let src=await readPhoto(key);if(src==null)src=inline;if(src==null||src==='')return;if(!sec.image(src))throw Error('Imagem inválida em '+key);manifest.photos.push({key,file:add('photos/'+manifest.photos.length+'.txt',enc.encode(src))});}
 toast('Preparando backup completo…');
 const sceneList=sceneIds(c);if(new Set(sceneList).size!==sceneList.length)throw Error('IDs duplicados de cenário.');
 const stateList=[];for(const id of sceneList){if(!safe(id))throw Error('ID de cenário inválido.');for(const mode of ['template','run']){const state=await get(openScenes,'scenes',id+':'+mode);if(!state)continue;validateState(state);const i=manifest.scenes.length,record={id,mode,file:'scenes/'+i+'.json'},s={...state};
 async function exportMap(layout,meta,path){
   if(!layout.image)return;
   layout.image={...layout.image};const blob=layout.image.blob;
   if(blob instanceof Blob){
     if(!MIME.test(blob.type)||blob.size>sec.MAX_IMAGE)throw Error('Mapa inválido ou acima de 24 MB.');
     await checkMap(blob,layout.image);
     meta.map=add(path+'.bin',new Uint8Array(await blob.arrayBuffer()));meta.mime=blob.type;
     delete layout.image.blob;delete layout.image.url;
   }else if(sec.image(layout.image.url)){
     await checkMap(layout.image.url,layout.image);
     meta.mapText=add(path+'.txt',enc.encode(layout.image.url));delete layout.image.url;
   }else throw Error('Mapa sem imagem local.');
 }
 await exportMap(s,record,'maps/'+i);
 if(s.phases){
   record.phaseMaps=s.phases.map(()=>({}));
   for(const [index,slot] of s.phases.entries()){
     if(slot.layout)await exportMap(slot.layout,record.phaseMaps[index],'maps/'+i+'-phase-'+index);
   }
 }
 json(record.file,s);manifest.scenes.push(record);stateList.push({id,mode,state:s});}}
 const all=readArray(SK_FICHAS),references=sheetReferences(c,stateList),folders=readArray('rpg_monstros_pastas');for(const id of references.keys()){const f=all.find(v=>v.id===id);if(!f){manifest.missing.push(id);continue;}const data=copy(f);if(!data.type)data.type='player';if(typeof data.name!=='string'||!['monster','player','neutral','npc'].includes(data.type))throw Error('Ficha inválida: '+id);delete data.characterImg;delete data.fullBodyImg;manifest.sheets.push({id,file:json('sheets/'+manifest.sheets.length+'.json',data)});await photo(id,f.characterImg);await photo(id+'_full',f.fullBodyImg);if(f.type==='monster'&&f.folder&&!manifest.folders.some(v=>v.key===f.folder)){const folder=folders.find(v=>v.id===f.folder);manifest.folders.push({key:f.folder,nome:folder?.nome||f.folder});}}
 for(const key of campaignPhotoKeys(c))await photo(key);
 if(manifest.missing.length&&!await confirmPartialBackup(manifest.missing,references))return;
 json(manifest.campaign,c);json('manifest.json',manifest);
 download(ZIP.pack(entries),(c.nome.replace(/[^a-zA-Z0-9_-]/g,'_')||'Campanha')+'_Completa.zip');
 toast(manifest.missing.length?'Backup exportado sem as fichas ausentes.':'Backup completo exportado: '+manifest.sheets.length+' fichas, '+manifest.scenes.length+' estados de cenário.');
 }catch(e){console.error(e);alert('Não foi possível exportar: '+e.message);}finally{busy=false;}
}
async function importComplete(file){
 if(busy)return;busy=true;try{
 sec.file(file,ZIP.LIMIT);const files=ZIP.unpack(new Uint8Array(await file.arrayBuffer())),used=new Set();
 function take(name){if(typeof name!=='string'||used.has(name)||!files.has(name))throw Error('Arquivo ausente ou repetido no backup: '+name);used.add(name);return files.get(name);}
 function json(name,richText=false){const bytes=take(name);if(bytes.length>sec.MAX_JSON)throw Error('Registro acima de 32 MB.');return sec.parse(dec.decode(bytes),{richText});}
 function imageText(name){const bytes=take(name);if(bytes.length>sec.MAX_JSON)throw Error('Imagem acima do limite.');const v=dec.decode(bytes);if(!sec.image(v))throw Error('Imagem inválida.');return v;}
 const m=json('manifest.json');if(m.format!=='RPG-Systema-campaign'||m.version!==1||!Array.isArray(m.sheets)||!Array.isArray(m.scenes)||!Array.isArray(m.photos))throw Error('Formato de backup não reconhecido.');
 const c=json(m.campaign,true);if(!safe(c.id)||typeof c.nome!=='string'||!c.nome.trim()||!Array.isArray(c.sessoes))throw Error('Campanha inválida.');
 for(const s of c.sessoes){if(!s||!safe(s.id)||s.cenarios!==undefined&&!Array.isArray(s.cenarios))throw Error('Sessão inválida.');s.texto=limparHTMLColado(String(s.texto||''),true);}
 const oldSceneIds=sceneIds(c),sceneSet=new Set(oldSceneIds);if(sceneSet.size!==oldSceneIds.length||oldSceneIds.some(id=>!safe(id)))throw Error('IDs de cenário inválidos ou duplicados.');
 const sheets=[],ids=new Map();for(const v of m.sheets){if(!safe(v.id)||ids.has(v.id))throw Error('Ficha duplicada ou inválida.');const f=json(v.file);if(f.id!==v.id||typeof f.name!=='string'||!['monster','player','neutral','npc'].includes(f.type))throw Error('Ficha inválida.');ids.set(v.id,fresh());sheets.push(f);}
 async function importMap(layout,meta){
   if(!layout?.image){
     if(meta?.map||meta?.mapText)throw Error('Mapa sem estado.');
     return;
   }
   if(!meta||layout.image.url!==undefined||layout.image.blob!==undefined)throw Error('Dados da imagem de mapa inválidos.');
   if(meta.map&&MIME.test(meta.mime)){
     const bytes=take(meta.map);if(!bytes.length||bytes.length>sec.MAX_IMAGE)throw Error('Mapa acima do limite.');
     const blob=new Blob([bytes],{type:meta.mime});
     await checkMap(blob,layout.image);layout.image.blob=blob;
   }else if(meta.mapText){
     layout.image.url=imageText(meta.mapText);await checkMap(layout.image.url,layout.image);
   }else throw Error('Mapa ausente.');
 }
 const states=[],stateKeys=new Set();
 for(const v of m.scenes){
   const key=v.id+':'+v.mode;
   if(!sceneSet.has(v.id)||!['template','run'].includes(v.mode)||stateKeys.has(key))throw Error('Cenário duplicado ou inválido.');
   stateKeys.add(key);const state=validateState(json(v.file));
   await importMap(state,v);
   if(state.phases){
     if(!Array.isArray(v.phaseMaps)||v.phaseMaps.length!==state.phases.length)throw Error('Fases ausentes no backup.');
     for(const [index,slot] of state.phases.entries())await importMap(slot.layout,v.phaseMaps[index]);
   }
   states.push({id:v.id,mode:v.mode,state});
 }
 const wanted=refs(c,states.map(v=>v.state)),missing=wanted.filter(id=>!ids.has(id));for(const id of missing)ids.set(id,fresh());
 if(sheets.some(f=>!wanted.includes(f.id)))throw Error('Ficha não vinculada no backup.');
 const oldSheets=readArray(SK_FICHAS),oldFolders=readArray('rpg_monstros_pastas'),oldCampaigns=readArray(SK_CAMPO_CAMPANHAS);
 const previousSheets=new Map(oldSheets.filter(f=>f&&safe(f.id)).map(f=>[f.id,f]));
 const compatible=sheets.filter(f=>{const local=previousSheets.get(f.id);return local&&(local.type||'player')===f.type&&(local.name||local.nome)===f.name;});
 const reuse=compatible.length>0&&confirm('Encontradas '+compatible.length+' ficha(s) já existentes. Reutilizá-las para economizar espaço?\n\nOK: manter as fichas atuais (incluindo o progresso dos personagens), compartilhadas pelas duas campanhas.\nCancelar: criar cópias independentes de todas as fichas.');
 const reused=new Set(reuse?compatible.map(f=>f.id):[]);
 for(const id of reused)ids.set(id,id);
 if(reuse)for(const id of missing)if(previousSheets.has(id))ids.set(id,id);
 const newSheets=sheets.filter(f=>!reused.has(f.id));
 const unresolved=missing.filter(id=>ids.get(id)!==id);
 const {campaign,sceneIds:newScenes}=remap(c,states,ids,fresh);
 const allowed=new Map();for(const key of campaignPhotoKeys(c)){const next=key===c.id?campaign.id:key.replace('campaign-atlas:'+c.id,'campaign-atlas:'+campaign.id);allowed.set(key,next);}
 for(const f of sheets){allowed.set(f.id,ids.get(f.id));allowed.set(f.id+'_full',ids.get(f.id)+'_full');}
 const photos=[],seenPhotos=new Set();for(const p of m.photos){if(!allowed.has(p.key)||seenPhotos.has(p.key))throw Error('Imagem sem vínculo ou duplicada.');seenPhotos.add(p.key);const image=imageText(p.file);if(!reused.has(p.key)&&!(p.key.endsWith('_full')&&reused.has(p.key.slice(0,-5))))photos.push([allowed.get(p.key),image]);}
 if(used.size!==files.size)throw Error('Backup contém arquivos inesperados.');
 if(!confirm('Importar uma cópia de '+campaign.nome+' com '+newSheets.length+' ficha(s) nova(s), '+reused.size+' reutilizada(s) e '+states.length+' estados de cenário? Nenhum registro atual será sobrescrito.'+(unresolved.length?'\nAtenção: '+unresolved.length+' ficha(s) continuam ausentes.':'')))return;
 const folderMap=new Map(),newFolders=[...oldFolders];for(const f of newSheets){const previous=f.id;f.id=ids.get(previous);if(f.type==='monster'){const key=f.folder||'base';if(!folderMap.has(key)){const id=fresh(),label=arr(m.folders).find(v=>v.key===key)?.nome||key;folderMap.set(key,id);newFolders.push({id,nome:campaign.nome+' · '+label});}f.folder=folderMap.get(key);}}
 const sceneRows=states.map(v=>[newScenes.get(v.id)+':'+v.mode,v.state]);
 const updates=[[SK_FICHAS,JSON.stringify([...oldSheets,...newSheets])],['rpg_monstros_pastas',JSON.stringify(newFolders)],[SK_CAMPO_CAMPANHAS,JSON.stringify([...oldCampaigns,campaign])]],previous=updates.map(([k])=>[k,(globalThis.RPGStorage||localStorage).getItem(k)]);let imagesDone=false,scenesDone=false,storageDone=[];
 try{await batch(openImagesDB,STORE_NAME,photos);imagesDone=true;await batch(openScenes,'scenes',sceneRows);scenesDone=true;
 if(globalThis.RPGStorage){await RPGStorage.commit(updates,previous);}else{for(const [k,v] of updates){if((globalThis.RPGStorage||localStorage).getItem(k)===v)continue;(globalThis.RPGStorage||localStorage).setItem(k,v);storageDone.push(k);}}
 }catch(e){for(const [k,v] of previous)if(storageDone.includes(k)){if(v===null)(globalThis.RPGStorage||localStorage).removeItem(k);else (globalThis.RPGStorage||localStorage).setItem(k,v);}if(scenesDone)await batch(openScenes,'scenes',sceneRows,true);if(imagesDone)await batch(openImagesDB,STORE_NAME,photos,true);throw e;}
 campanhas=[...oldCampaigns,campaign];if(typeof campanhasBase!=='undefined')campanhasBase=JSON.stringify(campanhas);toast('Campanha completa importada com sucesso!');renderHubCampanhas();
 }catch(e){console.error(e);alert('Falha ao importar backup: '+e.message+((e.name==='QuotaExceededError'||/quota/i.test(e.message))?'\nO navegador está sem espaço no armazenamento local. Tente reutilizar as fichas existentes. Se já fez isso, exporte seus dados antes de remover fichas ou campanhas desnecessárias. Nenhum dado original foi substituído.':''));}finally{busy=false;}
}
root.CampaignBackup={exportComplete,importComplete};
})(typeof window==='undefined'?globalThis:window);

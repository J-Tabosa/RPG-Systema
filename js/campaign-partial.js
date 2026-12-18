/* Import just the chapter, its people, threats and optional worldbook records. */
(function(root){
'use strict';
const arr=v=>Array.isArray(v)?v:[],safe=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(v),name=v=>String(v??'').trim(),fold=v=>name(v).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR'),clone=v=>JSON.parse(JSON.stringify(v)),unique=v=>[...new Set(v)],sheetType=f=>f.type||'player',groupType=n=>['Grupo','Facção','Organização'].includes(n.tipo)?n.tipo:'NPC';
function fail(msg){throw Error(msg);}
function list(v,label){if(v===undefined)return [];if(!Array.isArray(v))fail(label+' precisa ser uma lista.');return v;}
function validate(pack){
 if(!pack||pack.format!=='RPG-Systema-chapter'||pack.version!==1)fail('Use um JSON de capítulo RPG-Systema-chapter, versão 1.');
 const sessions=list(pack.sessoes,'Capítulos');
 if(!sessions.length&&typeof pack.texto!=='string'&&!['npcs','fichas','quests','eventos'].some(k=>arr(pack[k]).length))fail('O pacote não contém conteúdo.');
 if(sessions.length&&pack.texto!==undefined)fail('Use sessoes ou texto, não ambos.');
 for(const [key,title] of [['fichas','Ficha'],['npcs','NPC'],['quests','Quest'],['eventos','Evento'],['sessoes','Capítulo']]){
  const seen=new Set();
  for(const v of list(pack[key],key)){if(!v||!safe(v.id)||seen.has(v.id))fail(title+' com ID inválido ou repetido.');seen.add(v.id);
   if(!name(key==='sessoes'?v.titulo:key==='fichas'?v.name:v.nome))fail(title+' sem nome.');
   if(key==='sessoes'&&(typeof v.texto!=='string'||arr(v.cenarios).length))fail('Importação parcial aceita texto, não estados de cenário.');
   if(key==='fichas'&&(!['monster','player','neutral','npc'].includes(v.type)||!Array.isArray(v.attrs)||!Array.isArray(v.combat)))fail('Ficha incompleta: '+v.name+'. Inclua atributos, combate e tipo.');
   if(key==='fichas'&&(v.characterImg||v.fullBodyImg))fail('Use o backup completo para importar imagens de fichas.');
  }
 }
 return pack;
}
function findExisting(items,record,label,getName,getType){
 const match=items.find(v=>v.id===record.id);
 if(match){if(getType(match)!==getType(record))fail(label+' tem ID já utilizado por outro registro: '+record.id);return match;}
 const matches=items.filter(v=>getType(v)===getType(record)&&fold(getName(v))===fold(getName(record)));
 if(matches.length>1)fail('Há mais de um '+label+' com o nome '+getName(record)+'. Use o ID exato.');
 return matches[0];
}
function plan(campaign,sheets,folders,pack,{mode='new',targetId='',sanitize=s=>s}={}){
 validate(pack);if(!['new','append','replace','records'].includes(mode))fail('Modo de importação inválido.');
 const c=clone(campaign),all=clone(sheets),fs=clone(folders),w=c.worldbook={...(c.worldbook||{})};
 c.sessoes=arr(c.sessoes);for(const k of ['npcs','quests','eventos','bestiario'])w[k]=arr(w[k]);
 const counts={chapters:0,sections:0,newSheets:0,reusedSheets:0,newNPCs:0,reusedNPCs:0,quests:0,events:0};
 const sheetMap=new Map(),npcMap=new Map(),questMap=new Map(),eventMap=new Map(),linkedSheets=new Map(),addedTasks=[];
 for(const n of arr(pack.npcs)){const old=findExisting(w.npcs,n,'NPC',v=>v.nome,groupType);if(old?.fichaId&&n.fichaId&&all.some(f=>f.id===old.fichaId)){if(linkedSheets.has(n.fichaId)&&linkedSheets.get(n.fichaId)!==old.fichaId)fail('Uma ficha foi vinculada a NPCs diferentes.');linkedSheets.set(n.fichaId,old.fichaId);}}
 for(const f of arr(pack.fichas)){
  const linked=linkedSheets.get(f.id);const old=linked?all.find(v=>v.id===linked):findExisting(all,f,'ficha',v=>v.name||v.nome,sheetType);if(old&&sheetType(old)!==sheetType(f))fail('Ficha vinculada possui tipo incompatível: '+f.name);
  if(old){sheetMap.set(f.id,old.id);counts.reusedSheets++;continue;}
  const copy=clone(f);if(copy.type==='monster'){if(!fs.some(x=>x.id===copy.folder))copy.folder='base';if(!fs.some(x=>x.id===copy.folder))fs.push({id:copy.folder,nome:'Base'});}
  else{copy.folder=copy.type==='player'?'player':'npc';copy.spellSlots=arr(copy.spellSlots).length?copy.spellSlots:Array.from({length:9},(_,i)=>({level:i+1,total:0,used:0}));}
  for(const k of ['skills','habilidades','equipment','spells'])copy[k]=arr(copy[k]);
  all.push(copy);sheetMap.set(f.id,copy.id);counts.newSheets++;
 }
 function sheetId(id,monster=false){if(!safe(id))fail('Vínculo de ficha inválido.');const mapped=sheetMap.get(id)||id,f=all.find(x=>x.id===mapped);if(!f||monster&&sheetType(f)!=='monster')fail('Ficha '+id+' não encontrada. Inclua a ficha completa no pacote.');return mapped;}
 const newNPCs=[];
 for(const n of arr(pack.npcs)){
  const old=findExisting(w.npcs,n,'NPC',v=>v.nome,groupType);
  if(old){npcMap.set(n.id,old.id);counts.reusedNPCs++;newNPCs.push({input:n,record:old,existing:true});}
  else{const record={...clone(n),tipo:groupType(n),relacao:n.relacao||'Desconhecido'};w.npcs.push(record);npcMap.set(n.id,record.id);newNPCs.push({input:n,record,existing:false});counts.newNPCs++;}
 }
 function npcId(id){if(!safe(id))fail('Vínculo de NPC inválido.');const mapped=npcMap.get(id)||id;if(!w.npcs.some(n=>n.id===mapped))fail('NPC '+id+' não encontrado no pacote ou campanha.');return mapped;}
 for(const {input:n,record:r,existing} of newNPCs){
  if(n.fichaId&&(!existing||!r.fichaId))r.fichaId=sheetId(n.fichaId);
  if(n.groupId&&(!existing||!r.groupId)){const id=npcId(n.groupId);if(id===r.id||groupType(w.npcs.find(v=>v.id===id))==='NPC')fail('Grupo inválido: '+n.groupId);r.groupId=id;}
  if(!existing&&Array.isArray(n.relacoes))r.relacoes=n.relacoes.map(rel=>({...rel,npcId:npcId(rel.npcId)}));
  if(n.leaderId&&(!existing||!r.leaderId)){if(!['sheet','npc'].includes(n.leaderType))fail('Tipo de líder inválido.');r.leaderType=n.leaderType;r.leaderId=n.leaderType==='sheet'?sheetId(n.leaderId):npcId(n.leaderId);}
 }
 function refs(ids){return unique(list(ids,'Monstros vinculados').map(id=>sheetId(id,true)));}
 for(const key of ['quests','eventos']){
  const added=[];
  for(const item of arr(pack[key])){
   const old=findExisting(w[key],item,key==='quests'?'quest':'evento',v=>v.nome,()=>key);
   const links=refs(item.monstrosVinculados);
   if(old){old.monstrosVinculados=unique([...arr(old.monstrosVinculados),...links]);(key==='quests'?questMap:eventMap).set(item.id,old.id);continue;}
   const n={...clone(item),status:item.status||'Disponível',monstrosVinculados:links};
   if(key==='quests'){n.tipo=n.tipo||'Secundária';questMap.set(item.id,n.id);}
   w[key].push(n);added.push(n);addedTasks.push([key,n]);(key==='quests'?questMap:eventMap).set(item.id,n.id);counts[key==='quests'?'quests':'events']++;
  }
  if(key==='quests')for(const q of added){if(q.parentId){q.parentId=questMap.get(q.parentId)||q.parentId;const parent=w.quests.find(v=>v.id===q.parentId);if(q.parentId===q.id||!parent||!(q.tipo==='Secundária'?parent.tipo==='Principal':q.tipo==='Subquest'&&['Principal','Secundária','Pessoal'].includes(parent.tipo)))fail('Quest superior inválida: '+q.parentId);}}
 }
 for(const [key,n] of addedTasks){
  for(const x of arr(n.vinculosTexto)){
    if(typeof x?.ref!=='string'||!/^(npc|sheet):[A-Za-z0-9_-]{1,160}$/.test(x.ref))fail('Referência de texto inválida.');
    const [kind,id]=x.ref.split(':');
    x.ref=kind+':'+(kind==='npc'?npcId(id):sheetId(id));
  }
  if(n.npcId)n.npcId=npcId(n.npcId);if(Array.isArray(n.dependencias))n.dependencias=n.dependencias.map(d=>({...d,id:(d.tipo==='quests'?questMap:eventMap).get(d.id)||d.id}));if(n.dependencias?.some(d=>!['quests','eventos'].includes(d.tipo)||!w[d.tipo].some(v=>v.id===d.id)))fail('Dependência ausente na importação: '+n.nome);}
 function narrative(text){return sanitize(text).replace(/data-rpg-ref="(npc|sheet):([A-Za-z0-9_-]{1,160})"/g,(_,kind,id)=>'data-rpg-ref="'+kind+':'+(kind==='npc'?npcId(id):sheetId(id))+'"');}
 const ss=arr(pack.sessoes);
 if(mode==='new'){
  if(pack.texto!==undefined)fail('Selecione um capítulo para acrescentar esta seção.');
  for(const s of ss){if(c.sessoes.some(v=>v.id===s.id||fold(v.titulo)===fold(s.titulo)))fail('Já existe '+s.titulo+'. Selecione acrescentar ou substituir o capítulo.');
   c.sessoes.push({id:s.id,titulo:s.titulo,subtitulo:name(s.subtitulo),texto:narrative(s.texto),monstrosVinculados:refs(s.monstrosVinculados),cenarios:[]});counts.chapters++;
  }
 }else if(mode==='append'||mode==='replace'){
  const target=c.sessoes.find(s=>s.id===targetId);if(!target)fail('Escolha um capítulo existente.');
  if(ss.length>1||!ss.length&&typeof pack.texto!=='string')fail('Este modo aceita somente um capítulo ou uma seção.');
  const source=ss[0]||pack,html=narrative(source.texto);
  if(typeof globalThis.CampaignQoL!=='undefined')target.historico=globalThis.CampaignQoL.checkpoint(target,Date.now(),'Antes de importar',true);
  target.texto=mode==='append'?String(target.texto||'')+html:html;
  if(mode==='replace'&&ss.length){target.titulo=source.titulo;target.subtitulo=name(source.subtitulo);}
  target.monstrosVinculados=unique([...arr(target.monstrosVinculados),...refs(source.monstrosVinculados)]);counts.sections++;
 }else if(ss.length||pack.texto!==undefined)fail('O pacote inclui texto. Escolha um modo de capítulo.');
 w.bestiario=unique([...w.bestiario,...arr(pack.fichas).filter(f=>f.type==='monster').map(f=>sheetId(f.id,true)),...refs(pack.bestiario)]);
 return {campaign:c,sheets:all,folders:fs,counts,selectedId:mode==='new'&&ss.length?ss[0].id:targetId};
}
if(typeof module!=='undefined'&&module.exports){module.exports={validate,plan};return;}
const C='rpg_campanhas_v1',F='rpg_fichas_v1',P='rpg_monstros_pastas';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
function button(text,fn){const b=el('button',text);b.type='button';b.className='btn sm';b.onclick=fn;return b;}
async function open(file){
 try{
  RPGSecurity.file(file);const pack=validate(RPGSecurity.parse(await file.text(),{richText:true}));
  const active=getCampanhaAtiva();if(!active)fail('Abra uma campanha primeiro.');
  const activeId=active.id;const dialog=el('dialog');dialog.className='modal';dialog.style.cssText='width:min(660px,94vw);max-height:85vh;overflow:auto';
  const head=el('h3','Importar capítulo / seção');const info=el('p','Arquivo: '+file.name+' · '+arr(pack.sessoes).length+' capítulo(s), '+arr(pack.npcs).length+' NPC(s), '+arr(pack.fichas).length+' ficha(s).');
  const mode=el('select'),target=el('select'),label=el('label','Destino do conteúdo'),targetLabel=el('label','Capítulo de destino');
  const opt=(value,text)=>{const o=el('option',text);o.value=value;return o;};
  if(arr(pack.sessoes).length)mode.append(opt('new','Adicionar capítulo(s) novo(s)'));
  if(arr(pack.sessoes).length===1||typeof pack.texto==='string')mode.append(opt('append','Acrescentar seção a um capítulo'),opt('replace','Substituir texto de um capítulo'));
  if(!arr(pack.sessoes).length&&pack.texto===undefined)mode.append(opt('records','Importar apenas NPCs, fichas, quests e eventos'));
  for(const s of arr(active.sessoes))target.append(opt(s.id,s.titulo+(s.subtitulo?' — '+s.subtitulo:'')));
  if(typeof sessaoAtivaId!=='undefined')target.value=sessaoAtivaId||target.value;
  const output=el('p');output.setAttribute('role','status');const preview=el('div');preview.className='qol-box';const titles=el('ul');for(const s of arr(pack.sessoes))titles.append(el('li',s.titulo+(s.subtitulo?' — '+s.subtitulo:'')));preview.append(el('strong','Prévia do pacote'),titles);const text=arr(pack.sessoes)[0]?.texto||pack.texto||'';if(text){const doc=new DOMParser().parseFromString(text,'text/html');preview.append(el('p',doc.body.textContent.slice(0,350)));}const summary=el('p');preview.append(summary);
  const note=el('p','Fichas e NPCs existentes serão reutilizados sem sobrescrever seus dados. O modo substituir preserva o ID e os cenários do capítulo.');
  const submit=button('Importar',async()=>{
   submit.disabled=true;output.textContent='Validando e salvando…';
   try{
    if(getCampanhaAtiva()?.id!==activeId)fail('A campanha ativa mudou.');
    if(RPGStorage.pending)await RPGStorage.flush();await RPGStorage.refresh();
    const old=[C,F,P].map(k=>[k,RPGStorage.getItem(k)]),read=k=>JSON.parse(old.find(v=>v[0]===k)[1]||'[]'),cs=read(C),c=cs.find(v=>v.id===activeId);
    if(!c)fail('Campanha indisponível.');
    const result=plan(c,read(F),read(P),pack,{mode:mode.value,targetId:target.value,sanitize:t=>limparHTMLColado(t,true)});
    if(mode.value==='replace'&&!await RPGDialog.confirm('Substituir o texto deste capítulo? Os demais capítulos e cenários serão mantidos.')){submit.disabled=false;output.textContent='';return;}
    const next=cs.map(v=>v.id===activeId?result.campaign:v);
    await RPGStorage.commit([[C,JSON.stringify(next)],[F,JSON.stringify(result.sheets)],[P,JSON.stringify(result.folders)]],old);
    campanhas=next;campanhasBase=JSON.stringify(next);if(result.selectedId)sessaoAtivaId=result.selectedId;
    dialog.close();await abrirCampanha(activeId);
    toast('Importado: '+result.counts.chapters+' capítulo(s), '+result.counts.sections+' seção(ões), '+result.counts.newSheets+' ficha(s) nova(s), '+result.counts.reusedSheets+' reutilizada(s), '+result.counts.newNPCs+' NPC(s) novo(s).');
   }catch(e){output.textContent=e.message;submit.disabled=false;}
  });
  function change(){target.hidden=targetLabel.hidden=!['append','replace'].includes(mode.value);try{const p=plan(active,JSON.parse(RPGStorage.getItem(F)||'[]'),JSON.parse(RPGStorage.getItem(P)||'[]'),pack,{mode:mode.value,targetId:target.value,sanitize:t=>limparHTMLColado(t,true)});summary.textContent=p.counts.chapters+' capítulos novos · '+p.counts.sections+' seções · '+p.counts.newNPCs+' NPCs novos / '+p.counts.reusedNPCs+' reutilizados · '+p.counts.newSheets+' fichas novas / '+p.counts.reusedSheets+' reutilizadas';submit.disabled=false;}catch(e){summary.textContent=e.message;submit.disabled=true;}}
  mode.onchange=target.onchange=change;change();label.append(mode);targetLabel.append(target);
  dialog.append(head,info,label,targetLabel,preview,note,output,button('Cancelar',()=>dialog.close()),submit);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
 }catch(e){alert('Falha ao importar capítulo: '+e.message);}
}
function choose(){const input=el('input');input.type='file';input.accept='.json,application/json';input.addEventListener('change',()=>{if(input.files[0])void open(input.files[0]);},{once:true});input.click();}
root.CampaignPartial={choose,open,plan};
})(typeof window==='undefined'?globalThis:window);

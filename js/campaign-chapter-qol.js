(function(root){
'use strict';
const Q=root.CampaignQoL,{el,button,modal,field,arr,fold}=Q;
function active(){const c=getCampanhaAtiva(),s=c?.sessoes.find(v=>v.id===sessaoAtivaId);return {c,s};}
async function exportChapter(){try{await RPGStorage.flush();const {c,s}=active();if(!s)throw Error('Selecione um capítulo.');const doc=new DOMParser().parseFromString(s.texto||'','text/html'),mentioned=npcMentionIndex(arr(c.worldbook?.npcs))(doc.body.textContent).map(v=>v.id);Q.download(Q.pack(c,getFichasGerais(),{sessionId:s.id,mentioned}),(s.titulo||'capitulo').replace(/[^\p{L}\p{N} _-]/gu,'')+'.json');}catch(e){alert(e.message);}}
function printChapter(){const {c,s}=active();if(!s)return;document.getElementById('qolPrintChapter')?.remove();const article=el('article');article.id='qolPrintChapter';article.append(el('h1',c.nome+' — '+s.titulo),el('h2',s.subtitulo||''));const body=el('section');body.innerHTML=limparHTMLColado(s.texto||'',true);article.append(body);document.body.append(article);window.addEventListener('afterprint',()=>article.remove(),{once:true});window.print();}
function history(){const {c,s}=active();if(!s)return;const d=modal('Histórico · '+s.titulo),list=el('div',undefined,'qol-grid');for(const v of [...arr(s.historico)].reverse()){const card=el('article',undefined,'qol-box');card.append(el('strong',new Date(v.time).toLocaleString('pt-BR')),el('p',v.reason+' · '+v.titulo),el('p',new DOMParser().parseFromString(v.texto||'','text/html').body.textContent.slice(0,180)+'…'),button('Restaurar versão',async()=>{if(!await RPGDialog.confirm('Restaurar este texto? A versão atual será adicionada ao histórico.'))return;try{await Q.update(c,vv=>{const ss=vv.sessoes.find(x=>x.id===s.id);ss.historico=Q.checkpoint(ss,Date.now(),'Antes de restaurar',true);Object.assign(ss,{titulo:v.titulo,subtitulo:v.subtitulo,texto:v.texto});});d.close();await abrirCampanha(c.id);}catch(e){alert(e.message);}},'ti-history'));list.append(card);}if(!list.children.length)list.append(el('p','Nenhuma versão anterior registrada.'));d.append(list,button('Fechar',()=>d.close()));d.showModal();}
async function move(list,id,target){
 const c=getCampanhaAtiva();
 if(!c||id===target)return;
 try{
   await Q.update(c,v=>{v.sessoes=Q.reorder(v.sessoes,id,target);});
   if(!list.isConnected||getCampanhaAtiva()!==c)return;
   const focusedId=list.contains(document.activeElement)?document.activeElement.closest('[data-session-id]')?.dataset.sessionId:null;
   list.innerHTML=renderListaSessoesHTML(c);
   if(focusedId)list.querySelector('[data-session-id="'+CSS.escape(focusedId)+'"] .qol-session-grip')?.focus({preventScroll:true});
 }catch(e){alert(e.message);}
}
function bindRows(){
 const list=document.getElementById('listaSessoesContainer');
 if(!list||list.dataset.qolBound)return;
 list.dataset.qolBound='1';
 let dragged='',dropTarget=null;
 function highlight(row){
   if(dropTarget===row)return;
   dropTarget?.classList.remove('qol-drop');
   dropTarget=row;
   dropTarget?.classList.add('qol-drop');
 }
 function endDrag(){dragged='';highlight(null);}
 list.addEventListener('dragstart',e=>{
   const row=e.target.closest('[data-session-id]');
   if(!row)return;
   dragged=row.dataset.sessionId;
   e.dataTransfer.setData('text/plain',dragged);
   e.dataTransfer.effectAllowed='move';
 });
 list.addEventListener('dragover',e=>{
   const row=e.target.closest('[data-session-id]');
   if(!dragged||!row||row.dataset.sessionId===dragged){highlight(null);return;}
   e.preventDefault();
   e.dataTransfer.dropEffect='move';
   highlight(row);
 });
 list.addEventListener('dragleave',e=>{if(!list.contains(e.relatedTarget))highlight(null);});
 list.addEventListener('drop',e=>{
   const row=e.target.closest('[data-session-id]');
   if(!row||!dragged)return;
   e.preventDefault();
   void move(list,dragged,row.dataset.sessionId);
   endDrag();
 });
 list.addEventListener('dragend',endDrag);
 list.addEventListener('keydown',e=>{
   if(!e.target.closest('.qol-session-grip')||!['ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();
   const row=e.target.closest('[data-session-id]');
   const target=e.key==='ArrowUp'?row.previousElementSibling:row.nextElementSibling;
   if(target)void move(list,row.dataset.sessionId,target.dataset.sessionId);
 });
}
function search(c){const d=modal('Buscar na campanha'),q=field(d,'Pesquisar títulos, texto e NPCs','search'),results=el('div',undefined,'worldbook-list');d.append(results,button('Fechar',()=>d.close()));const entries=arr(c.sessoes).map(s=>({id:s.id,title:s.titulo,body:new DOMParser().parseFromString(s.texto||'','text/html').body.textContent+' '+(s.subtitulo||'')}));const draw=()=>{results.replaceChildren();const term=fold(q.value);if(!term)return;for(const s of entries.filter(s=>fold(s.title+' '+s.body).includes(term)).slice(0,80)){const i=fold(s.body).indexOf(term),excerpt=i<0?'':s.body.slice(Math.max(0,i-70),i+term.length+100),card=el('article',undefined,'qol-box');card.append(button(s.title,()=>{d.close();root.CampaignWorldbook.openRecord('sessoes');selecionarSessao(s.id);}),el('p',excerpt));results.append(card);}for(const n of arr(c.worldbook?.npcs).filter(n=>fold(n.nome+' '+(n.notas||'')).includes(term)).slice(0,50))results.append(button(n.nome+' · NPC',()=>{d.close();root.CampaignWorldbook.openRecord('npcs',n.id);}));for(const [key,label] of [['quests','Quest'],['eventos','Evento']])for(const t of arr(c.worldbook?.[key]).filter(t=>fold([t.nome,t.objetivo,t.notas,t.recompensa].join(' ')).includes(term)).slice(0,50))results.append(button(t.nome+' · '+label,()=>{d.close();root.CampaignWorldbook.openRecord(key,t.id);}));if(!results.children.length)results.append(el('p','Nenhum resultado.'));};q.oninput=draw;d.showModal();q.focus();}
root.CampaignChapterQoL={exportChapter,printChapter,history,bindRows,search};
})(window);

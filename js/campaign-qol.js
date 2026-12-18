/* Additive campaign QoL data and pure rules. Old campaign records remain valid. */
(function(root){
'use strict';
const arr=v=>Array.isArray(v)?v:[],clone=v=>JSON.parse(JSON.stringify(v)),fold=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim(),unique=v=>[...new Set(v)],fail=m=>{throw Error(m);};
function reorder(list,from,to){const a=[...list],i=a.findIndex(x=>x.id===from),j=a.findIndex(x=>x.id===to);if(i<0||j<0||i===j)return a;const [v]=a.splice(i,1);a.splice(j,0,v);return a;}
function snapshot(s,time=Date.now(),reason='Edição'){return {id:'hist_'+time.toString(36)+'_'+Math.random().toString(36).slice(2,8),time,reason,titulo:s.titulo||'',subtitulo:s.subtitulo||'',texto:s.texto||''};}
function checkpoint(s,time=Date.now(),reason='Edição',force=false){
 const old=arr(s.historico),last=old.at(-1),v=snapshot(s,time,reason);
 if(last&&last.titulo===v.titulo&&last.subtitulo===v.subtitulo&&last.texto===v.texto)return old;
 if(!force&&last&&time-last.time<30000)return old;
 const next=[...old,v].slice(-15);let size=next.reduce((n,x)=>n+(x.texto||'').length,0);while(next.length>1&&size>1200000)size-=next.shift().texto.length;return next;
}
function references(text){return [...String(text||'').matchAll(/data-rpg-ref\s*=\s*["'](npc|sheet):([A-Za-z0-9_-]{1,160})["']/gi)].map(m=>[m[1],m[2]]);}
function pack(c,sheets,{sessionId='',npcIds=[],mentioned=[]}={}){
 const s=arr(c.sessoes).find(v=>v.id===sessionId);if(sessionId&&!s)fail('Capítulo indisponível.');
 const ns=arr(c.worldbook?.npcs),nodes=arr(c.worldbook?.atlasNodes||c.worldbook?.atlas),nids=new Set([...npcIds,...mentioned]),fids=new Set(arr(s?.monstrosVinculados));
 for(const [kind,id] of references(s?.texto)) (kind==='npc'?nids:fids).add(id);
 for(let i=0;i<ns.length;i++){const before=nids.size;for(const n of ns)if(nids.has(n.id)){if(n.groupId)nids.add(n.groupId);if(n.leaderType==='npc'&&n.leaderId)nids.add(n.leaderId);for(const rel of arr(n.relacoes))if(rel.npcId)nids.add(rel.npcId);}if(before===nids.size)break;}
 const npcs=ns.filter(n=>nids.has(n.id)).map(n=>{const v=clone(n);if(v.fichaId)fids.add(v.fichaId);if(v.leaderType==='sheet'&&v.leaderId)fids.add(v.leaderId);if(v.localId){v.local=nodes.find(x=>x.id===v.localId)?.nome||v.local||'';v.localId='';}return v;});
 const fichas=arr(sheets).filter(f=>fids.has(f.id)).map(f=>{const v=clone(f);v.type=v.type||'player';delete v.characterImg;delete v.fullBodyImg;return v;});
 const missing=[...fids].filter(id=>!fichas.some(f=>f.id===id));if(missing.length)fail('Fichas ausentes: '+missing.join(', '));
 if([...nids].some(id=>!npcs.some(n=>n.id===id)))fail('Há vínculos de NPCs ausentes.');
 return {format:'RPG-Systema-chapter',version:1,sessoes:s?[{id:s.id,titulo:s.titulo,subtitulo:s.subtitulo||'',texto:s.texto||'',monstrosVinculados:arr(s.monstrosVinculados),cenarios:[]}]:[],npcs,fichas,quests:[],eventos:[]};
}
const defaults={epoch:'Era atual',startYear:1,months:[{name:'Primavera',days:90},{name:'Verão',days:90},{name:'Outono',days:90},{name:'Inverno',days:90}],hours:0,shortRest:1,longRest:8};
function calendar(raw={}){const months=arr(raw.months).filter(v=>v&&String(v.name||'').trim()&&Number.isInteger(Number(v.days))&&Number(v.days)>0&&Number(v.days)<=366).slice(0,60).map(v=>({name:String(v.name).trim().slice(0,80),days:Number(v.days)}));const num=(x,d,min,max)=>Number.isFinite(Number(x))?Math.min(max,Math.max(min,Math.trunc(Number(x)))):d;return {epoch:String(raw.epoch||defaults.epoch).slice(0,80),startYear:num(raw.startYear,1,0,100000),months:months.length?months:clone(defaults.months),hours:num(raw.hours,0,0,100000000),shortRest:num(raw.shortRest,1,1,24),longRest:num(raw.longRest,8,1,48)};}
function stamp(raw,hours){const c=calendar(raw),h=hours===undefined?c.hours:Number(hours);if(!Number.isSafeInteger(h)||h<0)return '—';const day=Math.floor(h/24),yearDays=c.months.reduce((n,m)=>n+m.days,0),year=c.startYear+Math.floor(day/yearDays);let d=day%yearDays;for(const m of c.months){if(d<m.days)return (d+1)+' de '+m.name+', '+year+' '+c.epoch+' · '+String(h%24).padStart(2,'0')+':00';d-=m.days;}return '—';}
function advance(raw,hours){const c=calendar(raw),n=Number(hours);if(!Number.isInteger(n)||n<1||c.hours+n>100000000)fail('Informe um número inteiro positivo de horas.');return {...c,hours:c.hours+n};}
function journal(w,kind,name,notes='',id,meta={}){const c=calendar(w.calendario);return {...w,diario:[...arr(w.diario),{id:id||'journal_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2),nome:name,tipo:kind,data:stamp(c).split(' · ')[0],horaMundo:c.hours,notas:notes,...meta}]};}
function sessionContext(c){const id=typeof sessaoAtivaId!=='undefined'?sessaoAtivaId:'';const s=arr(c.sessoes).find(v=>v.id===id);return s?{sessaoId:s.id,sessao:s.titulo||''}:{};}
function taskJournal(w,kind,t,meta={},legacy=false){
 const name=t.nome+' — '+t.status,notes=[t.notas,t.recompensa?'Recompensa: '+t.recompensa:''].filter(Boolean).join('\n');
 const links=[];
 for(const x of arr(t.vinculosTexto)){
   if(!['nome','notas','recompensa'].includes(x?.campo)||!Number.isInteger(x.inicio)||!Number.isInteger(x.fim))continue;
   const shift=x.campo==='recompensa'?notes.length-String(t.recompensa||'').length:0;
   const campo=x.campo==='nome'?'nome':'notas';
   if((campo==='nome'?name:notes).slice(x.inicio+shift,x.fim+shift)===x.texto)
     links.push({...x,campo,inicio:x.inicio+shift,fim:x.fim+shift});
 }
 return journal(w,kind==='quests'?'Missão':'Evento',name,notes,undefined,{...meta,origemTipo:kind,origemId:t.id,origemStatus:t.status,...(links.length?{vinculosTexto:links}:{}),...(legacy?{data:'Data não registrada',horaMundo:null,recuperado:true}:{})});
}
function reconcileJournal(w){let out=w;for(const kind of ['quests','eventos'])for(const t of arr(w?.[kind])){if(!['Concluída','Fracassada'].includes(t.status))continue;const name=t.nome+' — '+t.status;if(arr(out.diario).some(v=>v.origemTipo===kind&&v.origemId===t.id&&v.origemStatus===t.status||!v.origemId&&v.nome===name))continue;out=taskJournal(out,kind,t,{},true);}return out;}
function taskRecords(w){return ['quests','eventos'].flatMap(tipo=>arr(w?.[tipo]).map(v=>({...v,taskType:tipo})));}
function dependencies(w,task,kind){const all=taskRecords(w),key=x=>x.tipo+':'+x.id,own=kind+':'+task.id,ds=arr(task.dependencias);
 for(const d of ds){if(!['quests','eventos'].includes(d.tipo)||!['concluida','naoConcluida'].includes(d.modo)||key(d)===own||!all.some(x=>x.taskType===d.tipo&&x.id===d.id))fail('Dependência inválida ou inexistente.');}
 if(new Set(ds.map(key)).size!==ds.length)fail('Dependência repetida.');
 const by=new Map(all.map(x=>[x.taskType+':'+x.id,x]));by.set(own,task);const visiting=new Set(),done=new Set();function visit(k){if(visiting.has(k))fail('Dependências circulares não são permitidas.');if(done.has(k))return;visiting.add(k);for(const d of arr(by.get(k)?.dependencias))if(d.modo==='concluida')visit(key(d));visiting.delete(k);done.add(k);}visit(own);
 return ds.filter(d=>{const x=by.get(key(d));return d.modo==='concluida'?x?.status!=='Concluída':x?.status==='Concluída';}).map(d=>({name:by.get(key(d))?.nome||d.id,modo:d.modo}));
}
function transition(w,kind,next,previous,meta={}){const blocked=dependencies(w,next,kind);if(['Em andamento','Concluída'].includes(next.status)&&previous?.status!==next.status&&blocked.length)fail('Ativação bloqueada: '+blocked.map(x=>x.name).join(', '));let out={...w,[kind]:previous?arr(w[kind]).map(v=>v.id===next.id?next:v):[...arr(w[kind]),next]};if(['Concluída','Fracassada'].includes(next.status)&&previous?.status!==next.status)out=taskJournal(out,kind,next,meta);return out;}
function similarNames(list,name,id){const n=fold(name);if(!n)return [];function distance(a,b){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]!==b[j-1]));row=next;}return row[b.length];}return arr(list).filter(v=>v.id!==id&&v.tipo==='NPC'&&(()=>{const x=fold(v.nome);return x===n||Math.min(x.length,n.length)>=4&&distance(x,n)<=Math.max(1,Math.floor(Math.max(x.length,n.length)*.2));})());}
function locations(c,id){const nodes=arr(c.worldbook?.atlasNodes||c.worldbook?.atlas),out=[];for(const n of nodes){if(arr(n.encontros).includes(id))out.push({nodeId:n.id,name:n.nome});for(const p of arr(n.pontosInteresse))if(arr(p.encontros).includes(id))out.push({nodeId:n.id,pointId:p.id,name:n.nome+' / '+p.nome});}return out;}
function encounterIds(c){return unique(arr(c.worldbook?.atlasNodes||c.worldbook?.atlas).flatMap(n=>[...arr(n.encontros),...arr(n.pontosInteresse).flatMap(p=>arr(p.encontros))]));}
function nd(v){const raw=String(v??'').trim().replace(',','.');const m=raw.match(/^(\d+)\s*\/\s*(\d+)$/);if(!raw)return NaN;return m?Number(m[1])/Number(m[2]):Number(raw);}
const xp={0:10,0.125:25,0.25:50,0.5:100,1:200,2:450,3:700,4:1100,5:1800,6:2300,7:2900,8:3900,9:5000,10:5900,11:7200,12:8400,13:10000,14:11500,15:13000,16:15000,17:18000,18:20000,19:22000,20:25000,21:33000,22:41000,23:50000,24:62000,25:75000,26:90000,27:105000,28:120000,29:135000,30:155000};
const thresholds=[[25,50,75,100],[50,100,150,200],[75,150,225,400],[125,250,375,500],[250,500,750,1100],[300,600,900,1400],[350,750,1100,1700],[450,900,1400,2100],[550,1100,1600,2400],[600,1200,1900,2800],[800,1600,2400,3600],[1000,2000,3000,4500],[1100,2200,3400,5100],[1250,2500,3800,5700],[1400,2800,4300,6400],[1600,3200,4800,7200],[2000,3900,5900,8800],[2100,4200,6300,9500],[2400,4900,7300,10900],[2800,5700,8500,12700]];
function difficulty(combatants){const players=arr(combatants).filter(v=>v.type==='player'),monsters=arr(combatants).filter(v=>v.type==='monster');if(!players.length||!monsters.length)return 'Sem encontro';const levels=players.map(v=>nd(v.fichaLevel??v.level)),cr=monsters.map(v=>nd(v.fichaLevel??v.level));if(levels.some(v=>!Number.isInteger(v)||v<1||v>20)||cr.some(v=>!Object.hasOwn(xp,v)))return 'Dados incompletos';const t=[0,0,0,0];for(const l of levels)thresholds[l-1].forEach((v,i)=>t[i]+=v);const n=monsters.length,m=[.5,1,1.5,2,2.5,3,4,5],i=n===1?1:n===2?2:n<=6?3:n<=10?4:n<=14?5:6,total=cr.reduce((a,v)=>a+xp[v],0)*m[i+(players.length<3?1:players.length>=6?-1:0)];return total>=t[3]?'Mortal':total>=t[2]?'Difícil':total>=t[1]?'Médio':total>=t[0]?'Fácil':'Trivial';}
function taskReferenced(w,kind,id){return taskRecords(w).some(x=>arr(x.dependencias).some(d=>d.tipo===kind&&d.id===id));}
const api={arr,fold,taskReferenced,reorder,checkpoint,pack,calendar,stamp,advance,journal,sessionContext,reconcileJournal,dependencies,transition,similarNames,locations,encounterIds,difficulty};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
function button(text,fn,icon=''){const b=el('button',undefined,'btn sm');b.type='button';if(icon){const i=el('i',undefined,'ti '+icon);i.setAttribute('aria-hidden','true');b.append(i,document.createTextNode(' '));}b.append(document.createTextNode(text));b.onclick=fn;return b;}
function modal(title){const d=el('dialog',undefined,'worldbook-dialog');d.setAttribute('aria-label',title);d.append(el('h3',title));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});return d;}
function field(host,label,kind='text',value='',options=[]){const l=el('label',label),f=el(kind==='select'?'select':kind==='textarea'?'textarea':'input');if(kind==='select')for(const [v,t] of options){const o=el('option',t);o.value=v;f.append(o);}else if(kind!=='textarea')f.type=kind;f.setAttribute('aria-label',label);f.value=value??'';l.append(f);host.append(l);return f;}
function download(value,name){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
async function update(c,fn){await RPGStorage.flush();await RPGStorage.mutate(['rpg_campanhas_v1','rpg_fichas_v1'],m=>{const cs=JSON.parse(m.get('rpg_campanhas_v1')||'[]'),fs=JSON.parse(m.get('rpg_fichas_v1')||'[]'),v=cs.find(x=>x.id===c.id);if(!v)fail('Campanha indisponível.');const result=fn(v,fs)||{};return [['rpg_campanhas_v1',JSON.stringify(cs)],...(result.sheets?[['rpg_fichas_v1',JSON.stringify(result.sheets)]]:[])];});const fresh=JSON.parse(RPGStorage.getItem('rpg_campanhas_v1')||'[]');Object.assign(c,fresh.find(v=>v.id===c.id));campanhas=fresh.map(v=>v.id===c.id?c:v);campanhasBase=JSON.stringify(campanhas);return c;}
function monsterField(host,ids,label='Encontros comuns',{compact=false,onCount}={}){
 const selected=new Set(arr(ids)),wrap=el('section',undefined,'qol-encounter-editor');
 const summary=el('h4'),list=el('div',undefined,'qol-encounter-list');
 const all=getFichasGerais().filter(f=>f?.type==='monster').sort((a,b)=>
   String(a.name||a.nome||'').localeCompare(String(b.name||b.nome||''),'pt-BR'));
 const by=new Map(all.map(f=>[f.id,f]));
 const picker=root.CampaignWorldbook.createMonsterFolderPicker(all,f=>{
   const name=f.name||f.nome||'Criatura';
   const b=button('',()=>{
     selected.add(f.id);
     setLinked();
     drawSelected();
   });
   function setLinked(){
     b.textContent='Vinculado';
     b.setAttribute('aria-label',name+' vinculado');
     b.classList.remove('encounter-add');
     b.disabled=true;
   }
   if(selected.has(f.id))setLinked();
   else{
     b.textContent='+';
     b.classList.add('encounter-add');
     b.setAttribute('aria-label','Adicionar '+name);
     b.title='Adicionar '+name;
   }
   return b;
 },'Buscar criatura para adicionar');
 if(compact){
   const heading=el('div',undefined,'event-threat-heading'),panel=el('div',undefined,'event-picker');
   const toggle=button('+',()=>{
     panel.hidden=!panel.hidden;
     toggle.setAttribute('aria-expanded',String(!panel.hidden));
     toggle.textContent=panel.hidden?'+':'−';
     toggle.title=panel.hidden?'Vincular ficha de monstro':'Fechar seleção de monstros';
     toggle.setAttribute('aria-label',toggle.title);
     if(!panel.hidden)picker.search.focus();
   });
   toggle.title='Vincular ficha de monstro';
   toggle.setAttribute('aria-label',toggle.title);
   toggle.setAttribute('aria-expanded','false');
   panel.hidden=true;
   panel.append(picker.search,picker.status,picker.list);
   heading.append(summary,toggle);
   wrap.append(heading,list,panel);
 }else wrap.append(summary,list,picker.search,picker.status,picker.list);
 host.append(wrap);
 function drawSelected(){
   onCount?.(selected.size);
   summary.textContent=label+' ('+selected.size+')';
   list.replaceChildren();
   for(const id of selected){
     const f=by.get(id),row=el('div',undefined,'qol-encounter-row'),info=el('div');
     info.append(el('strong',f?.name||f?.nome||id),el('small','ND '+(f?.level??'—')));
     const remove=button(compact?'':'Remover',()=>{
       selected.delete(id);
       drawSelected();
       picker.refresh();
     },'ti-x');
     if(compact){
       remove.title='Desvincular '+(f?.name||f?.nome||id);
       remove.setAttribute('aria-label',remove.title);
     }
     row.append(info,remove);
     list.append(row);
   }
   if(!selected.size)list.append(el('p',compact?'Nenhuma ficha vinculada.':'Nenhum encontro vinculado.','worldbook-muted'));
 }
 drawSelected();
 return ()=>[...selected];
}

Object.assign(api,{el,button,modal,field,download,update,monsterField});
root.CampaignQoL=api;
})(typeof window==='undefined'?globalThis:window);

/* Global local search, favorites and preferences. No campaign data is transmitted. */
(function(root){
'use strict';
const norm=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR').trim(),arr=v=>Array.isArray(v)?v:[];
const modules=[['ficha','Fichas de Personagem','Jogador'],['gerador','Gerador de Personagens e NPCs','Geral'],['campanha','Gestor de Campanhas','Mestre'],['conteudo','Gestor de Conteúdo','Mestre'],['monstros','Monstropédia','Mestre'],['tracker','Combat Tracker','Mestre'],['tracker-advanced','Combat Tracker Avançado','Mestre'],['itens','Glossário de Itens','Geral'],['magias','Glossário de Magias','Geral'],['tracker-map-room','Juntar-se à sala','Jogador'],['configuracoes','Configurações','Geral']];
function buildIndex(sheets,campaigns,items,spells){
 const rows=modules.map(([page,title,detail])=>({key:'module:'+page,title,type:'Ferramenta',detail,page,params:{}}));
 const add=(key,title,type,detail,page,params,terms='')=>{if(title&&key)rows.push({key,title:String(title),type,detail:String(detail||''),page,params,terms:String(terms||'')});};
 for(const f of arr(sheets)){if(!f?.id)continue;const monster=f.type==='monster'||f.folder==='monster';add('sheet:'+f.id,f.name||f.nome,monster?'Monstro':'Ficha',f.race||f.class,monster?'monstros':'ficha',{id:f.id},f.nameOriginal);}
 for(const c of arr(campaigns)){if(!c?.id)continue;const cid=c.id;add('campaign:'+cid,c.nome,'Campanha','Campanha local','campanha',{id:cid});
  for(const s of arr(c.sessoes)){if(!s?.id)continue;add('chapter:'+cid+':'+s.id,s.titulo,'Capítulo',c.nome+' · '+(s.subtitulo||''),'campanha',{id:cid,chapter:s.id},s.subtitulo);
   for(const v of arr(s.cenarios))if(v?.id)add('scene:'+v.id,v.nome,'Cenário',c.nome+' · '+s.titulo,'tracker-advanced',{scene:v.id,mode:'run'});}
  for(const n of arr(c.worldbook?.npcs))if(n?.id)add('npc:'+cid+':'+n.id,n.nome,n.tipo||'NPC',c.nome+' · '+(n.local||''),'campanha',{id:cid,npc:n.id},n.profissao);
  for(const [key,type] of [['quests','Quest'],['eventos','Evento'],['atlas','Local'],['diario','Diário']])for(const v of arr(c.worldbook?.[key]))if(v?.id)add(key+':'+cid+':'+v.id,v.nome,type,c.nome,'campanha',{id:cid,tab:key,record:v.id},v.status);
 }
 for(const [list,type,page] of [[items,'Item','itens'],[spells,'Magia','magias']])for(const v of arr(list))if(v?.id)add(page+':'+v.id,v.nome||v.name,type,v.escola||v.categoria||'',page,{id:v.id},v.nomeOriginal);
 return rows;
}
function search(rows,q,type='Todos',limit=60){
 const words=norm(q).split(/\s+/).filter(Boolean);return rows.filter(r=>(type==='Todos'||r.type===type)&&words.every(w=>norm(r.title+' '+r.type+' '+r.detail+' '+(r.terms||'')).includes(w))).map(r=>({r,score:norm(r.title)===norm(q)?0:norm(r.title).startsWith(norm(q))?1:2})).sort((a,b)=>a.score-b.score||a.r.title.localeCompare(b.r.title,'pt-BR')).slice(0,limit).map(x=>x.r);
}
if(typeof module!=='undefined'&&module.exports){module.exports={buildIndex,search,norm};return;}
const script=document.currentScript.src,base=new URL('../',script),KEY='rpg_favorites_v1',PERF='rpg_performance_mode';
const $=id=>document.getElementById(id),node=(t,txt,cls)=>{const e=document.createElement(t);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;};
function read(k,fallback){try{return JSON.parse(localStorage.getItem(k))??fallback;}catch(_){return fallback;}}
function href(r){if(!modules.some(m=>m[0]===r.page))return new URL('index.html',base).href;const u=new URL('pages/'+r.page+'.html',base);for(const [k,v] of Object.entries(r.params||{}))if(['id','chapter','npc','tab','record','scene','mode'].includes(k)&&typeof v==='string')u.searchParams.set(k,v);return u.href;}
function favorites(){return arr(read(KEY,[])).filter(r=>r&&typeof r.key==='string'&&typeof r.title==='string'&&modules.some(m=>m[0]===r.page));}
function saveFavorite(r){let a=favorites();if(a.some(v=>v.key===r.key))a=a.filter(v=>v.key!==r.key);else a.push(r);try{localStorage.setItem(KEY,JSON.stringify(a));}catch(e){alert('Não foi possível salvar favorito: '+e.message);return;}drawFavorites();if(dialog&&!dialog.hidden)draw(); }
function row(r){const wrap=node('div',undefined,'global-result'),a=node('a',undefined,'global-result-link'),title=node('strong',r.title),detail=node('small',r.type+' · '+r.detail);a.href=href(r);a.append(title,detail);const b=node('button',favorites().some(v=>v.key===r.key)?'★':'☆','global-star');b.type='button';b.setAttribute('aria-label',(b.textContent==='★'?'Remover favorito: ':'Favoritar: ')+r.title);b.onclick=()=>saveFavorite(r);wrap.append(a,b);return wrap;}
function drawFavorites(){const box=$('globalFavorites');if(!box)return;box.replaceChildren();const all=favorites();if(!all.length){box.append(node('p','Favorite ferramentas, personagens e outros registros pela estrela da pesquisa.','global-muted'));return;}for(const r of all)box.append(row(r));}
let initPromise,catPromise,rows=[],dialog,input,results,filter,status,timer,ticket=0;
async function ready(){if(!initPromise)initPromise=root.RPGStorage.init().catch(e=>{initPromise=null;throw e;});await initPromise;await root.RPGStorage.refresh();}
function data(k){return JSON.parse(root.RPGStorage.getItem(k)||'[]');}
async function catalogs(){if(!catPromise)catPromise=(async()=>{if(!root.RPGCatalogo){await new Promise((ok,no)=>{const s=node('script');s.src=new URL('js/catalogo.js',base);s.onload=ok;s.onerror=no;document.head.append(s);});}const [i,m]=await Promise.allSettled([root.RPGCatalogo.getItens(),root.RPGCatalogo.getMagias()]);return {items:i.value||[],spells:m.value||[],partial:i.status!=='fulfilled'||m.status!=='fulfilled'};})().catch(e=>{catPromise=null;throw e;});return catPromise;}
async function refreshIndex(){const t=++ticket;status.textContent='Buscando dados locais…';try{await ready();const sheets=data('rpg_fichas_v1'),campaigns=data('rpg_campanhas_v1');if(t!==ticket)return;rows=buildIndex(sheets,campaigns,[],[]);draw();status.textContent='Carregando glossários…';const cats=await catalogs();if(t!==ticket)return;rows=buildIndex(sheets,campaigns,cats.items,cats.spells);status.textContent=cats.partial?'Alguns catálogos estão indisponíveis.':'Pesquisa local · '+rows.length.toLocaleString('pt-BR')+' registros';draw();}catch(e){if(t===ticket)status.textContent='Não foi possível completar a pesquisa: '+(e.message||e);}}
function draw(){if(!dialog||dialog.hidden)return;results.replaceChildren();const list=search(rows,input.value,filter.value);for(const r of list)results.append(row(r));if(!list.length)results.append(node('p','Nenhum resultado encontrado.','global-muted'));}
function open(q=''){
 if(!dialog){
 const home=$('homeGlobalSearch'),bar=$('headerGlobalSearch');dialog=node('section',undefined,'qol-inline-search');dialog.id='globalSearchResults';dialog.setAttribute('aria-label','Resultados da pesquisa geral');
 const head=node('div',undefined,'global-toolbar');head.append(node('strong','Resultados'));const close=node('button','Fechar','btn sm');close.type='button';close.onclick=()=>{dialog.hidden=true;ticket++;input.focus();};head.append(close);
 if(home){input=$('homeGlobalQuery');home.after(dialog);}else{input=$('globalSearchInput');dialog.classList.add('qol-header-results');bar.append(dialog);}
 const filterField=node('label',undefined,'global-result-filter');
 filterField.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16l-6 7v5l-4 2v-7z"/></svg>';
 filter=node('select');filter.setAttribute('aria-label','Tipo de resultado');for(const s of ['Todos','Ferramenta','Ficha','Monstro','Campanha','Capítulo','Cenário','NPC','Grupo','Facção','Organização','Quest','Evento','Local','Diário','Item','Magia']){const o=node('option',s);o.value=s;filter.append(o);}
 filterField.append(filter);
 status=node('p','','global-muted');status.setAttribute('role','status');results=node('div',undefined,'global-results');dialog.prepend(head);dialog.append(filterField,status,results);
 input.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!input.value.trim()){dialog.hidden=true;ticket++;return;}if(dialog.hidden){dialog.hidden=false;void refreshIndex();}else draw();},100);});filter.onchange=draw;
 }
 input.value=q;dialog.hidden=false;input.focus();if(!rows.length)rows=buildIndex([],[],[],[]);draw();void refreshIndex();
}

function applyPrefs(){const mode=localStorage.getItem(PERF)==='on',isDark=localStorage.getItem('rpg_theme')!=='light';document.body.classList.toggle('rpg-performance',mode);document.body.classList.toggle('light',!isDark);
 try{if(typeof dark!=='undefined'){dark=isDark;if(typeof applyGlobalTheme==='function')applyGlobalTheme();else if(typeof applyTheme==='function')applyTheme();if(typeof applyFichaColors==='function')applyFichaColors();if(typeof applyCampanhaColors==='function')applyCampanhaColors();}}catch(e){console.warn(e);}
}
function init(){applyPrefs();const actions=document.querySelector('.header-actions');if(actions&&!$('globalSettingsLink')){const home=$('homeGlobalSearch'),bar=node('form',undefined,'qol-header-search');bar.id='headerGlobalSearch';bar.setAttribute('role','search');const q=node('input');q.type='search';q.id='globalSearchInput';q.placeholder='Pesquisar no sistema…';q.setAttribute('aria-label','Pesquisar no sistema');const b=Object.assign(node('button',undefined,'app-menu-btn global-header-btn'),{innerHTML:'<i class="ti ti-search" aria-hidden="true"></i>'});b.id='globalSearchButton';b.type='submit';b.title='Pesquisar (Ctrl+K)';b.setAttribute('aria-label','Pesquisar');bar.append(q,b);bar.onsubmit=e=>{e.preventDefault();open(q.value);};q.addEventListener('input',()=>{if(!dialog&&q.value.trim())open(q.value);});if(!home)actions.append(bar);else{b.type='button';b.onclick=()=>{$('homeGlobalQuery').focus();};actions.append(b);}const gear=node('a',undefined,'app-menu-btn global-header-btn');gear.innerHTML='<i class="ti ti-settings" aria-hidden="true"></i>';gear.id='globalSettingsLink';gear.href=new URL('pages/configuracoes.html',base);gear.title='Configurações';gear.setAttribute('aria-label','Configurações');actions.append(gear);}
 const form=$('homeGlobalSearch');if(form){const q=$('homeGlobalQuery');form.onsubmit=e=>{e.preventDefault();open(q.value);};q.addEventListener('input',()=>{if(!dialog&&q.value.trim())open(q.value);});}drawFavorites();
}
root.RPGShell={open,drawFavorites,applyPrefs,href};
root.addEventListener('storage',e=>{if([PERF,'rpg_theme','rpg_home_mist_motion'].includes(e.key)||e.key===null)applyPrefs();if(e.key===KEY||e.key===null){drawFavorites();draw();}});
root.addEventListener('rpg-storage-sync',e=>{if(e.detail.keys.some(k=>k.includes('catalog_')))catPromise=null;if(dialog&&!dialog.hidden)void refreshIndex();});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();const q=$('homeGlobalQuery')||$('globalSearchInput');q?.focus();if(q?.value.trim())open(q.value);}else if(e.key==='Escape'&&dialog&&!dialog.hidden){dialog.hidden=true;ticket++;input.focus();}});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof window==='undefined'?globalThis:window);

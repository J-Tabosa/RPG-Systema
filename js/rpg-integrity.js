/* Reference checks for destructive actions. */
(function(root){
'use strict';
const arr=v=>Array.isArray(v)?v:[];
const C='rpg_campanhas_v1',F='rpg_fichas_v1';
function narrativeHas(text,kind,id){const pattern=/data-rpg-ref\s*=\s*["'](npc|sheet):([A-Za-z0-9_-]{1,160})["']/gi;return [...String(text||'').matchAll(pattern)].some(m=>m[1]===kind&&m[2]===id);}
function linkedRecords(world,ref){
 return ['quests','eventos','diario'].flatMap(key=>arr(world?.[key])
   .filter(row=>arr(row?.vinculosTexto).some(x=>x?.ref===ref)).map(row=>row.nome));
}
function sheetReferences(campaigns,id,scenes=[]){
 const refs=[];for(const c of arr(campaigns)){const prefix=(c.nome||c.id)+': ',w=c.worldbook||{};
 for(const name of linkedRecords(w,'sheet:'+id))refs.push(prefix+name);
 if(arr(c.participantes).includes(id))refs.push(prefix+'Participantes');
 if(arr(w.base?.tokens).some(t=>t?.kind==='player'&&t.refId===id))refs.push(prefix+'Base');
 if(arr(w.bestiario).includes(id))refs.push(prefix+'Bestiário');
 for(const n of arr(w.atlasNodes||w.atlas)){if(arr(n.encontros).includes(id))refs.push(prefix+'Atlas: '+n.nome);for(const p of arr(n.pontosInteresse))if(arr(p.encontros).includes(id))refs.push(prefix+'Atlas: '+n.nome+' / '+p.nome);}
 for(const s of arr(c.sessoes)){if(arr(s.monstrosVinculados).includes(id)||(narrativeHas(s.texto,'sheet',id)||arr(s.historico).some(v=>narrativeHas(v.texto,'sheet',id))))refs.push(prefix+(s.titulo||s.id));}
 for(const key of ['quests','eventos'])for(const q of arr(w[key]))if(arr(q.monstrosVinculados).includes(id))refs.push(prefix+q.nome);
 for(const n of arr(w.npcs))if(n.fichaId===id||n.leaderType==='sheet'&&n.leaderId===id)refs.push(prefix+n.nome);
 }
 for(const [key,s] of scenes)if(arr(s?.combatants).some(v=>v.fichaId===id))refs.push('Cenário/combate salvo: '+key);
 return [...new Set(refs)];
}
function npcReferences(c,id){const refs=linkedRecords(c.worldbook,'npc:'+id),match=typeof root.npcMentionIndex==='function'?root.npcMentionIndex(arr(c.worldbook?.npcs)):null;for(const s of arr(c.sessoes)){let mentioned=false;if(match&&typeof DOMParser==='function'){const doc=new DOMParser().parseFromString(String(s.texto||''),'text/html');mentioned=match(doc.body.textContent).some(v=>v.id===id);}if(narrativeHas(s.texto,'npc',id)||arr(s.historico).some(v=>narrativeHas(v.texto,'npc',id))||mentioned)refs.push(s.titulo||s.id);}for(const n of arr(c.worldbook?.npcs))if(n.id!==id&&(n.groupId===id||n.leaderType==='npc'&&n.leaderId===id||arr(n.relacoes).some(r=>r.npcId===id)))refs.push(n.nome);for(const key of ['quests','eventos'])for(const v of arr(c.worldbook?.[key]))if(v.npcId===id)refs.push(v.nome);const base=c.worldbook?.base;if(Array.isArray(base?.tokens)){if(base.tokens.some(t=>t?.kind==='npc'&&t.refId===id)||arr(base.offeredNpcs).includes(id))refs.push('Base');}else for(const room of arr(base?.salas))if(arr(room.npcIds).includes(id))refs.push('Base: '+room.nome);return [...new Set(refs)];}
function ensureFree(refs){if(refs.length)throw Error('Registro vinculado. Remova os vínculos antes de excluir:\n'+refs.slice(0,15).join('\n')+(refs.length>15?'\n… e outros vínculos.':''));}
if(typeof module!=='undefined'&&module.exports){module.exports={sheetReferences,npcReferences,ensureFree};return;}
async function readScenes(){const d=await new Promise((ok,no)=>{const q=indexedDB.open('rpg_scenarios',1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains('scenes'))q.result.createObjectStore('scenes');};q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);});try{return await new Promise((ok,no)=>{const t=d.transaction('scenes'),rows=[],q=t.objectStore('scenes').openCursor();q.onsuccess=()=>{const c=q.result;if(c){rows.push([c.key,c.value]);c.continue();}};t.oncomplete=()=>ok(rows);t.onabort=t.onerror=()=>no(t.error);});}finally{d.close();}}
async function deleteSheet(id){const scenes=await readScenes();await root.RPGStorage.mutate([C,F],current=>{const cs=JSON.parse(current.get(C)||'[]'),fs=JSON.parse(current.get(F)||'[]');ensureFree(sheetReferences(cs,id,scenes));return [[F,JSON.stringify(fs.filter(f=>f.id!==id))]];});}
async function deleteNPC(campaignId,id){await root.RPGStorage.mutate([C],current=>{const cs=JSON.parse(current.get(C)||'[]'),c=cs.find(v=>v.id===campaignId);if(!c)throw Error('Campanha indisponível.');ensureFree(npcReferences(c,id));c.worldbook.npcs=arr(c.worldbook?.npcs).filter(v=>v.id!==id);return [[C,JSON.stringify(cs)]];});}
root.RPGIntegrity={sheetReferences,npcReferences,ensureFree,deleteSheet,deleteNPC};
})(typeof window==='undefined'?globalThis:window);

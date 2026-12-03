/* Named combat snapshots. Photos, state, and metadata are kept in this browser. */
(function(){
  'use strict';
  const el=id=>document.getElementById(id);
  const dialog=el('combatSavesDialog'),list=el('combatSavesList'),input=el('combatSavesName');
  const map=window.AdvancedMap,rules=window.AdvancedCombat,spells=window.AdvancedSpells;
  if(!dialog||!map||!rules||!spells)return;

  const DB_NAME='rpg-systema-combat-saves', VERSION=1;
  let database=null,entries=[],busy=false;
  function openDatabase(){
    if(!database)database=new Promise((resolve,reject)=>{
      const request=indexedDB.open(DB_NAME,VERSION);
      request.onupgradeneeded=()=>{
        request.result.createObjectStore('summaries',{keyPath:'id'});
        request.result.createObjectStore('snapshots');
      };
      request.onerror=()=>reject(request.error);
      request.onblocked=()=>reject(new Error('Feche outras abas do tracker e tente novamente.'));
      request.onsuccess=()=>{
        const db=request.result;
        db.onversionchange=()=>{db.close();database=null;};
        db.onclose=()=>{database=null;};
        resolve(db);
      };
    }).catch(error=>{database=null;throw error;});
    return database;
  }
  async function transaction(stores,mode,operate){
    const db=await openDatabase();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(stores,mode);
      const objects=stores.map(name=>tx.objectStore(name));
      tx.onabort=()=>reject(tx.error||new Error('A operação foi interrompida.'));
      try{
        const request=operate(...objects);
        tx.oncomplete=()=>resolve(request.result);
      }catch(error){tx.abort();reject(error);}
    });
  }
  function capture(){
    const state={version:VERSION,combatants,currentTurn,round,logs,diceHistory,
      map:map.captureState(),combat:rules.captureState(),spells:spells.captureState()};
    // Do not wait for IndexedDB before freezing state: the current fight may keep changing.
    return structuredClone(state);
  }
  function restore(state){
    if(!state||state.version!==VERSION||!Array.isArray(state.combatants)||!state.map||!state.combat||!state.spells)
      throw new Error('Esta cópia está ausente ou é incompatível.');
    combatants=state.combatants;
    currentTurn=Math.max(0,Math.min(state.currentTurn,combatants.length-1));
    round=state.round;
    logs=state.logs;
    diceHistory=state.diceHistory;
    editId=null;
    spells.restoreState(state.spells);
    rules.restoreState(state.combat);
    map.restoreState(state.map);
    render();renderLog();renderDiceArea();
  }
  function status(message){el('combatSavesStatus').textContent=message;}
  function buttons(){
    list.disabled=busy||!entries.length;
    input.disabled=busy;
    for(const id of ['combatSavesUpdate','combatSavesRestore'])el(id).disabled=busy||!list.value;
    el('combatSavesSave').disabled=busy;
    el('combatSavesClose').disabled=busy;
  }
  async function refresh(selected=list.value){
    entries=(await transaction(['summaries'],'readonly',summaries=>summaries.getAll()))
      .sort((a,b)=>b.savedAt-a.savedAt);
    list.replaceChildren(...entries.map(entry=>{
      const option=document.createElement('option');
      option.value=entry.id;
      const date=new Date(entry.savedAt).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
      option.textContent=entry.name+' · Rodada '+entry.round+' · '+date;
      return option;
    }));
    if(entries.some(entry=>entry.id===selected))list.value=selected;
    else if(entries.length)list.selectedIndex=0;
  }
  async function run(work){
    if(busy)return;
    busy=true;buttons();status('Aguarde…');
    try{await work();}
    catch(error){
      console.error('Combates salvos:',error);
      status(error?.name==='QuotaExceededError'?'Sem espaço para salvar neste navegador. A cópia anterior foi mantida.':
        error?.name==='SecurityError'||error?.name==='InvalidStateError'||error?.name==='UnknownError'?
          'O armazenamento não está disponível neste navegador. Verifique as permissões e tente novamente.':
          'Não foi possível concluir. '+(error?.message||'Tente novamente.'));
    }finally{busy=false;buttons();}
  }
  function put(entry,state){
    const summary={...entry,round:state.round,savedAt:Date.now()};
    return transaction(['summaries','snapshots'],'readwrite',(summaries,snapshots)=>{
      snapshots.put(state,entry.id);
      return summaries.put(summary);
    });
  }
  el('combatSavesOpen').addEventListener('click',()=>{
    if(dialog.open)return;
    dialog.showModal();
    run(async()=>{
      await refresh();
      status(entries.length?'Escolha uma cópia para retomar.':'Nenhum combate salvo neste navegador.');
    });
  });
  list.addEventListener('change',buttons);
  el('combatSavesClose').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  document.addEventListener('keydown',event=>{
    if(dialog.open&&event.key.toLowerCase()==='n')event.stopPropagation();
  },true);
  el('combatSavesForm').addEventListener('submit',event=>{
    event.preventDefault();
    const name=input.value.trim();
    if(!name){status('Dê um nome à nova cópia.');input.focus();return;}
    run(async()=>{
      const entry={id:uid(),name};
      await put(entry,capture());input.value='';
      await refresh(entry.id);status('Salvo: '+name+'.');
    });
  });
  el('combatSavesUpdate').addEventListener('click',()=>{
    const entry=entries.find(item=>item.id===list.value);
    if(!entry||!confirm('Atualizar “'+entry.name+'” com o combate atual? A cópia anterior será substituída.'))return;
    run(async()=>{await put(entry,capture());await refresh(entry.id);status('Cópia atualizada: '+entry.name+'.');});
  });
  el('combatSavesRestore').addEventListener('click',()=>{
    const entry=entries.find(item=>item.id===list.value);
    if(!entry||!confirm('Retomar “'+entry.name+'”? O combate aberto será substituído. Cópias salvas não serão apagadas.'))return;
    run(async()=>{
      restore(await transaction(['snapshots'],'readonly',snapshots=>snapshots.get(entry.id)));
      dialog.close();
    });
  });
})();

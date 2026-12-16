/* Regras e estatísticas exclusivas do Combat Tracker Avançado. */
(function(){
  'use strict';
  const el=id=>document.getElementById(id);
  const fmt=n=>Number(n.toFixed(3)).toLocaleString('pt-BR');
  const participants=new Map(), spent=new Map(), actions=new Map(), events=[];
  let pending=null, override=false;
  function speedValue(value,fallback=9){
    if(value===null||value===undefined||String(value).trim()==='')return fallback;
    const text=String(value).trim().toLowerCase().replace(/,/g,'.');
    const modes=/(?:caminhada|terrestre|walking|walk|deslocamento)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(m(?:etros?)?|ft|pés|pes)?/i.exec(text);
    const first=/^(\d+(?:\.\d+)?)\s*(m(?:etros?)?|ft|pés|pes)?/i.exec(text);
    const m=modes||first;
    const n=m?Number(m[1])*(/^(ft|pés|pes)$/i.test(m[2]||'')?.3:1):/^(?:voo|fly|natação|natacao|swim|escalada|climb|escavação|burrow)\b/i.test(text)?0:NaN;
    return Number.isFinite(n)&&n>=0?Math.min(n,10000):fallback;
  }
  function speed(c){
    return speedValue(c?.advancedSpeed,9);
  }
  function fichaSpeed(id){
    const f=loadAllFichas().find(f=>f.id===id);
    return speedValue(f?.combat?.find(x=>x.id==='vel')?.val,9);
  }
  const sizeNames=['Miúdo','Pequeno','Médio','Grande','Enorme','Imenso'];
  function sizeName(v){
    const key=String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
    return ({miudo:'Miúdo',tiny:'Miúdo',pequeno:'Pequeno',small:'Pequeno',medio:'Médio',medium:'Médio',grande:'Grande',large:'Grande',enorme:'Enorme',huge:'Enorme',imenso:'Imenso',colossal:'Imenso',gargantuan:'Imenso',gigantesco:'Imenso','1':'Médio','2':'Grande','3':'Enorme','4':'Imenso'})[key]||'Médio';
  }
  function sizeWidth(v){return ({'Grande':2,'Enorme':3,'Imenso':4})[sizeName(v)]||1;}
  function setSize(c,value){c.advancedSizeName=sizeName(value);c.advancedSize=sizeWidth(c.advancedSizeName);}
  function sync(){
    for(const c of combatants){
      if(c.advancedSpeed===undefined)c.advancedSpeed=c.fichaId?fichaSpeed(c.fichaId):9;
      if(c.advancedSizeName===undefined){const f=c.fichaId?loadAllFichas().find(f=>f.id===c.fichaId):null;setSize(c,f?.tamanho||f?.size||c.advancedSize);}
      let p=participants.get(c.id);
      if(!p){p={id:c.id,name:c.name,type:c.type,down:false,everDown:false};participants.set(c.id,p);}
      p.name=c.name;p.type=c.type;p.down=Number(c.hpCur)<=0;
      if(p.down)p.everDown=true;
    }
    el('finishCombat').disabled=participants.size===0;
    [...document.querySelectorAll('#combatantList .c-card')].forEach((card,i)=>{
      const c=combatants[i];if(!c)return;
      const meta=card.querySelector('.c-meta');
      if(meta){
        const line=document.createElement('div');line.className='move-budget';
        line.textContent=budgetText(c);
        meta.after(line);
        const name=card.querySelector('.c-name');
        if(name){const controls=document.createElement('span');controls.className='advanced-actions';
          for(const [type,icon,label] of [['dash','ti-run','Disparada'],['disengage','ti-shield-off','Desengajar'],['dodge','ti-shield','Esquivar']]){
            const button=document.createElement('button');button.type='button';button.className='btn xs action-toggle';button.title=label;button.setAttribute('aria-label',label+' — '+c.name);button.setAttribute('aria-pressed',String(action(c.id)===type));
            button.disabled=c.dead||Number(c.hpCur)<=0;
            const glyph=document.createElement('i');glyph.className='ti '+icon;button.append(glyph);button.addEventListener('click',()=>chooseAction(c.id,type));controls.append(button);
          }name.append(controls);
        }
      }
    });
  }
  function key(id){return round+':'+id;}
  function used(id){return spent.get(key(id))||0;}
  function action(id){return actions.get(key(id))||null;}
  function maxSpeed(id){return speed(combatants.find(c=>c.id===id))*(action(id)==='dash'?2:1);}
  function remaining(id){return Math.max(0,maxSpeed(id)-used(id));}
  function budgetText(c){const labels={dash:'Disparada',disengage:'Desengajar',dodge:'Esquivar'};return (c.advancedSizeName||'Médio')+' · Deslocamento: '+fmt(remaining(c.id))+' / '+fmt(maxSpeed(c.id))+' m'+(action(c.id)?' · '+labels[action(c.id)]:'');}
  function chooseAction(id,type){
    const c=combatants.find(c=>c.id===id);
    if(!c||c.dead||Number(c.hpCur)<=0||!['dash','disengage','dodge'].includes(type))return false;
    const next=action(id)===type?null:type;
    if(action(id)==='dash'&&next!=='dash'&&used(id)>speed(c)+1e-7){alert('Não é possível cancelar a disparada: o deslocamento extra já foi utilizado.');return false;}
    if(next)actions.set(key(id),next);else actions.delete(key(id));
    render();return true;
  }
  function canMove(id,cost){
    const c=combatants.find(c=>c.id===id);
    if(!c)return 'Combatente não encontrado.';
    if(override||cost<=0)return '';
    if(c.dead||Number(c.hpCur)<=0)return 'Combatente derrotado não pode se mover.';
    if(cost>remaining(id)+1e-7)return 'Deslocamento insuficiente: '+fmt(cost)+' m necessários.';
    return '';
  }
  function consume(id,cost){consumeBatch([{id,cost}]);}
  function consumeBatch(moves){
    if(!override)for(const {id,cost} of moves)if(cost>0)spent.set(key(id),used(id)+cost);
    // Refresh budget labels without replacing cards or clearing input fields.
    [...document.querySelectorAll('#combatantList .move-budget')].forEach((line,i)=>{
      const c=combatants[i];if(c)line.textContent=line.classList.contains('compact-budget')?fmt(remaining(c.id))+'/'+fmt(maxSpeed(c.id))+' m':budgetText(c);
    });
  }
  function updateOverride(){
    override=el('freePlacement').checked;
    el('freePlacementNote').textContent=override?'Reposicionamento livre: não consome deslocamento.':'Cada combatente tem seu próprio deslocamento por rodada.';
    window.dispatchEvent(new Event('advanced-movement-change'));
  }
  el('freePlacement').addEventListener('change',updateOverride);
  const readLevel=id=>{const raw=el(id).value.trim(),v=Number(raw);return raw!==''&&Number.isInteger(v)&&v>=0?v:null;};
  const oldAdd=addCombatant;
  addCombatant=function(){
    const before=new Set(combatants.map(c=>c.id)), val=speedValue(el('newSpeed').value), size=el('newCreatureSize').value,level=readLevel('newLevel');
    oldAdd();
    for(const c of combatants)if(!before.has(c.id)){c.advancedSpeed=val;setSize(c,size);c.advancedLevel=level;}
    if(combatants.some(c=>!before.has(c.id)))el('newLevel').value='';
    render();
  };
  const oldEdit=openEdit, oldSave=saveEdit;
  openEdit=function(id){
    oldEdit(id);
    const c=combatants.find(c=>c.id===id);
    if(c){el('editSpeed').value=speed(c);el('editCreatureSize').value=sizeName(c.advancedSizeName||c.advancedSize);el('editLevel').value=c.advancedLevel??c.fichaLevel??'';}
  };
  saveEdit=function(){
    const c=combatants.find(c=>c.id===editId);
    if(c){c.advancedSpeed=speedValue(el('editSpeed').value,speed(c));setSize(c,el('editCreatureSize').value);c.advancedLevel=readLevel('editLevel');const init=el('editInit').value.trim();if(init!==''&&Number.isInteger(Number(init)))c.init=Number(init);}
    oldSave();
  };
  // No advanced tracker, initiative is a focus selector, not a movement gate.
  nextTurn=function(){if(!combatants.length)return;round++;spent.clear();actions.clear();addLog('Rodada '+round+' — deslocamentos renovados');render();};
  prevTurn=function(){if(!combatants.length)return;currentTurn=(currentTurn-1+combatants.length)%combatants.length;render();};
  const oldRender=render;
  render=function(){oldRender();sync();};
  const legacyDamage=applyDmg;
  function optionButton(name,info,id){
    const b=document.createElement('button');b.type='button';b.className='btn source-choice';
    const strong=document.createElement('strong');strong.textContent=name;
    const small=document.createElement('small');small.textContent=info;
    b.append(strong,small);b.addEventListener('click',()=>commitAction(id));return b;
  }
  function openSource(id,amt,heal){
    const target=combatants.find(c=>c.id===id);
    amt=Number(amt);
    if(!target||!Number.isFinite(amt)||amt<=0)return;
    pending={id,amt,heal};
    el('sourceTitle').textContent=heal?'Quem realizou a cura?':'Quem causou o dano?';
    el('sourceDesc').textContent=target.name+' · '+fmt(amt)+' pontos de '+(heal?'cura':'dano')+'.';
    const list=el('sourceList');list.replaceChildren();
    for(const c of combatants){
      const type=c.type==='player'?'Jogador':c.type==='monster'?'Monstro':'NPC';
      list.append(optionButton(c.name,type+(c.id===combatants[currentTurn]?.id?' · Turno atual':'')+(c.id===id?' · Próprio alvo':''),c.id));
    }
    list.append(optionButton('Ambiente / sem autor','Armadilhas, efeitos ou origem desconhecida',null));
    el('sourceModal').showModal();
  }
  function commitAction(sourceId){
    if(!pending)return;
    const a=pending;pending=null;el('sourceModal').close();
    recordAction(sourceId,a.id,a.amt,a.heal);
  }
  function recordAction(sourceId,id,amt,heal,spellName=''){
    amt=Number(amt);if(!Number.isFinite(amt)||amt<=0)return false;
    const a={id,amt,heal};
    const c=combatants.find(c=>c.id===a.id);
    if(!c)return;
    if(sourceId!==null&&!combatants.some(c=>c.id===sourceId))return;
    // Existing imported sheets may provide numeric fields as strings.
    c.hpCur=Math.max(0,Number(c.hpCur)||0);c.hpMax=Math.max(1,Number(c.hpMax)||1);c.hpTemp=Math.max(0,Number(c.hpTemp)||0);
    const before={hp:c.hpCur,temp:c.hpTemp};
    legacyDamage(a.id,a.amt,a.heal);
    const hp=a.heal?Math.max(0,c.hpCur-before.hp):Math.max(0,before.hp-c.hpCur);
    const absorbed=a.heal?0:Math.max(0,before.temp-c.hpTemp);
    events.push({sourceId,targetId:c.id,kind:a.heal?'heal':'damage',requested:a.amt,effective:hp+absorbed,hp,absorbed,defeat:!a.heal&&before.hp>0&&c.hpCur===0,round,spellName});
    const source=participants.get(sourceId);
    // Safe markup for the legacy log.
    const esc=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
    addLog(esc(source?.name||'Ambiente / sem autor')+' → '+esc(c.name)+': '+fmt(hp+absorbed)+' '+(a.heal?'cura efetiva':'dano efetivo')+(spellName?' · '+esc(spellName):''));
    return true;
  }
  applyDmg=openSource;
  el('sourceCancel').addEventListener('click',()=>el('sourceModal').close());
  el('sourceModal').addEventListener('close',()=>{if(!el('sourceModal').open)pending=null;});
  // Avoid existing global N shortcut while dialogs are open.
  document.addEventListener('keydown',e=>{
    if((el('sourceModal').open||el('reportModal').open)&&e.key.toLowerCase()==='n')e.stopImmediatePropagation();
  },true);
  function aggregate(records, roster){
    const rows=new Map([...roster].map(([id,p])=>[id,{...p,damage:0,received:0,healing:0,healed:0,absorbed:0,kills:0}]));
    const totals={damage:0,requested:0,healing:0,overheal:0,absorbed:0,environment:0,environmentHeal:0};
    for(const e of records){
      const src=rows.get(e.sourceId), dst=rows.get(e.targetId);
      if(e.kind==='damage'){
        totals.damage+=e.effective;totals.requested+=e.requested;totals.absorbed+=e.absorbed;
        if(src){src.damage+=e.effective;if(e.defeat)src.kills++;}
        else totals.environment+=e.effective;
        if(dst){dst.received+=e.effective;dst.absorbed+=e.absorbed;}
      }else{
        totals.healing+=e.effective;totals.overheal+=Math.max(0,e.requested-e.effective);
        if(src)src.healing+=e.effective;else totals.environmentHeal+=e.effective;
        if(dst)dst.healed+=e.effective;
      }
    }
    const all=[...rows.values()];
    const defeated=type=>all.filter(p=>p.type===type&&p.everDown).length;
    return {all,totals,defeated:{monsters:defeated('monster'),players:defeated('player'),npcs:defeated('neutral')}};
  }
  function make(tag,text,cls){
    const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;
  }
  function metric(parent,label,value){
    const card=make('div',undefined,'report-metric');card.append(make('small',label),make('strong',String(value)));parent.append(card);
  }
  function rankings(parent,roster,field,title){
    const section=make('section',undefined,'report-ranking');
    section.append(make('h3',title));
    const ranked=roster.filter(p=>p[field]>0).sort((a,b)=>b[field]-a[field]||a.name.localeCompare(b.name,'pt-BR'));
    if(!ranked.length)section.append(make('p','Nenhum registro.','report-muted'));
    ranked.forEach((p,i)=>{
      const line=make('div',undefined,'report-rank-row');
      const rank=ranked.findIndex(r=>r[field]===p[field])+1;
      const label=make('div',undefined,'report-rank-label');
      label.append(make('span',rank+'º · '+p.name),make('strong',fmt(p[field])));
      const track=make('div',undefined,'report-track'),bar=make('div',undefined,'report-bar');
      bar.style.width=(100*p[field]/ranked[0][field])+'%';track.append(bar);line.append(label,track);section.append(line);
    });
    parent.append(section);
  }
  function showReport(){
    if(!participants.size)return;
    const report=aggregate(events,participants), {all,totals,defeated}=report;
    const summary=el('reportSummary');summary.replaceChildren();
    [['Rodada final',round],['Participantes',all.length],['Dano efetivo',fmt(totals.damage)],['Cura efetiva',fmt(totals.healing)],['Inimigos derrotados',defeated.monsters],['Jogadores derrotados',defeated.players],['NPCs derrotados',defeated.npcs],['HP temporário absorvido',fmt(totals.absorbed)]].forEach(([l,v])=>metric(summary,l,v));
    const rankingsNode=el('reportRankings');rankingsNode.replaceChildren();
    const party=all.filter(p=>p.type==='player');
    rankings(rankingsNode,party,'damage','Top dano · jogadores');
    rankings(rankingsNode,party,'received','Top tanque · jogadores');
    rankings(rankingsNode,party,'healing','Top cura · jogadores');
    const monsters=all.filter(p=>p.type==='monster');
    rankings(rankingsNode,monsters,'damage','Top dano · monstros');
    rankings(rankingsNode,monsters,'received','Top tanque · monstros');
    rankings(rankingsNode,monsters,'healing','Top cura · monstros');
    const tbody=el('reportTable');tbody.replaceChildren();
    for(const p of all.sort((a,b)=>b.damage-a.damage||a.name.localeCompare(b.name,'pt-BR'))){
      const tr=make('tr');
      [p.name,p.type==='player'?'Jogador':p.type==='monster'?'Monstro':'NPC',fmt(p.damage),fmt(p.received),fmt(p.healing),fmt(p.healed),p.kills,p.everDown?(p.down?'Derrotado':'Recuperado'):'—'].forEach(v=>tr.append(make('td',String(v))));
      tbody.append(tr);
    }
    el('reportDetails').textContent='Dano informado: '+fmt(totals.requested)+' · Excesso de dano: '+fmt(totals.requested-totals.damage)+' · Cura excedente: '+fmt(totals.overheal)+' · Dano sem autor: '+fmt(totals.environment)+' · Cura sem autor: '+fmt(totals.environmentHeal)+'. Derrotados = participantes únicos que chegaram a 0 HP, mesmo se recuperados depois. Rankings separados para jogadores e monstros; a tabela inclui todos.';
    el('reportModal').showModal();
  }
  el('finishCombat').addEventListener('click',showReport);
  el('reportClose').addEventListener('click',()=>el('reportModal').close());
  const oldReset=resetCombat;
  resetCombat=function(){
    participants.clear();spent.clear();actions.clear();events.length=0;pending=null;
    if(el('sourceModal').open)el('sourceModal').close();
    if(el('reportModal').open)el('reportModal').close();
    el('freePlacement').checked=false;updateOverride();oldReset();
  };
  function snapshotSession(){return structuredClone({participants:[...participants],spent:[...spent],actions:[...actions],events,override});}
 function restoreSession(value){for(const [target,rows] of [[participants,value?.participants],[spent,value?.spent],[actions,value?.actions]]){target.clear();for(const row of Array.isArray(rows)?rows:[]){if(Array.isArray(row)&&row.length===2)target.set(row[0],row[1]);}}events.splice(0,events.length,...(Array.isArray(value?.events)?value.events:[]));if(value?.override!==undefined){el('freePlacement').checked=!!value.override;updateOverride();}render();consumeBatch([]);}
 window.AdvancedCombat={snapshotSession,restoreSession,movementSnapshot:()=>[...spent],restoreMovement(entries){spent.clear();for(const [k,v] of entries||[])spent.set(k,v);consumeBatch([]);},speed,maxSpeed,remaining,canMove,consume,consumeBatch,fmt,action,chooseAction,recordAction,sizeName,sizeWidth,isFree:()=>override};
  sync();
})();

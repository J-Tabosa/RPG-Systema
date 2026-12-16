/* Conjuração e cobertura: extensão exclusiva do Combat Tracker Avançado. */
(function(){
  'use strict';
  const map=window.AdvancedMap,rules=window.AdvancedCombat,el=id=>document.getElementById(id);
  if(!map||!rules)return;
  const {svg,settings,positions}=map, NS='http://www.w3.org/2000/svg';
  const cover=new Map(),zones=[];let zoneSequence=0,zoneCache=[];
  let library=null,pickerId=null,chosen=null,cast=null,aim=null,castLocked=false,coverMode=false,stroke=null,request=0,results=[];
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  const key=p=>p.col+','+p.row;
  const get=id=>combatants.find(c=>c.id===id);
  const n=x=>Math.max(0,Number(x)||0);
  const unit=(v,u)=>n(v)*(u==='km'?1000:u==='quadrados'?settings.meters:(u==='ft'||u==='pes')?.3:1);
  const scale=()=>settings.size/settings.meters;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const pointFor=id=>map.tokenCenter(id);
  const make=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;};
  const svgNode=(tag,attrs)=>{const x=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))x.setAttribute(k,String(v));return x;};
  function rangeFallback(sp){
    const text=norm(sp.range);
    if(/pessoal|self/.test(text))return {tipo:'pessoal',distancia:0,unidade:'m'};
    if(/toque|touch/.test(text))return {tipo:'toque',distancia:0,unidade:'m'};
    if(/ilimitad/.test(text))return {tipo:'ilimitado',distancia:0,unidade:'m'};
    if(/visao/.test(text))return {tipo:'visao',distancia:0,unidade:'m'};
    const m=text.match(/(\d+(?:[.,]\d+)?)\s*(km|metros?|m\b|pes|ft|quadrados?)/);
    return m?{tipo:'distancia',distancia:Number(m[1].replace(',','.')),unidade:/quadrado/.test(m[2])?'quadrados':m[2]==='km'?'km':/pes|ft/.test(m[2])?'ft':'m'}:{tipo:'especial',distancia:0,unidade:'m'};
  }
  function matchSpell(sp,items){
    if(sp.catalogId){const match=items.find(x=>x.id===sp.catalogId);if(match)return match;}
    const matches=items.filter(x=>norm(x.nome)===norm(sp.name||sp.nome)&&Number(x.nivel)===Number(sp.level??sp.nivel??0));
    if(matches.length===1)return matches[0];
    if(sp.alcance&&sp.area)return {...sp,nome:sp.name||sp.nome,nivel:sp.level??sp.nivel,geometriaStatus:'personalizado'};
    return {nome:sp.name||sp.nome,nivel:sp.level||0,alcance:sp.alcance||rangeFallback(sp),area:sp.area||{forma:'nenhuma'},resolucao:sp.resolucao||{},geometriaStatus:'revisar-variante'};
  }
  async function getLibrary(){
    if(!library)library=window.RPGCatalogo.getMagias().catch(e=>{library=null;throw e;});
    return library;
  }
  function count(v){return Math.max(0,Math.floor(Number(v)||0));}
  function levelOf(sp){return Number(sp.nivel??sp.level??0)||0;}
  function findPower(f,sp){const list=f?.habilidades||[],ref=sp.powerRef;if(!ref)return null;if(ref.id!=null){const h=list.find(h=>h.id===ref.id);if(h)return h;}const matches=list.filter(h=>h.name===ref.name&&String(h.desc||'')===ref.desc);return matches.length===1?matches[0]:matches.includes(list[ref.index])?list[ref.index]:null;}
  function resourceInfo(f,sp,level=levelOf(sp)){
    if(sp.manualEffect)return {kind:'free',label:'Efeito manual · sem custo'};
    if(sp.habilidade){const h=findPower(f,sp);if(!h)return {kind:'missing',label:'Habilidade não encontrada'};const total=count(h.uses),used=Math.min(total,count(h.usesSpent));return total?{kind:'power',entry:h,total,used,remaining:total-used,label:(total-used)+'/'+total+' usos'}:{kind:'free',label:'Uso ilimitado'};}
    if(levelOf(sp)===0)return {kind:'free',label:'Truque · sem espaço'};
    if(!f)return {kind:'missing',label:'Ficha não encontrada'};
    if(!Array.isArray(f.spellSlots)&&f.type==='monster')return {kind:'free',label:'Sem espaços cadastrados · uso inato/manual'};
    const row=(f.spellSlots||[]).find(x=>Number(x.level)===level),total=count(row?.total),used=Math.min(total,count(row?.used));
    return {kind:'slot',entry:row,total,used,remaining:total-used,label:(total-used)+'/'+total+' espaços · círculo '+level};
  }
  function canUse(r){return r.kind==='free'||((r.kind==='slot'||r.kind==='power')&&r.remaining>0);}
  function sheetFor(id,all=loadAllFichas()){return all.find(f=>f.id===get(id)?.fichaId);}
  function slotChoices(f,sp){const base=levelOf(sp);if(sp.habilidade||sp.manualEffect||base===0||resourceInfo(f,sp).kind==='free')return [];return Array.from({length:Math.max(0,10-base)},(_,i)=>base+i).filter(l=>canUse(resourceInfo(f,sp,l)));}
  async function consumeResource(id,sp,level){
    const key='rpg_fichas_v1',fichaId=get(id)?.fichaId;
    try{await RPGStorage.mutate([key],current=>{
      const all=JSON.parse(current.get(key)||'[]'),f=all.find(v=>v.id===fichaId);
      if(!sp.habilidade&&!sp.manualEffect&&!f?.spells?.some(v=>(sp.knownRef?.catalogId&&v.catalogId===sp.knownRef.catalogId||norm(v.name||v.nome)===norm(sp.knownRef?.name||sp.nome))&&Number(v.level??v.nivel??0)===levelOf(sp)))throw Error('A magia não está mais na ficha.');
      const r=resourceInfo(f,sp,level);if(!canUse(r))throw Error('Recurso indisponível: '+r.label);
      if(r.kind==='free')return [];if(r.kind==='slot')r.entry.used=r.used+1;else r.entry.usesSpent=r.used+1;return [[key,JSON.stringify(all)]];
    });return true;}catch(e){return false;}
  }
  async function openPicker(id,refresh=false){
    const c=get(id);if(!c||c.dead||Number(c.hpCur)<=0)return;
    if(!refresh)cancelCast();pickerId=id;const version=++request;
    el('spellPickerTitle').textContent='Habilidades — '+c.name;
    if(!refresh)el('spellSearch').value='';el('spellList').replaceChildren(make('p','Carregando grimório…'));
    if(!el('spellPicker').open)el('spellPicker').showModal();
    const ficha=loadAllFichas().find(f=>f.id===c.fichaId);
    const known=Array.isArray(ficha?.spells)?ficha.spells:[];
    const abilities=Array.isArray(ficha?.habilidades)?ficha.habilidades:[];let activeTab=(refresh&&el('abilityTabs').querySelector('[aria-pressed=true]')?.dataset.abilityTab)||(c.type==='monster'||!known.length?'powers':'spells');
    let data=[],failed=false;
    try{data=await getLibrary();}catch(e){failed=true;}
    if(version!==request||!el('spellPicker').open)return;
    const powers=abilities.flatMap((h,index)=>h.name?window.RPGMonsterEffects.asEffects(h,ficha).map(sp=>({...sp,powerRef:{id:h.id,index,name:h.name,desc:String(h.desc||'')}})):[]);
    const magic=known.map(sp=>({...matchSpell(sp,data),nivel:Number(sp.level??sp.nivel??0)||0,knownRef:{catalogId:sp.catalogId,name:sp.name||sp.nome}}));
    function renderList(){
      const root=el('spellList');root.replaceChildren();const f=sheetFor(id),query=norm(el('spellSearch').value);
      for(const b of el('abilityTabs').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.abilityTab===activeTab));
      if(failed&&activeTab==='spells')root.append(make('p','Catálogo indisponível. Dados locais disponíveis.','report-muted'));
      if(activeTab==='spells'){const summary=make('div',undefined,'ability-slot-summary');for(let l=1;l<=9;l++){const r=resourceInfo(f,{nivel:l});summary.append(make('span',l+'º: '+(r.kind==='slot'?r.remaining+'/'+r.total:'—')));}root.append(summary);}
      const entries=(activeTab==='spells'?magic:powers).filter(x=>norm(x.nome).includes(query)).sort((a,b)=>activeTab==='spells'?(levelOf(a)-levelOf(b))||String(a.nome).localeCompare(String(b.nome),'pt-BR'):String(a.nome).localeCompare(String(b.nome),'pt-BR'));let previousLevel=null;
      for(const sp of entries){const level=levelOf(sp),r=resourceInfo(f,sp),choices=slotChoices(f,sp);if(activeTab==='spells'&&previousLevel!==level){root.append(make('h4',level?'Círculo '+level:'Truques','ability-level-title'));previousLevel=level;}const b=make('button',undefined,'btn source-choice');b.type='button';b.disabled=!canUse(r)&&!choices.length;b.append(make('strong',sp.nome||'Habilidade'),make('small',(choices.length&&!canUse(r)?'Disponível em círculo superior':r.label)+' · '+RPGCatalogo.formatRange(sp.alcance)+' · '+RPGCatalogo.formatArea(sp.area)));b.addEventListener('click',()=>openSetup(sp));root.append(b);}
      if(!entries.length)root.append(make('p',query?'Nenhum resultado.':activeTab==='spells'?'Nenhuma magia cadastrada.':'Nenhuma habilidade cadastrada.','report-muted'));
      if(activeTab==='powers'){const manual=make('button','+ Efeito personalizado (sem consumo)','btn');manual.type='button';manual.addEventListener('click',()=>openSetup({nome:'Efeito personalizado',manualEffect:true,alcance:{tipo:'distancia',distancia:9,unidade:'m'},area:{forma:'esfera',origem:'ponto',raio:3,unidade:'m'},resolucao:{},geometriaStatus:'personalizado'}));root.append(manual);}
    }
    for(const b of el('abilityTabs').querySelectorAll('button'))b.onclick=()=>{activeTab=b.dataset.abilityTab;el('spellSearch').value='';renderList();};
    el('spellSearch').oninput=renderList;renderList();
  }
  function openSetup(sp){
    const sheet=sheetFor(pickerId),resource=resourceInfo(sheet,sp),choices=slotChoices(sheet,sp);if(!canUse(resource)&&!choices.length){alert(resource.label);return;}
    const select=el('castSlotLevel');select.replaceChildren();for(const l of choices){const o=make('option',resourceInfo(sheet,sp,l).label);o.value=String(l);select.append(o);}el('castSlotLabel').hidden=!choices.length;el('castResourceNote').textContent=choices.length?'Será gasto 1 espaço do círculo escolhido ao confirmar.':resource.label+(resource.kind==='power'?' · será gasto 1 uso ao confirmar.':'');
    chosen=sp;el('spellPicker').close();
    el('spellSetupTitle').textContent=sp.nome||'Magia';
    el('castEffectName').value=sp.nome||'Magia';
    el('spellSetupRules').textContent=sp.descricaoCompleta||sp.descricao||sp.desc||'Sem descrição disponível.';
    const a=sp.area||{},r=sp.alcance||{};
    el('spellSetupNote').textContent=sp.trajetoria?'Trajetória de movimento, não dano em área. O comprimento inicial é a distância mínima da investida; ajuste conforme o deslocamento permitido. O token não será movido automaticamente.':sp.geometriaStatus==='revisar-variante'?'Área variável ou pendente de revisão. Confira as regras e ajuste as dimensões.':'Confirme alcance, forma e dimensões. O mapa representa a projeção horizontal.';
    el('castRangeType').value=r.tipo||'especial';el('castRange').value=unit(r.distancia,r.unidade);
    el('castShape').value=a.forma||'nenhuma';el('castOrigin').value=a.origem||'ponto';
    el('castRadius').value=unit(a.raio,a.unidade);el('castLength').value=unit(a.comprimento,a.unidade);el('castWidth').value=unit(a.largura,a.unidade);
    const field=sp.campo||{flags:[],review:true};
    for(const [id,flag] of [['fieldDifficult','difficult'],['fieldDamage','damage'],['fieldEffect','effect'],['fieldCover','cover']])el(id).checked=field.flags?.includes(flag)||false;
    el('fieldCoverType').value=String(field.cover||100);el('fieldRounds').value=field.rounds??'';el('fieldFollow').checked=!!field.follow;
    el('fieldReview').textContent=field.review?'Variante ou geometria condicional: confirme os tipos, dimensões e duração.':'Nenhum efeito marcado = área instantânea. Dano recorrente é registrado manualmente pelo mestre.';
    el('spellSetup').showModal();
  }
  function startCast(){
    if(!chosen||!get(pickerId)||!positions.has(pickerId))return;const resourceLevel=Number(el('castSlotLevel').value)||levelOf(chosen);if(!canUse(resourceInfo(sheetFor(pickerId),chosen,resourceLevel))){alert('Recurso indisponível. Confira a ficha.');return;}
    const form=el('castShape').value,origin=el('castOrigin').value,rangeType=el('castRangeType').value;
    const radius=n(el('castRadius').value),length=n(el('castLength').value),width=n(el('castWidth').value);
    if(['esfera','cilindro','emanacao'].includes(form)&&!radius||['cone','linha','cubo','quadrado','retangulo'].includes(form)&&!length||['linha','retangulo'].includes(form)&&!width){alert('Preencha as dimensões necessárias para a área.');return;}
    if(rangeType==='distancia'&&!n(el('castRange').value)){alert('Informe o alcance da conjuração.');return;}
    cast={id:pickerId,resourceLevel,spell:{...chosen,nome:el('castEffectName').value.trim()||chosen.nome},form,origin,rangeType,range:n(el('castRange').value),radius,length,width,centered:!!chosen.area?.centrada&&origin==='conjurador'};
    cast.field={flags:[['fieldDifficult','difficult'],['fieldDamage','damage'],['fieldEffect','effect'],['fieldCover','cover']].filter(([id])=>el(id).checked).map(x=>x[1]),cover:Number(el('fieldCoverType').value),rounds:Math.max(1,Math.floor(Number(el('fieldRounds').value)))||null,follow:el('fieldFollow').checked};
    if(!el('fieldRounds').value.trim())cast.field.rounds=null;
    el('castRotation').value=0;
    el('spellSetup').close();map.setTool('move');setCover(false);map.select(pickerId);
    el('castBar').hidden=false;el('castName').textContent=cast.spell.nome;el('castConfirm').textContent=cast.spell.habilidade?'Usar habilidade':'Conjurar';
    aim={...positions.get(pickerId)};castLocked=false;redraw();
    // Return to the map after selecting a spell from cards below it on a phone.
    if(window.matchMedia('(max-width: 768px)').matches)requestAnimationFrame(()=>el('castBar').scrollIntoView({block:'start',behavior:'auto'}));
  }
  function cancelCast(){
    cast=null;aim=null;castLocked=false;results=[];el('castBar').hidden=true;el('spellLayer').replaceChildren();map.drawMovementRange();
    if(el('spellResolve').open)el('spellResolve').close();
  }
  function setCover(value){
    coverMode=value;el('coverPaint').setAttribute('aria-pressed',String(value));svg.classList.toggle('cover-mode',value);
    if(value){cancelCast();map.setTool('move');}map.drawMovementRange();
  }
  function coverDraw(){
    const root=el('coverLayer');root.replaceChildren();const v=map.visibleRange();
    for(const [k,type] of cover){
      const [col,row]=k.split(',').map(Number);if(!map.inside(col,row)){cover.delete(k);continue;}
      root.append(svgNode('path',{d:map.shape(col,row),fill:type===100?'#343434':type===5?'#666666':'#a1a1a1','fill-opacity':.55,stroke:'#302b25','stroke-width':Math.max(.5,settings.size*.025)}));
    }
  }
  function paint(p,prev){
    if(!p)return;
    const type=Number(el('coverType').value),erase=el('brushErase').checked;
    const change=c=>{if(!map.inside(c.col,c.row))return;const k=key(c);if(el('brushFog')?.checked)map.setFogCell(c,!erase,true);if(el('brushDifficult').checked)map.paintManual(c,erase);if(el('brushCover').checked){if(erase)cover.delete(k);else cover.set(k,type);}};
    if(prev)map.routeCells(prev,p,change);else change(p);
    if(el('brushFog')?.checked)map.drawFog();
    coverDraw();map.refreshTerrain();
  }
  function segmentHit(a,b,c,r){
    const dx=b.x-a.x,dy=b.y-a.y,d=dx*dx+dy*dy;
    if(!d)return false;
    const t=((c.x-a.x)*dx+(c.y-a.y)*dy)/d;
    if(t<=.00001||t>=.99999)return false;
    return Math.hypot(a.x+t*dx-c.x,a.y+t*dy-c.y)<=r;
  }
  function cellRay(a,b,p){
    const c=map.center(p.col,p.row),r=settings.size/2;
    if(settings.type==='hex')return segmentHit(a,b,c,r*.95);
    let lo=.00001,hi=.99999;
    for(const k of ['x','y']){
      const delta=b[k]-a[k],min=c[k]-r,max=c[k]+r;
      if(Math.abs(delta)<1e-10){if(a[k]<min||a[k]>max)return false;continue;}
      const q=(min-a[k])/delta,z=(max-a[k])/delta;lo=Math.max(lo,Math.min(q,z));hi=Math.min(hi,Math.max(q,z));if(lo>hi)return false;
    }return true;
  }
  function traceCover(a,b,excluded=[]){
    let level=0;
    for(const [k,type] of cover){
      const [col,row]=k.split(',').map(Number);
      const origin=map.cellAt(a.x,a.y);if(origin&&origin.col===col&&origin.row===row)continue;
      if(cellRay(a,b,{col,row}))level=Math.max(level,type);
    }
    for(const z of zoneCache){if(!z.zone.field.flags.includes('cover'))continue;const d=distance(a,b),count=Math.min(1500,Math.max(1,Math.ceil(d/(settings.size*.3))));for(let i=1;i<count;i++){if(z.g.test({x:a.x+(b.x-a.x)*i/count,y:a.y+(b.y-a.y)*i/count})){level=Math.max(level,z.zone.field.cover||100);break;}}}
    for(const c of combatants){
      if(excluded.includes(c.id)||c.dead||Number(c.hpCur)<=0)continue;
      if(map.footprint(c.id).some(p=>cellRay(a,b,p)))level=Math.max(level,(c.advancedSize||1)>1?5:2);
    }
    return level;
  }
  function targetCover(a,c){
    const p=pointFor(c.id);if(!p)return 0;
    const r=settings.size*(c.advancedSizeName==='Miúdo'?.16:.30),offsets=[[0,0],[r,0],[-r,0],[0,r],[0,-r]];
    const points=map.footprint(c.id).flatMap(q=>{const mid=map.center(q.col,q.row);return offsets.map(([x,y])=>({x:mid.x+x,y:mid.y+y}));});
    const levels=points.map(q=>traceCover(a,q,[cast.id,c.id]));
    if(levels.every(x=>x===100))return 100;
    if(levels.filter(x=>x>=5).length>=Math.ceil(levels.length*.75))return 5;
    if(levels.filter(x=>x>=2).length>=Math.ceil(levels.length*.5)||levels[0]>=2)return 2;
    return 0;
  }
  function geometry(origin,dir,c){
    const s=scale(),radius=c.radius*s,length=c.length*s,width=(c.width||c.length)*s;
    const angle=Math.atan2(dir.y-origin.y,dir.x-origin.x),ux=Math.cos(angle),uy=Math.sin(angle);
    const local=p=>({x:(p.x-origin.x)*ux+(p.y-origin.y)*uy,y:-(p.x-origin.x)*uy+(p.y-origin.y)*ux});
    const world=(x,y)=>({x:origin.x+x*ux-y*uy,y:origin.y+x*uy+y*ux});
    if(['esfera','cilindro','emanacao'].includes(c.form))return {test:p=>distance(p,origin)<=radius+1e-6,element:svgNode('circle',{cx:origin.x,cy:origin.y,r:radius})};
    if(c.form==='cone'){
      const left=world(length,-length/2),right=world(length,length/2);
      return {test:p=>{const q=local(p);return q.x>=-1e-6&&q.x<=length+1e-6&&Math.abs(q.y)<=Math.max(0,q.x)/2+1e-6;},element:svgNode('polygon',{points:[origin,left,right].map(p=>p.x+','+p.y).join(' ')})};
    }
    if(['linha','retangulo','cubo','quadrado'].includes(c.form)){
      const directional=c.form==='linha'||(c.origin==='conjurador'&&!c.centered);
      const x0=directional?0:-length/2,x1=x0+length,y0=-width/2,y1=width/2;
      const corners=[world(x0,y0),world(x1,y0),world(x1,y1),world(x0,y1)];
      return {test:p=>{const q=local(p);return q.x>=x0-1e-6&&q.x<=x1+1e-6&&q.y>=y0-1e-6&&q.y<=y1+1e-6;},element:svgNode('polygon',{points:corners.map(p=>p.x+','+p.y).join(' ')})};
    }
    return null;
  }
  function zoneGeometry(z){
    const c=z.cast,anchor=z.field.follow&&positions.has(c.id)?pointFor(c.id):map.center(z.anchor.col,z.anchor.row);
    if(!anchor)return null;
    const dir={x:anchor.x+Math.cos(z.angle),y:anchor.y+Math.sin(z.angle)};
    return geometry(anchor,dir,c)||{test:p=>{const q=map.cellAt(p.x,p.y),a=map.cellAt(anchor.x,anchor.y);return q&&a&&key(q)===key(a);}};
  }
  function zoneHits(g,p){
    const mid=map.center(p.col,p.row),r=settings.size*.35;
    return [[0,0],[r,0],[-r,0],[0,r],[0,-r]].some(([x,y])=>g.test({x:mid.x+x,y:mid.y+y}));
  }
  function areaDifficult(p,id){return zoneCache.some(({zone,g})=>zone.field.flags.includes('difficult')&&!(zone.field.follow&&zone.cast.id===id)&&zoneHits(g,p));}
  const flagLabels={difficult:'Terreno difícil',damage:'Dano recorrente',effect:'Efeito',cover:'Cobertura'};
  function refreshZones(){
    for(let i=zones.length-1;i>=0;i--)if(zones[i].expires!==null&&round>=zones[i].expires)zones.splice(i,1);
    zoneCache=zones.map(zone=>({zone,g:zoneGeometry(zone)})).filter(x=>x.g);
    const root=el('zoneLayer');root.replaceChildren();
    const v={c0:0,c1:settings.cols-1,r0:0,r1:settings.rows-1},area=settings.cols*settings.rows;
    for(const {zone:z,g} of zoneCache){
      const flags=z.field.flags,paths=[];
      if(area<=20000)for(let row=v.r0;row<=v.r1;row++)for(let col=v.c0;col<=v.c1;col++){const p={col,row};if(zoneHits(g,p))paths.push(map.shape(col,row));}
      const d=paths.join(' '),attrs={d,'data-zone':z.id};
      if(d){
        if(flags.includes('effect'))root.append(svgNode('path',{...attrs,fill:'#3d83d9','fill-opacity':.42,stroke:'#3467a6','stroke-width':.7}));
        if(flags.includes('damage'))root.append(svgNode('path',{...attrs,fill:'#d83b38','fill-opacity':.51,stroke:'#ac2525','stroke-width':.8}));
        if(flags.includes('cover'))root.append(svgNode('path',{...attrs,fill:flags.includes('damage')||flags.includes('effect')?'none':'#707070','fill-opacity':.55,stroke:'#4c4c4c','stroke-width':Math.max(1,settings.size*.055)}));
        if(flags.includes('difficult')){if(!flags.some(f=>f!=='difficult'))root.append(svgNode('path',{...attrs,fill:'#c28539','fill-opacity':.46}));root.append(svgNode('path',{...attrs,fill:'url(#terrainHatch)'}));}
      }else if(area>20000&&g.element){const e=g.element;e.setAttribute('fill',flags.includes('damage')?'#d83b38':flags.includes('effect')?'#3d83d9':flags.includes('cover')?'#707070':'#c28539');e.setAttribute('fill-opacity','.4');root.append(e);}
    }
    const list=el('activeZones');list.replaceChildren();
    if(!zones.length)list.append(make('p','Nenhuma área de efeito ativa.','report-muted'));
    for(const z of zones){
      const line=make('div',undefined,'zone-row'),info=make('div');info.append(make('strong',z.cast.spell.nome),make('small',z.field.flags.map(f=>flagLabels[f]).join(' + ')+' · '+(z.expires===null?'remoção manual':Math.max(0,z.expires-round)+' rodada(s)')));
      const b=make('button','Remover','btn sm danger');b.type='button';b.onclick=()=>{zones.splice(zones.indexOf(z),1);refreshZones();map.drawMovementRange();redraw();};line.append(info,b);list.append(line);
    }
  }
  function registerZone(){
    if(!cast.field?.flags.length||!aim)return;
    const self=cast.rangeType==='pessoal'||cast.origin==='conjurador',origin=pointFor(cast.id),target=map.center(aim.col,aim.row);
    const angle=self&&!cast.centered&&['cone','linha','retangulo','cubo','quadrado'].includes(cast.form)?Math.atan2(target.y-origin.y,target.x-origin.x):Number(el('castRotation').value||0)*Math.PI/180;
    const field={...cast.field,flags:[...cast.field.flags]};
    zones.push({id:'zone-'+(++zoneSequence),cast:{...cast},field,anchor:{...(self?positions.get(cast.id):aim)},angle,expires:field.rounds===null?null:round+field.rounds});
    refreshZones();map.drawMovementRange();
  }
  function rangeLimit(c){
    if(c.rangeType==='toque')return settings.meters;
    if(c.rangeType==='pessoal')return 0;
    if(c.rangeType==='distancia')return c.range;
    return Infinity;
  }
  function coverLabel(value){return value===100?'Cobertura total':value===5?'3/4 · +5 CA/DEX':value===2?'Meia · +2 CA/DEX':'Sem cobertura';}
  let rangeCache=null;
  function redraw(){
    if(!cast||!aim)return;
    if(!map.inside(aim.col,aim.row)){cancelCast();return;}
    const caster=get(cast.id),originCell=positions.get(cast.id);
    if(!caster||!originCell){cancelCast();return;}
    const root=el('spellLayer');root.replaceChildren();const origin=pointFor(cast.id),target=map.center(aim.col,aim.row);
    const self=cast.rangeType==='pessoal'||cast.origin==='conjurador';
    const directional=['cone','linha','retangulo','cubo','quadrado'].includes(cast.form)&&!cast.centered;
    const limit=rangeLimit(cast),rangeDistance=map.tokenDistance(cast.id,aim)*settings.meters;
    const requiresPoint=!self;
    const pointCover=requiresPoint?traceCover(origin,target,[cast.id]):0;
    const valid=(!requiresPoint||rangeDistance<=limit+1e-7)&&pointCover!==100&&!(caster.dead||Number(caster.hpCur)<=0);
    if(Number.isFinite(limit)&&limit>0){
      const cells=Math.floor(limit/settings.meters+1e-8),v={c0:Math.max(0,originCell.col-cells-4),c1:Math.min(settings.cols-1,originCell.col+cells+4),r0:Math.max(0,originCell.row-cells-4),r1:Math.min(settings.rows-1,originCell.row+cells+4)},paths=[],outline=[];
      if((v.c1-v.c0+1)*(v.r1-v.r0+1)<=20000){
        const cacheKey=[cast.id,originCell.col,originCell.row,cells,settings.type,settings.size,settings.cols,settings.rows,map.tokenWidth(cast.id)].join(':');
        if(rangeCache?.key!==cacheKey){for(let row=v.r0;row<=v.r1;row++)for(let col=v.c0;col<=v.c1;col++){const p={col,row},d=map.tokenDistance(cast.id,p);if(d<=cells){paths.push(map.shape(col,row));if(d===cells)outline.push(map.shape(col,row));}}rangeCache={key:cacheKey,fill:paths.join(' '),outline:outline.join(' ')};}
        root.append(svgNode('path',{d:rangeCache.fill,fill:'#ce3333','fill-opacity':.055}));
        root.append(svgNode('path',{d:rangeCache.outline,fill:'none',stroke:'#c62828','stroke-width':Math.max(1.5,settings.size*.045),'data-spell-range':'true'}));
      }
    }
    const base=self?origin:target;
    const angle=Number(el('castRotation').value||0)*Math.PI/180;
    el('castRotationLabel').hidden=!directional||self;
    const g=geometry(base,directional&&self?target:{x:base.x+Math.cos(angle),y:base.y+Math.sin(angle)},cast);
    if(g){const e=g.element;e.setAttribute('fill',valid?'#ca7a36':'#b63838');e.setAttribute('fill-opacity','.33');e.setAttribute('stroke',valid?'#e6ad50':'#cf4444');e.setAttribute('stroke-width',Math.max(1,settings.size*.04));root.append(e);}
    else root.append(svgNode('path',{d:map.shape(self?originCell.col:aim.col,self?originCell.row:aim.row),fill:valid?'#ca7a36':'#b63838','fill-opacity':.4,stroke:'#e6ad50','stroke-width':2}));
    results=[];
    for(const c of combatants){
      const p=positions.get(c.id),mid=pointFor(c.id);if(!p||!mid)continue;
      let hit=false;
      if(g){
        const r=settings.size*(c.advancedSizeName==='Miúdo'?.16:.35);
        hit=map.footprint(c.id).some(q=>{const mid=map.center(q.col,q.row);return [[0,0],[r,0],[-r,0],[0,r],[0,-r],[r*.7,r*.7],[-r*.7,-r*.7],[r*.7,-r*.7],[-r*.7,r*.7]].some(([x,y])=>g.test({x:mid.x+x,y:mid.y+y}));});
        if(self&&(directional||cast.spell.habilidade&&cast.form==='emanacao')&&c.id===cast.id)hit=false;
      }else hit=self?c.id===cast.id:map.footprint(c.id).some(q=>key(q)===key(aim));
      if(!hit||cast.spell.trajetoria)continue;
      const cov=targetCover(g?base:origin,c);results.push({id:c.id,cover:cov});
      root.append(svgNode('path',{d:map.footprint(c.id).map(q=>map.shape(q.col,q.row)).join(' '),fill:'none',stroke:cov===100?'#888':'#f6ca68','stroke-width':Math.max(2,settings.size*.045),'stroke-dasharray':cov?settings.size*.12:0}));
    }
    el('castInfo').textContent=(valid?'':'Fora do alcance ou cobertura total · ')+(self?'Origem no conjurador':rules.fmt(rangeDistance)+' m'+(Number.isFinite(limit)?' / '+limit+' m':''))+' · '+results.length+' alvo(s)'+(castLocked?' · Área fixada (clique em outro ponto para alterar)':' · Clique no mapa para fixar');
    el('castConfirm').disabled=!valid;
  }
  function syncBaseAmounts(){
    const base=Number(el('spellAmount').value),shared=Number.isFinite(base)&&base>0;
    for(const input of el('spellTargets').querySelectorAll('input[type=number]')){input.disabled=shared;input.value=shared?String(base):(input.dataset.individual??'0');}
    el('spellBaseHint').textContent=shared?'Cada alvo marcado recebe '+base+' pontos.':'Base 0: use os valores individuais.';
  }
  async function resolve(){
    if(!cast||el('castConfirm').disabled)return;
    if(cast.spell.trajetoria){el('castConfirm').disabled=true;if(!await consumeResource(cast.id,cast.spell,cast.resourceLevel)){el('castConfirm').disabled=false;return;}const escape=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));addLog('➜ '+escape(get(cast.id).name)+' projetou '+escape(cast.spell.nome)+' · trajetória de '+rules.fmt(cast.length)+' m (sem dano automático)');cancelCast();return;}
    el('spellResolveTitle').textContent=cast.spell.nome+' — '+get(cast.id)?.name;
    el('spellResolveNote').textContent='Confirme os alvos e informe valores finais após testes, resistências e cobertura. Cobertura total vem desmarcada; o mestre pode ajustar exceções (ex.: Bola de Fogo contorna cantos).'+(cast.form==='nenhuma'?'  Para efeitos com múltiplos alvos, selecione os permitidos pelas regras da habilidade ou magia.':'');
    const r=cast.spell.resolucao||{};
    el('spellEffect').value=r.tipo==='cura'||r.cura?'heal':r.dano?'damage':'effect';
    el('spellAmount').value=0;el('abilityDiceResult').textContent='';const resource=resourceInfo(sheetFor(cast.id),cast.spell,cast.resourceLevel);el('spellResourceSummary').textContent=resource.label+(resource.kind==='slot'||resource.kind==='power'?' · será consumido 1 ao confirmar.':'');
    const root=el('spellTargets');root.replaceChildren();
    const previewIds=new Set(results.map(t=>t.id));
    const options=[...results];
    // Targeted spells may choose several distinct creatures. Do not auto-select extra targets.
    if(cast.form==='nenhuma'&&cast.rangeType!=='pessoal'){
      const start=positions.get(cast.id),origin=pointFor(cast.id),limit=rangeLimit(cast);
      for(const c of combatants){const pos=positions.get(c.id);if(previewIds.has(c.id)||!pos||Math.min(...map.footprint(c.id).map(q=>map.tokenDistance(cast.id,q)))*settings.meters>limit+1e-7)continue;options.push({id:c.id,cover:targetCover(origin,c)});}
    }
    for(const t of options){
      const c=get(t.id);if(!c)continue;
      const line=make('div',undefined,'spell-target');line.dataset.id=t.id;
      const checkbox=make('input');checkbox.type='checkbox';checkbox.checked=previewIds.has(t.id)&&t.cover!==100;checkbox.setAttribute('aria-label','Selecionar '+c.name);
      const label=make('span');label.append(make('strong',c.name),make('small',coverLabel(t.cover)+' · HP '+c.hpCur+'/'+c.hpMax));
      const amount=make('input');amount.type='number';amount.min='0';amount.step='1';amount.value='0';amount.setAttribute('aria-label','Valor final para '+c.name);amount.dataset.individual='0';amount.addEventListener('input',()=>{amount.dataset.individual=amount.value;if(Number(amount.value)>0&&el('spellEffect').value==='effect')el('spellEffect').value='damage';});
      line.append(checkbox,label,amount);root.append(line);
    }
    if(!options.length)root.append(make('p','Nenhum combatente na área. Você ainda pode registrar a conjuração.'));
    syncBaseAmounts();el('spellResolve').showModal();
  }
  async function apply(){
    if(!cast||!get(cast.id)||el('spellApply').disabled)return;
    const mode=el('spellEffect').value,name=cast.spell.nome||'Efeito',id=cast.id;
    const chosenRows=[...el('spellTargets').querySelectorAll('.spell-target')].filter(row=>row.querySelector('input[type=checkbox]').checked);
    const base=Number(el('spellAmount').value);
    const amounts=chosenRows.map(row=>({id:row.dataset.id,value:base>0?base:Number(row.querySelector('input[type=number]').value)}));
    if(mode!=='effect'&&(!Number.isFinite(base)||base<0||amounts.some(a=>!Number.isFinite(a.value)||a.value<0))){alert('Informe valores válidos.');return;}
    el('spellApply').disabled=true;const spent=await consumeResource(id,cast.spell,cast.resourceLevel);el('spellApply').disabled=false;if(!spent)return;
    for(const a of amounts)if(mode!=='effect')rules.recordAction(id,a.id,a.value,mode==='heal',name);
    const escape=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
    addLog('✦ '+escape(get(id).name)+(cast.spell.habilidade?' usou ':' conjurou ')+escape(name)+' · '+chosenRows.length+' alvo(s) selecionado(s)');
    registerZone();el('spellResolve').close();cancelCast();map.drawMovementRange();
  }
  el('spellPickerClose').addEventListener('click',()=>el('spellPicker').close());
  el('spellSetupCancel').addEventListener('click',()=>el('spellSetup').close());
  el('spellSetupStart').addEventListener('click',startCast);
  el('castRotation').addEventListener('input',redraw);
  el('castCancel').addEventListener('click',cancelCast);el('castConfirm').addEventListener('click',resolve);
  el('spellResolveCancel').addEventListener('click',()=>el('spellResolve').close());el('spellApply').addEventListener('click',apply);
  el('abilityDiceRoll').addEventListener('click',()=>{const qty=Math.max(1,Math.min(100,count(el('abilityDiceQty').value))),side=Number(el('abilityDiceSide').value),mod=Math.trunc(Number(el('abilityDiceMod').value)||0);const rolls=Array.from({length:qty},()=>1+Math.floor(Math.random()*side)),total=Math.max(0,rolls.reduce((a,b)=>a+b,mod));el('abilityDiceResult').textContent=rolls.join(' + ')+(mod?' '+(mod>0?'+ ':'− ')+Math.abs(mod):'')+' = '+total;el('spellAmount').value=String(total);if(el('spellEffect').value==='effect')el('spellEffect').value='damage';syncBaseAmounts();});
  el('spellAmount').addEventListener('input',()=>{if(Number(el('spellAmount').value)>0&&el('spellEffect').value==='effect')el('spellEffect').value='damage';syncBaseAmounts();});
  el('coverPaint').addEventListener('click',()=>setCover(!coverMode));
  el('coverClear').addEventListener('click',()=>{if(confirm('Apagar toda a cobertura pintada?')){cover.clear();coverDraw();redraw();}});
  for(const id of ['mapHand','mapAlign','terrainPaint','terrainErase'])el(id).addEventListener('click',()=>{setCover(false);cancelCast();});
  svg.addEventListener('pointerdown',e=>{
    if(e.button!==0||(!cast&&!coverMode))return;
    e.stopImmediatePropagation();e.preventDefault();
    const p=map.point(e),cell=p&&map.cellAt(p.x,p.y);
    if(coverMode){if(settings.size*settings.zoom<3)return;stroke={id:e.pointerId,last:cell,touchPending:e.pointerType==='touch'};if(!stroke.touchPending)paint(cell,null);}
    else if(cell){aim=cell;castLocked=true;redraw();stroke={id:e.pointerId,last:null};}
    if(stroke)svg.setPointerCapture(e.pointerId);
  },true);
  svg.addEventListener('pointermove',e=>{
    if(!cast&&!coverMode)return;
    if(!stroke&&e.buttons)return; // Right/middle drag remains camera navigation.
    e.stopImmediatePropagation();
    const p=map.point(e),cell=p&&map.cellAt(p.x,p.y);
    if(coverMode&&stroke&&stroke.id===e.pointerId){
      if(stroke.touchPending){paint(stroke.last,null);stroke.touchPending=false;}
      const samples=typeof e.getCoalescedEvents==='function'?e.getCoalescedEvents():[];
      for(const sample of [...samples,e]){
        const p=map.point(sample),next=p&&map.cellAt(p.x,p.y);
        if(next&&(!stroke.last||key(next)!==key(stroke.last)))paint(next,stroke.last);
        stroke.last=next;
      }
    }
    else if(cast&&cell&&!castLocked&&(!aim||key(cell)!==key(aim))){aim=cell;redraw();}
  },true);
  for(const event of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(event,e=>{
    if(!stroke||stroke.id!==e.pointerId)return;
    e.stopImmediatePropagation();
    if(event==='pointerup'&&coverMode){if(stroke.touchPending)paint(stroke.last,null);const p=map.point(e),cell=p&&map.cellAt(p.x,p.y);if(cell&&(!stroke.last||key(cell)!==key(stroke.last)))paint(cell,stroke.last);}
    stroke=null;if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&(cast||coverMode)&&!el('spellResolve').open){cancelCast();setCover(false);}
    if(e.key.toLowerCase()==='n'&&['spellPicker','spellSetup','spellResolve'].some(id=>el(id).open))e.stopImmediatePropagation();
  },true);
  window.addEventListener('rpg-storage-sync',e=>{const keys=e.detail.keys;if(keys.includes('rpg_catalog_spells_custom_v1'))library=null;if(el('spellPicker').open&&(keys.includes('rpg_fichas_v1')||keys.includes('rpg_catalog_spells_custom_v1')))void openPicker(pickerId,true);});
  window.addEventListener('advanced-map-pinch-start',()=>{stroke=null;});
  window.addEventListener('advanced-map-ctrl-pan-start',()=>{stroke=null;});
  window.addEventListener('advanced-map-view',()=>{coverDraw();refreshZones();redraw();});
  window.addEventListener('advanced-map-tokens',()=>{refreshZones();map.drawMovementRange();redraw();});
  const prevReset=resetCombat;resetCombat=function(){zones.length=0;zoneCache=[];cancelCast();setCover(false);prevReset();refreshZones();};
  window.AdvancedSpells={snapshotCover:()=>[...cover],restoreCover(entries){cover.clear();for(const [k,v] of entries||[])cover.set(k,v);coverDraw();refreshZones();},snapshotTerrain:()=>({cover:[...cover],zones:structuredClone(zones)}),restoreTerrain(state){cover.clear();for(const [k,v] of state?.cover||[])cover.set(k,v);zones.splice(0,zones.length,...(state?.zones||[]));coverDraw();refreshZones();},openPicker,consumeResource,cancelCast,setCover,areaDifficult,isCasting:()=>!!cast,isPainting:()=>coverMode,get zones(){return zones.map(z=>({...z}));}};refreshZones();
})();

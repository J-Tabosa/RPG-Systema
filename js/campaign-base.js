/* Base da campanha: mapa compartilhado e transferências de inventário. */
(function(root){
'use strict';
const node=typeof module!=='undefined'&&module.exports;
const MapFormat=node?require('./base-map-format.js'):root.RPGBaseMap;
const {inside,cleanSegments,roomWalls,MAX_DIMENSION}=MapFormat;
const arr=v=>Array.isArray(v)?v:[],clone=v=>JSON.parse(JSON.stringify(v)),fail=message=>{throw Error(message);};
const currencies={bronze:'Bronze (PB)',prata:'Prata (PP)',ouro:'Ouro (PO)',platina:'Platina (PL)'};

function normalize(raw={}){
 raw=raw||{};
 const dim=(value,fallback)=>Number.isInteger(Number(value))&&Number(value)>=1&&Number(value)<=MAX_DIMENSION?Number(value):fallback;
 const cols=dim(raw.cols,16),rows=dim(raw.rows,12),salas=arr(raw.salas).filter(Boolean);
 const oldNpcs=salas.flatMap(room=>arr(room.npcIds).map(refId=>({kind:'npc',refId,x:room.x,y:room.y})));
 const tokens=arr(raw.tokens??oldNpcs).filter(t=>t&&['npc','player'].includes(t.kind)&&typeof t.refId==='string');
 const offeredNpcs=Array.isArray(raw.offeredNpcs)?raw.offeredNpcs:[...new Set(oldNpcs.map(t=>t.refId))];
 const baus=arr(raw.baus).filter(Boolean).map(chest=>{
   if(!chest.roomId||Number.isInteger(chest.x)||Number.isInteger(chest.y))return chest;
   const room=salas.find(v=>v.id===chest.roomId);
   return room?{...chest,x:room.x,y:room.y}:chest;
 });
 const legacyWalls=()=>salas.flatMap((s,i)=>inside(s,cols,rows)?roomWalls({x:s.x,y:s.y},{x:s.x+1,y:s.y+1},'sala_antiga_'+i):[]);
 const segments=cleanSegments(raw.segments??legacyWalls(),cols,rows);
 return {...raw,nome:String(raw.nome||'Base de operações'),cols,rows,salas,baus,tokens,offeredNpcs,segments};
}
function resize(raw,cols,rows){
 const base=normalize(raw);
 if(![cols,rows].every(v=>Number.isInteger(v)&&v>=1&&v<=MAX_DIMENSION))fail('O grid aceita de 1 a '+MAX_DIMENSION+' quadrados por eixo.');
 const placed=[...base.salas,...base.tokens,...base.baus.filter(b=>Number.isInteger(b.x)&&Number.isInteger(b.y))];
 if(placed.some(p=>!inside(p,cols,rows))||cleanSegments(base.segments,cols,rows).length!==base.segments.length)fail('O novo grid cortaria a construção. Reposicione os elementos antes de reduzir.');
 return {...base,cols,rows};
}
function signature(item){
 const value={...item};delete value.qty;delete value.id;
 return JSON.stringify(Object.keys(value).sort().map(key=>[key,value[key]]));
}
function quantity(value){const n=Number(value);return Number.isSafeInteger(n)&&n>=0?n:null;}
function transfer(c,fs,{chestId,playerId,index,qty,direction,expected,currency}){
 if(!['deposit','withdraw'].includes(direction))fail('Operação inválida.');
 if(!arr(c.participantes).includes(playerId))fail('O jogador não participa da campanha.');
 const player=arr(fs).find(f=>f?.id===playerId&&(!f.type||f.type==='player'));
 if(!player)fail('Ficha indisponível.');
 const base=clone(normalize(c.worldbook?.base)),chest=base.baus.find(v=>v.id===chestId);
 if(!chest)fail('Baú indisponível.');
 const count=quantity(qty),deposit=direction==='deposit',next={...player};
 if(!count)fail('Informe uma quantidade inteira maior que zero.');
 if(currency!==undefined){
   if(!Object.hasOwn(currencies,currency))fail('Moeda inválida.');
   const ficha=quantity(player.moedas?.[currency]??0),bau=quantity(chest.moedas?.[currency]??0);
   const have=deposit?ficha:bau;
   if(ficha===null||bau===null||have<count||expected!==undefined&&have!==expected)fail('Saldo insuficiente ou atualizado. Selecione a moeda novamente.');
   const nextFicha=ficha+(deposit?-count:count),nextBau=bau+(deposit?count:-count);
   if(quantity(nextFicha)===null||quantity(nextBau)===null)fail('Quantidade acima do limite.');
   next.moedas={...player.moedas,[currency]:nextFicha};
   chest.moedas={...chest.moedas,[currency]:nextBau};
 }else{
   const equipment=clone(arr(player.equipment)),items=clone(arr(chest.itens));
   const source=deposit?equipment:items,target=deposit?items:equipment,item=source[index],have=quantity(item?.qty??1);
   if(!item||expected!==undefined&&JSON.stringify(item)!==expected)fail('O inventário mudou. Selecione o item novamente.');
   if(have===null||have<count)fail('Quantidade indisponível.');
   const match=target.find(v=>signature(v)===signature(item));
   if(match){
     const previous=quantity(match.qty??1);
     if(previous===null||quantity(previous+count)===null)fail('Quantidade acima do limite.');
     match.qty=previous+count;
   }else target.push({...item,qty:count});
   if(have===count)source.splice(index,1);
   else item.qty=have-count;
   next.equipment=equipment;chest.itens=items;
 }
 return {worldbook:{...c.worldbook,base},sheets:fs.map(v=>v.id===playerId?next:v)};
}
if(node){module.exports={normalize,resize,signature,transfer};return;}

const Q=root.CampaignQoL,{el,button,modal,field}=Q;
const imageKey=id=>'campaign-atlas:'+id+':base:map';
const playerSheets=c=>getFichasGerais().filter(f=>f&&(!f.type||f.type==='player')&&arr(c.participantes).includes(f.id));
const campaignNpcs=c=>arr(c.worldbook?.npcs).filter(n=>n?.tipo==='NPC');
const id=()=>crypto.randomUUID();

async function update(c,change){
 await Q.update(c,(fresh,fs)=>{
   const base=normalize(fresh.worldbook?.base);
   fresh.worldbook={...fresh.worldbook,base:change(base,fresh,fs)||base};
 });
}
function candidates(c,base){
 const offered=new Set(base.offeredNpcs);
 return [
   ...playerSheets(c).map(f=>({kind:'player',refId:f.id,name:f.name||f.nome||'Personagem',portrait:f.id})),
   ...campaignNpcs(c).filter(n=>offered.has(n.id)).map(n=>({kind:'npc',refId:n.id,name:n.nome,portrait:root.CampaignPeople.photoKey(c.id,n.id),sheet:n.fichaId})),
   ...base.baus.map(b=>({kind:'chest',refId:b.id,name:b.nome||'Baú'}))
 ];
}
function positionOf(base,kind,refId){
 return kind==='chest'?base.baus.find(b=>b.id===refId):base.tokens.find(t=>t.kind===kind&&t.refId===refId);
}
function placed(c,base){
 const offered=candidates(c,base),known=new Set(offered.map(f=>f.kind+':'+f.refId));
 const legacy=base.tokens.filter(t=>t.kind==='npc'&&!known.has(t.kind+':'+t.refId)).flatMap(t=>{
   const n=campaignNpcs(c).find(v=>v.id===t.refId);
   return n?[{kind:'npc',refId:n.id,name:n.nome,portrait:root.CampaignPeople.photoKey(c.id,n.id),sheet:n.fichaId}]:[];
 });
 return [...offered,...legacy].flatMap(record=>{
   const point=positionOf(base,record.kind,record.refId);
   return inside(point,base.cols,base.rows)?[{...record,x:point.x,y:point.y}]:[];
 });
}
function put(base,c,sheets,record,point){
 const {kind,refId}=record;
 if(!inside(point,base.cols,base.rows))fail('Escolha um quadrado dentro do mapa.');
 if(kind==='chest'){
   const chest=base.baus.find(b=>b.id===refId);
   if(!chest)fail('Este baú não está disponível.');
   Object.assign(chest,point);
   return;
 }
 const existing=positionOf(base,kind,refId);
 const allowed=kind==='npc'
   ?campaignNpcs(c).some(n=>n.id===refId)&&(base.offeredNpcs.includes(refId)||existing)
   :arr(c.participantes).includes(refId)&&sheets.some(f=>f?.id===refId&&(!f.type||f.type==='player'));
 if(!allowed)fail('Esta ficha ou NPC não está disponível na base.');
 if(existing)Object.assign(existing,point);
 else base.tokens.push({kind,refId,...point});
}
function chestEmpty(chest){return !arr(chest.itens).length&&!Object.keys(currencies).some(key=>Number(chest.moedas?.[key])>0);}
function removePlacement(base,record){
 if(record.kind==='chest'){
   const chest=base.baus.find(b=>b.id===record.refId);
   if(!chest)return;
   if(!chestEmpty(chest))fail('Esvazie o baú antes de retirar do mapa.');
   delete chest.x;delete chest.y;delete chest.roomId;
 }else base.tokens=base.tokens.filter(t=>t.kind!==record.kind||t.refId!==record.refId);
}
async function decodeImage(url){
 if(!RPGSecurity.image(url))return null;
 const image=new Image();image.src=url;await image.decode();
 return {url,w:image.naturalWidth,h:image.naturalHeight};
}
async function importImage(c,file){
 RPGSecurity.imageFile(file);
 const url=URL.createObjectURL(file),image=new Image();image.src=url;
 try{
   await image.decode();
   const width=image.naturalWidth,height=image.naturalHeight;
   if(!width||!height||width*height>64000000)fail('A imagem precisa ter até 64 megapixels.');
   const scale=Math.min(1,3200/Math.max(width,height)),canvas=el('canvas');
   canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
   canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL('image/webp',.9);
   if(!RPGSecurity.image(data))fail('Não foi possível preparar a imagem.');
   await root.CampaignWorldbook.writeAtlas(c.id+':base:map',data);
   return {url:data,w:canvas.width,h:canvas.height};
 }finally{URL.revokeObjectURL(url);}
}

function configure(base,saveMap,refresh){
 const d=modal('Configurar mapa'),form=el('form',undefined,'worldbook-form');
 const name=field(form,'Nome','text',base.nome),cols=field(form,'Colunas','number',base.cols),rows=field(form,'Linhas','number',base.rows);
 cols.min=rows.min='1';cols.max=rows.max=String(MAX_DIMENSION);name.maxLength=160;
 const save=el('button','Salvar','btn primary');save.type='submit';
 const actions=el('div',undefined,'worldbook-actions');actions.append(button('Cancelar',()=>d.close()),save);form.append(actions);
 form.onsubmit=async e=>{
   e.preventDefault();save.disabled=true;
   try{
     await saveMap(b=>({...resize(b,Number(cols.value),Number(rows.value)),nome:name.value.trim()||b.nome}));
     d.close();refresh();
   }catch(err){alert(err.message);}finally{save.disabled=false;}
 };
 d.append(form);d.showModal();
}
function offerPieces(c,base,saveMap,refresh){
 const d=modal('Oferecer peças da base'),form=el('form',undefined,'worldbook-form');
 const npcs=el('section',undefined,'qol-box'),selected=new Set(base.offeredNpcs);
 const npcList=el('div',undefined,'base-offer-npcs'),npcFields=[];
 const count=el('h4'),search=field(npcs,'Buscar NPC','search');
 const updateCount=()=>{count.textContent='NPCs disponíveis · '+selected.size+' selecionado(s)';};
 npcs.prepend(count);npcs.append(npcList);
 for(const npc of campaignNpcs(c)){
   const line=el('label',undefined,'people-checkbox'),check=el('input');check.type='checkbox';check.checked=selected.has(npc.id);
   check.onchange=()=>{if(check.checked)selected.add(npc.id);else selected.delete(npc.id);updateCount();};
   line.append(check,document.createTextNode(npc.nome));npcList.append(line);
   npcFields.push([line,Q.fold(npc.nome)]);
 }
 if(!npcFields.length)npcList.append(el('p','Nenhum NPC cadastrado.','worldbook-muted'));
 search.oninput=()=>{for(const [line,name] of npcFields)line.hidden=!name.includes(Q.fold(search.value));};
 updateCount();
 const chests=el('section',undefined,'qol-box'),offered=base.baus.filter(b=>!inside(b,base.cols,base.rows)),cancelled=new Set();
 chests.append(el('h4','Baús disponíveis para colocar'));
 for(const chest of offered){
   const line=el('label',undefined,'people-checkbox'),check=el('input');check.type='checkbox';check.checked=true;
   check.onchange=()=>{if(check.checked)cancelled.delete(chest.id);else cancelled.add(chest.id);};
   line.append(check,document.createTextNode(chest.nome));chests.append(line);
 }
 if(!offered.length)chests.append(el('p','Nenhum baú disponível.','worldbook-muted'));
 const name=field(chests,'Oferecer um baú vazio','text');name.maxLength=120;
 const actions=el('div',undefined,'worldbook-actions base-offer-actions'),save=el('button','Salvar ofertas','btn primary');save.type='submit';
 actions.append(button('Cancelar',()=>d.close()),save);form.append(npcs,chests,actions);
 form.onsubmit=async e=>{
   e.preventDefault();save.disabled=true;
   try{
     await saveMap((b,fresh)=>{
       b.offeredNpcs=campaignNpcs(fresh).filter(n=>selected.has(n.id)).map(n=>n.id);
       b.baus=b.baus.filter(chest=>!cancelled.has(chest.id)||inside(chest,b.cols,b.rows)||!chestEmpty(chest));
       if(name.value.trim())b.baus.push({id:id(),nome:name.value.trim(),itens:[],moedas:{}});
     });
     d.close();refresh();
   }catch(err){alert(err.message);}finally{save.disabled=false;}
 };
 d.append(form);d.showModal();
}

const itemName=value=>value.name||value.nome||'Item';
function chestTable(host,chest){
 const table=el('table',undefined,'qol-table'),thead=el('thead'),tr=el('tr'),body=el('tbody');
 for(const label of ['Item ou moeda','Quantidade','Descrição']){
   const th=el('th',label);th.scope='col';tr.append(th);
 }
 thead.append(tr);table.append(thead,body);
 function row(name,quantity,notes){
   const tr=el('tr');tr.append(el('td',name),el('td',String(quantity)),el('td',notes||'—'));body.append(tr);
 }
 for(const item of arr(chest.itens))row(itemName(item),item.qty??1,item.desc||item.descricao);
 for(const [key,label] of Object.entries(currencies))if(Number(chest.moedas?.[key])>0)row(label,chest.moedas[key]);
 if(!body.rows.length){const td=el('td','Baú vazio.');td.colSpan=3;const tr=el('tr');tr.append(td);body.append(tr);}
 host.replaceChildren(table);
}
function openChest(c,id,data,onChange){
 const find=()=>data().baus.find(v=>v.id===id),chest=find();
 if(!chest)return;
 const d=modal(chest.nome||'Baú'),storage=el('div',undefined,'qol-table-wrap'),actions=el('div',undefined,'worldbook-actions');
 chestTable(storage,chest);
 d.append(storage);
  const form=el('form',undefined,'worldbook-form'),controls=el('div',undefined,'worldbook-actions');
  let direction='deposit',busy=false,source=[];
  const deposit=button('Guardar item',()=>setDirection('deposit'),'ti-arrow-down');
  const withdraw=button('Retirar item',()=>setDirection('withdraw'),'ti-arrow-up');
  controls.append(deposit,withdraw);form.append(controls);
  const players=playerSheets(c),player=field(form,'Jogador','select',players.length===1?players[0].id:'',
    [['','Selecione sua ficha'],...players.map(v=>[v.id,v.name||v.nome||'Personagem'])]);
  const item=field(form,'Item ou moeda','select',''),qty=field(form,'Quantidade','number',1);
  qty.min='1';qty.step='1';qty.required=true;
  const status=el('p','', 'worldbook-muted');status.setAttribute('role','status');
  const submit=el('button','Guardar','btn primary');submit.type='submit';
  form.append(status,submit);d.append(form);
  function updateQuantity(){
    const option=source[Number(item.value)];
    qty.max=option?String(option.have):'1';
    qty.value=String(Math.max(1,Math.min(Number(qty.value)||1,Number(qty.max))));
    submit.disabled=busy||!option||!player.value;
  }
  function fill(){
    const selectedPlayer=playerSheets(c).find(v=>v.id===player.value),current=find();
    if(!current){d.close();return;}
    chestTable(storage,current);
    const from=direction==='deposit'?selectedPlayer:current;
    const items=arr(direction==='deposit'?from?.equipment:from?.itens);
    source=items.map((v,index)=>({index,have:quantity(v.qty??1),name:itemName(v),expected:JSON.stringify(v)}));
    for(const [currency,name] of Object.entries(currencies)){
      const have=quantity(from?.moedas?.[currency]??0);
      if(have)source.push({currency,name,have,expected:have});
    }
    source=source.filter(v=>v.have);
    item.replaceChildren(...source.map((v,i)=>{const o=el('option',v.name+' × '+v.have);o.value=String(i);return o;}));
    status.textContent=!player.value?'Selecione sua ficha.':source.length?'':direction==='deposit'?'Seu inventário está vazio.':'O baú está vazio.';
    updateQuantity();
  }
  function setDirection(next){
    if(busy)return;
    direction=next;
    deposit.setAttribute('aria-pressed',String(next==='deposit'));withdraw.setAttribute('aria-pressed',String(next==='withdraw'));
    submit.textContent=next==='deposit'?'Guardar':'Retirar';
    qty.value='1';fill();
  }
  player.onchange=fill;item.onchange=updateQuantity;setDirection('deposit');
  form.onsubmit=async e=>{
    e.preventDefault();
    const choice=source[Number(item.value)];
    if(!choice||busy)return;
    busy=true;submit.disabled=player.disabled=item.disabled=qty.disabled=true;
    try{
      await Q.update(c,(v,fs)=>{
        const result=transfer(v,fs,{...choice,chestId:id,playerId:player.value,qty:qty.value,direction});
        v.worldbook=result.worldbook;return {sheets:result.sheets};
      });
      onChange();fill();
      status.textContent=direction==='deposit'?'Guardado no baú.':'Transferido para o inventário.';
    }catch(err){fill();status.textContent=err.message;}
    finally{busy=false;player.disabled=item.disabled=qty.disabled=false;updateQuantity();}
  };
 actions.append(button('Fechar',()=>d.close()));
 d.append(actions);d.showModal();
}

function mount(host,c,canOffer=false){
 let viewBase=normalize(c.worldbook?.base),image=null,imageRevision=0;
 const data=()=>viewBase,head=el('div',undefined,'base-map-head'),title=el('div');
 const heading=el('h3',viewBase.nome);
 title.append(heading);
 const refresh=()=>{if(!host.isConnected)return;heading.textContent=data().nome;board.draw();board.fit();};
 const saveMap=async change=>{await update(c,change);viewBase=normalize(c.worldbook?.base);};
 const actions=el('div',undefined,'worldbook-actions');
 const download=button('Exportar mapa',()=>{const b=data();Q.download(MapFormat.pack(b,image,placed(c,b)),(b.nome.replace(/[^\p{L}\p{N} _-]/gu,'')||'Base')+'_mapa.json');},'ti-download');
 download.disabled=true;
 actions.append(download);
 actions.append(button('Configurar mapa',()=>configure(data(),saveMap,refresh),'ti-settings'));
 if(canOffer)actions.append(button('Oferecer peças',()=>offerPieces(c,data(),saveMap,()=>{
   board.draw();
   board.showPieces('Peças liberadas. Selecione uma e clique no grid para posicionar.');
 }),'ti-package'));
 head.append(title,actions);host.append(head);
 const board=root.CampaignBaseEditor.mount(host,{
   data,getPieces:()=>candidates(c,data()),getMarkers:()=>placed(c,data()),
   getImage:()=>image,save:saveMap,
   place:(piece,point)=>saveMap((b,v,fs)=>put(b,v,fs,piece,point)),
   remove:piece=>saveMap(b=>removePlacement(b,piece)),
   open(piece){
     if(piece.kind==='chest')openChest(c,piece.refId,data,()=>{viewBase=normalize(c.worldbook?.base);board.draw();});
     else if(piece.kind==='npc'&&canOffer)root.CampaignPeople.openProfile(c,piece.refId);
     else if(piece.kind==='player')window.open('ficha.html?'+new URLSearchParams({id:piece.refId}),'_blank','noopener');
   },
   async importImage(file){image=await importImage(c,file);imageRevision++;download.disabled=false;},
   async removeImage(){await root.CampaignWorldbook.writeAtlas(c.id+':base:map',null);image=null;imageRevision++;},
   portrait:async record=>{
     const first=await loadImageFromDB(record.portrait);
     return RPGSecurity.image(first)?first:record.sheet?loadImageFromDB(record.sheet):null;
   }
 });
 const sync=e=>{
   if(!board.element.isConnected){root.removeEventListener('rpg-storage-sync',sync);return;}
   if(e.detail.keys.includes('rpg_campanhas_v1')&&!RPGStorage.pending){
     const fresh=loadCampanhas().find(v=>v.id===c.id);
     if(fresh){
       viewBase=normalize(fresh.worldbook?.base);
       heading.textContent=viewBase.nome;
       board.draw();
     }
   }
 };
 root.addEventListener('rpg-storage-sync',sync);
 void loadImageFromDB(imageKey(c.id)).then(decodeImage).then(src=>{
   if(board.element.isConnected&&!imageRevision){image=src;download.disabled=false;board.draw();}
 }).catch(err=>{toast(err.message);download.disabled=false;});
 return ()=>root.removeEventListener('rpg-storage-sync',sync);
}
root.CampaignBase={mount,normalize,resize,transfer,imageKey};
})(typeof window==='undefined'?globalThis:window);

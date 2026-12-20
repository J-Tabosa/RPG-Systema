/* Campaign organizations and NPCs: stable references, local records and optional portraits. */
(function(root){
'use strict';
const arr=v=>Array.isArray(v)?v:[];
const str=v=>typeof v==='string'?v:'';
const isGroup=r=>['Grupo','Facção','Organização'].includes(r?.tipo);
const norm=v=>str(v).trim().toLocaleLowerCase('pt-BR');
const professions=['Não definido','Mercenário','Vendedor','Curandeiro','Religioso','Mágico','Chefe','Líder','Ferreiro','Artesão','Alquimista','Estalajadeiro','Guarda','Nobre','Erudito','Aventureiro','Camponês','Criminoso','Informante','Outro'];
const categories=['item','equipamento','consumivel'];
const currencyKeys={PO:'ouro',PP:'prata',PB:'bronze',PL:'platina'};
function shopItems(value){return arr(value).filter(v=>v&&typeof v.nome==='string'&&v.nome.trim()).map(v=>({...v,nome:v.nome.trim().slice(0,240),preco:String(v.preco??'').trim().slice(0,120),quantidade:String(v.quantidade??'').trim().slice(0,120),descricao:str(v.descricao).trim().slice(0,2000),cat:categories.includes(v.cat)?v.cat:'item',weight:Number.isFinite(Number(v.weight))&&Number(v.weight)>=0?Number(v.weight):0}));}
function integer(value){
 const s=String(value??'').trim();if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(s))return null;
 const n=Number(s.replaceAll('.',''));return Number.isSafeInteger(n)&&n>=0?n:null;
}
function priceOf(value){
 const m=String(value??'').trim().match(/^(\d+(?:\.\d{3})*)\s*(PO|PP|PB|PL)?$/i);if(!m)return null;
 const amount=integer(m[1]);if(amount===null)return null;const unit=(m[2]||'PO').toUpperCase();return {amount,unit,key:currencyKeys[unit]};
}
function stockOf(item){return String(item.quantidade??'').trim()===''?Infinity:integer(item.quantidade);}
function itemSignature(item){return JSON.stringify([item.nome,item.preco,item.quantidade,item.descricao,item.cat,item.weight]);}
function planSale(c,fichas,npcId,index,buyerId,qty,expected,adjustment=0){
 if(!arr(c.participantes).includes(buyerId))throw Error('Selecione um jogador desta campanha.');
 const buyer=arr(fichas).find(f=>f.id===buyerId&&(!f.type||f.type==='player'));if(!buyer)throw Error('Ficha do jogador não encontrada.');
 const npc=arr(c.worldbook?.npcs).find(v=>v.id===npcId&&!isGroup(v));if(!npc?.loja?.ativa)throw Error('Loja não disponível.');
 const items=shopItems(npc.loja.itens),item=items[index];if(!item||expected!==undefined&&itemSignature(item)!==expected)throw Error('O item ou estoque mudou. Reabra a compra.');
 const count=integer(qty),price=priceOf(item.preco),stock=stockOf(item);
 if(count===null||count<1)throw Error('Informe uma quantidade inteira maior que zero.');
 if(!price)throw Error('Defina um preço numérico em PO, PP, PB ou PL antes de vender.');
 if(stock===null)throw Error('Estoque inválido. Corrija o cadastro.');
 if(count>stock)throw Error('Estoque insuficiente.');
 const percent=Number(adjustment);if(!Number.isFinite(percent)||percent< -100||percent>1000)throw Error('Negociação inválida: use -100% a +1000%.');const total=Math.round(price.amount*count*(1+percent/100));if(!Number.isSafeInteger(total))throw Error('Valor total acima do limite.');
 const balance=integer(buyer.moedas?.[price.key]??0);if(balance===null)throw Error('Saldo inválido na ficha.');
 if(balance<total)throw Error('Saldo insuficiente: '+balance+' '+price.unit+' disponíveis.');
 if(buyer.equipment!==undefined&&!Array.isArray(buyer.equipment))throw Error('Inventário inválido na ficha.');
 const equipment=arr(buyer.equipment).map(e=>({...e})),entry={name:item.nome,cat:item.cat,weight:item.weight,qty:count,desc:item.descricao};
 const match=equipment.find(e=>e.name===entry.name&&(e.cat||'item')===entry.cat&&(Number(e.weight)||0)===entry.weight&&(e.desc||'')===entry.desc);
 if(match){const old=integer(match.qty??1);if(old===null||!Number.isSafeInteger(old+count))throw Error('Quantidade inválida no inventário.');match.qty=old+count;}else equipment.push(entry);
 const nextBuyer={...buyer,moedas:{bronze:0,prata:0,ouro:0,...buyer.moedas,[price.key]:balance-total},equipment};
 const nextItems=items.map((v,i)=>i===index&&stock!==Infinity?{...v,quantidade:String(stock-count)}:v);
 const tx={id:'tx_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2),tipo:'Compra',jogador:buyer.name||buyer.nome||buyerId,jogadorId:buyerId,item:item.nome,quantidade:count,total,moeda:price.unit,ajuste:percent,data:new Date().toISOString(),horaMundo:c.worldbook?.calendario?.hours??null};
 const worldbook={...c.worldbook,npcs:c.worldbook.npcs.map(v=>v.id===npcId?{...v,loja:{...v.loja,itens:nextItems,transacoes:[...arr(v.loja.transacoes),tx]}}:v)};
 return {worldbook,fichas:fichas.map(f=>f.id===buyerId?nextBuyer:f),total,balance,remaining:balance-total,unit:price.unit,stock:stock===Infinity?Infinity:stock-count,buyer:buyer.name||buyer.nome||'Jogador',item:item.nome,count};
}
function planPlayerSale(c,fichas,npcId,sellerId,index,qty,priceText,expected){
 if(!arr(c.participantes).includes(sellerId))throw Error('Selecione um jogador desta campanha.');
 const seller=fichas.find(f=>f.id===sellerId&&(!f.type||f.type==='player')),npc=arr(c.worldbook?.npcs).find(v=>v.id===npcId&&!isGroup(v));
 if(!seller||!npc?.loja?.ativa)throw Error('Jogador ou loja indisponível.');
 const item=arr(seller.equipment)[index],count=integer(qty),price=priceOf(priceText);
 if(!item||expected!==undefined&&JSON.stringify(item)!==expected)throw Error('O inventário mudou. Reabra a venda.');
 const have=integer(item.qty??1);if(count===null||count<1||have===null||count>have)throw Error('Quantidade indisponível no inventário.');
 if(!price)throw Error('Informe um preço em PB, PP, PO ou PL.');
 const total=count*price.amount,balance=integer(seller.moedas?.[price.key]??0);if(balance===null||!Number.isSafeInteger(total)||!Number.isSafeInteger(balance+total))throw Error('Valor inválido.');
 const equipment=arr(seller.equipment).map((v,i)=>i===index?{...v,qty:have-count}:v).filter((v,i)=>i!==index||v.qty>0);
 const entry={nome:item.name||item.nome,preco:price.amount+' '+price.unit,quantidade:String(count),descricao:item.desc||'',cat:categories.includes(item.cat)?item.cat:'item',weight:Number(item.weight)||0},items=shopItems(npc.loja.itens);
 if(!entry.nome)throw Error('Item sem nome.');
 const ix=items.findIndex(v=>v.nome===entry.nome&&v.cat===entry.cat&&v.descricao===entry.descricao&&v.weight===entry.weight);if(ix>=0){const stock=stockOf(items[ix]);if(stock===null||stock!==Infinity&&!Number.isSafeInteger(stock+count))throw Error('Estoque inválido.');if(stock!==Infinity)items[ix]={...items[ix],quantidade:String(stock+count)};}else items.push(entry);
 const tx={id:'tx_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2),tipo:'Venda',jogador:seller.name||seller.nome||sellerId,jogadorId:sellerId,item:entry.nome,quantidade:count,total,moeda:price.unit,data:new Date().toISOString(),horaMundo:c.worldbook?.calendario?.hours??null};
 return {fichas:fichas.map(f=>f.id===sellerId?{...f,equipment,moedas:{...f.moedas,[price.key]:balance+total}}:f),worldbook:{...c.worldbook,npcs:c.worldbook.npcs.map(v=>v.id===npcId?{...v,loja:{...v.loja,itens:items,transacoes:[...arr(v.loja.transacoes),tx]}}:v)},total,unit:price.unit,count,item:entry.nome};
}
// A synchronous two-key commit with rollback if the second write fails.
function commitSaleStorage(storage,campaignKey,sheetKey,oldCampaigns,oldSheets,newCampaigns,newSheets){
 if(storage.getItem(campaignKey)!==oldCampaigns||storage.getItem(sheetKey)!==oldSheets)throw Error('Os dados mudaram em outra aba. Reabra a compra.');
 const campaignJSON=JSON.stringify(newCampaigns),sheetJSON=JSON.stringify(newSheets);
 storage.setItem(sheetKey,sheetJSON);
 try{storage.setItem(campaignKey,campaignJSON);}catch(e){
  if(oldSheets===null)storage.removeItem(sheetKey);else storage.setItem(sheetKey,oldSheets);
  throw Error('Não foi possível salvar a venda. Nenhum item foi comprado.');
 }
}

function records(c){
 const raw=arr(c?.worldbook?.npcs).filter(r=>r&&typeof r.id==='string'&&typeof r.nome==='string'),seen=new Set();
 const list=raw.filter(r=>!seen.has(r.id)&&seen.add(r.id));
 const groups=list.filter(isGroup),byName=new Map();
 for(const g of groups){const k=norm(g.nome);if(!byName.has(k))byName.set(k,[]);byName.get(k).push(g.id);}
 return list.map(r=>{
   if(isGroup(r))return {...r};
   const legacy=byName.get(norm(r.grupo))||[];
   const groupId=typeof r.groupId==='string'?r.groupId:legacy.length===1?legacy[0]:'';
   return {...r,tipo:'NPC',groupId,grupo:groupId?'':str(r.grupo)};
 });
}
function sheetIds(c){
 const ids=new Set(arr(c?.participantes));
 for(const s of arr(c?.sessoes))for(const id of arr(s?.monstrosVinculados))ids.add(id);
 for(const r of records(c)){if(r.fichaId)ids.add(r.fichaId);if(r.leaderType==='sheet'&&r.leaderId)ids.add(r.leaderId);}
 return ids;
}
function assignMembers(list,groupId,ids){
 const chosen=new Set(ids);
 return list.map(r=>isGroup(r)?r:chosen.has(r.id)?{...r,groupId,grupo:''}:r.groupId===groupId?{...r,groupId:'',grupo:''}:r);
}
function removeRecord(list,id){
 return list.filter(r=>r.id!==id).map(r=>({...r,...(r.groupId===id?{groupId:'',grupo:''}:{}),...(r.leaderType==='npc'&&r.leaderId===id?{leaderId:'',leaderType:''}:{})}));
}
function photoKey(c,id){return 'campaign-atlas:'+c+':people:'+id;}
if(typeof module!=='undefined'&&module.exports){module.exports={records,isGroup,sheetIds,assignMembers,removeRecord,photoKey,shopItems,professions,priceOf,stockOf,planSale,planPlayerSale,commitSaleStorage,itemSignature};return;}
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function btn(text,fn,cls='btn sm',icon){const b=el('button',cls);b.type='button';if(icon)b.append(el('i','ti '+icon),document.createTextNode(' '));b.append(document.createTextNode(text));b.addEventListener('click',fn);return b;}
function dialog(title){const d=el('dialog','worldbook-dialog people-dialog');d.setAttribute('aria-label',title);d.append(el('h3','',title));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});return d;}
function iconButton(label,icon,action,cls='btn sm'){
 const button=btn('',action,cls+' people-icon-button',icon);
 button.title=label;button.setAttribute('aria-label',label);button.firstChild.setAttribute('aria-hidden','true');
 return button;
}
function field(parent,label,kind,value='',options=[]){
 const l=el('label','',label),input=el(kind==='select'?'select':kind==='area'?'textarea':'input');
 if(kind==='select'){for(const [v,t] of options){const o=el('option','',t);o.value=v;input.append(o);}}else if(kind==='file'){input.type='file';input.accept='image/png,image/jpeg,image/webp,image/gif,image/avif';}else input.maxLength=kind==='area'?20000:240;
 if(kind!=='file')input.value=value;l.append(input);parent.append(l);return input;
}
async function writePhoto(c,id,src){return root.CampaignWorldbook.writeAtlas(c+':people:'+id,src);}
async function readPhoto(file){
 RPGSecurity.imageFile(file);if(file.size>8*1024*1024)throw Error('Imagem de até 8 MB.');
 const src=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});
 const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Imagem inválida.'));i.src=src;});
 const ratio=Math.min(1,768/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
 const data=canvas.toDataURL('image/webp',.82);if(!RPGSecurity.image(data))throw Error('Imagem inválida.');return data;
}
async function loadPortrait(campaignId,r,box){
 let src=await loadImageFromDB(photoKey(campaignId,r.id));
 if(!RPGSecurity.image(src)&&r.fichaId){
   src=await loadImageFromDB(r.fichaId);
   if(!RPGSecurity.image(src))src=await loadImageFromDB(r.fichaId+'_full');
   if(!RPGSecurity.image(src)){
     const sheet=getFichasGerais().find(f=>f?.id===r.fichaId);
     src=[sheet?.characterImg,sheet?.fullBodyImg].find(v=>RPGSecurity.image(v));
   }
 }
 if(!box.isConnected||!RPGSecurity.image(src))return;
 const img=el('img');img.alt='';img.decoding='async';
 img.onload=()=>{if(box.isConnected)box.replaceChildren(img);};img.src=src;
}
function sellItem(c,npcId,index,expected,onSale){
 const d=dialog('Registrar compra'),form=el('form','worldbook-form'),r=records(c).find(v=>v.id===npcId),item=shopItems(r?.loja?.itens)[index];
 if(!item){d.remove();return;}
 const price=priceOf(item.preco),stock=stockOf(item);
 const players=getFichasGerais().filter(f=>arr(c.participantes).includes(f.id)&&(!f.type||f.type==='player'));
 form.append(el('p','worldbook-detail',item.nome+' · '+item.preco+' por unidade'),el('p','worldbook-muted','Estoque: '+(stock===Infinity?'Ilimitado':stock===null?'Inválido':stock)));
 const buyer=field(form,'Jogador','select','',[['','Selecione um jogador'],...players.map(f=>[f.id,f.name||f.nome||'Sem nome'])]);buyer.required=true;
 const quantity=field(form,'Quantidade','text','1');quantity.type='number';quantity.min='1';quantity.step='1';quantity.required=true;if(Number.isFinite(stock))quantity.max=String(stock);
 const adjustment=field(form,'Negociação (%) — negativo = desconto; positivo = acréscimo','text','0');adjustment.type='number';adjustment.min='-100';adjustment.max='1000';adjustment.step='1';
 const summary=el('div','npc-sale-summary'),error=el('p','npc-sale-error');error.setAttribute('role','status');
 const bar=el('div','worldbook-actions'),submit=el('button','btn primary','Confirmar compra');submit.type='submit';bar.append(btn('Cancelar',()=>d.close()),submit);form.append(summary,error,bar);
 function preview(){
  summary.replaceChildren();const f=getFichasGerais().find(v=>v.id===buyer.value),n=integer(quantity.value);
  const total=price&&n!==null&&Number.isSafeInteger(price.amount*n)?Math.round(price.amount*n*(1+Number(adjustment.value)/100)):null;
  const balance=f&&price?integer(f.moedas?.[price.key]??0):null;
  summary.append(el('p','','Total: '+(total===null?'—':total.toLocaleString('pt-BR')+' '+price.unit)));
  if(balance!==null&&balance!==undefined){summary.append(el('p','','Saldo atual: '+balance.toLocaleString('pt-BR')+' '+price.unit));if(total!==null&&balance>=total)summary.append(el('p','','Saldo após a compra: '+(balance-total).toLocaleString('pt-BR')+' '+price.unit));}
  try{planSale(c,getFichasGerais(),npcId,index,buyer.value,quantity.value,expected,adjustment.value);error.textContent='';submit.disabled=false;}catch(e){error.textContent=buyer.value?e.message:players.length?'Selecione o comprador.':'Nenhum jogador vinculado à campanha.';submit.disabled=true;}
 }
 buyer.addEventListener('change',preview);quantity.addEventListener('input',preview);adjustment.addEventListener('input',preview);
 form.addEventListener('submit',async e=>{e.preventDefault();submit.disabled=true;try{
   if(getCampanhaAtiva()!==c)throw Error('A campanha foi alterada.');
   let sale;await root.CampaignQoL.update(c,(fresh,fichas)=>{sale=planSale(fresh,fichas,npcId,index,buyer.value,quantity.value,expected,adjustment.value);fresh.worldbook=sale.worldbook;return {sheets:sale.fichas};});
   d.close();toast(sale.count+' × '+sale.item+' vendido(s) a '+sale.buyer+' por '+sale.total.toLocaleString('pt-BR')+' '+sale.unit+'.');
   onSale?.();
 }catch(e){error.textContent=e.message||'Não foi possível comprar.';submit.disabled=false;}});
 d.append(form);preview();d.showModal();
}
function buyFromPlayer(c,npcId,onSale){
 const d=dialog('Vender item do jogador à loja'),f=el('form','worldbook-form'),players=getFichasGerais().filter(v=>arr(c.participantes).includes(v.id)&&(!v.type||v.type==='player')),seller=field(f,'Jogador','select','',[['','Selecione'],...players.map(v=>[v.id,v.name])]),item=field(f,'Item do inventário','select','',[['','Selecione']]),quantity=field(f,'Quantidade','text','1'),price=field(f,'Preço de venda unitário (PB / PP / PO / PL)','text','1 PO'),summary=el('p','worldbook-muted'),error=el('p','npc-sale-error');
 quantity.type='number';quantity.min='1';quantity.step='1';const submit=el('button','btn primary','Confirmar venda');submit.type='submit';f.append(summary,error,btn('Cancelar',()=>d.close()),submit);
 let expected='';function selectItem(){const current=players.find(v=>v.id===seller.value),entry=arr(current?.equipment)[Number(item.value)];expected=entry?JSON.stringify(entry):'';if(entry)quantity.max=String(entry.qty??1);preview();}
 function fill(){item.replaceChildren();const o=el('option','','Selecione');o.value='';item.append(o);const v=players.find(x=>x.id===seller.value);for(const [i,e] of arr(v?.equipment).entries()){const o=el('option','',(e.name||e.nome)+' × '+(e.qty??1));o.value=String(i);item.append(o);}selectItem();}
 function preview(){try{if(!seller.value||item.value==='')throw Error('Selecione jogador e item.');const x=planPlayerSale(c,getFichasGerais(),npcId,seller.value,Number(item.value),quantity.value,price.value,expected);summary.textContent='Receberá '+x.total+' '+x.unit;error.textContent='';submit.disabled=false;}catch(e){error.textContent=e.message;submit.disabled=true;}}
 seller.onchange=fill;item.onchange=selectItem;quantity.oninput=price.oninput=preview;fill();f.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await root.CampaignQoL.update(c,(fresh,fs)=>{const sale=planPlayerSale(fresh,fs,npcId,seller.value,Number(item.value),quantity.value,price.value,expected);fresh.worldbook=sale.worldbook;return {sheets:sale.fichas};});d.close();toast('Venda registrada.');onSale?.();}catch(err){error.textContent=err.message;submit.disabled=false;}};d.append(f);d.showModal();
}
async function editStock(c,id,index,expected,onSave){const old=shopItems(records(c).find(v=>v.id===id)?.loja?.itens)[index],value=await RPGDialog.prompt('Quantidade em estoque. Use “ilimitado” para estoque ilimitado.',old?.quantidade||'ilimitado');if(value===null)return;try{const text=value.trim().toLowerCase(),stock=text==='ilimitado'?'':String(integer(text));if(stock==='null')throw Error('Estoque inválido.');await root.CampaignQoL.update(c,v=>{const n=arr(v.worldbook.npcs).find(n=>n.id===id),items=shopItems(n?.loja?.itens);if(!items[index]||itemSignature(items[index])!==expected)throw Error('Estoque alterado em outra aba.');items[index]={...items[index],quantidade:stock};n.loja.itens=items;});onSave?.();}catch(e){alert(e.message);}}
function transactions(c,id){const n=records(c).find(v=>v.id===id),d=dialog('Histórico de transações · '+(n?.nome||'')),wrap=el('div','qol-table-wrap'),table=el('table','qol-table'),head=el('tr');for(const h of ['Data','Operação','Jogador','Item','Quantidade','Total'])head.append(el('th','',h));const thead=el('thead');thead.append(head);const body=el('tbody');for(const x of [...arr(n?.loja?.transacoes)].reverse()){const tr=el('tr');for(const v of [Number.isInteger(x.horaMundo)?root.CampaignQoL.stamp(c.worldbook.calendario,x.horaMundo):new Date(x.data).toLocaleString('pt-BR'),x.tipo,x.jogador,x.item,x.quantidade,x.total+' '+x.moeda])tr.append(el('td','',String(v??'')));body.append(tr);}if(!body.children.length){const tr=el('tr'),td=el('td','','Nenhuma transação registrada.');td.colSpan=6;tr.append(td);body.append(tr);}table.append(thead,body);wrap.append(table);d.append(wrap,btn('Fechar',()=>d.close()));d.showModal();}
function openProfile(c,id,onChange){
 const list=records(c),r=list.find(v=>v.id===id&&!isGroup(v));if(!r){toast('NPC não encontrado nesta campanha.');return;}
 const d=dialog(r.nome),head=el('header','npc-profile-head'),row=el('div','npc-profile-sheet');
 const portrait=el('div','people-group-icon npc-profile-portrait'),info=el('dl','npc-profile-fields');
 const sheet=r.fichaId?getFichasGerais().find(f=>f?.id===r.fichaId):null;
 d.classList.add('npc-profile-dialog');
 head.append(d.firstElementChild,iconButton('Editar NPC e loja','ti-pencil',()=>{
   d.close();
   root.CampaignWorldbook.editNPC(c,id);
 }));
 portrait.append(el('i','ti ti-user'));portrait.setAttribute('aria-hidden','true');row.append(portrait,info);
 const loc=root.CampaignAtlas.graphFor(c).nodes.find(v=>v.id===r.localId)?.nome||r.local||'Não definida';
 const group=list.find(v=>v.id===r.groupId&&isGroup(v))?.nome||r.grupo||'Sem grupo';
 const profession=r.profissao==='Não definido'?'':r.profissao;
 const character=sheet&&sheet.type!=='monster';
 const fields=[
   ...(character?[['Classe',sheet.class],['Subclasse',sheet.subclass]]:[]),
   ['Raça',r.raca||sheet?.race],['Profissão',profession||sheet?.background],
   ...(character?[['Nível',sheet.level],['Bônus',sheet.profBonus],['Alinhamento',sheet.alignment],['Tipo','NPC']]:[]),
   ...(sheet?.type==='monster'?[['ND',sheet.level]]:[]),
   ['Localização',loc],['Filiação',group],['Relação',r.relacao||'Desconhecido'],['Estado',r.estado||'Desconhecido']
 ];
 for(const [label,value] of fields){
   const field=el('div','npc-profile-field');
   field.append(el('dt','',label),el('dd','',value===0?0:value||'—'));
   info.append(field);
 }
 d.append(head,row);
 if(r.personalidade||r.notas){
   const notes=el('div','npc-profile-notes');
   for(const [label,value] of [['Personalidade',r.personalidade],['Descrição e anotações',r.notas]]){
     if(!value)continue;
     const section=el('section');section.append(el('h4','',label),el('p','worldbook-detail',value));notes.append(section);
   }
   d.append(notes);
 }
 if(r.loja?.ativa){const shop=el('section','npc-profile-shop');shop.append(el('h4','',r.loja.nome||'Loja e serviços'));if(r.loja.descricao)shop.append(el('p','worldbook-detail',r.loja.descricao));const items=el('div','npc-shop-items');
 for(const [index,item] of shopItems(r.loja.itens).entries()){
  const line=el('div','npc-shop-line'),body=el('div','npc-shop-description'),stock=stockOf(item),price=priceOf(item.preco);
  body.append(el('strong','',item.nome),el('small','worldbook-muted',['Estoque: '+(stock===Infinity?'Ilimitado':stock===null?'Inválido':stock),item.descricao].filter(Boolean).join(' · ')));
  const actions=el('div','npc-shop-purchase'),buy=btn('+',()=>sellItem(c,id,index,itemSignature(item),()=>{d.close();onChange?.();openProfile(c,id,onChange);}), 'btn sm primary');
  buy.title='Registrar venda de '+item.nome;buy.setAttribute('aria-label',buy.title);buy.disabled=!price||stock===null||stock===0;
  if(buy.disabled)buy.title=stock===0?'Sem estoque':'Corrija o preço ou estoque no cadastro';
  actions.append(el('span','npc-shop-price',price?price.amount.toLocaleString('pt-BR')+' '+price.unit:item.preco||'A combinar'),iconButton('Estoque de '+item.nome,'ti-package',()=>editStock(c,id,index,itemSignature(item),()=>{d.close();onChange?.();openProfile(c,id,onChange);})),buy);line.append(body,actions);items.append(line);
 }if(!items.children.length)items.append(el('p','worldbook-muted','Nenhum item ou serviço cadastrado.'));shop.append(items,btn('Vender item à loja',()=>buyFromPlayer(c,id,()=>{d.close();onChange?.();openProfile(c,id,onChange);}), 'btn sm','ti-coin'),btn('Histórico de transações',()=>transactions(c,id),'btn sm','ti-history'));d.append(shop);}

 const actions=el('div','worldbook-actions');const reopen=()=>{d.close();onChange?.();openProfile(c,id,onChange);};actions.append(btn('Relações',()=>root.CampaignNPCQoL.edit(c,id,reopen),'btn sm','ti-users'),btn('Exportar NPC',()=>root.CampaignNPCQoL.exportNPC(c,id),'btn sm','ti-file-export'));if(!r.fichaId)actions.append(btn('Ficha rápida',()=>root.CampaignNPCQoL.create(c,id,reopen),'btn sm','ti-scroll'));if(r.fichaId)actions.append(btn('Abrir ficha vinculada',()=>{const f=getFichasGerais().find(v=>v.id===r.fichaId);if(!f){toast('Ficha não encontrada.');return;}window.open((f.type==='monster'?'monstros.html':'ficha.html')+'?id='+encodeURIComponent(f.id),'_blank','noopener');}));actions.append(btn('Fechar',()=>d.close()));d.append(actions);d.showModal();
 loadPortrait(c.id,r,portrait).catch(()=>{});
}
const categoryOptions=[['item','Item'],['equipamento','Equipamento'],['consumivel','Consumível']];
function editShopItem(item,onSave){
 const d=dialog(item?'Editar item ou serviço':'Novo item ou serviço'),form=el('form','worldbook-form npc-shop-item-form');
 const name=field(form,'Item / serviço','text',item?.nome||'');
 name.required=true;name.autofocus=true;
 const price=field(form,'Preço unitário (ex.: 500 PO)','text',item?.preco||'');
 const stock=field(form,'Estoque (vazio = ilimitado)','text',item?.quantidade||'');stock.inputMode='numeric';
 const category=field(form,'Categoria','select',item?.cat||'item',categoryOptions);
 const weight=field(form,'Peso por unidade (kg)','text',String(item?.weight||0));
 weight.type='number';weight.min='0';weight.step='any';
 const description=field(form,'Detalhes','area',item?.descricao||'');description.maxLength=2000;
 const actions=el('div','worldbook-actions'),save=el('button','btn primary',item?'Salvar item':'Adicionar item');
 save.type='submit';actions.append(btn('Cancelar',()=>d.close()),save);form.append(actions);
 name.addEventListener('input',()=>name.setCustomValidity(''));
 form.addEventListener('submit',e=>{
   e.preventDefault();
   if(!name.value.trim()){name.setCustomValidity('Informe o nome do item ou serviço.');name.reportValidity();return;}
   const [entry]=shopItems([{...item,nome:name.value,preco:price.value,quantidade:stock.value,descricao:description.value,cat:category.value,weight:weight.value}]);
   d.close();
   onSave(entry);
 });
 d.append(form);d.showModal();
}
function shopEditor(parent,items){
 const entries=shopItems(items),wrap=el('div','npc-shop-table-scroll'),table=el('table','npc-shop-table');
 wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Itens e serviços da loja');
 const head=table.createTHead().insertRow(),rows=table.createTBody();
 for(const label of ['Item / serviço','Preço unitário','Estoque','Categoria','Peso (kg)','Ações']){
   const th=el('th','',label);th.scope='col';head.append(th);
 }
 const empty=el('p','worldbook-muted','Nenhum item ou serviço cadastrado.');
 const add=btn('+ Item ou serviço',()=>editShopItem(null,entry=>{
   entries.push(entry);draw();rows.lastElementChild.querySelector('button').focus();
 }));
 wrap.append(table);parent.append(wrap,empty,add);
 function draw(){
   wrap.hidden=!entries.length;empty.hidden=!!entries.length;rows.replaceChildren();
   for(const [index,item] of entries.entries()){
     const row=rows.insertRow(),name=el('th','',item.nome);name.scope='row';
     if(item.descricao){const detail=el('small','worldbook-muted npc-shop-table-detail',item.descricao);detail.title=item.descricao;name.append(detail);}
     row.append(name);
     const stock=stockOf(item);
     for(const value of [item.preco||'A combinar',stock===Infinity?'Ilimitado':item.quantidade,categoryOptions.find(([id])=>id===item.cat)[1],item.weight.toLocaleString('pt-BR')])row.insertCell().textContent=value;
     const actions=el('div','worldbook-actions');
     actions.append(iconButton('Editar '+item.nome,'ti-pencil',()=>editShopItem(item,entry=>{
       entries[index]=entry;draw();rows.children[index].querySelector('button').focus();
     })),iconButton('Remover '+item.nome,'ti-trash',()=>{
       entries.splice(index,1);draw();(rows.children[index]?.querySelector('button')||add).focus();
     },'btn sm danger'));
     row.insertCell().append(actions);
   }
 }
 draw();
 return entries;
}
function mount(host,c,persist){
 const open=new Set(['ungrouped']);let query='',list=records(c),observer=null,disposed=false;
 const alive=()=>!disposed&&host.isConnected&&getCampanhaAtiva()===c;
 const sheets=()=>getFichasGerais().filter(f=>f&&typeof f.id==='string');
 const sheetName=f=>f?.name||f?.nome||'Ficha sem nome';
 const locations=()=>root.CampaignAtlas.graphFor(c).nodes;
 const locName=r=>locations().find(n=>n.id===r.localId)?.nome||r.local||(r.localId?'Localização indisponível':'Não definida');
 const groupName=r=>list.find(g=>isGroup(g)&&g.id===r.groupId)?.nome||r.grupo||(r.groupId?'Grupo indisponível':'Sem grupo');
 const leaderName=r=>r.leaderType==='sheet'?(sheets().find(f=>f.id===r.leaderId)?sheetName(sheets().find(f=>f.id===r.leaderId)):'Ficha indisponível'):r.leaderId?(list.find(n=>n.id===r.leaderId)?.nome||'NPC indisponível'):'Não definido';
 function commit(next){if(!alive())return false;const ok=persist({...c.worldbook,npcs:next});if(ok){list=records(c);root.refreshNPCMentions?.();}return ok;}
 function photo(r,cls='people-thumb'){
   const box=el('div',cls);box.append(el('i','ti '+(isGroup(r)?'ti-flag':'ti-user')));
   box._loadPortrait=()=>loadPortrait(c.id,r,box).catch(()=>{});if(observer)observer.observe(box);else box._loadPortrait();return box;
 }
 function openSheet(id){const f=sheets().find(f=>f.id===id);if(!f){toast('Ficha não encontrada neste navegador.');return;}const url=(f.type==='monster'?'monstros.html':'ficha.html')+'?'+new URLSearchParams({id});if(confirm('Abrir a ficha de '+sheetName(f)+'?'))window.location.href=url;}
 const head=el('div','worldbook-head'),title=el('div'),actions=el('div','worldbook-actions');title.append(el('h3','','NPCs e Grupos'),el('p','worldbook-muted','Organizações, membros e personagens vinculados ao mundo da campanha.'));actions.append(btn('+ Grupo',()=>edit(null,true),'btn primary','ti-folder-plus'),btn('+ NPC',()=>edit(null,false),'btn primary','ti-user-plus'));actions.append(btn('Rede de relações',()=>root.CampaignNPCQoL.graph(c,()=>{list=records(c);draw();}),'btn sm','ti-users'),btn('Importar NPCs',()=>root.CampaignPartial.choose(),'btn sm','ti-file-import'));head.append(title,actions);
 const controls=el('div','worldbook-controls'),search=el('input');search.type='search';search.placeholder='Pesquisar grupos ou NPCs…';search.setAttribute('aria-label','Pesquisar grupos ou NPCs');controls.append(search,btn('Expandir todos',()=>{list.filter(isGroup).forEach(g=>open.add(g.id));open.add('ungrouped');draw();}),btn('Recolher todos',()=>{open.clear();draw();}));
 const area=el('div','people-folders');host.append(head,controls,area);search.addEventListener('input',()=>{query=norm(search.value);draw();});
 function matches(r){return !query||[r.nome,r.tipo,r.raca,r.profissao,r.personalidade,r.notas,r.relacao,locName(r),groupName(r)].some(v=>norm(v).includes(query));}
 function npcCard(r){const card=el('article','people-npc-card'),info=el('div','people-npc-info'),buttons=el('div','worldbook-actions');info.append(el('h4','',r.nome),el('p','worldbook-muted',[r.raca,r.profissao,r.loja?.ativa?'Loja':null,r.estado||'Desconhecido',r.relacao,locName(r),r.grupo||(!list.some(g=>isGroup(g)&&g.id===r.groupId)&&r.groupId?'Grupo indisponível':'')].filter(Boolean).join(' · ')));if(r.notas){const note=el('p','people-note',r.notas);note.title=r.notas;info.append(note);}buttons.append(btn('Ver NPC',()=>openProfile(c,r.id,()=>{list=records(c);draw();}),'btn sm','ti-eye'));if(r.fichaId)buttons.append(btn('Ver ficha',()=>openSheet(r.fichaId),'btn sm','ti-external-link'));buttons.append(btn('Editar',()=>edit(r,false),'btn sm','ti-pencil'),btn('Excluir',()=>erase(r),'btn sm danger','ti-trash'));info.append(buttons);card.append(photo(r),info);return card;}
 function folder(g,members,ungrouped=false){
   const id=ungrouped?'ungrouped':g.id,wrap=el('section','people-folder'),top=el('div','people-folder-head'),toggle=btn('',()=>{open.has(id)?open.delete(id):open.add(id);draw();},'people-folder-toggle');
   const expanded=open.has(id)||!!query;toggle.setAttribute('aria-expanded',String(expanded));toggle.append(el('i','ti '+(expanded?'ti-chevron-down':'ti-chevron-right')),el('i','ti '+(expanded?'ti-folder-open':'ti-folder')),el('strong','',ungrouped?'NPCs sem grupo cadastrado':g.nome),el('span','worldbook-muted',members.length+' NPC(s)'));top.append(toggle);
   if(!ungrouped){const info=btn('i',()=>groupInfo(g.id),'people-info-btn');info.title='Informações de '+g.nome;info.setAttribute('aria-label',info.title);top.append(info,btn('',()=>edit(g,true),'btn sm','ti-pencil'));top.lastChild.title='Editar grupo';top.lastChild.setAttribute('aria-label','Editar '+g.nome);}
   wrap.append(top);if(expanded){const body=el('div','people-folder-body');if(!ungrouped)body.append(btn('+ NPC neste grupo',()=>edit(null,false,g.id),'btn sm','ti-user-plus'));const grid=el('div','people-npc-grid');for(const r of members)grid.append(npcCard(r));if(!members.length)grid.append(el('p','worldbook-empty','Nenhum NPC nesta pasta.'));body.append(grid);wrap.append(body);}return wrap;
 }
 function draw(){
   observer?.disconnect();observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){observer?.unobserve(e.target);e.target._loadPortrait?.();}},{rootMargin:'200px'}):null;
   area.replaceChildren();const groups=list.filter(isGroup),npcs=list.filter(r=>!isGroup(r)),ids=new Set(groups.map(g=>g.id));
   for(const g of groups){const members=npcs.filter(n=>n.groupId===g.id),visible=matches(g)?members:members.filter(matches);if(!query||matches(g)||visible.length)area.append(folder(g,visible));}
   const others=npcs.filter(n=>!ids.has(n.groupId)&&matches(n));if(others.length||!groups.length)area.append(folder(null,others,true));
   if(!area.children.length)area.append(el('p','worldbook-empty','Nenhum resultado encontrado.'));
 }
 function groupInfo(id){const g=list.find(r=>r.id===id);if(!g)return;const d=dialog(g.nome),row=el('div','people-group-detail'),body=el('div','people-npc-info');body.append(el('p','worldbook-muted',g.tipo),el('p','worldbook-detail','Líder: '+leaderName(g)),el('p','worldbook-detail','Localização: '+locName(g)),el('p','worldbook-detail',g.notas||'Sem descrição.'));row.append(photo(g,'people-group-icon'),body);const buttons=el('div','worldbook-actions');buttons.append(btn('Editar',()=>{d.close();edit(g,true);},'btn sm','ti-pencil'),btn('Excluir grupo',async()=>{if(await erase(g))d.close();},'btn sm danger'),btn('Fechar',()=>d.close()));d.append(row,buttons);d.showModal();}
 async function erase(r){try{RPGIntegrity.ensureFree(RPGIntegrity.npcReferences(c,r.id));if(!await RPGDialog.confirm(isGroup(r)?'Excluir este grupo?':'Excluir este NPC? A ficha vinculada será mantida.'))return false;await RPGStorage.flush();await RPGIntegrity.deleteNPC(c.id,r.id);const fresh=JSON.parse(RPGStorage.getItem(SK_CAMPO_CAMPANHAS)||'[]');Object.assign(c,fresh.find(v=>v.id===c.id));campanhas=fresh.map(v=>v.id===c.id?c:v);campanhasBase=JSON.stringify(campanhas);list=records(c);root.refreshNPCMentions?.();draw();await writePhoto(c.id,r.id,null).catch(()=>{});return true;}catch(e){alert(e.message);return false;}}

 function sheetPicker(current,onChoose){
   const d=dialog('Vincular ficha existente'),bar=el('div','worldbook-controls'),q=el('input');q.type='search';q.placeholder='Pesquisar nome da ficha…';q.setAttribute('aria-label','Pesquisar ficha');
   const campaign=el('select');campaign.setAttribute('aria-label','Filtrar por campanha');const options=[['','Todas as campanhas'],...arr(campanhas).map(v=>[v.id,v.nome])];for(const [id,name] of options){const o=el('option','',name);o.value=id;campaign.append(o);}
   const result=el('div','worldbook-picker');
   function render(){result.replaceChildren();const selected=arr(campanhas).find(v=>v.id===campaign.value),ids=selected?sheetIds(selected):null;const found=sheets().filter(f=>(!ids||ids.has(f.id))&&norm(sheetName(f)).includes(norm(q.value)));for(const f of found.slice(0,150)){const row=el('div','worldbook-picker-row');row.append(el('span','',sheetName(f)+' · '+(f.type==='monster'?'Monstro':f.type==='player'?'Jogador':'NPC / personagem')),btn(f.id===current?'Selecionada':'Vincular',()=>{onChoose(f.id);d.close();}));result.append(row);}if(!found.length)result.append(el('p','worldbook-empty','Nenhuma ficha encontrada.'));if(found.length>150)result.append(el('p','worldbook-muted','Refine a pesquisa para ver mais fichas.'));}
   q.addEventListener('input',render);campaign.addEventListener('change',render);bar.append(q,campaign);d.append(bar,result,btn('Cancelar',()=>d.close()));render();d.showModal();
 }
 function edit(r,group,initialGroup='',expandShop=false){
   const d=dialog(r?'Editar '+(group?'grupo':'NPC'):'Novo '+(group?'grupo':'NPC')),form=el('form','worldbook-form');
   if(!group)d.classList.add('npc-editor-dialog');
   const name=field(form,'Nome','text',r?.nome||'');name.required=true;
   const type=group?field(form,'Tipo','select',r?.tipo||'Organização',['Grupo','Facção','Organização'].map(v=>[v,v])):null;
   const relation=field(form,'Relação','select',r?.relacao||'Desconhecido',['Aliado','Neutro','Hostil','Desconhecido'].map(v=>[v,v]));
   const state=group?null:field(form,'Estado','select',r?.estado||'Desconhecido',root.CampaignNPCQoL.states.map(v=>[v,v]));
   const locs=locations(),location=field(form,'Localização','select',r?.localId?'id:'+r.localId:r?.local?'other':'',[['','Nenhuma'],...locs.map(n=>['id:'+n.id,n.nome]),...(r?.localId&&!locs.some(n=>n.id===r.localId)?[['id:'+r.localId,'Localização indisponível']]:[]),['other','Outra (digitar)']]);
   const manualLoc=field(form,'Outra localização','text',r?.local||'');function locToggle(){manualLoc.parentElement.hidden=location.value!=='other';}location.addEventListener('change',locToggle);locToggle();
   let affiliation,manualGroup,leader,leaderSheetId=r?.leaderType==='sheet'?r.leaderId:'',memberInputs=[],fichaId=r?.fichaId||'';
   if(group){
     const npcs=list.filter(n=>!isGroup(n)),leaderOptions=[['','Nenhum'],...npcs.map(n=>['npc:'+n.id,n.nome]),...(r?.leaderType==='npc'&&r.leaderId&&!npcs.some(n=>n.id===r.leaderId)?[['npc:'+r.leaderId,'NPC indisponível']]:[]),['sheet','Escolher ficha existente']];
     leader=field(form,'Líder (opcional)','select',r?.leaderType==='sheet'?'sheet':r?.leaderId?'npc:'+r.leaderId:'',leaderOptions);
     const leaderBar=el('div','worldbook-actions'),leaderLabel=el('span','worldbook-muted');const chooseLeader=btn('Selecionar ficha',()=>sheetPicker(leaderSheetId,id=>{leaderSheetId=id;refreshLeader();}));leaderBar.append(leaderLabel,chooseLeader);form.append(leaderBar);function refreshLeader(){leaderBar.hidden=leader.value!=='sheet';leaderLabel.textContent=sheets().find(f=>f.id===leaderSheetId)?sheetName(sheets().find(f=>f.id===leaderSheetId)):'Nenhuma ficha selecionada';}leader.addEventListener('change',refreshLeader);refreshLeader();
     const members=el('details','people-member-picker');members.append(el('summary','','Vincular NPCs existentes'));const box=el('div','people-member-list');for(const npc of npcs){const l=el('label','people-checkbox'),cb=el('input');cb.type='checkbox';cb.checked=!!r&&npc.groupId===r.id;memberInputs.push([npc.id,cb]);l.append(cb,document.createTextNode(npc.nome+(npc.groupId&&npc.groupId!==r?.id?' · '+groupName(npc):'')));box.append(l);}if(!npcs.length)box.append(el('p','worldbook-muted','Nenhum NPC cadastrado.'));members.append(box);form.append(members,el('p','worldbook-muted','Vincular um NPC que já pertence a outro grupo transfere sua afiliação.'));
   }else{
     const groups=list.filter(isGroup),id=r?.groupId||initialGroup;affiliation=field(form,'Grupo','select',id?'id:'+id:r?.grupo?'other':'',[['','Nenhum'],...groups.map(g=>['id:'+g.id,g.nome]),...(id&&!groups.some(g=>g.id===id)?[['id:'+id,'Grupo indisponível']]:[]),['other','Outro (digitar)']]);
     manualGroup=field(form,'Nome do outro grupo','text',r?.grupo||'');function groupToggle(){manualGroup.parentElement.hidden=affiliation.value!=='other';}affiliation.addEventListener('change',groupToggle);groupToggle();
     const bar=el('div','worldbook-actions'),label=el('span','worldbook-muted');function refreshSheet(){const f=sheets().find(f=>f.id===fichaId);label.textContent=f?sheetName(f):fichaId?'Ficha indisponível':'Nenhuma ficha vinculada';}bar.append(label,btn('Vincular ficha',()=>sheetPicker(fichaId,id=>{fichaId=id;refreshSheet();})),btn('Desvincular',()=>{fichaId='';refreshSheet();}));form.append(bar);refreshSheet();
   }
   let race,profession,otherProfession,personality,shopActive,shopName,shopDescription,items;
   if(!group){
     race=field(form,'Raça','text',r?.raca||'');race.placeholder='Ex.: Humano, Elfo, Tiefling…';
     const prior=r?.profissao||'Não definido';
     profession=field(form,'Tipo / profissão','select',professions.includes(prior)?prior:'Outro',professions.map(v=>[v,v]));
     otherProfession=field(form,'Outra profissão','text',professions.includes(prior)?'':prior);const syncType=()=>{otherProfession.parentElement.hidden=profession.value!=='Outro';};profession.addEventListener('change',syncType);syncType();
     personality=field(form,'Personalidade','area',r?.personalidade||'');
     const shop=el('details','npc-shop-editor');shop.append(el('summary','','Loja e serviços'));shop.open=expandShop||!!r?.loja?.ativa;
     const toggle=el('label','people-checkbox');shopActive=el('input');shopActive.type='checkbox';shopActive.checked=!!r?.loja?.ativa;toggle.append(shopActive,document.createTextNode(' Possui loja ou oferece serviços'));shop.append(toggle);
     const body=el('div','worldbook-form');shopName=field(body,'Nome da loja','text',r?.loja?.nome||'');shopDescription=field(body,'Descrição da loja','area',r?.loja?.descricao||'');
     items=shopEditor(body,r?.loja?.itens);
     shop.append(body);form.append(shop);
     const syncShop=()=>{body.hidden=!shopActive.checked;};shopActive.addEventListener('change',syncShop);syncShop();
   }
   const notes=field(form,'Descrição e anotações','area',r?.notas||''),file=field(form,group?'Ícone do grupo (opcional)':'Foto do NPC (opcional)','file'),remove=el('input');remove.type='checkbox';if(r){const l=el('label','people-checkbox');l.append(remove,document.createTextNode(' Remover imagem própria'));form.append(l);}
   const buttons=el('div','worldbook-actions'),save=el('button','btn primary','Salvar');save.type='submit';buttons.append(btn('Cancelar',()=>d.close()),save);form.append(buttons);
   form.addEventListener('submit',async e=>{e.preventDefault();if(!alive()||!name.value.trim())return;if(group&&leader.value==='sheet'&&!leaderSheetId){toast('Selecione uma ficha para o líder ou escolha Nenhum.');return;}if(!group&&(!r||root.CampaignQoL.fold(r.nome)!==root.CampaignQoL.fold(name.value))){const duplicates=root.CampaignQoL.similarNames(list,name.value,r?.id);if(duplicates.length&&!await RPGDialog.confirm('Possíveis duplicatas: '+duplicates.map(v=>v.nome).join(', ')+'. Cadastrar mesmo assim?'))return;}save.disabled=true;const id=r?.id||uid();let old,changed=false;try{
     if(file.files[0]||remove.checked){old=await loadImageFromDB(photoKey(c.id,id));const src=file.files[0]?await readPhoto(file.files[0]):null;if(!alive())return;await writePhoto(c.id,id,src);changed=true;}
     const next={...r,id,nome:name.value.trim(),tipo:group?type.value:'NPC',relacao:relation.value,localId:location.value.startsWith('id:')?location.value.slice(3):'',local:location.value==='other'?manualLoc.value.trim():'',notas:notes.value.trim()};
     if(group){next.leaderType=leader.value==='sheet'?'sheet':leader.value.startsWith('npc:')?'npc':'';next.leaderId=next.leaderType==='sheet'?leaderSheetId:next.leaderType==='npc'?leader.value.slice(4):'';}else{next.estado=state.value;next.groupId=affiliation.value.startsWith('id:')?affiliation.value.slice(3):'';next.grupo=affiliation.value==='other'?manualGroup.value.trim():'';next.fichaId=fichaId;next.raca=race.value.trim();next.profissao=profession.value==='Outro'?(otherProfession.value.trim()||'Outro'):profession.value;next.personalidade=personality.value.trim();next.loja={...r?.loja,ativa:shopActive.checked,nome:shopName.value.trim(),descricao:shopDescription.value.trim(),itens:items};}
     let updated=r?list.map(v=>v.id===id?next:v):[...list,next];if(group)updated=assignMembers(updated,id,memberInputs.filter(([,cb])=>cb.checked).map(([id])=>id));
     if(!commit(updated)){if(changed)await writePhoto(c.id,id,old||null);return;}try{await RPGStorage.flush();}catch(err){if(changed)await writePhoto(c.id,id,old||null);throw err;}open.add(group?id:next.groupId||'ungrouped');d.close();draw();
   }catch(err){toast(err.message||'Não foi possível salvar.');}finally{save.disabled=false;}});
   d.append(form);d.showModal();
 }
 draw();
 return {
   dispose(){disposed=true;observer?.disconnect();},
   editNPC(id){
     const npc=list.find(r=>r.id===id&&!isGroup(r));
     if(!npc){toast('NPC não encontrado nesta campanha.');return;}
     edit(npc,false,'',true);
   }
 };
}
root.CampaignPeople={mount,records,photoKey,writePhoto,openProfile};
})(typeof window==='undefined'?globalThis:window);

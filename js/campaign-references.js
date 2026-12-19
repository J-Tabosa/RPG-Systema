/* Plain-text fields keep their text and use UTF-16 offsets, like selectionStart. */
(function(root){
'use strict';
const list=value=>Array.isArray(value)?value:[];
const string=value=>String(value??'');
function ranges(record,campo){
 const text=string(record?.[campo]);
 const sorted=list(record?.vinculosTexto).filter(x=>x?.campo===campo&&validSessionRef(x.ref)&&
   Number.isInteger(x.inicio)&&Number.isInteger(x.fim)&&x.inicio>=0&&x.fim>x.inicio&&x.fim<=text.length&&
   text.slice(x.inicio,x.fim)===x.texto).sort((a,b)=>a.inicio-b.inicio);
 let end=0;
 return sorted.filter(x=>{if(x.inicio<end)return false;end=x.fim;return true;});
}
// Preserve links before and after an edit. Never silently retarget a changed name.
function move(links,old,text,selection){
 if(!links.length||old===text)return links;
 let a=0,b=old.length,c=text.length;
 const limit=selection?selection.start:Math.min(b,c);
 while(a<limit&&a<c&&old[a]===text[a])a++;
 while(b>(selection?.end??a)&&c>a&&old[b-1]===text[c-1]){b--;c--;}
 const delta=text.length-old.length,out=[];
 for(const x of links){
   if(x.fim<=a)out.push(x);
   else if(x.inicio>=b)out.push({...x,inicio:x.inicio+delta,fim:x.fim+delta});
 }
 return out;
}
function selected(text,start,end){
 const raw=text.slice(start,end),texto=raw.trim();
 if(!texto)return null;
 const inicio=start+raw.indexOf(texto);
 return {inicio,fim:inicio+texto.length,texto};
}
function selectionIn(node,text){
 const sel=window.getSelection();
 if(!sel?.rangeCount||sel.isCollapsed)return null;
 const range=sel.getRangeAt(0);
 if(!node.contains(range.commonAncestorContainer))return null;
 const prefix=document.createRange();prefix.selectNodeContents(node);
 prefix.setEnd(range.startContainer,range.startOffset);
 const start=prefix.toString().length;
 return selected(text,start,start+range.toString().length);
}
function menu(e,node,c,campo,links,selection,hit,commit){
 if(!selection&&!hit)return;
 e.preventDefault();e.stopPropagation();
 const area=selection||hit;
 const overlaps=links.filter(x=>x.inicio<area.fim&&x.fim>area.inicio);
 const current=overlaps.find(x=>x.inicio===area.inicio&&x.fim===area.fim);
 if(overlaps.length&&!current){toast('Selecione o vínculo inteiro ou um trecho sem vínculos.');return;}
 const change=ref=>{
   if(!node.isConnected||getCampanhaAtiva()!==c)return;
   const next=links.filter(x=>x!==current);
   if(ref)next.push({...area,campo,ref});
   commit(next.sort((a,b)=>a.inicio-b.inicio));
 };
 referenceMenu(e,current?.ref,()=>pickCampaignReference(c,(ref,dialog)=>{
   dialog.close();change(ref);
 }),current?()=>change(null):null);
}
function target(node,x){
 node.dataset.rpgRef=x.ref;
 node.title='Clique para abrir. Botão direito para alterar ou remover o vínculo.';
 node.addEventListener('click',e=>{
   e.stopPropagation();
   if(!window.getSelection()?.isCollapsed&&window.getSelection().containsNode(node,true))return;
   e.preventDefault();openSessionReference(x.ref);
 });
 if(node.tagName!=='BUTTON'){
   node.tabIndex=0;node.setAttribute('role','link');
   node.addEventListener('keydown',e=>{
     if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();openSessionReference(x.ref);}
   });
 }
}
const bindings=new WeakMap();
function paint(node,record,campo){
 const text=string(record[campo]),links=ranges(record,campo);
 node.replaceChildren();
 let pos=0;
 for(const x of links){
   const span=document.createElement('span');span.textContent=x.texto;target(span,x);
   node.append(text.slice(pos,x.inicio),span);pos=x.fim;
 }
 node.append(text.slice(pos));
}
function read(node,kind,record,campo){
 const c=getCampanhaAtiva();
 node.classList.add('campaign-ref-text');
 bindings.set(node,{kind,record,campo});
 paint(node,record,campo);
 node.addEventListener('contextmenu',e=>{
   const text=string(record[campo]),links=ranges(record,campo),hit=e.target.closest('[data-rpg-ref]');
   const link=hit?links[Array.from(node.querySelectorAll('[data-rpg-ref]')).indexOf(hit)]:null;
   const previous=JSON.stringify(links);
   menu(e,node,c,campo,links,selectionIn(node,text),link,async next=>{
     try{
       await root.CampaignQoL.update(c,fresh=>{
         const live=list(fresh.worldbook?.[kind]).find(x=>x.id===record.id);
         if(!live||string(live[campo])!==text||JSON.stringify(ranges(live,campo))!==previous)
           throw Error('Este texto mudou. Reabra o registro e selecione o trecho novamente.');
         live.vinculosTexto=[...list(live.vinculosTexto).filter(x=>x?.campo!==campo),...next];
       });
       if(getCampanhaAtiva()!==c)return;
       const fresh=c.worldbook[kind].find(x=>x.id===record.id);
       // The quest tree and its detail dialog can both be visible.
       for(const other of document.querySelectorAll('.campaign-ref-text')){
         const b=bindings.get(other);
         if(b?.kind!==kind||b.record.id!==record.id)continue;
         b.record.vinculosTexto=fresh.vinculosTexto;
         if(b.campo===campo)paint(other,b.record,campo);
       }
       window.getSelection()?.removeAllRanges();
     }catch(err){toast(err.message);}
   });
 });
 return node;
}
function edit(record,fields){
 const c=getCampanhaAtiva(),getters=[];
 for(const [campo,input] of Object.entries(fields)){
   if(!input)continue;
   let text=input.value,links=move(ranges(record,campo),string(record?.[campo]),text),before,rightSelection;
   const tags=document.createElement('div');tags.className='campaign-ref-tags';
   input.closest('label').after(tags);
   input.title='Selecione um trecho e clique com o botão direito para vincular um NPC, ficha ou monstro.';
   function redraw(){
     tags.replaceChildren();tags.hidden=!links.length;
     for(const x of links){
       const tag=document.createElement('button');tag.type='button';tag.className='btn sm';
       tag.textContent=x.texto;target(tag,x);
       tag.addEventListener('contextmenu',e=>menu(e,input,c,campo,links,null,x,apply));
       tags.append(tag);
     }
   }
   function apply(next){links=next;redraw();}
   input.addEventListener('beforeinput',e=>{
     before=/^history/.test(e.inputType)?null:{start:input.selectionStart,end:input.selectionEnd};
   });
   input.addEventListener('input',()=>{
     const next=move(links,text,input.value,before);
     text=input.value;before=null;apply(next);
   });
   // Chromium can collapse a selected textarea range on right-click,
   // particularly when the pointer lands on its padding.
   input.addEventListener('mousedown',e=>{
     rightSelection=null;
     if(e.button!==2)return;
     rightSelection=selected(input.value,input.selectionStart,input.selectionEnd);
     if(rightSelection)e.preventDefault();
   });
   input.addEventListener('contextmenu',e=>{
     const selection=rightSelection||selected(input.value,input.selectionStart,input.selectionEnd);
     rightSelection=null;
     menu(e,input,c,campo,links,selection,null,apply);
   });
   redraw();
   getters.push(next=>{
     const value=string(next[campo]);
     const shift=value===text.trim()?text.length-text.trimStart().length:0;
     return links.map(x=>({...x,inicio:x.inicio-shift,fim:x.fim-shift}))
       .filter(x=>x.inicio>=0&&value.slice(x.inicio,x.fim)===x.texto);
   });
 }
 return next=>{
   const refs=getters.flatMap(get=>get(next));
   if(refs.length||record?.vinculosTexto)next.vinculosTexto=refs;
   return next;
 };
}
root.CampaignReferences={read,edit};
})(window);

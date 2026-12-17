/* Grid and construction gestures for the base. Coordinates are in square units. */
(function(root){
'use strict';
const Q=root.CampaignQoL,{el,button}=Q,format=root.RPGBaseMap,dungeon=root.RPGDungeon;
const ns='http://www.w3.org/2000/svg',clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const tools=[
 ['select','Selecionar','ti-pointer'],['hand','Mover mapa','ti-hand-move'],['room','Sala retangular','ti-square'],
 ['wall','Parede','ti-line'],['door','Porta','ti-door'],['erase','Apagar traço','ti-eraser']
];
const shape=(tag,attrs={})=>{
 const element=document.createElementNS(ns,tag);
 for(const [key,value] of Object.entries(attrs))element.setAttribute(key,value);
 return element;
};
const wallKey=s=>[s.a,s.b].map(p=>p.x+','+p.y).sort().join('|');
const samePiece=(a,b)=>a&&b&&a.kind===b.kind&&a.refId===b.refId;
const markerLabel={player:'Personagem',npc:'NPC',chest:'Baú'};
function mount(host,options){
 const initial=options.data(),id='grid-'+crypto.randomUUID();
 let view={x:0,y:0,w:initial.cols,h:initial.rows},tool='select';
 let dragging=null,busy=false,selected=null,placement=null,renderVersion=0;
 const portraits=new Map(),toolButtons=new Map(),pieceButtons=new Map();
 const element=el('section',undefined,'base-map-editor');
 const bar=el('div',undefined,'base-map-tools'),pieces=el('div',undefined,'base-map-tools');
 const surface=el('div',undefined,'base-map-viewport');
 const svg=shape('svg',{role:'group',tabindex:0,'aria-label':'Mapa da base'});
 const defs=shape('defs'),pattern=shape('pattern',{id,width:1,height:1,patternUnits:'userSpaceOnUse'});
 pattern.append(shape('path',{d:'M1 0H0V1',fill:'none',class:'base-map-grid-line'}));defs.append(pattern);
 const backdrop=shape('rect',{class:'base-map-ground'}),background=shape('image',{'pointer-events':'none'});
 const grid=shape('rect',{fill:'url(#'+id+')',class:'base-map-grid'});
 const lines=shape('g'),labels=shape('g'),markers=shape('g'),preview=shape('g',{'pointer-events':'none'});
 svg.append(defs,backdrop,background,grid,lines,labels,markers,preview);
 surface.append(svg);
 for(const [key,name,icon] of tools){
   const b=button(name,()=>setTool(key),icon);
   toolButtons.set(key,b);bar.append(b);
 }
 bar.append(button('Afastar',()=>zoom(.8),'ti-minus'),button('Aproximar',()=>zoom(1.25),'ti-plus'),button('Enquadrar mapa',fit,'ti-maximize'));
 const palette=el('section',undefined,'base-piece-palette'),pieceList=el('div',undefined,'base-piece-list');
 const heading=el('h4','Peças disponíveis');
 palette.setAttribute('aria-label','Peças disponíveis');
 palette.append(heading,pieceList);
 const remove=button('Retirar do mapa',async()=>{
   const piece=selected;
   if(piece&&await run(()=>options.remove(piece))){selected=null;draw();}
 },'ti-trash');
 remove.hidden=true;
 const input=el('input');input.type='file';input.accept='image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif';input.hidden=true;
 const importButton=button('Importar imagem',()=>input.click(),'ti-photo');
 input.onchange=async()=>{
   const file=input.files[0];input.value='';
   if(file&&await run(()=>options.importImage(file)))fit();
 };
 const removeImage=button('Retirar imagem',async()=>{if(await RPGDialog.confirm('Retirar o fundo do mapa?'))await run(options.removeImage);},'ti-photo-off');
 pieces.append(importButton,removeImage,remove,input);
 const status=el('p','','base-map-status');status.setAttribute('role','status');
 element.append(bar,pieces,palette,status,surface);host.append(element);

 function hint(message){
   status.textContent=message||({
     select:'Arraste uma peça para movê-la. Clique em um baú para abrir o inventário.',
     hand:'Arraste o mapa ou use a roda para aproximar e afastar.',
     room:'Arraste de um canto até o outro para desenhar o contorno da sala.',
     wall:'Arraste entre dois pontos do grid para desenhar uma parede.',
     door:'Clique numa parede para encaixar uma porta de um quadrado ou arraste para definir a largura.',
     erase:'Clique em uma parede ou porta para apagar o traço.',
     place:placement?'Escolha onde colocar '+placement.name+'.':'Escolha uma peça disponível.'
   })[tool];
 }
 function setTool(next,piece=null){
   tool=next;placement=piece;
   for(const [key,b] of toolButtons)b.setAttribute('aria-pressed',String(key===tool));
   svg.dataset.tool=tool;
   for(const [key,b] of pieceButtons)b.setAttribute('aria-pressed',String(key===pieceKey(placement)));
   hint();
 }
 function pieceKey(piece){return piece?piece.kind+':'+piece.refId:'';}
 function renderView(){svg.setAttribute('viewBox',[view.x,view.y,view.w,view.h].join(' '));}
 function fit(){
   const base=options.data();
   view={x:-.45,y:-.45,w:base.cols+.9,h:base.rows+.9};renderView();
 }
 function zoom(factor,point={x:view.x+view.w/2,y:view.y+view.h/2}){
   const base=options.data(),next=clamp(view.w/factor,Math.min(3,base.cols),Math.max(12,base.cols*4)),ratio=next/view.w;
   view={x:point.x+(view.x-point.x)*ratio,y:point.y+(view.y-point.y)*ratio,w:next,h:view.h*ratio};renderView();
 }
 function point(event,transform=svg.getScreenCTM()?.inverse()){
   return transform?new DOMPoint(event.clientX,event.clientY).matrixTransform(transform):null;
 }
 function gridPoint(p,base,snap){
   const x=clamp(p.x,0,base.cols),y=clamp(p.y,0,base.rows);
   return snap?{x:Math.round(x),y:Math.round(y)}:{x,y};
 }
 function cell(p){return {x:Math.floor(p.x),y:Math.floor(p.y)};}
 function worldLine(segment){
   return shape('line',{x1:segment.a.x,y1:segment.a.y,x2:segment.b.x,y2:segment.b.y,
     class:'base-map-segment '+(segment.kind==='door'?(segment.open?'is-open':'is-door'):'is-wall')});
 }
 function drawPieces(records,placed){
   const previous=pieceKey(placement);
   const focused=document.activeElement?.dataset.basePiece;
   pieceButtons.clear();pieceList.replaceChildren();
   for(const record of records){
     const key=pieceKey(record);
     const alreadyPlaced=placed.has(key);
     const label=(alreadyPlaced?'Reposicionar ':'Posicionar ')+markerLabel[record.kind]+' '+record.name;
     const action=button('',()=>setTool('place',record),record.kind==='chest'?'ti-box':record.kind==='npc'?'ti-user':'ti-id');
     action.classList.add('base-piece');
     action.setAttribute('aria-label',label);action.title=label;
     action.setAttribute('aria-pressed',String(key===previous));
     action.dataset.basePiece=key;
     action.append(el('span',record.name),el('small',alreadyPlaced?'No mapa':markerLabel[record.kind]));
     pieceList.append(action);pieceButtons.set(key,action);
   }
   if(!records.length)pieceList.append(el('p','Os personagens da campanha e os NPCs e baús liberados aparecem aqui.','worldbook-muted'));
   if(tool==='place'&&!pieceButtons.has(previous))setTool('select');
   remove.hidden=!selected;
   lockTools();
   if(focused&&!busy)pieceButtons.get(focused)?.focus({preventScroll:true});
 }
 function drawMarker(record,position,count,version){
   const x=record.x+.5,y=record.y+.5;
   const angle=(position/count)*Math.PI*2,r=count===1?.35:count<5?.22:.17;
   const dx=count===1?0:Math.cos(angle)*.26,dy=count===1?0:Math.sin(angle)*.26;
   const g=shape('g',{class:'base-map-marker is-'+record.kind+(samePiece(record,selected)?' is-selected':''),
     transform:'translate('+(x+dx)+' '+(y+dy)+')',tabindex:0,role:'button','aria-label':markerLabel[record.kind]+': '+record.name});
   const title=shape('title');title.textContent=record.name;
   const ring=shape(record.kind==='chest'?'rect':'circle',record.kind==='chest'?{x:-r,y:-r*.72,width:r*2,height:r*1.44,rx:.08}:{r});
   const symbol=shape('text',{'text-anchor':'middle','dominant-baseline':'central','font-size':r*.91});
   symbol.textContent=record.kind==='chest'?'B':record.name.trim()[0]?.toUpperCase()||'?';
   g.append(title,ring,symbol);
   if(count===1){
     const label=shape('text',{y:.46,'text-anchor':'middle',class:'base-map-marker-label'});label.textContent=record.name.slice(0,28);g.append(label);
   }
   g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();options.open(record);}};
   g.basePiece=record;markers.append(g);
   if(record.portrait){
     const cached=portraits.get(record.portrait)||options.portrait(record);
     portraits.set(record.portrait,cached);
     void cached.then(url=>{
       if(!g.isConnected||renderVersion!==version||!RPGSecurity.image(url))return;
       const clip=shape('clipPath',{id:id+'-portrait-'+record.kind+'-'+position+'-'+record.x+'-'+record.y});
       clip.append(shape('circle',{r:r-.025}));
       const portrait=shape('image',{x:-r,y:-r,width:r*2,height:r*2,href:url,'clip-path':'url(#'+clip.id+')',preserveAspectRatio:'xMidYMid slice'});
       g.insertBefore(clip,symbol);g.insertBefore(portrait,symbol);symbol.remove();
     }).catch(()=>{});
   }
 }
 function draw(){
   const base=options.data(),version=++renderVersion;
   for(const layer of [backdrop,grid]){layer.setAttribute('width',base.cols);layer.setAttribute('height',base.rows);}
   const image=options.getImage(),fitImage=format.imageLayout(image,base.cols,base.rows);
   if(fitImage){for(const [key,value] of Object.entries({href:image.url,x:fitImage.x,y:fitImage.y,width:fitImage.w,height:fitImage.h}))background.setAttribute(key,value);}
   else background.removeAttribute('href');
   lines.replaceChildren(...base.segments.map(worldLine));
   labels.replaceChildren();
   for(const room of base.salas){
     if(!format.inside(room,base.cols,base.rows)||!room.nome)continue;
     const label=shape('text',{x:room.x+.5,y:room.y+.15,'text-anchor':'middle',class:'base-map-marker-label'});
     label.textContent=room.nome;labels.append(label);
   }
   const records=options.getMarkers();
   if(selected&&!records.some(record=>samePiece(record,selected)))selected=null;
   markers.replaceChildren();
   const stacked=new Map();
   for(const record of records){
     const key=record.x+','+record.y;
     if(!stacked.has(key))stacked.set(key,[]);
     stacked.get(key).push(record);
   }
   for(const stack of stacked.values())stack.forEach((record,i)=>drawMarker(record,i,stack.length,version));
   drawPieces(options.getPieces(),new Set(records.map(r=>r.kind+':'+r.refId)));
 }
 function lockTools(){
   for(const b of toolButtons.values())b.disabled=busy;
   for(const b of pieceButtons.values())b.disabled=busy;
   remove.disabled=importButton.disabled=busy;
   removeImage.disabled=busy||!options.getImage();
 }
 async function run(action){
   if(busy)return false;
   busy=true;element.setAttribute('aria-busy','true');
   lockTools();
   try{await action();draw();hint();return true;}
   catch(err){hint(err.message);return false;}
   finally{busy=false;lockTools();element.removeAttribute('aria-busy');}
 }
 function nearest(p,segments,kind){
   let best,distance=.25;
   for(const segment of segments){
     if(kind&&segment.kind!==kind)continue;
     const d=dungeon.distanceToSegment(p,segment);
     if(d<distance){best=segment;distance=d;}
   }
   return best;
 }
 function applyGeometry(base,active,end){
   const {key,start}=active,segments=base.segments;
   if(key==='erase'||key==='select'){
     const hit=nearest(end,segments,key==='select'?'door':undefined);
     if(!hit)return;
     base.segments=segments.flatMap(s=>{
       if(s!==hit)return [s];
       if(key==='select')return [{...s,open:!s.open}];
       return s.kind==='door'?[{...s,kind:'wall',open:false}]:[];
     });
     return;
   }
   const id=()=>crypto.randomUUID(),a=gridPoint(start,base,key!=='door'),b=gridPoint(end,base,key!=='door');
   if(key==='door'){
     let door={id:id(),kind:'door',open:false,a,b};
     if(Math.hypot(a.x-b.x,a.y-b.y)<.18){
       const wall=nearest(end,segments,'wall');
       if(!wall)throw Error('Escolha uma parede para encaixar a porta.');
       const dx=wall.b.x-wall.a.x,dy=wall.b.y-wall.a.y,length=Math.hypot(dx,dy);
       const center=clamp(((end.x-wall.a.x)*dx+(end.y-wall.a.y)*dy)/length,0,length);
       const offset=clamp(center-.5,0,Math.max(0,length-1));
       const at=d=>({x:wall.a.x+dx*d/length,y:wall.a.y+dy*d/length});
       door={...door,a:at(offset),b:at(Math.min(length,offset+1))};
     }
     const next=dungeon.insertDoor(segments,door,id,.35);
     if(next===segments)throw Error('Arraste a porta sobre uma parede existente.');
     if(next.length>dungeon.MAX)throw Error('Limite de traços atingido.');
     base.segments=next;return;
   }
   if(key==='room'&&(a.x===b.x||a.y===b.y)||a.x===b.x&&a.y===b.y)return;
   const existing=new Set(segments.map(wallKey));
   const fresh=key==='room'?format.roomWalls(a,b,id()):[{id:id(),kind:'wall',a,b}];
   const next=[...segments,...fresh.filter(s=>!existing.has(wallKey(s)))];
   if(next.length>dungeon.MAX)throw Error('Limite de traços atingido.');
   base.segments=next;
 }
 function drawPreview(p){
   preview.replaceChildren();
   if(!dragging||!p)return;
   const {key,start}=dragging,base=options.data();
   if(['wall','door','room'].includes(key)){
     const a=gridPoint(start,base,key!=='door'),b=gridPoint(p,base,key!=='door');
     if(key==='room')preview.append(shape('rect',{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y),class:'base-map-room-preview'}));
     else{const line=worldLine({kind:key,a,b});line.classList.add('base-map-line-preview');preview.append(line);}
   }else if(key==='place'||key==='marker'){
     const c=cell(p);if(format.inside(c,base.cols,base.rows))preview.append(shape('rect',{x:c.x,y:c.y,width:1,height:1,class:'base-map-room-preview'}));
   }
 }
 svg.addEventListener('pointerdown',e=>{
   if(dragging||busy||![0,1,2].includes(e.button))return;
   const transform=svg.getScreenCTM()?.inverse(),start=point(e,transform);
   if(!start)return;
   const record=e.target.closest('.base-map-marker')?.basePiece;
   const key=e.button!==0||tool==='hand'?'pan':tool==='select'&&record?'marker':tool;
   dragging={key,start,record,transform,view:{...view},id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
   svg.setPointerCapture(e.pointerId);e.preventDefault();
 });
 svg.addEventListener('pointermove',e=>{
   if(dragging?.id!==e.pointerId)return;
   dragging.moved||=Math.hypot(e.clientX-dragging.x,e.clientY-dragging.y)>4;
   if(dragging.key==='pan'){
     const p=point(e,dragging.transform);
     view={...dragging.view,x:dragging.view.x+dragging.start.x-p.x,y:dragging.view.y+dragging.start.y-p.y};renderView();
   }else drawPreview(point(e));
 });
 function finish(e,cancel=false){
   if(dragging?.id!==e.pointerId)return;
   const active=dragging;dragging=null;preview.replaceChildren();
   if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);
   if(cancel)return;
   const p=point(e);
   if(!p)return;
   const {key,record,moved}=active;
   if(record&&!moved&&['marker','select','pan'].includes(key)){
     selected=record;draw();options.open(record);return;
   }
   if(key==='pan')return;
   if(key==='place'||key==='marker'){
     const piece=key==='place'?placement:record;
     if(piece&&format.inside(cell(p),options.data().cols,options.data().rows))void run(async()=>{
       await options.place(piece,cell(p));
       if(key==='place'&&samePiece(placement,piece))setTool('select');
     });
   }else if(key!=='select'||nearest(p,options.data().segments,'door'))void run(()=>options.save(base=>applyGeometry(base,active,p)));
 }
 svg.addEventListener('pointerup',finish);
 svg.addEventListener('pointercancel',e=>finish(e,true));
 svg.addEventListener('lostpointercapture',e=>finish(e,true));
 svg.addEventListener('contextmenu',e=>e.preventDefault());
 svg.addEventListener('wheel',e=>{
   e.preventDefault();if(!dragging)zoom(Math.exp(-e.deltaY*(e.deltaMode===1?.04:.0018)),point(e)||undefined);
 },{passive:false});
 svg.addEventListener('keydown',e=>{
   if(e.key==='Escape')setTool('select');
   if(e.key==='+'||e.key==='=')zoom(1.25);
   if(e.key==='-')zoom(.8);
 });
 setTool(tool);fit();draw();
 return {element,draw,fit,showPieces:hint};
}
root.CampaignBaseEditor={mount};
})(window);

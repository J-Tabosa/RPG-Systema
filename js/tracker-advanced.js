/* Mapa tático: extensão exclusiva do tracker avançado. O motor original continua responsável pelo combate. */
(function () {
  'use strict';
  const el = id => document.getElementById(id);
  const svg = el('battleMap'), viewport = el('mapViewport');
  if (!svg || !viewport) return;
  const NS = 'http://www.w3.org/2000/svg';
  const positions = new Map();
  const rules=window.AdvancedCombat;
  const settings = { type: 'square', cols: 16, rows: 12, size: 48, meters: 1.5, zoom: 1 };
  let image = null, align = false, selected = null, drag = null, lastMove = '', loadVersion = 0;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const number = (id, fallback, min, max, integer = false) => {
    const raw = el(id).value.trim();
    const n = raw === '' ? fallback : Number(raw);
    const result = clamp(Number.isFinite(n) ? n : fallback, min, max);
    return integer ? Math.round(result) : result;
  };
  function node(name, attrs = {}) {
    const n = document.createElementNS(NS, name);
    for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, String(value));
    return n;
  }
  function set(n, attrs) { for (const [k,v] of Object.entries(attrs)) n.setAttribute(k, String(v)); }
  function center(col, row) {
    const s = settings.size;
    return settings.type === 'square'
      ? { x: (col + .5) * s, y: (row + .5) * s }
      : { x: (col + .5 + (row % 2) * .5) * s, y: (1 + row * 1.5) * s / Math.sqrt(3) };
  }
  function shape(col, row) {
    const s = settings.size, p = center(col,row);
    if (settings.type === 'square') return 'M'+(p.x-s/2)+' '+(p.y-s/2)+'h'+s+'v'+s+'h-'+s+'Z';
    const r = s / Math.sqrt(3);
    const points = Array.from({length:6}, (_,i) => {
      const a = (60*i-90)*Math.PI/180;
      return (p.x+r*Math.cos(a))+' '+(p.y+r*Math.sin(a));
    });
    return 'M'+points.join('L')+'Z';
  }
  function bounds() {
    const {cols,rows,size:s,type} = settings;
    return type === 'square' ? { w:cols*s,h:rows*s } :
      { w:(cols+(rows>1?.5:0))*s, h:(2+(rows-1)*1.5)*s/Math.sqrt(3) };
  }
  function inside(col,row) { return col>=0 && row>=0 && col<settings.cols && row<settings.rows; }
  function cellAt(x,y) {
    const s=settings.size;
    if (settings.type==='square') {
      const col=Math.floor(x/s), row=Math.floor(y/s);
      return inside(col,row)?{col,row}:null;
    }
    const r=s/Math.sqrt(3), approx=Math.round((y-r)/(1.5*r));
    let best=null, dist=Infinity;
    for(let row=approx-1;row<=approx+1;row++){
      const col0=Math.round(x/s-.5-(row%2)*.5);
      for(let col=col0-1;col<=col0+1;col++){
        if(!inside(col,row)) continue;
        const p=center(col,row), dx=Math.abs(x-p.x), dy=Math.abs(y-p.y);
        // Point inside a regular pointy-top hexagon.
        if(dx>s/2+1e-7 || dy>r-dx/Math.sqrt(3)+1e-7) continue;
        const d=dx*dx+dy*dy;
        if(d<dist){best={col,row};dist=d;}
      }
    }
    return best;
  }
  function steps(a,b) {
    if(settings.type==='square')return Math.max(Math.abs(a.col-b.col),Math.abs(a.row-b.row));
    const q = p => p.col-(p.row-(p.row&1))/2;
    const dq=q(a)-q(b), dr=a.row-b.row;
    return (Math.abs(dq)+Math.abs(dr)+Math.abs(dq+dr))/2;
  }
  function point(event) {
    const matrix=svg.getScreenCTM();
    return matrix ? new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()) : null;
  }
  function fit() {
    const {w,h}=bounds();
    const style=getComputedStyle(viewport);
    const aw=viewport.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
    const ah=viewport.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
    if(aw<=0||ah<=0)return;
    settings.zoom=clamp(Math.floor(Math.min(aw/w,ah/h)*100)/100,.1,2.5);
    updateZoom();
  }
  function updateZoom() {
    const {w,h}=bounds();
    svg.style.width=(w*settings.zoom)+'px';
    svg.style.height=(h*settings.zoom)+'px';
    el('mapZoom').value=Math.round(settings.zoom*100);
    el('zoomLabel').textContent=Math.round(settings.zoom*100)+'%';
  }
  function drawGrid() {
    const {w,h}=bounds();
    svg.setAttribute('viewBox','0 0 '+w+' '+h);
    set(el('mapPaper'),{x:0,y:0,width:w,height:h});
    const cells=[];
    for(let row=0;row<settings.rows;row++)for(let col=0;col<settings.cols;col++)cells.push(shape(col,row));
    const d=cells.join(' ');
    el('gridLines').setAttribute('d',d);
    el('mapClipShape').setAttribute('d',settings.type==='square'?'M0 0H'+w+'V'+h+'H0Z':d);
    el('gridLines').setAttribute('stroke',el('gridColor').value==='light'?'#fff':'#34302b');
    el('mapTarget').setAttribute('d','');
    updateZoom();
    drawImage();
    syncPositions();
    drawTokens();
  }
  function syncPositions() {
    const ids = new Set(combatants.map(c=>c.id));
    for(const id of positions.keys())if(!ids.has(id))positions.delete(id);
    if(selected && !ids.has(selected)){selected=null;lastMove='';}
    const occupied=new Set();
    for(const p of positions.values()){
      p.col=clamp(p.col,0,settings.cols-1);p.row=clamp(p.row,0,settings.rows-1);
      occupied.add(p.col+','+p.row);
    }
    for(const c of combatants)if(!positions.has(c.id)){
      let p=null;
      for(let i=0;i<settings.rows*settings.cols;i++){
        const col=i%settings.cols,row=Math.floor(i/settings.cols);
        if(!occupied.has(col+','+row)){p={col,row};break;}
      }
      p=p||{col:0,row:0};positions.set(c.id,p);occupied.add(p.col+','+p.row);
    }
  }
  function updateStatus() {
    const c=combatants.find(c=>c.id===selected), p=positions.get(selected);
    el('mapStatus').textContent=align?'Modo alinhamento: arraste o PNG; as fichas e o grid ficam fixos.':
      c&&p?c.name+' · Coluna '+(p.col+1)+', linha '+(p.row+1)+' · '+rules.fmt(rules.remaining(c.id))+'/'+rules.fmt(rules.speed(c))+' m restantes'+(lastMove?' · '+lastMove:' · Clique em uma célula para mover.'):
      combatants.length?'Selecione uma ficha no mapa ou no painel.':'Nenhum combatente. Use Adicionar combatentes.';
  }
  function drawTokens() {
    const layer=el('mapTokens');
    layer.replaceChildren();
    const grouped=new Map();
    for(const c of combatants){
      const p=positions.get(c.id);if(!p)continue;
      const key=p.col+','+p.row;
      if(!grouped.has(key))grouped.set(key,[]);
      grouped.get(key).push(c);
    }
    for(const group of grouped.values()){
      const ordered=[...group].sort((a,b)=>Number(a.id===selected)-Number(b.id===selected));
      ordered.forEach((c,i)=>{
        const p=positions.get(c.id), mid=center(p.col,p.row), s=settings.size;
        const count=ordered.length, shown=Math.min(count,8), angle=2*Math.PI*(i%8)/shown;
        const offset=count===1?0:s*.23, radius=count===1?s*.34:count<=4?s*.20:s*.14;
        const x=mid.x+Math.cos(angle)*offset,y=mid.y+Math.sin(angle)*offset;
        const g=node('g',{class:'map-token'+(c.dead?' dead':'')+(combatants[currentTurn]?.id===c.id?' active':'')+(c.id===selected?' selected':''),
          'data-id':c.id,transform:'translate('+x+' '+y+')',tabindex:0,role:'button','aria-label':c.name+'; HP '+c.hpCur+'/'+c.hpMax+'; coluna '+(p.col+1)+', linha '+(p.row+1)});
        const color=getCombatantColor(c);
        const title=node('title');title.textContent=c.name+' — HP '+c.hpCur+'/'+c.hpMax+(count>1?' — '+count+' fichas nesta célula':'');
        g.append(title,node('circle',{class:'token-ring',r:radius,fill:/^#[0-9a-f]{3,8}$/i.test(color)?color:({player:'#4a9c2e',monster:'#c05050',neutral:'#2a5080'}[c.type]||'#655a44')}));
        const label=node('text',{'font-size':Math.max(7,radius*.9)});
        label.textContent=c.name.trim().slice(0,2).toUpperCase();g.append(label);layer.append(g);
      });
      if(group.length>1){
        const p=positions.get(group[0].id), mid=center(p.col,p.row);
        const t=node('text',{x:mid.x+settings.size*.34,y:mid.y-settings.size*.31,'font-size':Math.max(8,settings.size*.2),fill:'#fff',stroke:'#222','stroke-width':2,'paint-order':'stroke','pointer-events':'none','font-weight':'bold'});
        t.textContent='×'+group.length;layer.append(t);
      }
    }
    [...document.querySelectorAll('#combatantList .c-card')].forEach((card,i)=>{
      const c=combatants[i];if(!c)return;
      card.classList.toggle('map-selected',c.id===selected);
      const avatar=card.querySelector('.c-avatar');
      if(avatar){avatar.title='Selecionar ficha no mapa';avatar.setAttribute('role','button');avatar.setAttribute('tabindex','0');avatar.setAttribute('aria-label','Selecionar '+c.name+' no mapa');}
    });
    updateStatus();
  }
  function select(id) {
    if(!combatants.some(c=>c.id===id))return;
    if(selected!==id)lastMove='';
    selected=id;drawTokens();
  }
  function move(id,p) {
    const old=positions.get(id);if(!old||!p||!inside(p.col,p.row))return;
    const n=steps(old,p);
    const cost=n*settings.meters;
    selected=id;
    const blocked=rules.canMove(id,cost);
    if(blocked){lastMove=blocked;drawTokens();return;}
    positions.set(id,{col:p.col,row:p.row});
    rules.consume(id,cost);
    lastMove=n+' célula'+(n===1?'':'s')+' / '+rules.fmt(cost)+' m'+(rules.isFree()?' (reposicionamento livre)':' gastos');
    drawTokens();
  }
  function drawImage() {
    const n=el('mapImage');
    if(!image){n.removeAttribute('href');set(n,{width:0,height:0});return;}
    set(n,{href:image.url,x:image.x,y:image.y,width:image.w*image.scale,height:image.h*image.scale});
    el('imageX').value=Math.round(image.x);el('imageY').value=Math.round(image.y);
    el('imageScale').value=Number((image.scale*100).toFixed(2));
  }
  function setAlign(value) {
    align=Boolean(value&&image);
    el('mapAlign').setAttribute('aria-pressed',String(align));
    svg.classList.toggle('aligning',align);
    updateStatus();
  }
  function imageControls() {
    for(const id of ['mapAlign','imageScale','imageX','imageY','mapRemove'])el(id).disabled=!image;
  }
  el('mapFile').addEventListener('change',async event=>{
    const file=event.target.files[0];event.target.value='';
    if(!file)return;
    const version=++loadVersion;
    const sig=new Uint8Array(await file.slice(0,8).arrayBuffer());
    if([137,80,78,71,13,10,26,10].some((v,i)=>sig[i]!==v)){alert('Escolha uma imagem PNG válida.');return;}
    const url=URL.createObjectURL(file), img=new Image();
    img.src=url;
    try{await img.decode();}catch(e){URL.revokeObjectURL(url);alert('Não foi possível abrir o PNG.');return;}
    if(version!==loadVersion){URL.revokeObjectURL(url);return;}
    if(image)URL.revokeObjectURL(image.url);
    const {w,h}=bounds();
    image={url,w:img.naturalWidth,h:img.naturalHeight,x:0,y:0,scale:clamp(Math.min(w/img.naturalWidth,h/img.naturalHeight),.01,10)};
    drawImage();imageControls();setAlign(false);
  });
  el('mapRemove').addEventListener('click',()=>{
    if(!image)return;
    ++loadVersion;URL.revokeObjectURL(image.url);image=null;setAlign(false);drawImage();imageControls();
  });
  el('mapAlign').addEventListener('click',()=>setAlign(!align));
  for(const id of ['imageScale','imageX','imageY'])el(id).addEventListener('change',()=>{
    if(!image)return;
    image.scale=number('imageScale',image.scale*100,1,1000)/100;
    image.x=number('imageX',image.x,-100000,100000);
    image.y=number('imageY',image.y,-100000,100000);
    drawImage();
  });
  for(const id of ['gridType','gridCols','gridRows','gridSize','gridColor'])el(id).addEventListener('change',()=>{
    settings.type=el('gridType').value;
    settings.cols=number('gridCols',settings.cols,1,80,true);
    settings.rows=number('gridRows',settings.rows,1,80,true);
    settings.size=number('gridSize',settings.size,12,160,true);
    el('gridCols').value=settings.cols;el('gridRows').value=settings.rows;el('gridSize').value=settings.size;
    lastMove='';drawGrid();
  });
  el('gridMeters').addEventListener('change',()=>{
    settings.meters=number('gridMeters',settings.meters,.1,1000);
    el('gridMeters').value=settings.meters;lastMove='';updateStatus();
  });
  el('mapZoom').addEventListener('input',()=>{settings.zoom=Number(el('mapZoom').value)/100;updateZoom();});
  el('mapFit').addEventListener('click',fit);
  function target(p,id){
    const path=el('mapTarget'), old=positions.get(id);
    const blocked=p&&old&&rules.canMove(id,steps(old,p)*settings.meters);
    set(path,{d:p?shape(p.col,p.row):'',fill:blocked?'#c0392b':'#d4a843',stroke:blocked?'#a02828':'#9b6913'});
  }
  svg.addEventListener('pointerdown',event=>{
    if(event.button!==0||drag)return;
    const p=point(event);if(!p)return;
    const token=event.target.closest('.map-token');
    if(align&&image)drag={pointer:event.pointerId,kind:'image',start:p,x:image.x,y:image.y};
    else if(token){
      const id=token.getAttribute('data-id');
      select(id);
      drag={pointer:event.pointerId,kind:'token',id,start:p};
    }else if(selected)drag={pointer:event.pointerId,kind:'cell',id:selected,start:p};
    if(drag){svg.setPointerCapture(event.pointerId);event.preventDefault();}
  });
  svg.addEventListener('pointermove',event=>{
    if(!drag||drag.pointer!==event.pointerId)return;
    const p=point(event);if(!p)return;
    if(drag.kind==='image'){
      image.x=drag.x+p.x-drag.start.x;image.y=drag.y+p.y-drag.start.y;drawImage();
    }else{
      const cell=cellAt(p.x,p.y);target(cell,drag.id);
      if(drag.kind==='token'){
        const g=[...el('mapTokens').children].find(n=>n.getAttribute('data-id')===drag.id);
        if(g&&cell&&!rules.canMove(drag.id,steps(positions.get(drag.id),cell)*settings.meters)){const mid=center(cell.col,cell.row);g.setAttribute('transform','translate('+mid.x+' '+mid.y+')');}
      }
    }
  });
  function finish(event,cancel){
    if(!drag||drag.pointer!==event.pointerId)return;
    const active=drag;drag=null;target(null);
    if(svg.hasPointerCapture(event.pointerId))svg.releasePointerCapture(event.pointerId);
    if(active.kind==='image'){
      if(cancel&&image){image.x=active.x;image.y=active.y;drawImage();}
      return;
    }
    const p=point(event), cell=p&&cellAt(p.x,p.y);
    if(!cancel&&cell&&(active.kind==='cell'||Math.hypot(p.x-active.start.x,p.y-active.start.y)>2))move(active.id,cell);
    else drawTokens();
  }
  svg.addEventListener('pointerup',e=>finish(e,false));
  svg.addEventListener('pointercancel',e=>finish(e,true));
  svg.addEventListener('lostpointercapture',e=>{if(drag&&drag.pointer===e.pointerId)finish(e,true);});
  svg.addEventListener('keydown',event=>{
    const token=event.target.closest('.map-token');
    if(token&&(event.key==='Enter'||event.key===' ')){event.preventDefault();select(token.getAttribute('data-id'));svg.focus();return;}
    if(event.key==='Escape'){setAlign(false);selected=null;lastMove='';drawTokens();return;}
    if(!selected||align)return;
    const p=positions.get(selected);
    const shifts={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(p&&shifts[event.key]){
      event.preventDefault();const [dc,dr]=shifts[event.key];move(selected,{col:p.col+dc,row:p.row+dr});
    }
  });
  const cards=el('combatantList');
  function cardSelect(event){
    const avatar=event.target.closest('.c-avatar');if(!avatar)return;
    const card=avatar.closest('.c-card'), i=[...cards.children].indexOf(card);
    if(combatants[i])select(combatants[i].id);
  }
  cards.addEventListener('click',cardSelect);
  cards.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){if(event.target.closest('.c-avatar')){event.preventDefault();cardSelect(event);}}});
  // Keep all legacy operations (HP, turns, conditions, imports, removals) in sync.
  const renderOriginal=render;
  render=function(){renderOriginal();syncPositions();lastMove='';drawTokens();};
  window.addEventListener('advanced-movement-change',()=>{lastMove='';updateStatus();});
  drawGrid();
  requestAnimationFrame(fit);
})();

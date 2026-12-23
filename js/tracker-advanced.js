/* Mapa tático: extensão exclusiva do tracker avançado. O motor original continua responsável pelo combate. */
(function () {
  'use strict';
  function gridSteps(a,b,type){
    if(type==='square')return Math.max(Math.abs(a.col-b.col),Math.abs(a.row-b.row));
    const q=p=>p.col-(p.row-(p.row&1))/2;
    const dq=q(a)-q(b),dr=a.row-b.row;
    return (Math.abs(dq)+Math.abs(dr)+Math.abs(dq+dr))/2;
  }
  function revealFogCells(fog,fogAll,origins,settings){
    let changed=false;
    for(const origin of origins)for(let dr=-2;dr<=2;dr++)for(let dc=-2;dc<=2;dc++){
      const p={col:origin.col+dc,row:origin.row+dr};
      if(p.col<0||p.row<0||p.col>=settings.cols||p.row>=settings.rows||gridSteps(origin,p,settings.type)>2)continue;
      const key=p.col+','+p.row;
      if(fogAll!==fog.has(key)){if(fogAll)fog.add(key);else fog.delete(key);changed=true;}
    }
    return changed;
  }
  // Translate every member by the same axial vector on a hex grid.
  function translatedCell(p,from,to,type){
    const row=p.row+to.row-from.row;
    if(type==='square')return {col:p.col+to.col-from.col,row};
    const axial=q=>q.col-(q.row-(q.row&1))/2;
    return {col:axial(p)+axial(to)-axial(from)+(row-(row&1))/2,row};
  }
  function planGroupStep(members,from,to,type,check){
    const plan=[];
    for(const [id,p] of members){
      const next=translatedCell(p,from,to,type),result=check(id,p,next);
      if(result.blocked)return {blocked:result.blocked,plan:[]};
      plan.push({id,next,cost:result.cost});
    }
    return {blocked:'',plan};
  }
  // Trace only the perimeter of contiguous cells. Internal edges must never
  // be stroked or blurred by the fog renderer. Integer vertices also avoid
  // cracks at shared hexagonal edges.
  function cellContours(settings,cells){
    const hex=settings.type==='hex',size=settings.size,edges=new Map(),out=new Map();
    const key=p=>p[0]+','+p[1];
    for(const cell of cells){
      const [c,r]=cell.split(',').map(Number);
      if(!Number.isInteger(c)||!Number.isInteger(r)||c<0||r<0||c>=settings.cols||r>=settings.rows)continue;
      const x=2*c+1+(r&1),y=2+3*r;
      const pts=hex?[[x,y-2],[x+1,y-1],[x+1,y+1],[x,y+2],[x-1,y+1],[x-1,y-1]]:[[c,r],[c+1,r],[c+1,r+1],[c,r+1]];
      for(let i=0;i<pts.length;i++){
        const a=pts[i],b=pts[(i+1)%pts.length],k=key(a)+'|'+key(b),rev=key(b)+'|'+key(a);
        if(edges.has(rev))edges.delete(rev);else edges.set(k,{a,b,k});
      }
    }
    for(const e of edges.values()){const k=key(e.a);if(!out.has(k))out.set(k,[]);out.get(k).push(e);}
    const paths=[];
    // Pointy hex geometry: y units are size / (2 * sqrt(3)).
    const xy=p=>{const [x,y]=hex?[p[0]*size/2,p[1]*size/(2*Math.sqrt(3))]:[p[0]*size,p[1]*size];return Number(x.toFixed(6))+' '+Number(y.toFixed(6));};
    for(const first of edges.values()){
      if(first.used)continue;const points=[first.a];let e=first;
      while(e&&!e.used){
        e.used=true;points.push(e.b);if(key(e.b)===key(first.a))break;
        const incoming=Math.atan2(e.b[1]-e.a[1],e.b[0]-e.a[0]);
        // At diagonal contacts, turn right first so independent islands stay independent.
        const options=(out.get(key(e.b))||[]).filter(n=>!n.used);
        options.sort((a,b)=>{const angle=n=>Math.atan2(n.b[1]-n.a[1],n.b[0]-n.a[0])-incoming;const turn=n=>((angle(n)+Math.PI*3)%(Math.PI*2))-Math.PI;return turn(b)-turn(a);});
        e=options[0];
      }
      if(points.length<4||key(points[0])!==key(points.at(-1)))continue;
      points.pop();const corners=points.filter((p,i)=>{const a=points[(i+points.length-1)%points.length],b=points[(i+1)%points.length];return (p[0]-a[0])*(b[1]-p[1])!==(p[1]-a[1])*(b[0]-p[0]);});
      if(corners.length>=3)paths.push('M'+corners.map(xy).join('L')+'Z');
    }
    return paths.join(' ');
  }
  function combinedFogPath(settings,manual,fogAll,visible,shape,bounds){
    const b=bounds(),full='M0 0H'+b.w+'V'+b.h+'H0Z';
    if(visible===null)return [fogAll?full:'',cellContours(settings,manual)].filter(Boolean).join(' ');
    const clear=new Set();for(const key of visible)if(fogAll===manual.has(key))clear.add(key);
    return [full,cellContours(settings,clear)].filter(Boolean).join(' ');
  }
  function createHistory(limit=40){
    const undo=[],redo=[];return {
      record(before,after){if(JSON.stringify(before)===JSON.stringify(after))return false;undo.push({before,after});if(undo.length>limit)undo.shift();redo.length=0;return true;},
      step(reverse=false){const from=reverse?redo:undo,to=reverse?undo:redo,item=from.pop();if(!item)return null;to.push(item);return reverse?item.after:item.before;},
      clear(){undo.length=redo.length=0;},get canUndo(){return undo.length>0;},get canRedo(){return redo.length>0;}
    };
  }
  // Keep one record per combatant in saves, including inactive phases, so sheet
  // references, reports and campaign backups continue to use the full roster.
  const inPhase=(c,index)=>c.phaseOwner==='all'||c.phaseOwner===index;
  function savedRoster(state){
    const count=state.phases?.length||1;
    return state.combatants.map(c=>{
      if(c.phaseOwner==='all'||(Number.isInteger(c.phaseOwner)&&c.phaseOwner>=0&&c.phaseOwner<count))return c;
      // Before pins existed, every member of a multi-map scene was shared.
      return {...c,phaseOwner:count>1?'all':0};
    });
  }
  function mergeRoster(previous,active,index){
    // The tracker edits/sorts the active array directly. Replace its slots in
    // order without recreating removed tokens or disturbing inactive records.
    const visible=active.map(c=>c.phaseOwner==='all'||c.phaseOwner===index?c:{...c,phaseOwner:index});
    const merged=[];
    let cursor=0;
    for(const c of previous){
      if(!inPhase(c,index))merged.push(c);
      else if(cursor<visible.length)merged.push(visible[cursor++]);
    }
    return merged.concat(visible.slice(cursor));
  }
  function phaseFocus(list,id){
    return Math.max(0,list.findIndex(c=>c.id===id));
  }
  function dropPhase(roster,index){
    return roster.filter(c=>c.phaseOwner!==index).map(c=>
      Number.isInteger(c.phaseOwner)&&c.phaseOwner>index?{...c,phaseOwner:c.phaseOwner-1}:c);
  }

  function phaseLayout(s){
    const {settings,gridColor,positions,image,dungeon,terrain,fog,fogAll,fogStyle,manualAreas,baseMarkers}=s;
    return {settings,gridColor,positions,image,dungeon,terrain,fog,fogAll,fogStyle,manualAreas,
      baseMarkers:baseMarkers??null,terrainExtras:{cover:s.terrainExtras?.cover||[]}};
  }
  function phasePositions(roster,previous,destination,carry=false){
    const old=new Map(previous),prepared=new Map(destination),result=[];
    for(const {id} of roster){
      const p=(carry?old.get(id):prepared.get(id))||old.get(id)||prepared.get(id);
      if(p)result.push([id,{col:p.col,row:p.row}]);
    }
    return result;
  }
  // The active map stays at the root for existing scenes, projection and base imports.
  // No combatant, HP or turn data is copied into the inactive layouts.
  function startAtFirst(state){
    if(!state.phaseIndex)return state;
    const slots=state.phases.slice(),first=slots[0].layout;
    slots[state.phaseIndex]={name:slots[state.phaseIndex].name,layout:phaseLayout(state)};
    slots[0]={name:slots[0].name};
    const roster=savedRoster(state),active=roster.filter(c=>inPhase(c,0));
    const focus=active[phaseFocus(active,roster[state.currentTurn]?.id)];
    return {...state,...phaseLayout(first),phaseIndex:0,phases:slots,combatants:roster,
      currentTurn:phaseFocus(roster,focus?.id),
      positions:phasePositions(active,state.positions,first.positions),
      terrainExtras:{...state.terrainExtras,cover:first.terrainExtras?.cover||[]}};
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={inPhase,savedRoster,mergeRoster,dropPhase,phaseLayout,phasePositions,startAtFirst,gridSteps,revealFogCells,translatedCell,planGroupStep,createHistory,combinedFogPath,cellContours};return;}
  const el = id => document.getElementById(id);
  const svg = el('battleMap'), viewport = el('mapViewport');
  if (!svg || !viewport) return;
  const NS = 'http://www.w3.org/2000/svg';
  const positions = new Map(), terrain=new Set(), groupSelection=new Set();
  const dungeonGeometry=window.RPGDungeon;let dungeon=dungeonGeometry.clean(),sightCache='',roomCache='',rooms=[],sealedSegments=[],sightView={rooms:[],previews:[]},dynamicVisible=null,dungeonDraft=null;
  const fog=new Set(); let fogAll=false,baseMarkers=null;
  // Optional fields only: old scenarios retain their original appearance.
  const fogStyle={tone:0,opacity:100,autoReveal:true};
  let preparingScene=new URLSearchParams(location.search).get('mode')==='prepare';
  const camera={x:0,y:0};
  let tool='move';
  const rules=window.AdvancedCombat;
  const settings = { type: 'square', cols: 16, rows: 12, size: 48, meters: 1.5, zoom: 1 };
  let image = null, align = false, selected = null, rangeSelected = false, drag = null, lastMove = '', loadVersion = 0;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const number = (id, fallback, min, max, integer = false) => {
    const raw = el(id).value.trim();
    const n = raw === '' ? fallback : Number(raw);
    const result = clamp(Number.isFinite(n) ? n : fallback, min, max);
    return integer ? Math.round(result) : result;
  };
  const history=createHistory(40);let historyGesture=null,historyContext='',restoringHistory=false;
  function historyKey(){return JSON.stringify([round,settings.type,settings.cols,settings.rows,settings.size,settings.meters,combatants.map(c=>c.id).sort()]);}
  function historyState(){return structuredClone({positions:[...positions],terrain:[...terrain],fog:[...fog],fogAll,dungeon:dungeonGeometry.clean(dungeon),cover:window.AdvancedSpells?.snapshotCover()||[],manual:window.AdvancedDrawing?.snapshot()||[],spent:rules.movementSnapshot()});}
  function historyButtons(){const u=el('mapUndo'),r=el('mapRedo');if(u)u.disabled=!history.canUndo;if(r)r.disabled=!history.canRedo;}
  function clearHistory(){history.clear();historyGesture=null;historyContext=historyKey();historyButtons();}
  function checkHistory(){if(historyContext!==historyKey())clearHistory();}
  function recordHistory(before){if(restoringHistory)return;checkHistory();history.record(before,historyState());historyButtons();}
  function beginHistory(pointer){if(restoringHistory||historyGesture)return;checkHistory();historyGesture={pointer,before:historyState(),context:historyContext};}
  function endHistory(pointer){const g=historyGesture;if(!g||g.pointer!==pointer)return;queueMicrotask(()=>{if(historyGesture!==g)return;historyGesture=null;if(g.context===historyKey())recordHistory(g.before);else clearHistory();});}
  function stepHistory(redo=false){
    if(historyGesture||drag||window.AdvancedSpells?.isCasting())return;checkHistory();const state=history.step(redo);if(!state)return;
    restoringHistory=true;try{
      positions.clear();for(const [id,p] of state.positions)positions.set(id,p);
      terrain.clear();for(const k of state.terrain)terrain.add(k);
      fog.clear();for(const k of state.fog)fog.add(k);fogAll=state.fogAll;fogDirty=true;
      dungeon=dungeonGeometry.clean(state.dungeon);dungeonDraft=null;sightCache='';roomCache='';syncDungeonControls();
      rules.restoreMovement(state.spent);window.AdvancedSpells?.restoreCover(state.cover);window.AdvancedDrawing?.restore(state.manual);
      refreshTerrain();drawTokens();refreshDungeon();lastMove=redo?'Ação refeita.':'Ação desfeita.';updateStatus();
    }finally{restoringHistory=false;historyButtons();}
  }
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
      : { x: (col + .5 + ((row%2+2)%2) * .5) * s, y: (1 + row * 1.5) * s / Math.sqrt(3) };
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
  function steps(a,b){return gridSteps(a,b,settings.type);}
  const cellKey=p=>p.col+','+p.row;
  function routeCells(a,b,visit){
    const n=steps(a,b);
    if(!n)return;
    if(settings.type==='square'){
      for(let i=1;i<=n;i++)if(visit({col:Math.round(a.col+(b.col-a.col)*i/n),row:Math.round(a.row+(b.row-a.row)*i/n)})===false)return;
      return;
    }
    const axial=p=>({q:p.col-(p.row-(p.row%2))/2,r:p.row});
    const u=axial(a),v=axial(b),dirs=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
    let current=u;
    for(let i=1;i<=n;i++){
      const t=i/n, q=u.q+(v.q-u.q)*t, r=u.r+(v.r-u.r)*t;
      let best=null,bestError=Infinity;
      // Follow a shortest route near the straight line, but never leave the board at its staggered edges.
      for(const [dq,dr] of dirs){
        const next={q:current.q+dq,r:current.r+dr};
        const p={col:next.q+(next.r-(next.r%2))/2,row:next.r};
        if(!inside(p.col,p.row)||steps(p,b)!==n-i)continue;
        const x=next.q-q,y=next.r-r,error=x*x+y*y+(x+y)*(x+y);
        if(error<bestError){best={next,p};bestError=error;}
      }
      if(!best)throw new Error('Trajeto hexagonal inválido');
      current=best.next;if(visit(best.p)===false)return;
    }
  }
  function tokenWidth(id){return Math.max(1,Math.min(4,Number(combatants.find(c=>c.id===id)?.advancedSize)||1));}
  function footprint(id,p=positions.get(id)){
    if(!p)return [];
    const w=tokenWidth(id),cells=[];
    for(let dy=0;dy<w;dy++)for(let dx=0;dx<w;dx++)cells.push({col:p.col+dx,row:p.row+dy});
    return cells;
  }
  function fitsToken(id,p){return !!p&&inside(p.col,p.row)&&inside(p.col+tokenWidth(id)-1,p.row+tokenWidth(id)-1);}
  function tokenCenter(id,p=positions.get(id)){
    const cells=footprint(id,p);if(!cells.length)return null;
    const points=cells.map(c=>center(c.col,c.row));
    return {x:points.reduce((a,c)=>a+c.x,0)/points.length,y:points.reduce((a,c)=>a+c.y,0)/points.length};
  }
  function tokenDistance(id,p){return Math.min(...footprint(id).map(c=>steps(c,p)));}
  function stepDifficult(id,old,next){
    const previous=new Set(footprint(id,old).map(cellKey));
    return footprint(id,next).some(c=>!previous.has(cellKey(c))&&(terrain.has(cellKey(c))||window.AdvancedSpells?.areaDifficult(c,id)));
  }
  function movementCost(id,a,b){
    const n=steps(a,b), base=n*settings.meters;
    if(!n||rules.isFree()||rules.canMove(id,base))return {n,cost:base,difficult:0};
    let difficult=0,prev=a;
    routeCells(a,b,p=>{if(stepDifficult(id,prev,p))difficult++;prev=p;});
    return {n,cost:(n+difficult)*settings.meters,difficult};
  }
  function point(event) {
    const matrix=svg.getScreenCTM();
    return matrix ? new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()) : null;
  }
  function viewportSize(){return {w:Math.max(1,svg.clientWidth),h:Math.max(1,svg.clientHeight)};}
  function fitScale(){const v=viewportSize(),b=bounds();return Math.min(v.w/b.w,v.h/b.h)*.96;}
  function minZoom(){return Math.min(.01,fitScale()/4);}
  function fit() {
    const v=viewportSize(),b=bounds();
    settings.zoom=Math.min(4,fitScale());
    camera.x=(b.w-v.w/settings.zoom)/2;
    camera.y=(b.h-v.h/settings.zoom)/2;
    updateZoom();
  }
  function constrainCamera(){
    const v=viewportSize(),b=bounds(),w=v.w/settings.zoom,h=v.h/settings.zoom;
    // Keep at least a portion of the map reachable, including at overview scale.
    camera.x=clamp(camera.x,-w*.9,b.w-w*.1);
    camera.y=clamp(camera.y,-h*.9,b.h-h*.1);
  }
  function zoomTo(value,clientX,clientY){
    const rect=svg.getBoundingClientRect();
    const x=clientX===undefined?rect.width/2:clientX-rect.left;
    const y=clientY===undefined?rect.height/2:clientY-rect.top;
    const wx=camera.x+x/settings.zoom,wy=camera.y+y/settings.zoom;
    settings.zoom=clamp(value,minZoom(),4);
    camera.x=wx-x/settings.zoom;camera.y=wy-y/settings.zoom;
    updateZoom();
  }
  function updateZoom() {
    constrainCamera();
    const v=viewportSize(),w=v.w/settings.zoom,h=v.h/settings.zoom;
    svg.setAttribute('viewBox',[camera.x,camera.y,w,h].join(' '));
    el('mapZoom').min=Math.log10(minZoom());el('mapZoom').value=Math.log10(settings.zoom);
    const pct=settings.zoom*100;
    el('zoomLabel').textContent=(pct>=1?Math.round(pct):Number(pct.toPrecision(2)))+'%';
    el('gridPatternLines').setAttribute('stroke-width',Math.min(settings.size*.09,1/settings.zoom));
    el('gridLines').style.display=settings.size*settings.zoom<3?'none':'';
    updateClip();drawTerrain();drawMovementRange();
    window.dispatchEvent(new Event('advanced-map-view'));
  }
  function visibleRange(){
    const v=viewportSize(),s=settings.size,rowSize=settings.type==='hex'?s*Math.sqrt(3)/2:s;
    return {c0:Math.max(0,Math.floor(camera.x/s)-2),c1:Math.min(settings.cols-1,Math.ceil((camera.x+v.w/settings.zoom)/s)+2),r0:Math.max(0,Math.floor(camera.y/rowSize)-2),r1:Math.min(settings.rows-1,Math.ceil((camera.y+v.h/settings.zoom)/rowSize)+2)};
  }
  function updateClip(){
    const {w,h}=bounds(),s=settings.size,r=s/Math.sqrt(3);
    const rectangle='M0 0H'+w+'V'+h+'H0Z';
    if(settings.type==='square'||s*settings.zoom<3){el('mapClipShape').setAttribute('d',rectangle);return;}
    // Exact hex edges at playable zoom; only visible perimeter cells are generated.
    const {c0,c1,r0,r1}=visibleRange(),paths=[];
    if(settings.cols>2&&settings.rows>2)paths.push('M'+s+' '+r+'H'+((settings.cols-.5)*s)+'V'+(h-r)+'H'+s+'Z');
    for(let row=r0;row<=r1;row++){
      if(row===0||row===settings.rows-1||settings.cols<=2){
        for(let col=c0;col<=c1;col++)paths.push(shape(col,row));
      }else{
        if(c0===0)paths.push(shape(0,row));
        if(c1===settings.cols-1)paths.push(shape(settings.cols-1,row));
        // Two-row boards have no interior; all cells above are perimeter.
      }
    }
    el('mapClipShape').setAttribute('d',paths.join(' '));
  }
  function drawTerrain(){
    const {c0,c1,r0,r1}=visibleRange(),paths=[];
    for(const key of terrain){
      const [col,row]=key.split(',').map(Number);
      if(inside(col,row))paths.push(shape(col,row));
    }
    const d=paths.join(' ');
    el('terrainFill').setAttribute('d',d);el('terrainTexture').setAttribute('d',d);
    el('terrainCount').textContent=terrain.size+' células difíceis';
    el('terrainClear').disabled=!terrain.size;
  }
  let fogDirty=true, fogGeometry='';
  function updateFogStyle(){
    const layer=el('fogLayer');if(!layer)return;
    const shade=Math.round(fogStyle.tone*2.55),hex=shade.toString(16).padStart(2,'0');
    const color='#'+hex.repeat(3);
    layer.setAttribute('fill',color);
    layer.setAttribute('opacity',String(.35*fogStyle.opacity/100));
    layer.setAttribute('data-fog-tone',String(fogStyle.tone));
    layer.setAttribute('data-fog-opacity',String(fogStyle.opacity));
    for(const [id,key] of [['fogTone','tone'],['fogOpacity','opacity']]){
      if(el(id))el(id).value=fogStyle[key];
      if(el(id+'Value'))el(id+'Value').textContent=fogStyle[key]+'%';
    }
    if(el('fogAutoReveal'))el('fogAutoReveal').checked=fogStyle.autoReveal;
  }
  function revealNear(id,p=positions.get(id)){
    if(dungeon.enabled||preparingScene||!fogStyle.autoReveal||!combatants.some(c=>c.id===id&&c.type==='player'&&!c.dead&&Number(c.hpCur)>0))return;
    if(revealFogCells(fog,fogAll,footprint(id,p),settings))fogDirty=true;
  }
  function dungeonPoint(p){return {x:p.x/settings.size,y:p.y/settings.size};}
  function worldPoint(p){return {x:p.x*settings.size,y:p.y*settings.size};}
  function dungeonFacing(id,from,to){if(!dungeon.enabled||!from||!to)return;const a=tokenCenter(id,from),b=tokenCenter(id,to);if(a&&b&&Math.hypot(a.x-b.x,a.y-b.y)>1e-7)dungeon.facing[id]=Math.atan2(b.y-a.y,b.x-a.x);}
  function blockedStep(id,from,to){if(!dungeon.enabled||preparingScene)return false;const a=footprint(id,from),b=footprint(id,to);return a.some((p,i)=>dungeonGeometry.blocked(dungeonPoint(center(p.col,p.row)),dungeonPoint(center(b[i].col,b[i].row)),sealedSegments));}
  function livingPlayer(c){return c.type==='player'&&!c.dead&&Number(c.hpCur)>0&&!(c.conditions||[]).includes('Cego')&&!(c.conditions||[]).includes('Inconsciente');}
  function refreshDungeonSight(){
    const b=bounds(),players=combatants.filter(c=>livingPlayer(c)&&positions.has(c.id));
    const topologyKey=JSON.stringify([b.w/settings.size,b.h/settings.size,dungeon.segments.map(s=>[s.id,s.kind,s.a,s.b,s.open])]);
    if(dungeon.enabled&&topologyKey!==roomCache){roomCache=topologyKey;sealedSegments=dungeonGeometry.sealSegments(b.w/settings.size,b.h/settings.size,dungeon.segments);rooms=dungeonGeometry.roomTopology(b.w/settings.size,b.h/settings.size,sealedSegments);}
    const key=JSON.stringify([dungeon.enabled,dungeon.range,dungeon.segments,settings.type,settings.cols,settings.rows,settings.size,settings.meters,b,players.map(c=>[c.id,tokenCenter(c.id)])]);
    if(key===sightCache)return;sightCache=key;
    sightView=dungeon.enabled?dungeonGeometry.roomVisibility(rooms,players.map(c=>dungeonPoint(tokenCenter(c.id))),sealedSegments,dungeon.range/settings.meters,1.5/settings.meters):{rooms:[],previews:[]};
    dynamicVisible=null;
    if(dungeon.enabled){
      dynamicVisible=new Set();
      // Only inspect rows/cells intersecting the visible room or preview bounds.
      // Guard against pathological grids rather than freezing the editor.
      const polygons=[...sightView.rooms.map(r=>r.poly),...sightView.previews];
      const candidates=new Set();let overflow=false;
      for(const poly of polygons){if(!poly.length)continue;
        const xs=poly.map(p=>p.x),ys=poly.map(p=>p.y);
        const loC=Math.max(0,Math.floor(Math.min(...xs))-1),hiC=Math.min(settings.cols-1,Math.ceil(Math.max(...xs))+1);
        const scale=settings.type==='hex'?Math.sqrt(3)/1.5:1;
        const loR=Math.max(0,Math.floor(Math.min(...ys)*scale)-2),hiR=Math.min(settings.rows-1,Math.ceil(Math.max(...ys)*scale)+2);
        if((hiC-loC+1)*(hiR-loR+1)>200000){overflow=true;break;}
        for(let row=loR;row<=hiR&&!overflow;row++)for(let col=loC;col<=hiC;col++){candidates.add(col+','+row);if(candidates.size>200000){overflow=true;break;}}
        if(overflow)break;
      }
      if(!overflow)for(const key of candidates){const [col,row]=key.split(',').map(Number);if(dungeonGeometry.visibleIn(sightView,dungeonPoint(center(col,row))))dynamicVisible.add(key);}
      // Always reveal the occupied footprint itself (unless the manual brush covers it).
      for(const c of players)for(const p of footprint(c.id))dynamicVisible.add(cellKey(p));
      // With no walls and a player on the map there is no dynamic restriction.
      if(!dungeon.segments.length&&players.length)dynamicVisible=null;
    }
    fogDirty=true;
  }
  function drawDungeonEditor(){const layer=el('dungeonEditor');if(!layer)return;layer.replaceChildren();if(!dungeon.enabled&&baseMarkers===null)return;const editing=['wall','door','doorToggle','wallErase','facing'].includes(tool);if(el('dungeonShow').checked||editing){for(const s of dungeon.segments){const a=worldPoint(s.a),b=worldPoint(s.b);layer.append(node('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:s.kind==='wall'?'#f1b95f':s.open?'#64d99c':'#63b9ff','stroke-width':3,'stroke-dasharray':s.open?'6 4':'none','stroke-linecap':'round','vector-effect':'non-scaling-stroke'}));}if(dungeonDraft){const snapped=tool==='door'?dungeonGeometry.snapDoor(dungeon.segments,{a:dungeonDraft.a,b:dungeonDraft.b}):dungeonDraft;const a=worldPoint((snapped||dungeonDraft).a),b=worldPoint((snapped||dungeonDraft).b);layer.append(node('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:tool==='door'?(snapped?'#63b9ff':'#d87878'):'#f1b95f','stroke-width':3,'stroke-dasharray':'5 3','vector-effect':'non-scaling-stroke'}));}}
    if(tool==='doorToggle'){for(const s of dungeon.segments){if(s.kind!=='door'||!doorAvailable(s))continue;const a=worldPoint(s.a),b=worldPoint(s.b);layer.append(node('circle',{cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,r:Math.min(settings.size*.22,8/settings.zoom),fill:'#62df91',stroke:'#123b24','stroke-width':2,'vector-effect':'non-scaling-stroke'}));}}
  }
  function refreshDungeon(){sightCache='';drawFog();drawDungeonEditor();drawMovementRange();el('dungeonCount').textContent=dungeon.segments.length+' segmentos · '+rooms.length+' região(ões)';}
  function doorAvailable(door){return preparingScene||combatants.some(c=>livingPlayer(c)&&positions.has(c.id)&&footprint(c.id).some(cell=>dungeonGeometry.doorNear(dungeonPoint(center(cell.col,cell.row)),door,sealedSegments,1.5/settings.meters)));}
  function toggleDungeonDoor(door){if(!doorAvailable(door)){toastDungeon('Aproxime um jogador a até 1,5 m da porta.');return false;}if(!confirm(door.open?'Fechar esta porta?':'Abrir esta porta?'))return false;door.open=!door.open;refreshDungeon();return true;}
  function nearestSegment(p,doorsOnly=false){const tolerance=Math.min(.5,Math.max(.025,10/settings.zoom/settings.size));let hit=null,dist=tolerance;for(const s of dungeon.segments){if(doorsOnly&&s.kind!=='door')continue;const d=dungeonGeometry.distanceToSegment(p,s);if(d<=dist){hit=s;dist=d;}}return hit;}
  function snapDungeon(p){
    const b=bounds(),w=b.w/settings.size,h=b.h/settings.size,q=dungeonPoint({x:clamp(p.x,0,b.w),y:clamp(p.y,0,b.h)}),t=Math.min(.35,9/settings.zoom/settings.size);
    // Board edges and existing endpoints close rooms, even when a hand-drawn line is slightly short.
    const edge={x:q.x<t?0:w-q.x<t?w:q.x,y:q.y<t?0:h-q.y<t?h:q.y};
    let best=edge,d=t;
    for(const s of dungeon.segments)for(const v of [s.a,s.b]){const n=Math.hypot(v.x-q.x,v.y-q.y);if(n<d){best=v;d=n;}}
    if(best===edge&&edge.x===q.x&&edge.y===q.y&&tool==='wall'){
      for(const s of dungeon.segments){const dx=s.b.x-s.a.x,dy=s.b.y-s.a.y,u=clamp(((q.x-s.a.x)*dx+(q.y-s.a.y)*dy)/(dx*dx+dy*dy),0,1),v={x:s.a.x+u*dx,y:s.a.y+u*dy},n=Math.hypot(v.x-q.x,v.y-q.y);if(n<d){best=v;d=n;}}
    }
    return {...best};
  }
  function syncDungeonControls(){el('dungeonEnabled').checked=dungeon.enabled;el('dungeonRange').value=dungeon.range;el('dungeonCount').textContent=dungeon.segments.length+' segmentos';}
  function drawFog(){
    refreshDungeonSight();
    const layer=el('fogLayer'); if(!layer)return;
    const geometry=[settings.type,settings.cols,settings.rows,settings.size].join(':');
    if(fogDirty||geometry!==fogGeometry){
    const d=combinedFogPath(settings,fog,fogAll,dynamicVisible,shape,bounds);if(layer.getAttribute('d')!==d)layer.setAttribute('d',d);
    fogDirty=false;fogGeometry=geometry;
    const hint=el('dungeonFogStatus');if(hint){const count=dynamicVisible===null?settings.cols*settings.rows:dynamicVisible.size;let covered=0;if(dynamicVisible!==null){for(const k of dynamicVisible)if(fogAll!==fog.has(k))covered++;}hint.textContent=dungeon.enabled?count+' células na visão'+(covered?' · '+covered+' cobertas pela FOG manual':'')+(count===0?' · Nenhum jogador em região visível':''):'';}}
    for(const token of el('mapTokens').children){const id=token.getAttribute('data-id');if(id){const own=combatants.some(c=>c.id===id&&livingPlayer(c)),cells=footprint(id),inSight=dynamicVisible===null||own||cells.length>0&&cells.every(p=>dynamicVisible.has(cellKey(p)));const hidden=String(!inSight||cells.some(p=>fogAll!==fog.has(cellKey(p))));if(token.getAttribute('data-fog-hidden')!==hidden)token.setAttribute('data-fog-hidden',hidden);}else if(token.localName==='text'){token.setAttribute('data-fog-hidden',String(dungeon.enabled));}}
  }
  function drawBaseLandmarks(){
    const layer=el('baseMapLandmarks'),size=settings.size;
    if(!layer)return;
    layer.replaceChildren();
    for(const mark of baseMarkers||[]){
      if(!inside(mark.x,mark.y))continue;
      const p=center(mark.x,mark.y),group=node('g');
      const title=node('title');title.textContent=mark.name;
      if(mark.kind==='chest')group.append(node('rect',{x:p.x-size*.16,y:p.y-size*.12,width:size*.32,height:size*.24,rx:size*.045,fill:'#7e5226',stroke:'#ffe0a7','stroke-width':1}));
      else group.append(node('circle',{cx:p.x,cy:p.y,r:size*.13,fill:mark.kind==='npc'?'#85668c':'#326373',stroke:'#fff','stroke-width':1}));
      const label=node('text',{x:p.x,y:p.y+size*.26,'text-anchor':'middle','font-size':size*.19,fill:'#fff',stroke:'#171717','stroke-width':size*.03,'paint-order':'stroke'});
      label.textContent=mark.name;
      group.append(title,label);layer.append(group);
    }
  }
  function drawGrid() {
    ensureGridFits();
    const {w,h}=bounds(),s=settings.size;
    set(el('mapPaper'),{x:0,y:0,width:w,height:h});
    set(el('gridLines'),{x:0,y:0,width:w,height:h});
    const pattern=el('gridPattern'),line=el('gridPatternLines');
    if(settings.type==='square'){
      set(pattern,{width:s,height:s});
      line.setAttribute('d','M0 '+s+'V0H'+s);
    }else{
      set(pattern,{width:s,height:Math.sqrt(3)*s});
      const cells=[];
      // Constant-size repeating tile; independent of map dimensions.
      for(let row=-2;row<=3;row++)for(let col=-2;col<=2;col++)cells.push(shape(col,row));
      line.setAttribute('d',cells.join(' '));
    }
    line.setAttribute('stroke',el('gridColor').value==='light'?'#fff':'#34302b');
    el('mapTarget').setAttribute('d','');
    for(const key of terrain){const [col,row]=key.split(',').map(Number);if(!inside(col,row))terrain.delete(key);}
    updateZoom();
    drawFog();
    drawImage();
    drawBaseLandmarks();
    syncPositions();
    drawTokens();
  }
  function ensureGridFits(){
    const largest=Math.max(1,...combatants.map(c=>tokenWidth(c.id)));
    if(settings.cols>=largest&&settings.rows>=largest)return false;
    settings.cols=Math.max(settings.cols,largest);settings.rows=Math.max(settings.rows,largest);
    el('gridCols').value=settings.cols;el('gridRows').value=settings.rows;return true;
  }
  function syncPositions() {
    const ids=new Set(combatants.map(c=>c.id));
    for(const id of positions.keys())if(!ids.has(id))positions.delete(id);
    for(const id of groupSelection)if(!ids.has(id))groupSelection.delete(id);
    if(selected&&!ids.has(selected)){selected=null;rangeSelected=false;lastMove='';}
    const occupied=new Set();
    for(const [id,p] of positions){
      const w=tokenWidth(id);
      p.col=clamp(p.col,0,settings.cols-w);p.row=clamp(p.row,0,settings.rows-w);
      footprint(id,p).forEach(c=>occupied.add(cellKey(c)));
    }
    for(const c of combatants)if(!positions.has(c.id)){
      let p=null;const w=tokenWidth(c.id),v=viewportSize();
      // Prefer the visible center; search outward for the first free full footprint.
      const b=bounds(),left=clamp(camera.x,0,b.w),right=clamp(camera.x+v.w/settings.zoom,0,b.w),top=clamp(camera.y,0,b.h),bottom=clamp(camera.y+v.h/settings.zoom,0,b.h);
      const cx=(left+right)/2,cy=(top+bottom)/2;
      const middle=cellAt(cx,cy)||{col:Math.floor(settings.cols/2),row:Math.floor(settings.rows/2)};
      const base={col:clamp(middle.col-Math.floor(w/2),0,settings.cols-w),row:clamp(middle.row-Math.floor(w/2),0,settings.rows-w)};
      const free=(col,row)=>col>=0&&row>=0&&col<=settings.cols-w&&row<=settings.rows-w&&footprint(c.id,{col,row}).every(q=>!occupied.has(cellKey(q)));
      const limit=Math.min(Math.max(settings.cols,settings.rows),occupied.size*w+1);
      outer:for(let d=0;d<=limit;d++){
        for(let dy=-d;dy<=d;dy++)for(const dx of Math.abs(dy)===d?Array.from({length:2*d+1},(_,i)=>i-d):[-d,d]){
          if(free(base.col+dx,base.row+dy)){p={col:base.col+dx,row:base.row+dy};break outer;}
        }
      }
      p=p||base;positions.set(c.id,p);footprint(c.id,p).forEach(q=>occupied.add(cellKey(q)));
    }
  }
  function updateStatus() {
    const c=combatants.find(c=>c.id===selected), p=positions.get(selected);
    el('mapStatus').textContent=tool==='door'?'Arraste perto de uma parede amarela; a porta se encaixa automaticamente.':tool==='wall'?'Arraste uma linha reta sobre a imagem; os extremos próximos se encaixam.':tool==='doorToggle'?'Clique em uma porta: um jogador deve estar a até 1,5 m para abrir ou fechar.':tool==='wallErase'?'Clique em um segmento para removê-lo.':tool==='facing'?'Selecione um token antes de ativar a ferramenta e clique na direção desejada.':tool==='group'?(groupSelection.size?groupSelection.size+' combatente(s) selecionado(s) · Arraste um selecionado para mover o grupo. '+lastMove:'Arraste uma caixa para selecionar combatentes. Shift adiciona à seleção.'):tool==='manual'?'Arraste no mapa para medir ou desenhar uma área. Esc cancela.':align?'Modo alinhamento: arraste a imagem; as fichas e o grid ficam fixos.':tool==='hand'?'Modo mão: arraste para navegar pelo mapa.':tool==='paint'||tool==='erase'?(tool==='paint'?'Pintar terreno difícil':'Apagar terreno difícil')+' · Clique e arraste sobre as células.':
      c&&p?c.name+' · Coluna '+(p.col+1)+', linha '+(p.row+1)+' · '+rules.fmt(rules.remaining(c.id))+'/'+rules.fmt(rules.maxSpeed(c.id))+' m restantes'+(lastMove?' · '+lastMove:' · Clique em uma célula para mover.'):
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
    let clipIndex=0;
    const groups=[...grouped.values()].sort((a,b)=>Math.max(...b.map(c=>tokenWidth(c.id)))-Math.max(...a.map(c=>tokenWidth(c.id))));
    for(const group of groups){
      const ordered=[...group].sort((a,b)=>tokenWidth(b.id)-tokenWidth(a.id)||Number(a.id===selected)-Number(b.id===selected));
      ordered.forEach((c,i)=>{
        const p=positions.get(c.id),mid=tokenCenter(c.id,p),s=settings.size,size=tokenWidth(c.id);
        const count=ordered.filter(x=>tokenWidth(x.id)===1).length,smallIndex=ordered.slice(0,i).filter(x=>tokenWidth(x.id)===1).length;
        const shown=Math.min(Math.max(count,1),8),angle=2*Math.PI*(smallIndex%8)/shown;
        const tiny=c.advancedSizeName==='Miúdo',offset=size===1&&count>1?s*.23:0;
        const radius=size===1?(tiny?s*.23:count<=1?s*.43:count<=4?s*.20:s*.14):s*size*.46;
        const x=mid.x+Math.cos(angle)*offset,y=mid.y+Math.sin(angle)*offset;
        const g=node('g',{class:'map-token'+(c.dead?' dead':'')+(combatants[currentTurn]?.id===c.id?' active':'')+(c.id===selected?' selected':'')+(groupSelection.has(c.id)?' group-selected':''),'data-id':c.id,transform:'translate('+x+' '+y+')',tabindex:0,role:'button','aria-label':c.name+'; '+(c.advancedSizeName||'Médio')+'; HP '+c.hpCur+'/'+c.hpMax});
        const color=getCombatantColor(c),fill=/^#[0-9a-f]{3,8}$/i.test(color)?color:({player:'#4a9c2e',monster:'#c05050',neutral:'#2a5080'}[c.type]||'#655a44');
        const title=node('title');title.textContent=c.name+' — '+(c.advancedSizeName||'Médio')+' — HP '+c.hpCur+'/'+c.hpMax;
        g.append(title);
        // Visual shape is independent of the mechanical footprint (square or hex).
        const kind='circle',attrs={r:radius},w=radius*2,h=radius*2,ix=-radius,iy=-radius;
        g.append(node(kind,{...attrs,fill,class:'token-ring'}));
        const portraitId=combatantPortrait(c),portrait=window.TrackerPortraits?.get(portraitId);
        const label=node('text',{'font-size':Math.max(7,radius*.9)});label.textContent=(c.name.trim()[0]||'?').toUpperCase();g.append(label);
        if(portrait){
          const clipId='token-portrait-clip-'+(++clipIndex),clip=node('clipPath',{id:clipId});
          clip.append(node(kind,attrs));g.append(clip);
          const pic=node('image',{href:portrait,x:ix,y:iy,width:w,height:h,preserveAspectRatio:'xMidYMid slice','clip-path':'url(#'+clipId+')','pointer-events':'none'});
          g.append(pic);
          g.append(node(kind,{...attrs,fill:'none',class:'token-ring token-outline','pointer-events':'none'}));
        }else{
          if(portraitId)window.TrackerPortraits?.read(portraitId);
        }
        layer.append(g);
      });
      if(group.length>1){
        const p=positions.get(group[0].id),mid=center(p.col,p.row);
        const t=node('text',{x:mid.x+settings.size*.34,y:mid.y-settings.size*.31,'font-size':Math.max(8,settings.size*.2),fill:'#fff',stroke:'#222','stroke-width':2,'paint-order':'stroke','pointer-events':'none','font-weight':'bold'});
        t.textContent='×'+group.length;layer.append(t);
      }
    }
    [...document.querySelectorAll('#combatantList .c-card')].forEach((card,i)=>{
      const c=combatants[i];if(!c)return;
      card.classList.toggle('map-selected',c.id===selected||groupSelection.has(c.id));
      const avatar=card.querySelector('.c-avatar');
      if(avatar){avatar.title='Selecionar ficha no mapa';avatar.setAttribute('role','button');avatar.setAttribute('tabindex','0');avatar.setAttribute('aria-label','Selecionar '+c.name+' no mapa');}
    });
    drawFog();drawDungeonEditor();updateStatus();drawMovementRange();
    window.dispatchEvent(new Event('advanced-map-tokens'));
  }
  function neighbors(p){
    if(settings.type==='square')return [-1,0,1].flatMap(dy=>[-1,0,1].filter(dx=>dx||dy).map(dx=>({col:p.col+dx,row:p.row+dy})));
    const q=p.col-(p.row-(p.row%2))/2;
    return [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]].map(([dq,dr])=>{const row=p.row+dr;return {col:q+dq+(row-(row%2))/2,row};});
  }
  // Dijkstra in integral cell costs: one normal step, two for difficult terrain.
  function reachable(id){
    const start=positions.get(id),c=combatants.find(c=>c.id===id);
    if(!start||!c||c.dead||Number(c.hpCur)<=0||rules.isFree())return null;
    const budget=Math.floor(rules.remaining(id)/settings.meters+1e-8);
    if(budget>100)return null;
    const costs=new Map([[cellKey(start),0]]),parents=new Map(),buckets=Array.from({length:budget+1},()=>[]);buckets[0].push(start);
    for(let cost=0;cost<=budget;cost++)for(const at of buckets[cost]){
      if(costs.get(cellKey(at))!==cost)continue;
      for(const next of neighbors(at)){
        if(!fitsToken(id,next)||blockedStep(id,at,next))continue;
        const nc=cost+(stepDifficult(id,at,next)?2:1),k=cellKey(next);
        if(nc>budget||nc>=(costs.get(k)??Infinity))continue;
        costs.set(k,nc);parents.set(k,at);buckets[nc].push(next);
        if(costs.size>15000)return null;
      }
    }
    return {costs,parents,start};
  }
  function drawMovementRange(){
    const root=el('movementRange');if(!root)return;root.replaceChildren();
    if(!selected||!rangeSelected||tool!=='move'||align||window.AdvancedSpells?.isCasting()||window.AdvancedSpells?.isPainting())return;
    const reach=reachable(selected);if(!reach)return;
    const v=visibleRange(),paths=[];
    for(const k of reach.costs.keys()){const [col,row]=k.split(',').map(Number);if(inside(col,row))paths.push(shape(col,row));}
    if(paths.length)root.append(node('path',{d:paths.join(' '),fill:'#4a9c2e','fill-opacity':.13,stroke:'#388442','stroke-opacity':.75,'stroke-width':Math.max(.75,settings.size*.025)}));
  }
  function paintManual(p,erase){
    if(!p||!inside(p.col,p.row))return;if(erase)terrain.delete(cellKey(p));else terrain.add(cellKey(p));
  }
  function refreshTerrain(){drawTerrain();drawMovementRange();}
  function select(id,showRange=false) {
    if(!combatants.some(c=>c.id===id))return;
    groupSelection.clear();
    if(selected!==id)lastMove='';
    selected=id;rangeSelected=showRange;drawTokens();
  }
  function deselect(){
    if(!selected&&!rangeSelected&&!groupSelection.size)return;
    groupSelection.clear();selected=null;rangeSelected=false;lastMove='';target(null);drawTokens();
  }
  function clickDestination(id,cell){
    if(!id||!cell||!fitsToken(id,cell)){deselect();return;}
    const reach=reachable(id),old=positions.get(id);
    if(!old){deselect();return;}
    // Do not attempt a move when a click is outside the available movement area.
    if(!rules.isFree()&&(reach?!reach.costs.has(cellKey(cell)):Boolean(rules.canMove(id,movementCost(id,old,cell).cost)))){deselect();return;}
    move(id,cell);
  }
  function move(id,p) {
    const old=positions.get(id);if(!old||!p)return;
    if(!fitsToken(id,p)){lastMove='A criatura não cabe nessa posição.';drawTokens();return;}
    let {n,cost,difficult}=movementCost(id,old,p);
    const reach=reachable(id),units=reach?.costs.get(cellKey(p)),trail=[];
    if(units!==undefined){let count=0,at=p;while(cellKey(at)!==cellKey(old)){trail.push(at);at=reach.parents.get(cellKey(at));if(!at)break;count++;}n=count;cost=units*settings.meters;difficult=units-count;}
    if(dungeon.enabled&&!preparingScene){let prev=old,blocked=false;const check=next=>{if(blockedStep(id,prev,next)){blocked=true;return false;}prev=next;return true;};if(trail.length){for(const step of [...trail].reverse())if(!check(step))break;}else if(steps(old,p)>2000)blocked=true;else routeCells(old,p,check);if(blocked){lastMove='Parede ou porta fechada bloqueia o trajeto.';drawTokens();return;}}
    selected=id;
    const blocked=rules.canMove(id,cost);
    if(blocked){lastMove=blocked;drawTokens();return;}
    dungeonFacing(id,trail.length>1?trail[1]:old,p);positions.set(id,{col:p.col,row:p.row});
    if(trail.length)for(const step of trail)revealNear(id,step);
    else if(steps(old,p)<=2000)routeCells(old,p,step=>revealNear(id,step));
    revealNear(id);
    rules.consume(id,cost);
    lastMove=n+' célula'+(n===1?'':'s')+' / '+rules.fmt(cost)+' m'+(rules.isFree()?' (reposicionamento livre)':' gastos')+(difficult?' · '+difficult+' célula(s) de terreno difícil':'');
    drawTokens();
  }
  // A gesture is a sequence of steps, not a teleport to its final pointer position.
  function walkSegment(state,p){
    if(!p||!positions.has(state.id))return;
    const old=positions.get(state.id);
    if(cellKey(old)===cellKey(p))return;
    let blocked='';
    routeCells(old,p,next=>{
      if(!fitsToken(state.id,next)){blocked='A criatura não cabe nessa posição.';return false;}
      if(blockedStep(state.id,positions.get(state.id),next)){blocked='Parede ou porta fechada bloqueia o trajeto.';return false;}
      const difficult=stepDifficult(state.id,positions.get(state.id),next)&&!rules.isFree();
      const cost=settings.meters*(difficult?2:1);
      blocked=rules.canMove(state.id,cost);
      if(blocked)return false;
      dungeonFacing(state.id,positions.get(state.id),next);positions.set(state.id,{col:next.col,row:next.row});
      revealNear(state.id);
      rules.consume(state.id,cost);
      state.cells++;state.cost+=rules.isFree()?0:cost;
      if(difficult)state.difficult++;
      return true;
    });
    selected=state.id;
    lastMove=state.cells+' célula(s) no trajeto · '+rules.fmt(state.cost)+' m gastos'+(state.difficult?' · '+state.difficult+' difícil(is)':'')+(blocked?' · '+blocked:'');
    drawTokens();
    const path=el('mapTarget');
    set(path,{d:shape(p.col,p.row),fill:blocked?'#c0392b':'#d4a843',stroke:blocked?'#a02828':'#9b6913'});
  }
  function selectBox(start,end,add=false,clickId=null){
    if(!add)groupSelection.clear();
    if(clickId&&positions.has(clickId)){if(add&&groupSelection.has(clickId))groupSelection.delete(clickId);else groupSelection.add(clickId);}
    else {
      const x0=Math.min(start.x,end.x),x1=Math.max(start.x,end.x),y0=Math.min(start.y,end.y),y1=Math.max(start.y,end.y);
      for(const [id,p] of positions){
        if(footprint(id,p).some(cell=>{const c=center(cell.col,cell.row);return c.x>=x0&&c.x<=x1&&c.y>=y0&&c.y<=y1;}))groupSelection.add(id);
      }
    }
    selected=null;rangeSelected=false;lastMove='';drawTokens();
  }
  function drawBox(a,b){
    const rect=el('groupMarquee');if(!rect)return;
    set(rect,{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(b.x-a.x),height:Math.abs(b.y-a.y),visibility:'visible'});
  }
  function clearBox(){el('groupMarquee')?.setAttribute('visibility','hidden');}
  function walkGroup(state,p){
    if(!p||!positions.has(state.id)||!groupSelection.size)return;
    const old=positions.get(state.id);
    if(cellKey(old)===cellKey(p))return;
    // Guard against enormous jumps at extreme overview zoom.
    if(steps(old,p)>2000){lastMove='Aproxime o zoom para mover o grupo.';updateStatus();return;}
    let blocked='',changed=false;
    routeCells(old,p,next=>{
      const anchor=positions.get(state.id),members=[...groupSelection].filter(id=>positions.has(id)).map(id=>[id,positions.get(id)]);
      const result=planGroupStep(members,anchor,next,settings.type,(id,from,to)=>{
        if(!fitsToken(id,to))return {blocked:'A formação não cabe no mapa.'};
        if(blockedStep(id,from,to))return {blocked:'Parede ou porta fechada bloqueia a formação.'};
        const cost=settings.meters*steps(from,to)*(stepDifficult(id,from,to)&&!rules.isFree()?2:1);
        const reason=rules.canMove(id,cost);
        return {cost,blocked:reason?(combatants.find(c=>c.id===id)?.name||'Combatente')+': '+reason:''};
      });
      if(result.blocked){blocked=result.blocked;return false;}
      for(const m of result.plan){dungeonFacing(m.id,positions.get(m.id),m.next);positions.set(m.id,m.next);}
      for(const m of result.plan)revealNear(m.id);
      if(rules.consumeBatch)rules.consumeBatch(result.plan);else for(const m of result.plan)rules.consume(m.id,m.cost);
      state.cells++;changed=true;return true;
    });
    lastMove=state.cells+' célula(s) em formação'+(rules.isFree()?' · reposicionamento livre':' · deslocamento individual')+(blocked?' · '+blocked:'');
    if(changed)drawTokens();else updateStatus();
  }
  function samples(event){
    const coalesced=typeof event.getCoalescedEvents==='function'?event.getCoalescedEvents():[];
    return coalesced.length?[...coalesced,event]:[event];
  }
  function tracePointer(state,event){
    if(state.kind==='paint'&&state.touchPending){paintCell(state.last,null);state.touchPending=false;}
    for(const sample of samples(event)){
      const p=point(sample),cell=p&&cellAt(p.x-(state.grabX||0),p.y-(state.grabY||0));
      if(!cell){if(state.kind==='paint')state.last=null;continue;}
      if(state.kind==='paint'){
        if(!state.last||cellKey(cell)!==cellKey(state.last))paintCell(cell,state.last);
        state.last=cell;
      }else if(state.kind==='token'){
        if(!state.last||cellKey(state.last)!==cellKey(cell)){walkSegment(state,cell);state.last=cell;}
      }
    }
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
    if(align)setTool('move',true);
    el('mapAlign').setAttribute('aria-pressed',String(align));
    svg.classList.toggle('aligning',align);
    updateStatus();
  }
  function fitGridToImage(){
    if(!image)return;
    const s=settings.size,iw=image.w*image.scale,ih=image.h*image.scale;
    const rows=settings.type==='square'?Math.ceil(ih/s):Math.ceil(Math.max(0,(ih*Math.sqrt(3)/s-2)/1.5))+1;
    const cols=Math.ceil(iw/s-(settings.type==='hex'&&rows>1?.5:0));
    settings.cols=Math.max(1,cols);settings.rows=Math.max(1,rows);
    image.x=0;image.y=0;ensureGridFits();el('gridCols').value=settings.cols;el('gridRows').value=settings.rows;
    drawGrid();fit();
  }
  el('imageFitGrid').addEventListener('click',fitGridToImage);
  function imageControls() {
    for(const id of ['mapAlign','imageScale','imageX','imageY','mapRemove','imageFitGrid'])el(id).disabled=!image;
  }
  async function importMapImage(event){
    const keepGrid=event.target.id==='phaseFile';
    const file=event.target.files[0];event.target.value='';
    if(!file)return;
    if(file.size>24*1024*1024){alert('Imagem acima de 24 MB.');return;}
    const version=++loadVersion;
    window.dispatchEvent(new CustomEvent('advanced-image-loading',{detail:true}));
    // Let the browser decode the actual image rather than requiring a PNG signature.
    const url=URL.createObjectURL(file), img=new Image();
    img.src=url;
    try{
      await img.decode();
      if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>64000000)throw new Error('Imagem sem dimensões válidas ou acima de 64 megapixels');
    }catch(e){
      URL.revokeObjectURL(url);
      if(version===loadVersion)alert('Não foi possível abrir esta imagem. Verifique se o arquivo é válido e se o navegador suporta seu formato.');
      return;
    }finally{
      if(version===loadVersion)window.dispatchEvent(new CustomEvent('advanced-image-loading',{detail:false}));
    }
    if(version!==loadVersion){URL.revokeObjectURL(url);return;}
    const previous=image;
    if(image)URL.revokeObjectURL(image.url);
    const {w,h}=bounds();
    image={url,blob:file,w:img.naturalWidth,h:img.naturalHeight,x:0,y:0,scale:clamp(Math.min(w/img.naturalWidth,h/img.naturalHeight),.01,10)};
    // Match the framing of the previous drawing, even if the resolution changed.
    if(keepGrid&&previous&&Math.abs((image.w*previous.h)/(image.h*previous.w)-1)<.01){
      image.scale=clamp(previous.scale*previous.w/image.w,.01,10);image.x=previous.x;image.y=previous.y;
    }
    if(!keepGrid&&el('imageAutoGrid').checked){image.scale=1;fitGridToImage();}else drawImage();
    imageControls();setAlign(false);
    window.dispatchEvent(new Event('advanced-map-image'));
  }
  el('mapFile').addEventListener('change',importMapImage);
  el('phaseFile')?.addEventListener('change',importMapImage);
  el('mapRemove').addEventListener('click',()=>{
    if(!image)return;
    ++loadVersion;window.dispatchEvent(new CustomEvent('advanced-image-loading',{detail:false}));URL.revokeObjectURL(image.url);image=null;setAlign(false);drawImage();imageControls();
  });
  el('mapAlign').addEventListener('click',()=>setAlign(!align));
  function setTool(next,keepAlign=false){
    if(tool!==next){dungeonDraft=null;clearBox();window.AdvancedDrawing?.cancel();if(next!=='group'&&groupSelection.size){groupSelection.clear();drawTokens();}}
    tool=next;
    if(next!=='move'||align)rangeSelected=false;
    if(!keepAlign&&align)setAlign(false);
    for(const [id,mode] of [['mapHand','hand'],['terrainPaint','paint'],['terrainErase','erase']])el(id).setAttribute('aria-pressed',String(tool===mode));
    el('mapGroup')?.setAttribute('aria-pressed',String(tool==='group'));
    el('mapManual')?.setAttribute('aria-pressed',String(tool==='manual'));
    svg.classList.toggle('group-mode',tool==='group');svg.classList.toggle('manual-mode',tool==='manual');
    svg.classList.toggle('hand-mode',tool==='hand');
    svg.classList.toggle('paint-mode',tool==='paint'||tool==='erase');
    const dungeonModes=[['dungeonWall','wall'],['dungeonDoor','door'],['dungeonToggleDoor','doorToggle'],['dungeonErase','wallErase'],['dungeonFace','facing']];for(const [id,mode] of dungeonModes)el(id)?.setAttribute('aria-pressed',String(tool===mode));svg.classList.toggle('dungeon-mode',dungeonModes.some(([,mode])=>tool===mode));drawDungeonEditor();
    updateStatus();drawMovementRange();
  }
  for(const [id,mode] of [['mapHand','hand'],['terrainPaint','paint'],['terrainErase','erase']])el(id).addEventListener('click',()=>setTool(tool===mode?'move':mode));
  el('terrainClear').addEventListener('click',()=>{if(confirm('Apagar toda a marcação de terreno difícil?')){terrain.clear();refreshTerrain();}});
  function paintCell(p,previous){
    if(!p)return;
    const change=c=>{if(!inside(c.col,c.row))return;if(tool==='paint')terrain.add(cellKey(c));else terrain.delete(cellKey(c));};
    if(previous)routeCells(previous,p,change);else change(p);
    refreshTerrain();
  }
  for(const id of ['imageScale','imageX','imageY'])el(id).addEventListener('change',()=>{
    if(!image)return;
    image.scale=number('imageScale',image.scale*100,1,1000)/100;
    image.x=number('imageX',image.x,-100000,100000);
    image.y=number('imageY',image.y,-100000,100000);
    drawImage();
  });
  for(const id of ['gridType','gridCols','gridRows','gridSize','gridColor'])el(id).addEventListener('change',()=>{
    settings.type=el('gridType').value;
    // No gameplay cap: only JavaScript's exact numeric coordinate range.
    const dimensionLimit=Math.floor(Number.MAX_SAFE_INTEGER/320);
    settings.cols=number('gridCols',settings.cols,1,dimensionLimit,true);
    settings.rows=number('gridRows',settings.rows,1,dimensionLimit,true);
    settings.size=number('gridSize',settings.size,12,160,true);
    el('gridCols').value=settings.cols;el('gridRows').value=settings.rows;el('gridSize').value=settings.size;
    lastMove='';drawGrid();
  });
  el('gridMeters').addEventListener('change',()=>{
    settings.meters=number('gridMeters',settings.meters,.1,1000);
    el('gridMeters').value=settings.meters;lastMove='';updateStatus();refreshDungeon();
  });
  el('mapZoom').addEventListener('input',()=>zoomTo(10**Number(el('mapZoom').value)));
  svg.addEventListener('wheel',event=>{event.preventDefault();if(!drag)zoomTo(settings.zoom*Math.exp(-event.deltaY*(event.deltaMode===1?.04:.0015)),event.clientX,event.clientY);},{passive:false});
  // Right-click a cell to import a token there. Right-drag still pans normally.
  let importCell=null,contextMenu=null;
  function setImportCell(cell){
    importCell=cell&&inside(cell.col,cell.row)?{col:cell.col,row:cell.row}:null;
    const label=el('importCellHint');if(label){label.hidden=!importCell;label.textContent=importCell?'Adicionar na coluna '+(importCell.col+1)+', linha '+(importCell.row+1)+'. As próximas fichas serão adicionadas nesta célula até fechar o modal.':'';}
  }
  function canImportAtCell(){
    if(!importCell||inside(importCell.col,importCell.row))return true;
    alert('A célula escolhida não existe mais. Feche o modal e selecione outra posição.');return false;
  }
  function placeImported(id){
    if(!importCell||!fitsToken(id,importCell))return false;
    positions.set(id,{...importCell});return true;
  }
  function closeCellMenu(){contextMenu?.remove();contextMenu=null;}
  function showCellMenu(event,cell){
    closeCellMenu();if(!cell)return;
    const menu=document.createElement('div');menu.className='map-cell-menu';
    const title=document.createElement('div');title.className='map-cell-menu-title';title.textContent='Coluna '+(cell.col+1)+' · Linha '+(cell.row+1);
    const item=document.createElement('button');item.type='button';item.className='map-cell-menu-item';item.textContent='＋ Adicionar combatente';
    item.addEventListener('click',()=>{closeCellMenu();openImportModal(cell);});
    menu.append(title,item);(document.fullscreenElement||document.body).append(menu);contextMenu=menu;
    const rect=menu.getBoundingClientRect();menu.style.left=Math.max(4,Math.min(event.clientX,window.innerWidth-rect.width-4))+'px';menu.style.top=Math.max(4,Math.min(event.clientY,window.innerHeight-rect.height-4))+'px';item.focus({preventScroll:true});
  }
  document.addEventListener('pointerdown',e=>{if(contextMenu&&!contextMenu.contains(e.target))closeCellMenu();},true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&contextMenu){e.preventDefault();e.stopImmediatePropagation();closeCellMenu();svg.focus();}},true);
  window.addEventListener('resize',closeCellMenu);
  window.addEventListener('blur',closeCellMenu);
  svg.addEventListener('contextmenu',event=>event.preventDefault());
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>updateZoom()).observe(viewport);
  el('mapFit').addEventListener('click',()=>{setTool('move');window.AdvancedSpells?.setCover(false);fit();});
  function target(p,id){
    const path=el('mapTarget'), old=positions.get(id);
    const blocked=p&&old&&(rules.canMove(id,movementCost(id,old,p).cost)||blockedStep(id,old,p));
    set(path,{d:p?shape(p.col,p.row):'',fill:blocked?'#c0392b':'#d4a843',stroke:blocked?'#a02828':'#9b6913'});
  }
  // Capture phase precedes spell/cover handlers. Two fingers control only the camera.
  const touches=new Map();let pinch=null,pinchLock=false;
  function pinchMetrics(){
    const [a,b]=[...touches.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  function beginPinch(){
    const m=pinchMetrics(),rect=svg.getBoundingClientRect();
    pinch={d:m.d,z:settings.zoom,wx:camera.x+(m.x-rect.left)/settings.zoom,wy:camera.y+(m.y-rect.top)/settings.zoom};
    pinchLock=true;drag=null;dungeonDraft=null;drawDungeonEditor();clearBox();window.AdvancedDrawing?.cancelGesture();target(null);svg.classList.remove('panning');
    window.dispatchEvent(new Event('advanced-map-pinch-start'));
  }
  function movePinch(){
    if(!pinch||touches.size<2)return;
    const m=pinchMetrics(),rect=svg.getBoundingClientRect();
    settings.zoom=clamp(pinch.z*m.d/pinch.d,minZoom(),4);
    camera.x=pinch.wx-(m.x-rect.left)/settings.zoom;camera.y=pinch.wy-(m.y-rect.top)/settings.zoom;updateZoom();
  }
  function swallow(e){e.preventDefault();e.stopImmediatePropagation();}
  // Ctrl is a temporary camera gesture, with priority over tokens, spells and brushes.
  // Do not change the selected tool or the active cast; releasing the pointer ends the pan.
  let ctrlPan=null;
  function ctrlCursor(held){svg.classList.toggle('ctrl-pan-ready',held);}
  function beginCtrlPan(e){
    drag=null;dungeonDraft=null;drawDungeonEditor();clearBox();window.AdvancedDrawing?.cancelGesture();
    window.dispatchEvent(new Event('advanced-map-ctrl-pan-start'));
    ctrlPan={id:e.pointerId,sx:e.clientX,sy:e.clientY,x:camera.x,y:camera.y};
    ctrlCursor(true);svg.classList.add('ctrl-panning');
    svg.setPointerCapture(e.pointerId);swallow(e);
  }
  function finishCtrlPan(e){
    if(!ctrlPan||ctrlPan.id!==e.pointerId)return;
    const id=ctrlPan.id;ctrlPan=null;
    svg.classList.remove('ctrl-panning','panning');
    ctrlCursor(!!e.ctrlKey);swallow(e);
    if(svg.hasPointerCapture(id))svg.releasePointerCapture(id);
  }
  window.addEventListener('keydown',e=>{if(e.key==='Control')ctrlCursor(true);});
  window.addEventListener('keyup',e=>{if(e.key==='Control')ctrlCursor(e.ctrlKey);});
  window.addEventListener('blur',()=>{
    const id=ctrlPan?.id;ctrlPan=null;
    svg.classList.remove('ctrl-pan-ready','ctrl-panning');
    if(id!==undefined&&svg.hasPointerCapture(id))svg.releasePointerCapture(id);
  });
  svg.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch'&&e.ctrlKey&&e.button===0&&!ctrlPan)beginCtrlPan(e);
  },true);
  svg.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch')return;
    ctrlCursor(e.ctrlKey);
    if(!ctrlPan&&e.ctrlKey&&(e.buttons&1))beginCtrlPan(e);
    if(ctrlPan?.id===e.pointerId){
      camera.x=ctrlPan.x-(e.clientX-ctrlPan.sx)/settings.zoom;
      camera.y=ctrlPan.y-(e.clientY-ctrlPan.sy)/settings.zoom;
      updateZoom();swallow(e);
    }else if(e.ctrlKey&&!e.buttons)swallow(e); // Freeze the spell preview while Ctrl is held.
  },true);
  for(const name of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(name,finishCtrlPan,true);
  svg.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch')return;
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(touches.size>=2){if(!pinch)beginPinch();svg.setPointerCapture(e.pointerId);swallow(e);}
    else if(pinchLock){svg.setPointerCapture(e.pointerId);swallow(e);}
  },true);
  svg.addEventListener('pointermove',e=>{
    if(e.pointerType!=='touch'||!touches.has(e.pointerId))return;
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinchLock){movePinch();swallow(e);}
  },true);
  function endTouch(e){
    if(e.pointerType!=='touch'||!touches.has(e.pointerId))return;
    touches.delete(e.pointerId);
    if(pinchLock){swallow(e);pinch=null;if(touches.size>=2)beginPinch();if(!touches.size)pinchLock=false;if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);}
  }
  svg.addEventListener('pointerup',endTouch,true);svg.addEventListener('pointercancel',endTouch,true);
  svg.addEventListener('lostpointercapture',endTouch,true);
  svg.addEventListener('pointerdown',event=>{
    if(![0,1,2].includes(event.button)||drag)return;
    const p=point(event);if(!p)return;
    const token=event.target.closest('.map-token');
    const pan=()=>({pointer:event.pointerId,kind:'pan',sx:event.clientX,sy:event.clientY,x:camera.x,y:camera.y,moved:false});
    if(event.button!==0||tool==='hand'){drag=pan();drag.contextCell=event.button===2;}
    else if(align&&image)drag={pointer:event.pointerId,kind:'image',start:p,x:image.x,y:image.y};
    else if(tool==='paint'||tool==='erase'){
      if(settings.size*settings.zoom<3){lastMove='Aproxime o zoom para pintar.';el('mapStatus').textContent=lastMove;return;}
      const cell=cellAt(p.x,p.y);
      drag={pointer:event.pointerId,kind:'paint',last:cell,touchPending:event.pointerType==='touch'};if(!drag.touchPending)paintCell(cell,null);
    }else if(tool==='wall'||tool==='door'){
      if(dungeon.segments.length>=dungeonGeometry.MAX){toastDungeon('Limite de '+dungeonGeometry.MAX+' segmentos.');return;}const a=snapDungeon(p);dungeonDraft={a,b:a};drag={pointer:event.pointerId,kind:'dungeonLine',mode:tool};drawDungeonEditor();
    }else if(tool==='doorToggle'||tool==='wallErase'||tool==='facing'){drag={pointer:event.pointerId,kind:'dungeonClick',mode:tool,start:p};
    }else if(tool==='manual'){
      if(window.AdvancedDrawing?.start(p))drag={pointer:event.pointerId,kind:'manual'};
    }else if(tool==='group'){
      const id=token?.getAttribute('data-id');
      if(id&&groupSelection.has(id)&&!event.shiftKey){
        const anchor=positions.get(id),mid=center(anchor.col,anchor.row);
        drag={pointer:event.pointerId,kind:'group',id,last:anchor,grabX:p.x-mid.x,grabY:p.y-mid.y,cells:0};
      }else{drag={pointer:event.pointerId,kind:'box',start:p,sx:event.clientX,sy:event.clientY,add:event.shiftKey,clickId:id};drawBox(p,p);}
    }else if(token){
      const id=token.getAttribute('data-id');select(id,true);
      const anchor=positions.get(id),mid=center(anchor.col,anchor.row);
      drag={pointer:event.pointerId,kind:'token',id,start:p,last:anchor,grabX:p.x-mid.x,grabY:p.y-mid.y,cells:0,cost:0,difficult:0};
    }else{drag=pan();drag.clickCell=true;drag.id=selected;}
    if(drag){svg.setPointerCapture(event.pointerId);event.preventDefault();}
  });
  svg.addEventListener('pointermove',event=>{
    if(!drag||drag.pointer!==event.pointerId)return;
    if(drag.kind==='pan'){
      const dx=event.clientX-drag.sx,dy=event.clientY-drag.sy;
      if(Math.hypot(dx,dy)>4||drag.moved){drag.moved=true;svg.classList.add('panning');camera.x=drag.x-dx/settings.zoom;camera.y=drag.y-dy/settings.zoom;updateZoom();}
      return;
    }
    const p=point(event);if(!p)return;
    if(drag.kind==='dungeonLine'){if(dungeonDraft){dungeonDraft.b=snapDungeon(p);drawDungeonEditor();}return;}
    if(drag.kind==='dungeonClick')return;
    if(drag.kind==='box'){drawBox(drag.start,p);return;}
    if(drag.kind==='manual'){window.AdvancedDrawing?.preview(p);return;}
    if(drag.kind==='group'){
      const cell=cellAt(p.x-drag.grabX,p.y-drag.grabY);
      if(cell&&cellKey(cell)!==cellKey(drag.last)){drag.last=cell;walkGroup(drag,cell);}return;
    }
    if(drag.kind==='image'){
      image.x=drag.x+p.x-drag.start.x;image.y=drag.y+p.y-drag.start.y;drawImage();
    }else tracePointer(drag,event);
  });
  function finish(event,cancel){
    if(!drag||drag.pointer!==event.pointerId)return;
    const active=drag;drag=null;target(null);svg.classList.remove('panning');
    if(svg.hasPointerCapture(event.pointerId))svg.releasePointerCapture(event.pointerId);
    if(active.kind==='image'){
      if(cancel&&image){image.x=active.x;image.y=active.y;drawImage();}
      return;
    }
    const p=point(event),cell=p&&cellAt(p.x,p.y);
    if(active.kind==='dungeonLine'){const a=dungeonDraft?.a,b=p&&snapDungeon(p);dungeonDraft=null;if(!cancel&&a&&b&&Math.hypot(a.x-b.x,a.y-b.y)>.015){const segment={id:'wall_'+uid(),kind:active.mode,open:false,a,b},next=active.mode==='door'?dungeonGeometry.insertDoor(dungeon.segments,segment,()=> 'wall_'+uid()):[...dungeon.segments,segment];if(next===dungeon.segments){drawDungeonEditor();toastDungeon('Desenhe a porta perto de uma parede amarela existente.');}else if(next.length<=dungeonGeometry.MAX){dungeon.segments=next;refreshDungeon();}else{drawDungeonEditor();toastDungeon('Limite de segmentos atingido.');}}else drawDungeonEditor();return;}
    if(active.kind==='dungeonClick'){if(cancel||!p)return;const q=dungeonPoint(p);if(active.mode==='facing'){const mid=selected&&tokenCenter(selected);if(mid&&Math.hypot(p.x-mid.x,p.y-mid.y)>1e-7){dungeon.facing[selected]=Math.atan2(p.y-mid.y,p.x-mid.x);refreshDungeon();}else toastDungeon('Selecione um token primeiro.');}else{const hit=nearestSegment(q,active.mode==='doorToggle');if(hit){if(active.mode==='doorToggle')toggleDungeonDoor(hit);else{dungeon.segments=hit.kind==='door'?dungeon.segments.map(s=>s.id===hit.id?{...s,kind:'wall',open:false}:s):dungeon.segments.filter(s=>s.id!==hit.id);refreshDungeon();}}}return;}
    if(active.kind==='box'){
      clearBox();if(!cancel&&p)selectBox(active.start,p,active.add,Math.hypot(event.clientX-active.sx,event.clientY-active.sy)<5?active.clickId:null);return;
    }
    if(active.kind==='manual'){if(cancel||!p)window.AdvancedDrawing?.cancel();else window.AdvancedDrawing?.finish(p);return;}
    if(active.kind==='group'){if(!cancel&&p){const c=cellAt(p.x-active.grabX,p.y-active.grabY);if(c&&cellKey(c)!==cellKey(active.last))walkGroup(active,c);}return;}
    if(active.kind==='paint'){if(!cancel)tracePointer(active,event);return;}
    if(active.kind==='pan'){
      if(!cancel&&!active.moved&&active.contextCell&&Math.hypot(event.clientX-active.sx,event.clientY-active.sy)<=4){showCellMenu(event,cell);return;}
      if(!cancel&&!active.moved&&active.clickCell){const hit=dungeon.enabled&&p&&nearestSegment(dungeonPoint(p),true);if(hit&&doorAvailable(hit)){toggleDungeonDoor(hit);return;}clickDestination(active.id,cell);}
      return;
    }
    if(!cancel)tracePointer(active,event);
    target(null);drawTokens();
  }
  svg.addEventListener('pointerup',e=>finish(e,false));
  svg.addEventListener('pointercancel',e=>finish(e,true));
  svg.addEventListener('lostpointercapture',e=>{if(drag&&drag.pointer===e.pointerId)finish(e,true);});
  svg.addEventListener('keydown',event=>{
    const token=event.target.closest('.map-token');
    if(token&&(event.key==='Enter'||event.key===' ')){event.preventDefault();select(token.getAttribute('data-id'),true);svg.focus();return;}
    if(event.key==='Escape'){drag=null;clearBox();window.AdvancedDrawing?.cancel();setAlign(false);setTool('move');deselect();return;}
    if(!selected||align||tool!=='move')return;
    const p=positions.get(selected);
    const shifts={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(p&&shifts[event.key]){
      event.preventDefault();const [dc,dr]=shifts[event.key];move(selected,{col:p.col+dc,row:p.row+dr});
    }
  });
  // UI clicks away from the battlefield clear the selection. Avatar selection may focus a token, but only the token itself reveals movement range.
  document.addEventListener('pointerdown',event=>{if(!svg.contains(event.target)&&!event.target.closest('.c-avatar,.map-tools,.movement-controls,.map-toolbar'))deselect();},true);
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
  render=function(){renderOriginal();checkHistory();lastMove='';if(ensureGridFits())drawGrid();else{syncPositions();drawTokens();}};
  window.addEventListener('tracker-portraits-ready',drawTokens);
  window.addEventListener('advanced-movement-change',()=>{lastMove='';updateStatus();drawMovementRange();});
  for(const [id,key] of [['fogTone','tone'],['fogOpacity','opacity']])el(id)?.addEventListener('input',e=>{fogStyle[key]=clamp(Number(e.target.value)||0,0,100);updateFogStyle();});
  el('fogAutoReveal')?.addEventListener('change',e=>{fogStyle.autoReveal=e.target.checked;});
  function toastDungeon(text){lastMove=text;el('mapStatus').textContent=text;}
  el('dungeonEnabled').addEventListener('change',e=>{dungeon.enabled=e.target.checked;if(!dungeon.enabled)setTool('move');refreshDungeon();});
  el('dungeonRange').addEventListener('change',e=>{dungeon.range=clamp(Number(e.target.value)||18,1,120);e.target.value=dungeon.range;refreshDungeon();});
  el('dungeonShow').addEventListener('change',drawDungeonEditor);
  for(const [id,mode] of [['dungeonWall','wall'],['dungeonDoor','door'],['dungeonToggleDoor','doorToggle'],['dungeonErase','wallErase'],['dungeonFace','facing']])el(id).addEventListener('click',()=>{window.AdvancedSpells?.setCover(false);window.AdvancedSpells?.cancelCast();if(!dungeon.enabled){dungeon.enabled=true;syncDungeonControls();refreshDungeon();}setTool(tool===mode?'move':mode);});
  el('dungeonClear').addEventListener('click',()=>{if(confirm('Remover todas as paredes e portas deste cenário?')){dungeon.segments=[];refreshDungeon();}});
  // Capture at window level: fog brush handlers stop SVG propagation.
  window.addEventListener('pointerdown',e=>{if(e.button===0&&!e.ctrlKey&&svg.contains(e.target))beginHistory(e.pointerId);},true);
  for(const name of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(name,e=>endHistory(e.pointerId),true);
  document.addEventListener('keydown',e=>{
    const editing=e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])');
    if(editing||document.querySelector('dialog[open]'))return;
    if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='z'){e.preventDefault();e.stopImmediatePropagation();stepHistory(e.shiftKey);return;}
    if(svg.contains(e.target)&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)&&!e.ctrlKey){checkHistory();const before=historyState(),context=historyContext;queueMicrotask(()=>{if(context===historyKey())recordHistory(before);});}
  },true);
  document.addEventListener('click',e=>{const id=e.target.closest('button')?.id;if(!['terrainClear','coverClear','fogClear','fogFill','dungeonClear','manualPin','manualUndo','manualClear','dungeonWall','dungeonDoor','dungeonToggleDoor','dungeonErase'].includes(id))return;checkHistory();const before=historyState(),context=historyContext;queueMicrotask(()=>{if(context===historyKey())recordHistory(before);});},true);
  el('mapUndo')?.addEventListener('click',()=>stepHistory(false));el('mapRedo')?.addEventListener('click',()=>stepHistory(true));
  syncDungeonControls();updateFogStyle();drawGrid();clearHistory();
  let phases=[{name:''}],phaseIndex=0,encounter=[];
  const allCombatants=()=>mergeRoster(encounter,combatants,phaseIndex);
  const previousReset=resetCombat;
  resetCombat=function(){encounter=[];previousReset();};
  function setPhasePin(id,pinned){
    const c=combatants.find(x=>x.id===id);
    if(!c)return;
    c.phaseOwner=pinned?'all':phaseIndex;
    if(!pinned){
      // Discard old placements so re-pinning starts at the current location.
      phases=phases.map(slot=>slot.layout?{...slot,layout:{...slot.layout,
        positions:slot.layout.positions.filter(([key])=>key!==id)}}:slot);
    }
    window.dispatchEvent(new Event('rpg-combat-state-change'));
  }
  function captureLayout(){
    let savedImage=null;
    if(image){
      const {url,blob,...meta}=image;
      if(blob instanceof Blob)savedImage={...meta,blob};
      else if(typeof url==='string'&&url.startsWith('data:image/'))savedImage={...meta,url};
      else throw Error('Imagem sem arquivo local. Importe o mapa novamente.');
    }
    return {dungeon:dungeonGeometry.clean(dungeon),baseMarkers,manualAreas:window.AdvancedDrawing?.snapshot(),
      terrainExtras:{cover:window.AdvancedSpells?.snapshotCover()||[]},gridColor:el('gridColor').value,
      settings:{...settings},positions:[...positions].map(([id,p])=>[id,{col:p.col,row:p.row}]),
      terrain:[...terrain],fog:[...fog],fogAll,fogStyle:{...fogStyle},image:savedImage};
  }
  function applyLayout(state,switching=false){
    const keepView=switching&&['type','cols','rows','size'].every(k=>settings[k]===state.settings[k]);
    const zoom=settings.zoom;
    ++loadVersion;
    window.dispatchEvent(new CustomEvent('advanced-image-loading',{detail:false}));
    closeCellMenu();setImportCell(null);clearHistory();
    window.AdvancedSpells?.cancelCast();window.AdvancedSpells?.setCover(false);
    drag=null;dungeonDraft=null;sightCache='';roomCache='';lastMove='';
    groupSelection.clear();selected=null;rangeSelected=false;clearBox();window.AdvancedDrawing?.cancel();
    setTool('move');
    dungeon=dungeonGeometry.clean(state.dungeon);syncDungeonControls();
    for(const key of ['type','cols','rows','size','meters'])settings[key]=state.settings[key];
    settings.zoom=keepView?zoom:1;
    baseMarkers=Array.isArray(state.baseMarkers)?RPGBaseMap.cleanMarkers(state.baseMarkers,settings.cols,settings.rows):null;
    el('gridColor').value=state.gridColor==='light'?'light':'dark';
    for(const [key,id] of Object.entries({type:'gridType',cols:'gridCols',rows:'gridRows',size:'gridSize',meters:'gridMeters'}))el(id).value=settings[key];
    positions.clear();for(const [id,p] of state.positions)positions.set(id,{col:p.col,row:p.row});
    terrain.clear();for(const key of state.terrain||[])terrain.add(key);
    fog.clear();for(const key of state.fog||[])fog.add(key);
    fogAll=!!state.fogAll;fogDirty=true;
    const style=state.fogStyle||{};
    fogStyle.tone=clamp(Number(style.tone)||0,0,100);
    fogStyle.opacity=style.opacity==null?100:clamp(Number(style.opacity)||0,0,100);
    fogStyle.autoReveal=style.autoReveal!==false;updateFogStyle();
    if(image?.url?.startsWith('blob:'))URL.revokeObjectURL(image.url);
    image=state.image?{...state.image,url:state.image.blob instanceof Blob?URL.createObjectURL(state.image.blob):state.image.url}:null;
    imageControls();drawGrid();if(!keepView)fit();
    if(switching)window.AdvancedSpells?.restoreCover(state.terrainExtras?.cover);
    else window.AdvancedSpells?.restoreTerrain(state.terrainExtras);
    window.AdvancedDrawing?.restore(state.manualAreas);
    drawFog();clearHistory();
  }
  function changePhase(index,carry=false){
    if(index===phaseIndex||!phases[index]?.layout)return;
    const current=captureLayout(),next=phases[index].layout;
    const previous=combatants,turn=currentTurn,roster=allCombatants();
    const active=roster.filter(c=>inPhase(c,index));
    const target=phasePositions(active,current.positions,next.positions,carry);
    // All consumers (tokens, initiative, spells, vision and projections) use
    // the same active list. Set it before drawing the destination grid.
    combatants=active;
    currentTurn=phaseFocus(active,previous[turn]?.id);
    try{applyLayout({...next,positions:target},true);}
    catch(err){combatants=previous;currentTurn=turn;applyLayout(current,true);throw err;}
    encounter=roster;
    phases[phaseIndex]={name:phases[phaseIndex].name,layout:current};
    phases[index]={name:phases[index].name};phaseIndex=index;
    render();
  }
  function addPhase(){
    const layout=captureLayout();
    layout.positions=phasePositions(combatants.filter(c=>c.phaseOwner==='all'),layout.positions,[]);
    phases.push({name:'',layout});
    try{changePhase(phases.length-1);}
    catch(err){phases.pop();throw err;}
  }
  function removePhase(){
    if(phases.length===1)return;
    const old=phaseIndex;
    changePhase(old===0?1:old-1);
    encounter=dropPhase(encounter,old);
    phases.splice(old,1);if(old===0)phaseIndex=0;
    combatants=encounter.filter(c=>inPhase(c,phaseIndex));
    render();
  }
  async function snapshot(){
    const layout=captureLayout();
    layout.terrainExtras=window.AdvancedSpells?.snapshotTerrain();
    if(layout.baseMarkers===null)delete layout.baseMarkers;
    const multi=phases.length>1||phases[0].name;
    const roster=allCombatants();
    return {...layout,...(multi?{phaseIndex,phases:phases.slice()}:{}),
      combatants:JSON.parse(JSON.stringify(roster)),currentTurn:phaseFocus(roster,combatants[currentTurn]?.id),
      round,combatState:rules.snapshotSession?.()};
  }
  function restore(state){
    phases=state.phases?.length?state.phases.slice():[{name:''}];phaseIndex=state.phaseIndex??0;
    encounter=structuredClone(savedRoster(state));
    combatants=encounter.filter(c=>inPhase(c,phaseIndex));
    currentTurn=phaseFocus(combatants,encounter[state.currentTurn]?.id);round=state.round||1;
    applyLayout(state);render();rules.restoreSession?.(state.combatState);drawFog();clearHistory();
  }
  window.AdvancedMap={settings,positions,fog,drawFog,fogStyle,setImportCell,canImportAtCell,placeImported,setPreparation(value){preparingScene=!!value;}, get fogAll(){return fogAll;},setFogAll(value){fogAll=!!value;fog.clear();fogDirty=true;drawFog();},setFogCell(p,hidden,defer=false){if(!p||!inside(p.col,p.row))return;const key=cellKey(p),next=hidden!==fogAll;if(fog.has(key)===next)return;if(next)fog.add(key);else fog.delete(key);fogDirty=true;if(!defer)drawFog();},
    snapshot,restore,startAtFirst,changePhase,addPhase,removePhase,setPhasePin,
    get phaseIndex(){return phaseIndex;},get phaseNames(){return phases.map(p=>p.name);},
    renamePhase(name){phases[phaseIndex]={name:name.trim().slice(0,48)};},
    center,shape,cellAt,point,steps,routeCells,inside,bounds,visibleRange,setTool,select,drawTokens,svg,footprint,tokenCenter,tokenDistance,tokenWidth,fitsToken,get selected(){return selected;},get tool(){return tool;},get aligning(){return align;},get pinching(){return pinchLock;},zoomTo,setAlign,paintManual,refreshTerrain,drawMovementRange,reachable,neighbors};
  requestAnimationFrame(fit);

})();

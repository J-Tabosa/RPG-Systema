/* Atlas: free geographic graph. Images live in IndexedDB, not localStorage. */
(function(root){
'use strict';
const W=190,H=156,MIN=.08,MAX=3.5,dirs=['N','NE','L','SE','S','SO','O','NO'];
const types=['Cidade','Vila','Região','Campo aberto','Floresta','Masmorra','Fortaleza','Ponto de interesse','Outro'];
const arr=v=>Array.isArray(v)?v:[];
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=10000000;
const safeId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,160}$/.test(v);
function pointsOf(node){
 const seen=new Set();
 return arr(node?.pontosInteresse).filter(p=>p&&safeId(p.id)&&typeof p.nome==='string'&&p.nome.trim()&&!seen.has(p.id)&&seen.add(p.id)).map(p=>({id:p.id,nome:p.nome,descricao:typeof p.descricao==='string'?p.descricao:'',...(Array.isArray(p.encontros)?{encontros:[...new Set(p.encontros.filter(safeId))]}:{})}));
}
function pointFolders(nodes,query,fold){
 const term=fold(query);
 const byName=(a,b)=>a.nome.localeCompare(b.nome,'pt-BR',{numeric:true,sensitivity:'base'});
 return [...nodes].sort(byName).map(node=>{
   const all=pointsOf(node);
   const match=!term||fold(node.nome).includes(term)||fold(node.regiao).includes(term);
   const points=match?all:all.filter(p=>fold(p.nome).includes(term)||fold(p.descricao).includes(term));
   return {node,points:points.sort(byName),match};
 }).filter(folder=>folder.match||folder.points.length);
}
function updatePoints(g,nodeId,points){return {...g,nodes:g.nodes.map(n=>n.id===nodeId?{...n,pontosInteresse:pointsOf({pontosInteresse:points})}:n)};}
function poiImageKey(c,node,id){return imageKey(c,node+':poi:'+id);}
function graphFor(c){
 const w=c?.worldbook||{},legacy=!Array.isArray(w.atlasNodes),seen=new Set();
 const nodes=(legacy?arr(w.atlas):w.atlasNodes).filter(n=>n&&safeId(n.id)&&typeof n.nome==='string'&&!seen.has(n.id)&&seen.add(n.id)).map((n,i)=>({...n,pontosInteresse:pointsOf(n),x:legacy?(finite(n.x)?(n.x-.5)*1800:(i%5)*260):finite(n.x)?n.x:(i%5)*260,y:legacy?(finite(n.y)?(n.y-.5)*1100:Math.floor(i/5)*220):finite(n.y)?n.y:Math.floor(i/5)*220}));
 const pairs=new Set();
 const links=arr(w.atlasLinks).filter(l=>l&&safeId(l.id)&&seen.has(l.from)&&seen.has(l.to)&&l.from!==l.to).filter(l=>{const k=[l.from,l.to].sort().join(':');if(pairs.has(k))return false;pairs.add(k);return true;}).map(l=>({id:l.id,from:l.from,to:l.to,rotulo:typeof l.rotulo==='string'?l.rotulo:'',tempo:typeof l.tempo==='string'?l.tempo:''}));
 return {nodes,links};
}
function direction(a,b){const x=b.x-a.x,y=b.y-a.y;if(Math.hypot(x,y)<1e-8)return '—';return dirs[(Math.round(Math.atan2(x,-y)/(Math.PI/4))+8)%8];}
function offset(a,dir,distance=310){const i=dirs.indexOf(dir);if(i<0)return {...a};const angle=i*Math.PI/4;return {x:a.x+Math.sin(angle)*distance,y:a.y-Math.cos(angle)*distance};}
function openPosition(nodes,center={x:0,y:0}){
 const free=p=>!nodes.some(n=>Math.abs(n.x-p.x)<W+30&&Math.abs(n.y-p.y)<H+30);
 if(free(center))return center;
 for(let ring=1;ring<100;ring++)for(const dir of ['L','S','O','N','NE','SE','SO','NO']){
   const p=offset(center,dir,ring*320);if(free(p))return p;
 }
 return {x:Math.max(...nodes.map(n=>n.x))+320,y:center.y};
}
function edgeEnds(a,b){const dx=b.x-a.x,dy=b.y-a.y;if(!dx&&!dy)return [a.x,a.y,b.x,b.y];const t=Math.min((W/2)/Math.abs(dx||1e-10),(H/2)/Math.abs(dy||1e-10));const k=Math.min(t,.49);return [a.x+dx*k,a.y+dy*k,b.x-dx*k,b.y-dy*k];}
function removeNode(g,id){return {nodes:g.nodes.filter(n=>n.id!==id),links:g.links.filter(l=>l.from!==id&&l.to!==id)};}
function canConnect(g,from,to){return from!==to&&g.nodes.some(n=>n.id===from)&&g.nodes.some(n=>n.id===to)&&!g.links.some(l=>(l.from===from&&l.to===to)||(l.from===to&&l.to===from));}
function connectionLabel(l,a,b){return [direction(a,b),l.rotulo,l.tempo].filter(Boolean).join(' · ');}
function imageKey(c,id){return 'campaign-atlas:'+c+':'+id;}
if(typeof module!=='undefined'&&module.exports){module.exports={pointFolders,graphFor,direction,offset,edgeEnds,removeNode,imageKey,canConnect,connectionLabel,pointsOf,updatePoints,poiImageKey,openPosition};return;}
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const svg=(tag,attrs={})=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
function btn(text,fn,cls='btn sm'){const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;}
function iconBtn(label,path,fn){const b=btn('',fn,'atlas-icon-btn');b.title=label;b.setAttribute('aria-label',label);b.append(svg('svg',{viewBox:'0 0 24 24',width:19,height:19,fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}));b.firstChild.append(svg('path',{d:path}));return b;}
function modal(title){const d=el('dialog','worldbook-dialog');d.append(el('h3','',title));(document.fullscreenElement||document.body).append(d);d.addEventListener('close',()=>d.remove(),{once:true});return d;}
function field(form,label,kind,values=[],value=''){const l=el('label','',label),input=el(kind==='select'?'select':kind==='textarea'?'textarea':'input');if(kind==='select')for(const item of values){const o=el('option','',typeof item==='string'?item:item.label);o.value=typeof item==='string'?item:item.value;input.append(o);}else if(kind==='file'){input.type='file';input.accept='image/png,image/jpeg,image/webp,image/gif,image/avif';}else input.maxLength=kind==='textarea'?20000:240;if(kind!=='file')input.value=value;l.append(input);form.append(l);return input;}
async function readPicture(file){
 RPGSecurity.imageFile(file);if(file.size>8*1024*1024)throw Error('Imagem de até 8 MB.');
 const src=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});
 const image=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Imagem inválida.'));i.src=src;});
 const ratio=Math.min(1,960/Math.max(image.naturalWidth,image.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
 const result=canvas.toDataURL('image/webp',.83);if(!RPGSecurity.image(result))throw Error('Imagem inválida.');return result;
}
async function writeImage(c,id,src){return root.CampaignWorldbook.writeAtlas(c+':'+id,src);}
async function writePoiImage(c,node,id,src){return writeImage(c,node+':poi:'+id,src);}
function mount(host,c,persist){
 let g=graphFor(c),camera={x:0,y:0,z:1},selected=null,selectedEdge=null,edgeAnchor=.5,gesture=null,frame=0,space=false;
 const pointers=new Map(),nodeEls=new Map(),edgeEls=new Map();
 const alive=()=>shell.isConnected&&getCampanhaAtiva()===c;
 function commit(next){if(!alive())return false;const ok=persist({...c.worldbook,atlasNodes:next.nodes,atlasLinks:next.links});if(ok)g=graphFor(c);return ok;}
 const bar=el('div','atlas-toolbar'),stage=el('div','atlas-stage'),world=el('div','atlas-world'),edges=svg('svg',{class:'atlas-edges',width:1,height:1}),nodesLayer=el('div','atlas-nodes');
 stage.tabIndex=0;stage.setAttribute('aria-label','Mapa mental da campanha');world.append(edges,nodesLayer);stage.append(world);
 const compass=el('div','atlas-compass');const rose=svg('svg',{viewBox:'0 0 100 100',width:84,height:84,'aria-label':'Rosa dos ventos'});
 rose.append(svg('circle',{cx:50,cy:50,r:32,fill:'none',stroke:'currentColor','stroke-opacity':.45}),svg('path',{d:'M50 18L57 43L82 50L57 57L50 82L43 57L18 50L43 43Z',fill:'currentColor','fill-opacity':.3,stroke:'currentColor'}),svg('path',{d:'M50 18L57 43L50 50L43 43Z',fill:'currentColor'}));
 for(const [label,x,y] of [['N',50,12],['S',50,96],['O',6,54],['L',94,54],['NE',82,20],['NO',18,20],['SE',82,84],['SO',18,84]]){const t=svg('text',{x,y,'text-anchor':'middle','font-size':label.length===1?12:8,fill:'currentColor'});t.textContent=label;rose.append(t);}compass.append(rose);stage.append(compass);
 const empty=el('div','atlas-empty','Seu mundo começa aqui. Use o ícone de nova localização para criar a primeira cidade ou área.');stage.append(empty);
 const status=el('p','worldbook-muted atlas-status'),zoomLabel=el('span','atlas-zoom','100%');
 const add=iconBtn('Nova localização','M12 21s-7-6-7-12a7 7 0 1 1 14 0c0 6-7 12-7 12 M9 9h6 M12 6v6',()=>editNode(null));
 const minus=iconBtn('Afastar','M10 3a7 7 0 1 0 0 14a7 7 0 1 0 0-14 M15 15l6 6 M7 10h6',()=>zoomAt(camera.z/1.25));
 const plus=iconBtn('Aproximar','M10 3a7 7 0 1 0 0 14a7 7 0 1 0 0-14 M15 15l6 6 M7 10h6 M10 7v6',()=>zoomAt(camera.z*1.25));
 const fit=iconBtn('Enquadrar todos os locais','M9 3H3v6 M15 3h6v6 M21 15v6h-6 M3 15v6h6 M9 9h6v6H9z',fitAll);
 const reset=iconBtn('Restaurar zoom a 100%','M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6 M12 8v8 M8 12h8',()=>zoomAt(1));
 const full=iconBtn('Tela cheia / sair','M8 3H3v5 M16 3h5v5 M21 16v5h-5 M3 16v5h5',async()=>{if(shell.classList.contains('atlas-expanded')){shell.classList.remove('atlas-expanded');return;}try{if(document.fullscreenElement===shell)await document.exitFullscreen();else await shell.requestFullscreen();}catch(_){shell.classList.add('atlas-expanded');}});
 const shell=el('section','atlas-shell'),controls=el('div','atlas-controls');
 const directory=btn('Pontos de interesse',openDirectory,'btn atlas-directory-button');
 directory.setAttribute('aria-haspopup','dialog');
 directory.prepend(el('i','ti ti-map-pin'));
 bar.append(add,minus,zoomLabel,plus,reset,fit,full);
 controls.append(bar,directory);shell.append(stage,controls,status);host.append(shell);
 const edgeTools=el('div','atlas-edge-tools');edgeTools.hidden=true;edgeTools.setAttribute('aria-label','Ações da conexão selecionada');
 const pencil=iconBtn('Editar conexão','M4 20l4-1 12-12-3-3L5 16z M14 7l3 3',()=>{const l=g.links.find(v=>v.id===selectedEdge);if(l)editLink(l);});
 const cross=iconBtn('Excluir conexão','M6 6l12 12 M18 6L6 18',()=>{const l=g.links.find(v=>v.id===selectedEdge);if(l)deleteLink(l);});cross.classList.add('atlas-edge-delete');
 edgeTools.append(pencil,cross);stage.append(edgeTools);
 const preview=svg('line',{class:'atlas-edge-preview',visibility:'hidden'});edges.append(preview);
 function resizeStage(){if(!shell.isConnected)return;const top=shell.getBoundingClientRect().top;const h=Math.max(300,window.innerHeight-Math.max(8,top)-12);shell.style.setProperty('--atlas-height',h+'px');}
 resizeStage();const observer=new ResizeObserver(()=>{if(shell.isConnected)resizeStage();else observer.disconnect();});observer.observe(document.documentElement);
 loadImageFromDB('campaign-atlas:'+c.id).then(src=>{if(!alive()||!RPGSecurity.image(src))return;bar.append(iconBtn('Mapa anterior','M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16',()=>{const d=modal('Mapa mundial anterior');const img=el('img','atlas-legacy-image');img.src=src;img.alt='Mapa original preservado';d.append(img,btn('Fechar',()=>d.close()));d.showModal();}));});
 const center=()=>({x:(stage.clientWidth/2-camera.x)/camera.z,y:(stage.clientHeight/2-camera.y)/camera.z});
 function paintCamera(){world.style.transform='translate('+camera.x+'px,'+camera.y+'px) scale('+camera.z+')';world.style.setProperty('--atlas-handle-scale',Math.min(4,1/camera.z));zoomLabel.textContent=Math.round(camera.z*100)+'%';positionEdgeTools();}
 function zoomAt(z,x=stage.clientWidth/2,y=stage.clientHeight/2){z=Math.max(MIN,Math.min(MAX,z));const factor=z/camera.z;camera.x=x-(x-camera.x)*factor;camera.y=y-(y-camera.y)*factor;camera.z=z;paintCamera();}
 function fitAll(){if(!g.nodes.length){camera={x:stage.clientWidth/2,y:stage.clientHeight/2,z:1};paintCamera();return;}const xs=g.nodes.map(n=>n.x),ys=g.nodes.map(n=>n.y),left=Math.min(...xs)-W/2,right=Math.max(...xs)+W/2,top=Math.min(...ys)-H/2,bottom=Math.max(...ys)+H/2;const z=Math.max(MIN,Math.min(1,(stage.clientWidth-50)/(right-left),(stage.clientHeight-50)/(bottom-top)));camera={z,x:stage.clientWidth/2-(left+right)/2*z,y:stage.clientHeight/2-(top+bottom)/2*z};paintCamera();}
 function refreshSelection(){for(const [id,n] of nodeEls)n.classList.toggle('selected',id===selected);status.textContent='Arraste o fundo para navegar · Roda ou pinça para zoom · Arraste a seta para conectar · Clique numa linha para editar ou excluir.';}
 function positionEdgeTools(){
   const l=g.links.find(v=>v.id===selectedEdge);if(!l){edgeTools.hidden=true;return;}
   const a=g.nodes.find(n=>n.id===l.from),b=g.nodes.find(n=>n.id===l.to);if(!a||!b){edgeTools.hidden=true;return;}
   const [x1,y1,x2,y2]=edgeEnds(a,b),x=(x1+(x2-x1)*edgeAnchor)*camera.z+camera.x,y=(y1+(y2-y1)*edgeAnchor)*camera.z+camera.y;
   edgeTools.hidden=x<0||y<0||x>stage.clientWidth||y>stage.clientHeight;
   if(!edgeTools.hidden){edgeTools.style.left=Math.max(42,Math.min(stage.clientWidth-42,x))+'px';edgeTools.style.top=Math.max(44,Math.min(stage.clientHeight-8,y-12))+'px';}
 }
 function selectEdge(id,anchor=.5){selectedEdge=id;edgeAnchor=anchor;selected=null;for(const [key,e] of edgeEls){e.line.classList.toggle('edge-selected',key===id);e.hit.setAttribute('aria-pressed',String(key===id));}refreshSelection();positionEdgeTools();}
 function deleteLink(l){if(!confirm('Excluir esta conexão? Os locais serão mantidos.'))return false;if(!commit({...g,links:g.links.filter(v=>v.id!==l.id)}))return false;selectedEdge=null;draw();return true;}
 function clearConnection(){preview.setAttribute('visibility','hidden');for(const n of nodeEls.values())n.classList.remove('link-origin','link-target');}
 function targetAt(e){const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-node-id]');return hit&&stage.contains(hit)?hit.dataset.nodeId:null;}
 function previewConnection(e){const p=local(e),n=gesture.node,x=(p.x-camera.x)/camera.z,y=(p.y-camera.y)/camera.z;for(const [k,v] of Object.entries({x1:n.x+W/2,y1:n.y,x2:x,y2:y}))preview.setAttribute(k,v);preview.setAttribute('visibility','visible');const id=targetAt(e);for(const [key,card] of nodeEls)card.classList.toggle('link-target',key===id&&canConnect(g,n.id,key));}
 function applyNode(n){const e=nodeEls.get(n.id);if(e){e.style.left=n.x+'px';e.style.top=n.y+'px';}}
 function drawEdges(){
   const index=new Map(g.nodes.map(n=>[n.id,n]));
   for(const l of g.links){const a=index.get(l.from),b=index.get(l.to),e=edgeEls.get(l.id);if(!a||!b||!e)continue;const [x1,y1,x2,y2]=edgeEnds(a,b);for(const [k,v] of Object.entries({x1,y1,x2,y2})){e.line.setAttribute(k,v);e.hit.setAttribute(k,v);}const dx=x2-x1,dy=y2-y1,d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d;e.arrow.setAttribute('d','M'+x2+' '+y2+' L'+(x2-11*ux+5*uy)+' '+(y2-11*uy-5*ux)+' L'+(x2-11*ux-5*uy)+' '+(y2-11*uy+5*ux)+' Z');e.label.setAttribute('x',(x1+x2)/2);e.label.setAttribute('y',(y1+y2)/2-9);e.label.textContent=connectionLabel(l,a,b);e.hit.setAttribute('aria-label','Conexão: '+a.nome+' para '+b.nome+' · '+e.label.textContent);}
   positionEdgeTools();
 }
 function draw(){
   edges.replaceChildren();nodesLayer.replaceChildren();nodeEls.clear();edgeEls.clear();empty.hidden=!!g.nodes.length;
   for(const l of g.links){const line=svg('line',{class:'atlas-edge'}),arrow=svg('path',{class:'atlas-arrow'}),label=svg('text',{class:'atlas-edge-label','text-anchor':'middle'});const hit=svg('line',{class:'atlas-edge-hit','data-edge-id':l.id,tabindex:0,role:'button','aria-pressed':'false'});hit.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();selectEdge(l.id);pencil.focus();}});edges.append(line,arrow,hit,label);edgeEls.set(l.id,{line,arrow,label,hit});}
   for(const n of g.nodes){const card=el('div','atlas-node');card.dataset.nodeId=n.id;const main=el('button','atlas-node-main');main.type='button';main.setAttribute('aria-label','Editar '+n.nome);card.title=n.nome+(n.notas?' — '+n.notas:'');const thumb=el('div','atlas-node-image');thumb.append(el('i','ti ti-map-pin'));const name=el('strong','',n.nome),type=el('small','',n.tipo||'Local');const handle=el('span','atlas-connect-handle');handle.title='Arrastar para conectar a outro local';handle.setAttribute('aria-hidden','true');const arrow=svg('svg',{viewBox:'0 0 24 24',width:20,height:20,fill:'none',stroke:'currentColor','stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'});arrow.append(svg('path',{d:'M4 12h15 M13 6l6 6-6 6'}));handle.append(arrow);const media=el('div','atlas-node-media');media.append(thumb);main.append(name,type);card.append(media,main,handle);const count=pointsOf(n).length;if(count){const info=btn('i',()=>openPoints(n.id),'atlas-poi-toggle');info.title=count+' ponto(s) de interesse';info.setAttribute('aria-label','Ver pontos de interesse de '+n.nome+' ('+count+')');media.append(info);}const encounters=[...new Set([...arr(n.encontros),...pointsOf(n).flatMap(p=>arr(p.encontros))])];const badge=btn(encounters.length+' encontro(s)',()=>openEncounters(n.id),'atlas-encounter-toggle');badge.setAttribute('aria-label','Encontros de '+n.nome+' ('+encounters.length+')');media.append(badge);nodesLayer.append(card);nodeEls.set(n.id,card);applyNode(n);main.addEventListener('click',e=>{if(e.detail===0)choose(n.id);});loadImageFromDB(imageKey(c.id,n.id)).then(src=>{if(!thumb.isConnected||!RPGSecurity.image(src))return;const img=el('img');img.alt='';img.decoding='async';img.onload=()=>{if(thumb.isConnected)thumb.replaceChildren(img);};img.src=src;});}
   edges.append(preview);clearConnection();drawEdges();if(selectedEdge)selectEdge(selectedEdge,edgeAnchor);else refreshSelection();
 }
 function choose(id){selectEdge(null);selected=id;refreshSelection();editNode(g.nodes.find(n=>n.id===id));}
 function editNode(n){
   const d=modal(n?'Editar local':'Novo local'),form=el('form','worldbook-form'),name=field(form,'Nome','input',[],n?.nome||''),type=field(form,'Tipo','select',types,n?.tipo||'Cidade'),region=field(form,'Região / território','input',[],n?.regiao||''),notes=field(form,'Descrição','textarea',[],n?.notas||''),file=field(form,'Imagem opcional','file');name.required=true;const encounters=root.CampaignQoL.monsterField(form,n?.encontros);
   const remove=el('input');remove.type='checkbox';const removeLabel=el('label','atlas-check');removeLabel.append(remove,document.createTextNode(' Remover imagem existente'));if(n){form.append(removeLabel);form.append(btn('Pontos de interesse',()=>openPoints(n.id),'btn sm'));}else form.append(el('p','worldbook-muted','Salve o local para adicionar pontos de interesse internos.'));
   const actions=el('div','worldbook-actions'),save=el('button','btn primary','Salvar');save.type='submit';if(n)actions.append(btn('Excluir local',async()=>{if(!confirm('Excluir este local, suas conexões e pontos de interesse?'))return;const points=pointsOf(g.nodes.find(v=>v.id===n.id));if(commit(removeNode(g,n.id))){try{await RPGStorage.flush();}catch(e){toast(e.message);return;}d.close();draw();try{await writeImage(c.id,n.id,null);for(const p of points)await writePoiImage(c.id,n.id,p.id,null);}catch(_){toast('Local removido; não foi possível limpar sua imagem.');}}},'btn sm danger'));actions.append(btn('Cancelar',()=>d.close()),save);form.append(actions);
   form.addEventListener('submit',async e=>{e.preventDefault();if(!name.value.trim()||!alive())return;save.disabled=true;const id=n?.id||uid();let old,changed=false;try{if(file.files[0]||remove.checked){old=await loadImageFromDB(imageKey(c.id,id));const src=file.files[0]?await readPicture(file.files[0]):null;if(!alive())return;await writeImage(c.id,id,src);changed=true;}const p=n||openPosition(g.nodes,center());const next={...g.nodes.find(v=>v.id===id),id,nome:name.value.trim(),tipo:type.value,regiao:region.value.trim(),notas:notes.value.trim(),x:p.x,y:p.y,encontros:encounters()};if(!commit({...g,nodes:n?g.nodes.map(v=>v.id===id?next:v):[...g.nodes,next]})){if(changed)await writeImage(c.id,id,old||null);return;}try{await RPGStorage.flush();}catch(err){if(changed)await writeImage(c.id,id,old||null);throw err;}d.close();selected=id;draw();if(!n){const rect=stage.getBoundingClientRect();const px=next.x*camera.z+camera.x,py=next.y*camera.z+camera.y;if(px<100||px>rect.width-100||py<90||py>rect.height-90)fitAll();}}catch(err){toast(err.message||'Não foi possível salvar o local.');}finally{save.disabled=false;}});
   d.append(form);d.showModal();
 }
 function openEncounters(nodeId){
   const n=g.nodes.find(v=>v.id===nodeId);
   if(!n)return;
   const d=modal('Encontros comuns · '+n.nome);
   d.classList.add('atlas-encounters-dialog');
   const by=new Map(getFichasGerais().map(f=>[f.id,f]));
   function group(title,ids){
     const section=el('section','qol-box');
     section.append(el('h4','',title));
     for(const id of arr(ids)){
       const f=by.get(id),row=el('div','qol-encounter-row');
       row.append(el('strong','',f?.name||f?.nome||id),el('span','worldbook-tag','ND '+(f?.level??'—')));
       if(f)row.append(btn('Ver ficha',()=>window.open('monstros.html?'+new URLSearchParams({id,campaign:c.id}),'_blank','noopener')));
       section.append(row);
     }
     if(!arr(ids).length)section.append(el('p','worldbook-muted','Nenhuma criatura vinculada.'));
     return section;
   }
   d.append(group(n.nome,n.encontros));
   const points=el('div','atlas-encounter-points');
   for(const p of pointsOf(n))if(arr(p.encontros).length)points.append(group(p.nome,p.encontros));
   if(points.children.length)d.append(points);
   const actions=el('div','atlas-encounter-actions');
   actions.append(btn('Editar encontros do local',()=>{d.close();editNode(n);}),
     btn('Pontos de interesse',()=>{d.close();openPoints(n.id);}),btn('Fechar',()=>d.close()));
   d.append(actions);
   d.showModal();
 }
 function encounterNames(){return new Map(getFichasGerais().map(f=>[f.id,f.name||f.nome]));}
 function appendPointCards(list,nodeId,points,show,names=encounterNames()){
   if(!points.length){list.append(el('p','worldbook-muted','Nenhum ponto de interesse neste local.'));return;}
   for(const p of points){
     const card=el('article','atlas-poi-card'),thumb=el('div','atlas-poi-photo'),body=el('div','atlas-poi-body'),buttons=el('div','worldbook-actions');
     thumb.append(el('i','ti ti-photo'));body.append(el('h4','',p.nome),el('p','worldbook-detail',p.descricao||'Sem descrição.'),el('p','worldbook-muted','Encontros comuns: '+(arr(p.encontros).map(id=>names.get(id)||id).join(', ')||'Nenhum')));
     buttons.append(btn('Editar',()=>editPoint(nodeId,p,show)),btn('Excluir',async()=>{
       if(!confirm('Excluir este ponto de interesse?'))return;
       const points=pointsOf(g.nodes.find(v=>v.id===nodeId)).filter(v=>v.id!==p.id);
       if(commit(updatePoints(g,nodeId,points))){try{await RPGStorage.flush();}catch(e){toast(e.message);return;}draw();show();try{await writePoiImage(c.id,nodeId,p.id,null);}catch(_){toast('Registro removido; não foi possível limpar a imagem.');}}
     },'btn sm danger'));body.append(buttons);card.append(thumb,body);list.append(card);
     loadImageFromDB(poiImageKey(c.id,nodeId,p.id)).then(src=>{if(!thumb.isConnected||!RPGSecurity.image(src))return;const img=el('img');img.alt=p.nome;img.decoding='async';img.onload=()=>{if(thumb.isConnected)thumb.replaceChildren(img);};img.src=src;}).catch(()=>{});
   }
 }
 function openPoints(nodeId){
   const n=g.nodes.find(v=>v.id===nodeId);if(!n)return;
   const d=modal('Pontos de interesse · '+n.nome),list=el('div','atlas-poi-list'),actions=el('div','worldbook-actions');
   const show=()=>{
     list.replaceChildren();
     appendPointCards(list,nodeId,pointsOf(g.nodes.find(v=>v.id===nodeId)),show);
   };
   actions.append(btn('+ Ponto de interesse',()=>editPoint(nodeId,null,show),'btn primary'),btn('Fechar',()=>d.close()));
   d.append(el('p','worldbook-muted','Locais internos desta região. Não aparecem como nós separados no mapa.'),list,actions);show();d.showModal();
 }
 function openDirectory(){
   const d=modal('Pontos de interesse'),actions=el('div','worldbook-actions');
   d.classList.add('atlas-directory');d.setAttribute('aria-label','Pontos de interesse');
   const close=btn('Fechar',()=>d.close());
   if(!g.nodes.length){
     actions.append(btn('Nova localização',()=>{d.close();editNode(null);},'btn primary'),close);
     d.append(el('p','worldbook-muted','Crie uma localização para cadastrar o primeiro ponto de interesse.'),actions);
     d.showModal();return;
   }
   const search=el('input'),list=el('div','atlas-folders'),expanded=new Set(),names=encounterNames();
   search.type='search';search.placeholder='Pesquisar ponto, descrição ou localização…';
   search.setAttribute('aria-label','Pesquisar pontos de interesse');
   function create(nodeId){
     editPoint(nodeId,null,savedId=>{
       search.value='';expanded.add(savedId);
       show(savedId);
     });
   }
   function show(revealId){
     const filtering=!!search.value.trim(),scroll=list.scrollTop;
     list.replaceChildren();
     const folders=pointFolders(g.nodes,search.value,root.CampaignQoL.fold);
     if(!folders.length)list.append(el('p','worldbook-empty','Nenhum resultado para esta pesquisa.'));
     let target;
     for(const {node,points} of folders){
       const folder=el('details','atlas-folder'),summary=el('summary');
       const label=el('span','atlas-folder-label',node.nome);
       if(node.regiao)label.append(el('small','worldbook-muted',node.regiao));
       summary.append(el('i','ti ti-folder'),label,el('span','worldbook-tag',points.length));
       const contents=el('div','atlas-folder-body');
       const addPoint=btn('+ Adicionar ponto',()=>create(node.id));
       addPoint.setAttribute('aria-label','Adicionar ponto em '+node.nome);
       contents.append(addPoint);
       folder.append(summary,contents);list.append(folder);
       let loaded=false;
       function populate(){
         if(loaded||!folder.open)return;
         loaded=true;
         appendPointCards(contents,node.id,points,()=>show(node.id),names);
       }
       folder.open=filtering||expanded.has(node.id);
       populate();
       folder.addEventListener('toggle',()=>{
         if(!folder.isConnected)return;
         if(!filtering){if(folder.open)expanded.add(node.id);else expanded.delete(node.id);}
         populate();
       });
       if(node.id===revealId)target=folder;
     }
     list.scrollTop=target?target.offsetTop-list.offsetTop:revealId?scroll:0;
   }
   search.addEventListener('input',()=>show());
   actions.append(btn('+ Novo ponto',()=>create(null),'btn primary'),close);
   d.append(search,list,actions);show();d.showModal();search.focus();
 }
 function editPoint(fixedNodeId,p,onSaved){
   const d=modal(p?'Editar ponto de interesse':'Novo ponto de interesse'),form=el('form','worldbook-form');
   const location=fixedNodeId?null:field(form,'Localização','select',[
     {value:'',label:'Selecione uma localização'},
     ...pointFolders(g.nodes,'',root.CampaignQoL.fold).map(({node})=>({value:node.id,label:[node.nome,node.regiao].filter(Boolean).join(' · ')}))
   ]);
   if(location)location.required=true;
   else form.append(el('strong','worldbook-muted',g.nodes.find(n=>n.id===fixedNodeId)?.nome));
   const name=field(form,'Nome','input',[],p?.nome||''),notes=field(form,'Descrição','textarea',[],p?.descricao||''),file=field(form,'Foto opcional','file');name.required=true;name.placeholder='Ex.: Cabana de pesca';const encounters=root.CampaignQoL.monsterField(form,p?.encontros);
   const remove=el('input');remove.type='checkbox';if(p){const l=el('label','atlas-check');l.append(remove,document.createTextNode(' Remover foto existente'));form.append(l);}
   const actions=el('div','worldbook-actions'),save=el('button','btn primary','Salvar');save.type='submit';actions.append(btn('Cancelar',()=>d.close()),save);form.append(actions);
   form.addEventListener('submit',async e=>{
     e.preventDefault();if(!name.value.trim()||!alive())return;save.disabled=true;
     const nodeId=fixedNodeId||location.value,id=p?.id||uid();let old,changed=false;
     try{
       if(file.files[0]||remove.checked){old=await loadImageFromDB(poiImageKey(c.id,nodeId,id));const src=file.files[0]?await readPicture(file.files[0]):null;if(!alive())return;await writePoiImage(c.id,nodeId,id,src);changed=true;}
       const node=g.nodes.find(v=>v.id===nodeId),entry={id,nome:name.value.trim(),descricao:notes.value.trim(),encontros:encounters()},points=pointsOf(node);
       if(!node||!commit(updatePoints(g,nodeId,p?points.map(v=>v.id===id?entry:v):[...points,entry]))){if(changed)await writePoiImage(c.id,nodeId,id,old||null);return;}
       try{await RPGStorage.flush();}catch(err){if(changed)await writePoiImage(c.id,nodeId,id,old||null);throw err;}d.close();draw();onSaved(nodeId);
     }catch(err){toast(err.message||'Não foi possível salvar o ponto de interesse.');}finally{save.disabled=false;}
   });
   d.append(form);d.showModal();
 }
 function editLink(l=null,from=null,to=null){
   const source=g.nodes.find(n=>n.id===(l?.from||from)),target=g.nodes.find(n=>n.id===(l?.to||to));
   if(!source||!target||(!l&&!canConnect(g,source.id,target.id)))return;
   const d=modal(l?'Editar conexão':'Nova conexão'),form=el('form','worldbook-form');
   form.append(el('p','worldbook-muted',source.nome+' → '+target.nome));
   const auto=direction(source,target),dir=field(form,'Direção do destino (automática)','select',[{label:'Automática · '+auto,value:'auto'},...dirs],'auto');
   const label=field(form,'Nome / rótulo da conexão (opcional)','input',[],l?.rotulo||''),time=field(form,'Tempo de viagem (opcional)','input',[],l?.tempo||'');
   label.placeholder='Ex.: Estrada Real';time.placeholder='Ex.: 2 dias ou 3 horas';
   form.append(el('p','worldbook-muted','A direção acompanha as posições no mapa. Escolher outra direção reposiciona o destino.'));
   const actions=el('div','worldbook-actions'),save=el('button','btn primary','Salvar conexão');save.type='submit';
   if(l)actions.append(btn('Excluir conexão',()=>{if(deleteLink(l))d.close();},'btn sm danger'));
   actions.append(btn('Cancelar',()=>d.close()),save);form.append(actions);
   form.addEventListener('submit',e=>{e.preventDefault();if(!alive()||(!l&&!canConnect(g,source.id,target.id)))return;
     const move=dir.value!=='auto'&&dir.value!==auto,p=move?offset(source,dir.value,Math.max(310,Math.hypot(target.x-source.x,target.y-source.y))):target;
     const next={id:l?.id||uid(),from:source.id,to:target.id,rotulo:label.value.trim(),tempo:time.value.trim()};
     if(commit({nodes:move?g.nodes.map(n=>n.id===target.id?{...n,x:p.x,y:p.y}:n):g.nodes,links:l?g.links.map(v=>v.id===l.id?next:v):[...g.links,next]})){d.close();if(!l){edgeAnchor=.5;selected=null;}selectedEdge=next.id;draw();if(move)fitAll();}
   });d.append(form);d.showModal();
 }
 const local=e=>{const r=stage.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
 function renderGesture(){frame=0;paintCamera();if(gesture?.kind==='node'){applyNode(gesture.node);drawEdges();}}
 function schedule(){if(!frame)frame=requestAnimationFrame(renderGesture);}
 stage.addEventListener('wheel',e=>{e.preventDefault();const p=local(e);zoomAt(camera.z*Math.exp(-Math.max(-100,Math.min(100,e.deltaY))*.004),p.x,p.y);},{passive:false});
 stage.addEventListener('keydown',e=>{if(e.target!==stage)return;if(e.key===' '){space=true;e.preventDefault();}if(e.key==='Escape'){selectEdge(null);if(gesture?.kind==='connect'){clearConnection();gesture=null;}refreshSelection();}if(e.key==='+'||e.key==='=')zoomAt(camera.z*1.25);if(e.key==='-')zoomAt(camera.z/1.25);});
 stage.addEventListener('keyup',e=>{if(e.key===' ')space=false;});stage.addEventListener('blur',()=>space=false);
 function finishNode(cancel=false){if(gesture?.kind!=='node')return;const {node,original,moved}=gesture;if(!moved||cancel){node.x=original.x;node.y=original.y;applyNode(node);drawEdges();return;}const next={...g,nodes:g.nodes.map(n=>({...n}))};node.x=original.x;node.y=original.y;if(!commit(next))draw();else{applyNode(g.nodes.find(n=>n.id===node.id));drawEdges();}}
 function pinch(){const [a,b]=pointers.values();return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};}
 stage.addEventListener('pointerdown',e=>{if(e.button!==0&&e.button!==1)return;if(e.target.closest('.atlas-compass,.atlas-edge-tools,.atlas-poi-toggle,.atlas-encounter-toggle'))return;const p=local(e);pointers.set(e.pointerId,p);stage.setPointerCapture(e.pointerId);if(pointers.size===2){finishNode(true);clearConnection();gesture={kind:'pinch',last:pinch()};return;}if(pointers.size>2)return;const id=e.target.closest('[data-node-id]')?.dataset.nodeId,node=g.nodes.find(n=>n.id===id),edgeId=e.target.closest('[data-edge-id]')?.getAttribute('data-edge-id');if(!node&&edgeId&&!e.ctrlKey&&!space&&e.button===0){gesture={kind:'edge',id:edgeId,start:p,old:{...camera},moved:false};return;}selectEdge(null);if(node&&e.target.closest('.atlas-connect-handle')&&!e.ctrlKey&&!space&&e.button===0){gesture={kind:'connect',node};nodeEls.get(node.id)?.classList.add('link-origin');previewConnection(e);return;}gesture=node&&!e.ctrlKey&&!space&&e.button===0?{kind:'node',node,original:{x:node.x,y:node.y},start:p,moved:false}:{kind:'pan',start:p,old:{...camera}};});
 stage.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)||!gesture)return;const p=local(e);pointers.set(e.pointerId,p);if(gesture.kind==='pinch'&&pointers.size>=2){const v=pinch(),old=gesture.last;camera.x+=v.x-old.x;camera.y+=v.y-old.y;zoomAt(camera.z*v.d/old.d,v.x,v.y);gesture.last=v;return;}if(pointers.size!==1)return;if(gesture.kind==='connect'){previewConnection(e);return;}const dx=p.x-gesture.start.x,dy=p.y-gesture.start.y;if(gesture.kind==='edge'){if(Math.hypot(dx,dy)>4)gesture.moved=true;if(!gesture.moved)return;selectEdge(null);}if(gesture.kind==='pan'||gesture.kind==='edge'){camera.x=gesture.old.x+dx;camera.y=gesture.old.y+dy;schedule();}else if(gesture.kind==='node'){if(Math.hypot(dx,dy)>4)gesture.moved=true;if(gesture.moved){gesture.node.x=Math.max(-1e7,Math.min(1e7,gesture.original.x+dx/camera.z));gesture.node.y=Math.max(-1e7,Math.min(1e7,gesture.original.y+dy/camera.z));schedule();}}});
 function end(e,cancel){if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);if(gesture?.kind==='pinch'){if(!pointers.size)gesture=null;return;}if(gesture?.kind==='connect'){const from=gesture.node.id,to=cancel?null:targetAt(e);clearConnection();gesture=null;if(to&&canConnect(g,from,to)){editLink(null,from,to);}else if(to&&from!==to&&!cancel)toast('Estes locais já estão conectados.');return;}if(gesture?.kind==='edge'){const {id,moved}=gesture;gesture=null;if(!cancel&&!moved){const l=g.links.find(v=>v.id===id);if(l){const a=g.nodes.find(n=>n.id===l.from),b=g.nodes.find(n=>n.id===l.to),[x1,y1,x2,y2]=edgeEnds(a,b),p=local(e),dx=x2-x1,dy=y2-y1,t=(((p.x-camera.x)/camera.z-x1)*dx+((p.y-camera.y)/camera.z-y1)*dy)/(dx*dx+dy*dy||1);selectEdge(id,Math.max(0,Math.min(1,t)));}}return;}if(gesture?.kind==='node'){const id=gesture.node.id,click=!gesture.moved&&!cancel;finishNode(cancel);gesture=null;if(click)choose(id);}else gesture=null;}
 stage.addEventListener('pointerup',e=>end(e,false));stage.addEventListener('pointercancel',e=>end(e,true));stage.addEventListener('lostpointercapture',e=>end(e,true));stage.addEventListener('contextmenu',e=>e.preventDefault());
 draw();fitAll();
 return ()=>{observer.disconnect();if(frame)cancelAnimationFrame(frame);};
}
root.CampaignAtlas={mount,graphFor,imageKey,writeImage,pointsOf,poiImageKey,writePoiImage,openPosition};
})(typeof window==='undefined'?globalThis:window);

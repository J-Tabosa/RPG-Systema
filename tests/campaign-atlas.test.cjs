const test=require('node:test');
const assert=require('node:assert/strict');
const {graphFor,direction,offset,edgeEnds,removeNode,imageKey,canConnect,connectionLabel,pointsOf,updatePoints,poiImageKey}=require('../js/campaign-atlas.js');
const origin={id:'a',nome:'Cidade',x:0,y:0};
const east={id:'b',nome:'Campo aberto',x:310,y:0};
test('empty campaign starts without artificial nodes',()=>assert.deepEqual(graphFor({}),{nodes:[],links:[]}));
test('legacy atlas keeps locations, metadata and original data',()=>{
 const c={worldbook:{atlas:[{id:'a',nome:'Cidade',tipo:'Cidade',notas:'História',x:.5,y:.5},{id:'b',nome:'Campo',x:.8,y:.5}]}};
 const old=JSON.stringify(c),g=graphFor(c);
 assert.equal(g.nodes.length,2);assert.equal(g.nodes[0].notas,'História');assert.equal(direction(g.nodes[0],g.nodes[1]),'L');assert.equal(JSON.stringify(c),old);
});
test('all eight compass directions agree with automatic placement',()=>{
 for(const d of ['N','NE','L','SE','S','SO','O','NO'])assert.equal(direction(origin,offset(origin,d)),d);
});
test('edge joins card boundaries and not their centers',()=>assert.deepEqual(edgeEnds(origin,east),[95,0,215,0]));
test('moving a node updates direction without breaking its link',()=>{
 const c={worldbook:{atlasNodes:[origin,east],atlasLinks:[{id:'e',from:'a',to:'b',rotulo:'2 dias'}]}};
 const g=graphFor(c);g.nodes[1].x=0;g.nodes[1].y=-310;assert.equal(direction(g.nodes[0],g.nodes[1]),'N');assert.equal(g.links[0].rotulo,'2 dias');assert.equal(c.worldbook.atlasNodes[1].x,310);
});
test('deletion only removes the selected node and its connections',()=>{
 const g={nodes:[origin,east,{id:'c',nome:'Fortaleza',x:0,y:310}],links:[{id:'l1',from:'a',to:'b'},{id:'l2',from:'b',to:'c'}]};
 const n=removeNode(g,'a');assert.equal(n.nodes.length,2);assert.deepEqual(n.links,[g.links[1]]);assert.equal(g.nodes.length,3);
});
test('invalid links and duplicates are discarded',()=>{
 const c={worldbook:{atlasNodes:[origin,east],atlasLinks:[{id:'e',from:'a',to:'b'},{id:'f',from:'b',to:'a'},{id:'g',from:'a',to:'missing'},{id:'h',from:'a',to:'a'}]}};
 assert.equal(graphFor(c).links.length,1);
});
test('images have independent keys across campaigns and locations',()=>{
 assert.notEqual(imageKey('c1','a'),imageKey('c2','a'));assert.notEqual(imageKey('c1','a'),imageKey('c1','b'));
});

test('drag connections reject empty targets, self links and duplicate links in either direction',()=>{
 const g={nodes:[origin,east],links:[]};
 assert.equal(canConnect(g,'a','b'),true);
 assert.equal(canConnect(g,'a','a'),false);
 assert.equal(canConnect(g,'a',null),false);
 assert.equal(canConnect(g,'a','missing'),false);
 g.links.push({id:'edge',from:'a',to:'b'});
 assert.equal(canConnect(g,'a','b'),false);
 assert.equal(canConnect(g,'b','a'),false);
});

test('connection name and travel time persist independently, with automatic direction',()=>{
 const c={worldbook:{atlasNodes:[origin,east],atlasLinks:[{id:'e',from:'a',to:'b',rotulo:'Estrada Real',tempo:'2 dias'}]}};
 const g=graphFor(c);assert.equal(g.links[0].rotulo,'Estrada Real');assert.equal(g.links[0].tempo,'2 dias');
 assert.equal(connectionLabel(g.links[0],g.nodes[0],g.nodes[1]),'L · Estrada Real · 2 dias');
 g.nodes[1].x=0;g.nodes[1].y=-310;
 assert.equal(connectionLabel(g.links[0],g.nodes[0],g.nodes[1]),'N · Estrada Real · 2 dias');
});
test('old labels survive without inventing a travel time',()=>{
 const g=graphFor({worldbook:{atlasNodes:[origin,east],atlasLinks:[{id:'e',from:'a',to:'b',rotulo:'2 dias'}]}});
 assert.equal(g.links[0].rotulo,'2 dias');assert.equal(g.links[0].tempo,'');
 assert.equal(connectionLabel(g.links[0],origin,east),'L · 2 dias');
});

test('old locations have no internal interest points and preserve graph topology',()=>{
 const c={worldbook:{atlasNodes:[origin,east],atlasLinks:[{id:'e',from:'a',to:'b'}]}};
 const g=graphFor(c);assert.deepEqual(pointsOf(g.nodes[0]),[]);assert.equal(g.nodes.length,2);assert.equal(g.links.length,1);
});
test('points are nested in their location without creating nodes or changing coordinates',()=>{
 const g={nodes:[origin,east],links:[{id:'e',from:'a',to:'b'}]},p={id:'p1',nome:'Cabana de pesca',descricao:'À margem do rio.'};
 const next=updatePoints(g,'a',[p]);assert.deepEqual(pointsOf(next.nodes[0]),[p]);assert.deepEqual(pointsOf(next.nodes[1]),[]);assert.equal(next.nodes.length,2);assert.equal(next.nodes[0].x,origin.x);assert.deepEqual(next.links,g.links);assert.deepEqual(pointsOf(origin),[]);
 const edited=updatePoints(next,'a',[{...p,descricao:'Nova descrição'}]);assert.equal(pointsOf(edited.nodes[0])[0].descricao,'Nova descrição');assert.deepEqual(pointsOf(updatePoints(edited,'a',[]).nodes[0]),[]);
});
test('point records survive graph normalization and reject duplicate or invalid entries',()=>{
 const p={id:'p1',nome:'Cabana',descricao:'Pescadores'};
 const g=graphFor({worldbook:{atlasNodes:[{...origin,pontosInteresse:[p,p,{id:'bad:id',nome:'Inválido'},{id:'x',nome:''}]}]}});
 assert.deepEqual(pointsOf(g.nodes[0]),[p]);
});
test('point photo keys are isolated by campaign, location and point',()=>{
 assert.notEqual(poiImageKey('c1','a','p'),poiImageKey('c2','a','p'));
 assert.notEqual(poiImageKey('c1','a','p'),poiImageKey('c1','b','p'));
 assert.notEqual(poiImageKey('c1','a','p'),poiImageKey('c1','a','q'));
 assert.notEqual(poiImageKey('c1','a','p'),imageKey('c1','p'));
});

test('point folders search location, region, name and description without changing the graph',()=>{
 const {pointFolders}=require('../js/campaign-atlas.js');
 const {fold}=require('../js/campaign-qol.js');
 const nodes=[{...origin,nome:'Porto',regiao:'Baía',pontosInteresse:[
   {id:'m',nome:'Píer',descricao:'Névoa',encontros:['e']},{id:'a',nome:'Armazém'}]},
   {...east,nome:'Árvore'}];
 const before=JSON.stringify(nodes);
 const folders=q=>pointFolders(nodes,q,fold);
 assert.deepEqual(folders('').map(x=>x.node.id),['b','a']);
 assert.deepEqual(folders(' arvore ')[0].points,[]);
 assert.deepEqual(folders('baia')[0].points.map(p=>p.id),['a','m']);
 assert.deepEqual(folders('PORTO')[0].points.length,2);
 assert.deepEqual(folders('pier')[0].points[0].encontros,['e']);
 assert.deepEqual(folders('NEVOA')[0].points.map(p=>p.nome),['Píer']);
 assert.deepEqual(folders('sem resultado'),[]);
 assert.equal(JSON.stringify(nodes),before);
});

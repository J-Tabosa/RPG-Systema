const test=require('node:test');
const assert=require('node:assert/strict');
const {graphFor,direction,offset,edgeEnds,removeNode,imageKey,canConnect,connectionLabel}=require('../js/campaign-atlas.js');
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

const test=require('node:test'),assert=require('node:assert/strict');
const {combinedFogPath}=require('../js/tracker-advanced.js');
const grid={cols:4,rows:2,size:48,type:'square'},bounds=()=>({w:192,h:96}),shape=(c,r)=>'M'+c*48+' '+r*48+'h48v48h-48Z';
test('normal fog stays unchanged when dungeon visibility is disabled',()=>{assert.equal(combinedFogPath(grid,new Set(['1,0']),false,null,shape,bounds),shape(1,0));});
test('room visibility uses normal fog path and merges adjacent clear cells',()=>{assert.equal(combinedFogPath(grid,new Set(),false,new Set(['0,0','1,0','2,0']),shape,bounds),'M0 0H192V96H0Z M0 0h144v48h-144Z');});
test('manual paint remains hidden even inside a visible room, without double toggles',()=>{assert.equal(combinedFogPath(grid,new Set(['1,0']),false,new Set(['0,0','1,0','2,0']),shape,bounds),'M0 0H192V96H0Z M0 0h48v48h-48Z M96 0h48v48h-48Z');});
test('manual erase cannot reveal a cell behind a closed wall',()=>{assert.equal(combinedFogPath(grid,new Set(['0,0','3,1']),true,new Set(['0,0']),shape,bounds),'M0 0H192V96H0Z M0 0h48v48h-48Z');});
test('no visible room uses the exact ordinary full-fog shape',()=>{assert.equal(combinedFogPath(grid,new Set(),false,new Set(),shape,bounds),'M0 0H192V96H0Z');});

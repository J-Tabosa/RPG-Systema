const test=require('node:test');
const assert=require('node:assert/strict');
const {cameraFrame}=require('../js/tracker-map-camera.js');
const board={x:0,y:0,w:1600,h:600};
const centered={mode:'cover',zoom:1,x:800,y:300};
test('landscape TV is filled without stretching the map',()=>{
  const frame=cameraFrame(board,{w:1920,h:1080},centered);
  assert.equal(frame.height,600);
  assert.ok(frame.width<1600);
  assert.ok(Math.abs(frame.width/frame.height-1920/1080)<1e-12);
  assert.equal(frame.x+frame.width/2,800);
});
test('vertical phone crop can pan across the board and stays bounded',()=>{
  const viewport={w:390,h:844};
  const left=cameraFrame(board,viewport,{...centered,x:-500});
  const right=cameraFrame(board,viewport,{...centered,x:5000});
  assert.equal(left.x,0);
  assert.equal(right.x+right.width,1600);
  assert.equal(right.height,600);
});
test('show all contains the whole board, even while intending to pan',()=>{
  const frame=cameraFrame(board,{w:390,h:844},{...centered,x:0,y:0,mode:'fit'});
  assert.equal(frame.x,0);
  assert.equal(frame.width,1600);
  assert.ok(frame.y<0 && frame.y+frame.height>board.h);
});
test('changing zoom changes world scale but not aspect',()=>{
  const viewport={w:1920,h:1080};
  const start=cameraFrame(board,viewport,centered);
  const next=cameraFrame(board,viewport,{...centered,zoom:2});
  assert.equal(start.width/2,next.width);
  assert.equal(start.height/2,next.height);
  assert.equal(next.x+next.width/2,800);
});

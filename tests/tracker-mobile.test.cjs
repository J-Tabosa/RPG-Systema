const test=require('node:test');
const assert=require('node:assert/strict');
const {frameDelta,applyDelta}=require('../js/tracker-map-room-core.js');
test('compact spell position update retains all static map geometry',()=>{const base='<svg>'+('<path d="M0 0H100V100Z"/>'.repeat(1000));const a=base+'<circle cx="42" cy="60"/></svg>',b=base+'<circle cx="84" cy="60"/></svg>';const wire=frameDelta(a,b,['a1']);assert.ok(wire.length<b.length/10);assert.equal(applyDelta(a,JSON.parse(wire).delta),b);});
test('delta supports insertions deletions and Unicode',()=>{for(const [a,b] of [['','abc'],['abc',''],['abc','abc'],['a🐉c','a🔥c'],['abc','xyz']])assert.equal(applyDelta(a,JSON.parse(frameDelta(a,b,[])).delta),b);});
test('rejects out-of-bounds and oversized patches',()=>{for(const delta of [{start:-1,end:0,insert:''},{start:5,end:0,insert:''},{start:2,end:2,insert:''},{start:0,end:0,insert:null},{start:0,end:0,insert:'x'.repeat(8*1024*1024+1)}])assert.throws(()=>applyDelta('abc',delta));});

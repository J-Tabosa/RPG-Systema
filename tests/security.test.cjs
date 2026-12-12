const test=require('node:test');
const assert=require('node:assert/strict');
const s=require('../js/security.js');
test('valid JSON and Portuguese text',()=>assert.equal(s.parse('{"id":"dragon-1","name":"Dragão vermelho"}').name,'Dragão vermelho'));
test('dangerous keys rejected at every depth',()=>{for(const key of ['__proto__','constructor','prototype'])assert.throws(()=>s.parse(JSON.stringify({nested:JSON.parse('{"'+key+'":{}}')})));});
test('markup, malicious IDs and script URLs rejected',()=>{for(const data of [{name:'<img src=x onerror=alert(1)>'},{id:"x';alert(1)"},{notes:'javascript:alert(1)'},{name:'x" onfocus="alert(1)'}])assert.throws(()=>s.parse(JSON.stringify(data)));});
test('invalid embedded images rejected',()=>assert.throws(()=>s.parse('{"characterImg":"data:text/html;base64,AAAA"}')));
test('file size limits',()=>{assert.throws(()=>s.file({size:0}));assert.throws(()=>s.file({size:s.MAX_JSON+1}));assert.doesNotThrow(()=>s.file({size:100}));});
test('HTML escaping and JS string arguments',()=>{assert.equal(s.escape('<a>'), '&lt;a&gt;');assert.equal(s.jsArg("O'Brien"),'&quot;O&#39;Brien&quot;');});

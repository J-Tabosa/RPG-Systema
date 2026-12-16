/* ZIP STORE: bounded, local-only, CRC-checked archives; no CDN or decompression bombs. */
(function(root){
'use strict';
const LIMIT=512*1024*1024,MAX_ENTRIES=20000;
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
const validName=n=>typeof n==='string'&&n.length<=180&&/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_.-]+)*\.[a-zA-Z0-9]+$/.test(n)&&!n.split('/').some(x=>x==='.'||x==='..');
function pack(entries){
 if(entries.length>MAX_ENTRIES)throw Error('Backup com arquivos demais.');
 const enc=new TextEncoder(),parts=[],central=[],names=new Set();let offset=0,cdSize=0;
 for(const [name,bytes] of entries){
  if(!validName(name)||names.has(name)||!(bytes instanceof Uint8Array))throw Error('Entrada ZIP inválida.');names.add(name);
  const n=enc.encode(name),size=bytes.length,checksum=crc(bytes),h=new Uint8Array(30+n.length),v=new DataView(h.buffer);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint32(14,checksum,true);v.setUint32(18,size,true);v.setUint32(22,size,true);v.setUint16(26,n.length,true);h.set(n,30);
  const c=new Uint8Array(46+n.length),d=new DataView(c.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint32(16,checksum,true);d.setUint32(20,size,true);d.setUint32(24,size,true);d.setUint16(28,n.length,true);d.setUint32(42,offset,true);c.set(n,46);
  parts.push(h,bytes);central.push(c);offset+=h.length+size;cdSize+=c.length;if(offset+cdSize+22>LIMIT)throw Error('Backup acima de 512 MB.');
 }
 const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,entries.length,true);v.setUint16(10,entries.length,true);v.setUint32(12,cdSize,true);v.setUint32(16,offset,true);return new Blob([...parts,...central,end],{type:'application/zip'});
}
function unpack(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<22||bytes.length>LIMIT)throw Error('ZIP vazio, inválido ou acima de 512 MB.');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true),dec=new TextDecoder('utf-8',{fatal:true}),end=bytes.length-22;
 if(u32(end)!==0x06054b50||u16(end+4)||u16(end+6)||u16(end+20)||u16(end+8)!==u16(end+10))throw Error('Formato ZIP não suportado.');
 const count=u16(end+10),start=u32(end+16);if(count>MAX_ENTRIES||start+u32(end+12)!==end)throw Error('Índice ZIP inválido.');
 let p=start,expected=0;const entries=new Map();
 for(let i=0;i<count;i++){
  if(p+46>end||u32(p)!==0x02014b50||u16(p+8)||u16(p+10)||u16(p+34))throw Error('ZIP não suportado; use um backup do RPG Systema.');
  const checksum=u32(p+16),size=u32(p+24),nl=u16(p+28),extra=u16(p+30),comment=u16(p+32),off=u32(p+42);
  if(u32(p+20)!==size||p+46+nl+extra+comment>end||off!==expected||off+30>start)throw Error('Entrada ZIP inválida.');
  const name=dec.decode(bytes.subarray(p+46,p+46+nl));if(!validName(name)||entries.has(name)||u32(off)!==0x04034b50||u16(off+6)||u16(off+8)||u32(off+14)!==checksum||u32(off+18)!==size||u32(off+22)!==size)throw Error('Cabeçalho ZIP inválido.');
  const localLen=u16(off+26),data=off+30+localLen+u16(off+28);if(data+size>start||localLen!==nl||dec.decode(bytes.subarray(off+30,off+30+localLen))!==name)throw Error('Entrada ZIP truncada.');
  const value=bytes.subarray(data,data+size);if(crc(value)!==checksum)throw Error('Backup corrompido: '+name);entries.set(name,value);expected=data+size;p+=46+nl+extra+comment;
 }
 if(p!==end||expected!==start)throw Error('ZIP inconsistente.');return entries;
}
const api={pack,unpack,LIMIT,crc};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RPGBackupZip=api;
})(typeof window==='undefined'?globalThis:window);

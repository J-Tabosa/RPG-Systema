/* Protocolo de salas: somente geometria SVG e imagens, sem fichas nem comandos de combate. */
(function(root){
  'use strict';
  const NS='http://www.w3.org/2000/svg',alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const ASSET_MAX=32*1024*1024,FRAME_MAX=8*1024*1024,TOTAL_MAX=64*1024*1024,CHUNK=12000,SEND_CHUNK=4000;
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const cleanCode=s=>String(s||'').toUpperCase().replace(/[\s-]/g,'');
  const validCode=s=>s.length===12&&[...s].every(c=>alphabet.includes(c));
  function code(){const bytes=crypto.getRandomValues(new Uint8Array(12));return Array.from(bytes,b=>alphabet[b&31]).join('');}
  function format(s){return cleanCode(s).match(/.{1,4}/g)?.join('-')||'';}
  async function peerId(s){
    s=cleanCode(s);if(!validCode(s))throw Error('Código de sala inválido.');
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('rpg-systema-map-v1:'+s));
    return 'rpg-map-'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  }
  let loading;
  function loadPeer(){
    if(typeof root.Peer==='function')return Promise.resolve(root.Peer);
    if(!root.RTCPeerConnection||!root.crypto?.subtle)return Promise.reject(Error('Este navegador não suporta WebRTC seguro. Use Chrome, Edge ou um dispositivo compatível.'));
    if(!loading)loading=new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src=new URL('../vendor/peerjs-1.5.5.min.js',location.href).href;s.async=true;s.crossOrigin='anonymous';
      const fail=()=>{s.remove();loading=null;reject(Error('Não foi possível carregar a conexão. Confira a internet e tente novamente.'));};
      const timer=setTimeout(fail,15000);
      s.onload=()=>{clearTimeout(timer);if(typeof root.Peer==='function')resolve(root.Peer);else fail();};
      s.onerror=()=>{clearTimeout(timer);fail();};document.head.append(s);
    });
    return loading;
  }
  // The default PeerJS TURN relays are retired. Override the bundled
  // RTC configuration instead of advertising unreachable relay candidates.
  const stun={urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302','stun:stun.cloudflare.com:3478']};
  function iceOptions(value){
    const iceServers=[stun];
    if(!Array.isArray(value))throw Error('Lista de servidores inválida.');
    for(const entry of value.slice(0,8)){
      const urls=(Array.isArray(entry?.urls)?entry.urls:[entry?.urls]).filter(u=>
        typeof u==='string'&&u.length<=300&&/^(?:stun:|turns?:)[a-z0-9.:[\]-]+(?::[0-9]+)?(?:\?transport=(?:udp|tcp))?$/i.test(u));
      const direct=urls.filter(u=>/^stun:/i.test(u)),relay=urls.filter(u=>/^turns?:/i.test(u));
      if(direct.length)iceServers.push({urls:direct});
      if(relay.length&&typeof entry.username==='string'&&entry.username&&typeof entry.credential==='string'&&entry.credential)
        iceServers.push({urls:relay,username:entry.username,credential:entry.credential});
    }
    return {peerOptions:{debug:0,config:{iceServers,sdpSemantics:'unified-plan'}},
      hasRelay:iceServers.some(s=>s.username!==undefined)};
  }
  async function requestConfig(url){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),8000);
    try {
      const response=await fetch(url,{signal:ctrl.signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
      if(!response.ok)throw Error('Configuração indisponível.');
      return await response.json();
    }finally{clearTimeout(timer);}
  }
  async function roomNetwork(){
    const defaults=iceOptions([]);
    let settings;
    try{settings=await requestConfig(new URL('../config/map-room.json',root.location.href));}
    catch(_){return defaults;}
    if(!settings?.iceServersUrl)return defaults;
    try{
      const url=new URL(settings.iceServersUrl,root.location.href);
      if(url.protocol!=='https:'||url.username||url.password||url.hash)throw Error('Endereço HTTPS inválido.');
      const body=await requestConfig(url);
      const data=iceOptions(Array.isArray(body)?body:body?.iceServers);
      if(!data.hasRelay)throw Error('Nenhum TURN foi fornecido.');
      return data;
    }catch(_){return {...defaults,relayUnavailable:true};}
  }
  const routeError=(net)=>net.relayUnavailable?'Retransmissor (TURN) configurado, mas indisponível.':
    net.hasRelay?'Não foi possível conectar nem pelo retransmissor (TURN).':
      'Não foi possível ligar os aparelhos. Redes que bloqueiam a conexão direta precisam de um retransmissor (TURN).';
  const validAsset=s=>typeof s==='string'&&s.length<=ASSET_MAX&&/^data:image\/(?:png|jpeg|jpg|webp|gif|bmp|avif|svg\+xml);base64,[a-z0-9+/=\s]+$/i.test(s);
  const assetId=s=>typeof s==='string'&&/^a[1-9]\d{0,11}$/.test(s);
  function readData(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('Falha ao ler imagem.'));r.readAsDataURL(blob);});}
  async function imageData(src){
    if(validAsset(src))return src;
    if(!/^blob:/.test(src))throw Error('Formato de imagem não compatível com a transmissão.');
    const response=await fetch(src);if(!response.ok)throw Error('Não foi possível ler a imagem do mapa.');
    const blob=await response.blob();
    if(blob.size>ASSET_MAX*.7)throw Error('Imagem muito grande para a sala. Reduza o arquivo para menos de 22 MB.');
    let data=await readData(blob);
    if(!validAsset(data)){
      // Some local files have no MIME type; decode and export a supported raster.
      const img=new Image();img.src=src;await img.decode();
      const canvas=document.createElement('canvas'),ratio=Math.min(1,4096/Math.max(img.naturalWidth,img.naturalHeight));
      canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);data=canvas.toDataURL('image/png');
    }
    if(!validAsset(data))throw Error('Imagem inválida ou grande demais para transmissão.');
    return data;
  }
  // The original map must not leave the master when fog is active.
  async function redactMapImage(image,d,tone,opacity,sight=null){
    const src=image.getAttribute('href'),x=Number(image.getAttribute('x')||0),y=Number(image.getAttribute('y')||0),w=Number(image.getAttribute('width')),h=Number(image.getAttribute('height'));
    if(!src||!(w>0&&h>0))throw Error('Mapa inválido para proteção da névoa.');
    const img=new Image();img.src=src;await img.decode();
    const ratio=Math.min(1,4096/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('Não foi possível proteger o mapa.');
    if(sight===null)ctx.drawImage(img,0,0,canvas.width,canvas.height);
    else{
      ctx.fillStyle='#08090b';ctx.fillRect(0,0,canvas.width,canvas.height);
      if(sight.trim()){ctx.save();ctx.setTransform(canvas.width/w,0,0,canvas.height/h,-x*canvas.width/w,-y*canvas.height/h);ctx.clip(new Path2D(sight),'nonzero');ctx.resetTransform();ctx.drawImage(img,0,0,canvas.width,canvas.height);ctx.restore();}
    }
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,-x*canvas.width/w,-y*canvas.height/h);
    const mask=new Path2D(d);
    const shade=Math.round(tone*2.55);ctx.fillStyle='rgb('+[shade,shade,shade].join(',')+')';ctx.globalAlpha=opacity/100;ctx.fill(mask,'evenodd');
    // Cover antialiased boundary pixels as well, rather than leaking a thin edge.
    if(opacity===100){ctx.lineWidth=2*Math.max(w/canvas.width,h/canvas.height);ctx.strokeStyle=ctx.fillStyle;ctx.stroke(mask);}
    const data=canvas.toDataURL('image/webp',.9);
    if(!validAsset(data))throw Error('Mapa protegido excede o limite da sala.');
    return data;
  }
  function snapshotter(source,projection){
    const cache=new Map();let sequence=0,redacted=null;
    return async function snapshot(){
      const clone=document.createElementNS(NS,'svg');
      projection.syncMap(source,clone);
      const used=new Set(),assets=new Map();
      const fogLayer=clone.querySelector('#fogLayer'),fog=fogLayer?.getAttribute('d')||'';
      const sightClip=clone.querySelector('#dungeonSightClip'),sight=sightClip?.getAttribute('data-dungeon-active')==='true'?Array.from(sightClip.querySelectorAll('path')).map(p=>p.getAttribute('d')||'').join(' '):null;
      const tone=Math.max(0,Math.min(100,Number(fogLayer?.getAttribute('data-fog-tone')||0))),opacity=Math.max(0,Math.min(100,Number(fogLayer?.getAttribute('data-fog-opacity')??100)));
      for(const image of clone.querySelectorAll('image[href]')){
        let src=image.getAttribute('href');if(!src)continue;
        if(image.id==='mapImage'&&(sight!==null||fog.trim()&&opacity>0)){
          const key=JSON.stringify([src,fog,tone,opacity,sight,...['x','y','width','height'].map(a=>image.getAttribute(a))]);
          if(!redacted||redacted.key!==key)redacted={key,data:await redactMapImage(image,fog,tone,opacity,sight)};
          src=redacted.data;fogLayer.setAttribute('data-fog-baked','true');
        }else if(image.id==='mapImage')redacted=null;
        let record=cache.get(src);
        if(!record){record={id:'a'+(++sequence),data:imageData(src)};cache.set(src,record);}
        used.add(src);
        try{assets.set(record.id,await record.data);}catch(e){cache.delete(src);throw e;}
        image.setAttribute('href','rpg-asset:'+record.id);
      }
      for(const key of cache.keys())if(!used.has(key))cache.delete(key);
      if([...assets.values()].reduce((n,s)=>n+s.length,0)>TOTAL_MAX)throw Error('Imagens demais na sala. Reduza o tamanho do cenário ou dos retratos.');
      const svg=new XMLSerializer().serializeToString(clone);
      const frame=JSON.stringify({svg,assets:[...assets.keys()]});
      if(frame.length>FRAME_MAX)throw Error('Mapa complexo demais para uma atualização remota.');
      return {frame,assets,svg};
    };
  }
  // Each connection has a single reliable ordered stream. Images are sent only when needed.
  async function sendParts(conn,kind,id,value){
    const max=kind==='asset'?ASSET_MAX:FRAME_MAX;
    if(typeof value!=='string'||!value.length||value.length>max)throw Error('Pacote fora dos limites.');
    const parts=[];
    for(let at=0;at<value.length;){
      let end=Math.min(value.length,at+SEND_CHUNK);
      if(end<value.length&&/[\uD800-\uDBFF]/.test(value[end-1]))end--;
      parts.push(value.slice(at,end));at=end;
    }
    for(let i=0;i<parts.length;i++){
      const start=Date.now();
      while(conn.open&&(Number(conn.dataChannel?.bufferedAmount||0)>512*1024||Number(conn.bufferSize||0)>24)){
        if(Date.now()-start>30000)throw Error('Conexão lenta ou interrompida.');
        await sleep(20);
      }
      if(!conn.open)throw Error('Conexão encerrada.');
      conn.send({v:1,t:'part',kind,id,i,n:parts.length,s:parts[i]});
      if(i%16===15)await sleep(0);
    }
  }
  function assembler(onValue){
    let pending=null;
    return p=>{
      if(!p||p.v!==1||p.t!=='part'||!['asset','frame'].includes(p.kind)||typeof p.id!=='string'||p.id.length>32||
        !Number.isInteger(p.i)||!Number.isInteger(p.n)||p.n<1||p.n>12000||p.i<0||p.i>=p.n||typeof p.s!=='string'||p.s.length>CHUNK)throw Error('Pacote inválido.');
      const max=p.kind==='asset'?ASSET_MAX:FRAME_MAX;
      if(p.i===0){if(pending)throw Error('Pacote interrompido.');pending={kind:p.kind,id:p.id,n:p.n,parts:[],size:0};}
      if(!pending||pending.kind!==p.kind||pending.id!==p.id||pending.n!==p.n||pending.parts.length!==p.i)throw Error('Pacote fora de ordem.');
      pending.size+=p.s.length;if(pending.size>max)throw Error('Pacote grande demais.');
      pending.parts.push(p.s);
      if(p.i===p.n-1){const done=pending;pending=null;onValue(done.kind,done.id,done.parts.join(''));}
    };
  }
  // Ordered channels permit compact string patches; the receiver still validates
  // the fully reconstructed SVG with the original allowlist.
  function frameDelta(previous,next,assets){
    if(typeof previous!=='string'||typeof next!=='string')return null;
    let start=0,end=0;const max=Math.min(previous.length,next.length);
    while(start<max&&previous.charCodeAt(start)===next.charCodeAt(start))start++;
    while(end<max-start&&previous.charCodeAt(previous.length-1-end)===next.charCodeAt(next.length-1-end))end++;
    return JSON.stringify({delta:{start,end,insert:next.slice(start,next.length-end)},assets});
  }
  function applyDelta(previous,delta){
    if(typeof previous!=='string'||!delta||!Number.isInteger(delta.start)||!Number.isInteger(delta.end)||delta.start<0||delta.end<0||delta.start+delta.end>previous.length||typeof delta.insert!=='string'||delta.start+delta.end+delta.insert.length>FRAME_MAX)throw Error('Atualização de mapa inválida.');
    return previous.slice(0,delta.start)+delta.insert+previous.slice(previous.length-delta.end);
  }
  function assetBlob(value){
    const comma=value.indexOf(','),mime=value.slice(5,comma).split(';')[0];
    const binary=atob(value.slice(comma+1)),bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes],{type:mime}));
  }
  function receiver(target,projection,onFrame){
    const assets=new Map();let total=0,previous=null;
    const receive=assembler((kind,id,value)=>{
      if(kind==='asset'){
        if(!assetId(id)||!validAsset(value)||assets.has(id)||total+value.length>TOTAL_MAX*2)throw Error('Imagem recebida inválida.');
        assets.set(id,{url:assetBlob(value),size:value.length});total+=value.length;return;
      }
      const f=JSON.parse(value);
      if(f.delta!==undefined)f.svg=applyDelta(previous,f.delta);
      if(typeof f.svg!=='string'||f.svg.length>FRAME_MAX||!Array.isArray(f.assets)||f.assets.length>2000||f.assets.some(a=>!assetId(a)||!assets.has(a)))throw Error('Quadro incompleto.');
      const doc=new DOMParser().parseFromString(f.svg,'image/svg+xml'),svg=doc.documentElement;
      if(svg.localName!=='svg'||svg.namespaceURI!==NS||doc.querySelector('parsererror')||doc.doctype)throw Error('Mapa SVG inválido.');
      const view=String(svg.getAttribute('viewBox')||'').trim().split(/\s+/).map(Number);
      if(view.length!==4||view.some(v=>!Number.isFinite(v))||view[2]<=0||view[3]<=0)throw Error('Câmera inválida.');
      const allowed=new Set(f.assets);
      // Only local SVG references and assets actually delivered through the data channel.
      for(const el of svg.querySelectorAll('*')){
        for(const a of Array.from(el.attributes)){
          if(a.name==='href'){
            const m=a.value.match(/^rpg-asset:(a[1-9]\d{0,11})$/);
            if(el.localName==='image'&&m&&allowed.has(m[1]))el.setAttribute('href',assets.get(m[1]).url);
            else el.removeAttribute('href');
          }else if(/url\s*\(/i.test(a.value)&&!/^\s*url\(#[a-zA-Z0-9_-]+\)\s*$/.test(a.value))el.removeAttribute(a.name);
          else if(/(?:javascript|https?|file):/i.test(a.value)&&a.name!=='xmlns')el.removeAttribute(a.name);
        }
      }
      // Reuse the local display's element/attribute allowlist instead of inserting raw markup.
      projection.syncMap(svg,target);
      previous=f.svg;
      for(const [key,data] of assets)if(!allowed.has(key)){assets.delete(key);total-=data.size;URL.revokeObjectURL(data.url);}
      onFrame();
    });
    receive.dispose=()=>{for(const data of assets.values())URL.revokeObjectURL(data.url);assets.clear();total=0;previous=null;};
    return receive;
  }
  function connectionState(conn){
    const pc=conn?.peerConnection;
    return [pc?.connectionState,pc?.iceConnectionState,conn?.dataChannel?.readyState].filter(Boolean).join(' / ')||'aguardando negociação';
  }
  function watchConnection(conn,notify){
    const pc=conn?.peerConnection;
    if(!pc?.addEventListener)return;
    const update=()=>notify(connectionState(conn),pc.iceConnectionState,pc.connectionState);
    for(const event of ['iceconnectionstatechange','connectionstatechange','signalingstatechange'])pc.addEventListener(event,update);
    update();
  }
  const api={iceOptions,roomNetwork,routeError,connectionState,watchConnection,cleanCode,validCode,code,format,peerId,loadPeer,snapshotter,sendParts,assembler,receiver,frameDelta,applyDelta,validAsset,ASSET_MAX,FRAME_MAX,CHUNK};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RPGMapRoom=api;
})(typeof window==='undefined'?globalThis:window);

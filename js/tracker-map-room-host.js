/* Mestre: cria sala e distribui apenas quadros públicos do mapa. */
(function(){
  'use strict';
  const el=id=>document.getElementById(id),api=window.RPGMapRoom,projection=window.RPGMapProjection;
  const source=el('battleMap'),button=el('mapRoom'),toolbar=el('mapTransmission');
  if(!source||!button||!toolbar)return;
  if(!api||!projection){button.addEventListener('click',()=>{el('mapRoomStatus').textContent='Arquivos da transmissão não carregaram. Atualize a página (Ctrl+F5) e tente novamente.';el('mapRoomStatus').dataset.state='error';});return;}
  let snapshot=api.snapshotter(source,projection);
  let peer=null,session=0,room='',timer=null,observer=null,dirty=true,building=false,current=null,seq=0,starting=false,ready=false,warning='',phase='',lastError='',deadline=null,reconnecting=false,lastDiagnostic='';
  const clients=new Map(),limit=6;
  const attempts=[]; const audit=[];
  function record(event){audit.push({at:new Date().toISOString(),event});if(audit.length>100)audit.shift();try{localStorage.setItem('rpg_room_security_audit',JSON.stringify(audit));}catch(_){}}
  function rateAllowed(){const now=Date.now();while(attempts.length&&now-attempts[0]>60000)attempts.shift();if(attempts.length>=30)return false;attempts.push(now);return true;}
  const viewerURL=new URL('tracker-map-room.html',location.href);
  el('mapRoomViewer').href=viewerURL.href;
  function status(message){
    const count=[...clients.values()].filter(c=>c.authorized&&c.conn.open).length;
    const online=ready&&!reconnecting;
    const state=starting||reconnecting?'connecting':ready?'online':lastError?'error':'idle';
    const node=el('mapRoomStatus');
    node.dataset.state=state;
    node.textContent=message||(starting?phase:reconnecting?'Reconectando ao servidor…':ready?('Sala online · '+count+'/'+limit+' telas'+(warning?' · '+warning:'')):lastError||'Escolha Local ou Wi-Fi.');
    button.setAttribute('aria-pressed',String(starting||ready));
    button.classList.toggle('tool-active',starting||ready);
    toolbar.classList.toggle('tool-active',starting||ready||el('mapTv').getAttribute('aria-pressed')==='true');
    button.querySelector('span').textContent=starting?'Conectando…':ready?'Wi-Fi ativo':'Wi-Fi';
    el('mapRoomEnd').disabled=!starting&&!ready;
    el('mapRoomDetails').hidden=!starting&&!ready&&!lastError;
    el('mapRoomRetry').hidden=!lastError||starting||ready;
    el('mapRoomCopyCode').disabled=!online;
    el('mapRoomCopy').disabled=!online;
    el('mapRoomCount').textContent=String(count);
    const diagnostic=el('mapRoomDiagnostic');if(diagnostic)diagnostic.textContent=lastDiagnostic||'Nenhuma tentativa de entrada registrada.';
  }
  function remove(c){
    clearTimeout(c.deadline);clients.delete(c.conn);
    try{c.conn.close();}catch(e){}
    if(c.session===session)status();
  }
  function stop(message){
    attempts.length=0;
    ++session;clearTimeout(deadline);deadline=null;starting=false;ready=false;reconnecting=false;room='';warning='';phase='';lastError='';lastDiagnostic='';dirty=true;building=false;current=null;snapshot=api.snapshotter(source,projection);
    if(observer)observer.disconnect();observer=null;clearInterval(timer);timer=null;
    for(const c of [...clients.values()])remove(c);
    const old=peer;peer=null;if(old)try{old.destroy();}catch(e){}
    el('mapRoomCode').textContent='';el('mapRoomLink').value='';status(message);
  }
  async function deliver(c,frame){
    if(c.sending||!c.authorized||!c.conn.open||c.last===frame.seq||Number(c.conn.dataChannel?.bufferedAmount||0)>64*1024)return;
    c.sending=true;
    try{
      for(const [id,data] of frame.assets){
        if(!c.known.has(id))await api.sendParts(c.conn,'asset',id,data);
      }
      const delta=c.delta&&c.previous?api.frameDelta(c.previous,frame.svg,[...frame.assets.keys()]):null;
      await api.sendParts(c.conn,'frame','f'+frame.seq,delta&&delta.length<frame.frame.length?delta:frame.frame);
      c.previous=frame.svg;c.last=frame.seq;c.known=new Set(frame.assets.keys());
    }catch(e){
      if(c.session===session){warning='Uma tela foi desconectada: '+e.message;remove(c);}
    }finally{c.sending=false;}
  }
  async function pump(){
    if(!ready||building||![...clients.values()].some(c=>c.authorized&&c.conn.open&&!c.sending))return;
    const active=session;
    if(dirty){
      building=true;dirty=false;
      try{const next=await snapshot();if(active!==session)return;if(!current||current.frame!==next.frame)current={...next,seq:++seq};if(warning.startsWith('Mapa:')){warning='';status();}}
      catch(e){if(active===session){warning='Mapa: '+e.message;lastDiagnostic=warning;status();for(const c of clients.values())if(c.authorized&&c.conn.open&&!c.sending)try{c.conn.send({v:1,t:'notice',message:warning});}catch(_){} }}
      finally{if(active===session)building=false;}
    }
    if(active===session&&current)for(const c of clients.values())void deliver(c,current);
  }
  function incoming(conn,active,net){
    if(active!==session||!ready||clients.size>=limit||!rateAllowed()){record('entrada recusada: limite ou sala indisponível');conn.on('open',()=>conn.close());setTimeout(()=>conn.close(),5000);return;}
    const c={conn,session:active,authorized:false,sending:false,last:-1,known:new Set(),deadline:null,messages:0,windowStart:Date.now()};
    clients.set(conn,c);
    lastDiagnostic='Tentativa recebida: negociando conexão entre dispositivos.';status();
    c.deadline=setTimeout(()=>{if(!c.authorized){lastDiagnostic='Tempo limite na negociação ou autorização ('+api.connectionState(conn)+').';remove(c);}},60000);
    conn.on('open',()=>{if(active!==session||!clients.has(conn))return;lastDiagnostic='Canal de dados aberto; aguardando código.';status();});
    api.watchConnection(conn,(state,ice)=>{if(active!==session||!clients.has(conn)||c.authorized)return;lastDiagnostic='Negociação WebRTC: '+state;status();if(ice==='failed'){lastDiagnostic=api.routeError(net);remove(c);}});
    conn.on('data',msg=>{
      if(active!==session||!clients.has(conn))return;
      const now=Date.now();if(now-c.windowStart>10000){c.windowStart=now;c.messages=0;}if(++c.messages>60){record('canal removido: excesso de mensagens');remove(c);return;}
      if(c.authorized){
        if(msg?.v===1&&msg.t==='ack'&&typeof msg.id==='string'){lastDiagnostic='Mapa recebido e exibido pelo espectador.';status();}
        if(msg?.v===1&&msg.t==='viewer-error'){lastDiagnostic='Erro informado pelo espectador: '+String(msg.message||'').slice(0,160);status();}
        return;
      }
      if(msg?.v!==1||msg.t!=='hello'||msg.code!==room){lastDiagnostic='Tentativa recusada: código ou protocolo inválido.';record('autorização recusada');remove(c);return;}
      clearTimeout(c.deadline);c.authorized=true;c.delta=msg.delta===true;record('espectador autorizado');lastDiagnostic='Espectador autorizado; preparando o primeiro mapa.';
      try{conn.send({v:1,t:'welcome'});}catch(e){lastDiagnostic='Falha ao confirmar entrada: '+e.message;remove(c);return;}
      dirty=true;status();void pump();
    });
    conn.on('close',()=>{if(clients.has(conn)){clearTimeout(c.deadline);clients.delete(conn);if(active===session){if(!c.authorized)lastDiagnostic='Canal fechado antes da autorização ('+api.connectionState(conn)+').';status();}}});
    conn.on('error',err=>{if(clients.has(conn)){lastDiagnostic='Erro do canal: '+String(err?.type||err?.message||'desconhecido');remove(c);}});
  }
  function fail(message){
    stop();lastError=message;el('mapRoomCode').textContent='—';status();
  }
  const errors={
    'browser-incompatible':'Navegador incompatível com WebRTC.',
    'invalid-id':'Identificador de sala recusado pelo servidor.',
    'unavailable-id':'Código em uso. Tente gerar outro.',
    'network':'Falha de rede ao acessar o servidor de sinalização.',
    'server-error':'Servidor de sinalização indisponível.',
    'socket-error':'Falha na conexão WebSocket. Verifique a rede ou firewall.',
    'socket-closed':'Conexão com o servidor encerrada.',
    'ssl-unavailable':'Conexão HTTPS segura indisponível.',
    'disconnected':'Servidor desconectado.'
  };
  async function start(){
    if(starting||ready)return;
    const active=++session;starting=true;lastError='';warning='';reconnecting=false;phase='Preparando sala…';status();
    deadline=setTimeout(()=>{if(active===session&&!ready)fail('Tempo limite da conexão. Confira a internet e tente novamente.');},30000);
    try{
      if(!window.crypto?.getRandomValues||!window.crypto?.subtle)throw Error('Abra o RPG-Systema por HTTPS em um navegador compatível.');
      room=api.code();el('mapRoomCode').textContent=api.format(room);
      const link=new URL(viewerURL.href);link.hash=room;el('mapRoomLink').value=link.href;
      phase='Carregando conexão Wi-Fi…';status();
      const [Peer,net]=await Promise.all([api.loadPeer(),api.roomNetwork()]);if(active!==session)return;
      phase='Conectando ao servidor de sinalização…';status();
      const id=await api.peerId(room);if(active!==session)return;
      const p=new Peer(id,net.peerOptions);peer=p;
      p.on('open',()=>{
        if(active!==session)return;
        clearTimeout(deadline);deadline=null;
        if(ready){reconnecting=false;warning='';status();return;}
        starting=false;ready=true;warning='';phase='';
        observer=new MutationObserver(()=>{dirty=true;});
        observer.observe(source,{attributes:true,childList:true,characterData:true,subtree:true});
        timer=setInterval(pump,50);status();
      });
      p.on('connection',conn=>incoming(conn,active,net));
      p.on('disconnected',()=>{
        if(active!==session)return;
        if(!ready){fail('Servidor desconectado durante a criação da sala. Tente novamente.');return;}
        reconnecting=true;status();
        clearTimeout(deadline);deadline=setTimeout(()=>{if(active===session&&reconnecting)fail('Não foi possível restabelecer a sinalização. Gere outra sala.');},20000);
        try{p.reconnect();}catch(e){fail('Não foi possível reconectar. Tente novamente.');}
      });
      p.on('error',err=>{
        if(active!==session)return;
        const reason=errors[err.type]||err.message||err.type||'Erro desconhecido de conexão.';
        if(!ready||reconnecting){fail(reason);return;}
        warning=reason;status();
      });
      p.on('close',()=>{if(active===session)fail('Conexão encerrada pelo servidor. Tente novamente.');});
    }catch(e){if(active===session)fail(e.message||'Falha ao iniciar a sala.');}
  }
  async function copy(value,buttonId){
    if(!ready||reconnecting||!value)return;
    const b=el(buttonId),original=buttonId==='mapRoomCopy'?'Copiar link':'Copiar código';
    try{await navigator.clipboard.writeText(value);b.textContent='Copiado!';setTimeout(()=>{b.textContent=original;},1500);}
    catch(e){el('mapRoomLink').focus();el('mapRoomLink').select();status('Não foi possível copiar automaticamente. Selecione o código ou link.');}
  }
  button.addEventListener('click',()=>{if(starting||ready){status();return;}void start();});
  el('mapRoomRetry').addEventListener('click',start);
  el('mapRoomEnd').addEventListener('click',()=>stop('Sala encerrada.'));
  el('mapRoomCopy').addEventListener('click',()=>copy(el('mapRoomLink').value,'mapRoomCopy'));
  el('mapRoomCopyCode').addEventListener('click',()=>copy(el('mapRoomCode').textContent,'mapRoomCopyCode'));
  new MutationObserver(()=>toolbar.classList.toggle('tool-active',starting||ready||el('mapTv').getAttribute('aria-pressed')==='true')).observe(el('mapTv'),{attributes:true,attributeFilter:['aria-pressed']});
  window.addEventListener('pagehide',()=>stop());
  status();
})();

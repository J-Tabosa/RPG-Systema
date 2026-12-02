/* Mestre: cria sala e distribui apenas quadros públicos do mapa. */
(function(){
  'use strict';
  const el=id=>document.getElementById(id),api=window.RPGMapRoom,projection=window.RPGMapProjection;
  const source=el('battleMap'),button=el('mapRoom'),dialog=el('mapRoomDialog');
  if(!source||!button||!dialog||!api||!projection)return;
  let snapshot=api.snapshotter(source,projection);
  let peer=null,session=0,room='',timer=null,observer=null,dirty=true,building=false,current=null,seq=0,starting=false,ready=false,warning='';
  const clients=new Map(),limit=6;
  const viewerURL=new URL('tracker-map-room.html',location.href);
  el('mapRoomViewer').href=viewerURL.href;
  function status(message){
    const count=[...clients.values()].filter(c=>c.authorized&&c.conn.open).length;
    el('mapRoomStatus').textContent=message||(starting?'Criando sala…':ready?(count+' de '+limit+' telas conectadas'+(warning?' · '+warning:'')):'Nenhuma sala ativa.');
    button.setAttribute('aria-pressed',String(ready));button.classList.toggle('tool-active',ready);
    el('mapRoomCreate').disabled=starting||ready;
    el('mapRoomEnd').disabled=!starting&&!ready;
    el('mapRoomDetails').hidden=!ready;
    el('mapRoomCount').textContent=String(count);
  }
  function remove(c){
    clearTimeout(c.deadline);clients.delete(c.conn);
    try{c.conn.close();}catch(e){}
    if(c.session===session)status();
  }
  function stop(message){
    ++session;starting=false;ready=false;room='';warning='';dirty=true;building=false;current=null;snapshot=api.snapshotter(source,projection);
    if(observer)observer.disconnect();observer=null;clearInterval(timer);timer=null;
    for(const c of [...clients.values()])remove(c);
    const old=peer;peer=null;if(old)try{old.destroy();}catch(e){}
    el('mapRoomCode').textContent='';el('mapRoomLink').value='';status(message);
  }
  async function deliver(c,frame){
    if(c.sending||!c.authorized||!c.conn.open||c.last===frame.seq)return;
    c.sending=true;
    try{
      for(const [id,data] of frame.assets){
        if(!c.known.has(id))await api.sendParts(c.conn,'asset',id,data);
      }
      await api.sendParts(c.conn,'frame','f'+frame.seq,frame.frame);
      c.last=frame.seq;c.known=new Set(frame.assets.keys());
    }catch(e){
      if(c.session===session){warning='Uma tela foi desconectada: '+e.message;remove(c);}
    }finally{c.sending=false;}
  }
  async function pump(){
    if(!ready||building||![...clients.values()].some(c=>c.authorized&&c.conn.open&&!c.sending))return;
    const active=session;
    if(dirty){
      building=true;dirty=false;
      try{const next=await snapshot();if(active!==session)return;current={...next,seq:++seq};if(warning.startsWith('Mapa:')){warning='';status();}}
      catch(e){if(active===session){warning='Mapa: '+e.message;status();for(const c of clients.values())if(c.authorized&&c.conn.open&&!c.sending)try{c.conn.send({v:1,t:'notice',message:warning});}catch(_){} }}
      finally{if(active===session)building=false;}
    }
    if(active===session&&current)for(const c of clients.values())void deliver(c,current);
  }
  function incoming(conn,active){
    if(active!==session||!ready||clients.size>=limit){conn.on('open',()=>conn.close());setTimeout(()=>conn.close(),5000);return;}
    const c={conn,session:active,authorized:false,sending:false,last:-1,known:new Set(),deadline:null};
    clients.set(conn,c);
    c.deadline=setTimeout(()=>{if(!c.authorized)remove(c);},15000);
    conn.on('data',msg=>{
      if(active!==session||!clients.has(conn))return;
      if(c.authorized)return; // viewers never control the master
      if(msg?.v!==1||msg.t!=='hello'||msg.code!==room){remove(c);return;}
      clearTimeout(c.deadline);c.authorized=true;
      conn.send({v:1,t:'welcome'});dirty=true;status();void pump();
    });
    conn.on('close',()=>{if(clients.has(conn)){clearTimeout(c.deadline);clients.delete(conn);if(active===session)status();}});
    conn.on('error',()=>{if(clients.has(conn))remove(c);});
  }
  async function start(){
    if(starting||ready)return;
    const active=++session;starting=true;warning='';status();
    try{
      const Peer=await api.loadPeer();if(active!==session)return;
      room=api.code();const id=await api.peerId(room);if(active!==session)return;
      const p=new Peer(id,{debug:0});peer=p;
      const timeout=setTimeout(()=>{if(active===session&&!ready)stop('Não foi possível criar a sala. Confira a internet e tente novamente.');},20000);
      p.on('open',()=>{
        if(active!==session||ready)return;
        clearTimeout(timeout);starting=false;ready=true;
        el('mapRoomCode').textContent=api.format(room);
        const link=new URL(viewerURL.href);link.hash=room;el('mapRoomLink').value=link.href;
        observer=new MutationObserver(()=>{dirty=true;});
        observer.observe(source,{attributes:true,childList:true,characterData:true,subtree:true});
        timer=setInterval(pump,125);status();
      });
      p.on('connection',conn=>incoming(conn,active));
      p.on('disconnected',()=>{if(active===session&&ready){warning='Sinalização desconectada; tentando reconectar.';status();try{p.reconnect();}catch(e){}}});
      p.on('error',err=>{if(active!==session)return;if(!ready){clearTimeout(timeout);stop('Falha ao criar sala: '+(err.type||err.message||'conexão indisponível'));}else{warning='Sinalização: '+(err.type||err.message||'erro');status();}});
      p.on('close',()=>{if(active===session)stop('Sala encerrada.');});
      p.on('open',()=>{if(active===session&&ready&&warning.startsWith('Sinalização')){warning='';status();}});
    }catch(e){if(active===session)stop(e.message);}
  }
  async function copy(){
    const field=el('mapRoomLink');if(!field.value)return;
    try{await navigator.clipboard.writeText(field.value);el('mapRoomCopy').textContent='Copiado!';setTimeout(()=>{el('mapRoomCopy').textContent='Copiar link';},1500);}
    catch(e){field.focus();field.select();}
  }
  button.addEventListener('click',()=>{status();if(!dialog.open)dialog.showModal();});
  el('mapRoomCreate').addEventListener('click',start);
  el('mapRoomEnd').addEventListener('click',()=>stop('Sala encerrada.'));
  el('mapRoomClose').addEventListener('click',()=>dialog.close());
  el('mapRoomCopy').addEventListener('click',copy);
  window.addEventListener('pagehide',()=>stop());
  status();
})();

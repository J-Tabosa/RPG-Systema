/* Tela remota: recebe o mapa, sem acesso ao armazenamento ou controles do mestre. */
(function(){
  'use strict';
  const el=id=>document.getElementById(id),api=window.RPGMapRoom,projection=window.RPGMapProjection;
  const form=el('roomForm'),target=el('tvMap'),field=el('roomCode'),join=el('roomJoin'),status=el('roomStatus'),panel=el('roomPanel'),controls=el('roomControls'),full=el('roomFullscreen');
  let peer=null,conn=null,session=0,deadline=null,connected=false,activeReceiver=null;
  if(!api||!projection){status.textContent='Arquivos da sala não carregaram. Atualize a página.';join.disabled=true;return;}
  function say(message){status.textContent=message;}
  function arm(active,ms,message){clearTimeout(deadline);deadline=setTimeout(()=>{if(active===session&&!connected)close(message());},ms);}
  function close(message){
    ++session;clearTimeout(deadline);deadline=null;connected=false;
    const c=conn,p=peer;conn=null;peer=null;
    if(c)try{c.close();}catch(e){}if(p)try{p.destroy();}catch(e){}
    activeReceiver?.dispose?.();activeReceiver=null;target.replaceChildren();target.removeAttribute('viewBox');projection.resetCamera?.(target);const cameraControls=el('viewerCameraControls');if(cameraControls)cameraControls.hidden=true;panel.hidden=false;controls.hidden=true;join.disabled=false;field.disabled=false;
    say(message||'Digite o código fornecido pelo mestre.');
  }
  async function connect(){
    if(join.disabled)return;
    const code=api.cleanCode(field.value);if(!api.validCode(code)){say('Confira o código: são 12 letras ou números.');field.focus();return;}
    field.value=api.format(code);const active=++session;join.disabled=true;field.disabled=true;say('Carregando serviço de conexão…');
    arm(active,30000,()=> 'Tempo limite ao conectar ao servidor de sinalização.');
    try{
      const [Peer,id,net]=await Promise.all([api.loadPeer(),api.peerId(code),api.roomNetwork()]);if(active!==session)return;
      say('Conectando ao servidor de sinalização…');
      const p=new Peer(net.peerOptions);peer=p;
      p.on('open',()=>{
        if(active!==session||conn)return;
        say('Servidor conectado. Procurando o mestre e negociando WebRTC…');
        const c=p.connect(id,{reliable:true,serialization:'json',label:'rpg-map-v1'});if(!c){close('Não foi possível iniciar o canal de dados.');return;}conn=c;
        arm(active,60000,()=> 'Tempo limite entre os aparelhos ('+api.connectionState(c)+'). '+api.routeError(net));
        api.watchConnection(c,(state,ice)=>{if(active!==session||c.open)return;say('Negociando conexão: '+state);if(ice==='failed')close(api.routeError(net));});
        let welcomed=false,firstFrameUntil=0;
        const waitForMap=()=>arm(active,Math.max(0,Math.min(25000,firstFrameUntil-Date.now())),()=>
          'A sala abriu, mas o mapa não chegou. Confira o mapa no aparelho do mestre e tente novamente.');
        const receive=api.receiver(target,projection,()=>{
          if(active!==session)return;clearTimeout(deadline);deadline=null;
          if(!connected){connected=true;panel.hidden=true;controls.hidden=false;const cameraControls=el('viewerCameraControls');if(cameraControls)cameraControls.hidden=false;try{c.send({v:1,t:'ack',id:'first-frame'});}catch(e){console.warn(e);}}
        });
        activeReceiver=receive;
        c.on('open',()=>{if(active!==session)return;say('Canal aberto. Aguardando autorização do mestre…');arm(active,20000,()=> 'Canal aberto, mas o mestre não confirmou a entrada.');try{c.send({v:1,t:'hello',code,delta:true});}catch(e){close('Falha ao enviar código: '+e.message);}});
        c.on('data',msg=>{
          if(active!==session)return;
          try{
            if(!welcomed){
              if(msg?.v!==1||msg.t!=='welcome')throw Error('Resposta de sala inválida.');
              welcomed=true;firstFrameUntil=Date.now()+120000;waitForMap();say('Sala encontrada. Recebendo o mapa…');return;
            }
            if(msg?.v===1&&msg.t==='notice'){if(!connected)close(String(msg.message||'Não foi possível preparar o mapa.').slice(0,220));return;}
            receive(msg);
            if(!connected)waitForMap();
          }catch(e){try{if(c.open)c.send({v:1,t:'viewer-error',message:String(e.message).slice(0,160)});}catch(_){}close('Falha ao receber mapa: '+e.message);}
        });
        c.on('close',()=>{if(active===session)close('A sala foi encerrada ou a conexão caiu. Você pode conectar novamente.');});
        c.on('error',err=>{if(active===session)close('Erro no canal de dados: '+(err?.type||err?.message||'desconhecido')+' ('+api.connectionState(c)+').');});
      });
      p.on('error',err=>{if(active===session&&!connected)close(err.type==='peer-unavailable'?'Sala não encontrada. Confira o código e confirme que o mestre deixou a aba aberta.':'Falha de sinalização: '+(err.type||err.message||'erro de conexão'));});
      p.on('disconnected',()=>{if(active===session&&!connected)close('Sinalização desconectada. Tente novamente.');});
      p.on('close',()=>{if(active===session)close('Conexão encerrada.');});
    }catch(e){if(active===session)close(e.message);}
  }
  form.addEventListener('submit',e=>{e.preventDefault();void connect();});
  el('roomCancel').addEventListener('click',()=>close());
  el('roomLeave').addEventListener('click',()=>close('Você saiu da sala.'));
  field.addEventListener('input',()=>{const raw=api.cleanCode(field.value).replace(/[^A-Z0-9]/g,'');if(raw.length===12)field.value=api.format(raw);});
  async function fullscreen(){
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch(e){full.title='Tela cheia indisponível. Use o modo tela cheia do navegador.';}
  }
  full.hidden=typeof document.documentElement.requestFullscreen!=='function';
  full.addEventListener('click',fullscreen);
  document.addEventListener('keydown',e=>{if(connected&&e.key.toLowerCase()==='f'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();fullscreen();}});
  window.addEventListener('pagehide',()=>close());
  const code=api.cleanCode(location.hash.slice(1));if(api.validCode(code))field.value=api.format(code);
  if(!window.RTCPeerConnection||!window.crypto?.subtle){join.disabled=true;say('Este navegador não suporta WebRTC seguro. Use Chrome, Edge ou outro dispositivo compatível.');}
})();

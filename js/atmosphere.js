/* Ambient mist: independent from game state and map visibility. */
(function(){
  'use strict';
  const KEY='rpg_home_mist_motion';
  function init(){
    const body=document.body;
    if(!body||document.getElementById('rpgAmbientMist'))return;
    const viewer=body.classList.contains('rpg-atmosphere-viewer');
    const lowMemory=Number(navigator.deviceMemory)>0&&navigator.deviceMemory<=4;
    const lowCpu=Number(navigator.hardwareConcurrency)>0&&navigator.hardwareConcurrency<=4;
    body.classList.toggle('rpg-mist-lite',viewer||body.classList.contains('advanced-tracker')||lowMemory||lowCpu);

    const mist=document.createElement('div');
    mist.id='rpgAmbientMist';mist.className='rpg-ambient-mist';mist.setAttribute('aria-hidden','true');
    body.prepend(mist);
    let active=true;
    function read(){try{return localStorage.getItem(KEY)!=='off';}catch(_){return true;}}
    active=read();
    let button=document.getElementById('homeMistToggle');
    if(!button){
      button=document.createElement('button');button.id='homeMistToggle';button.type='button';
      const actions=document.querySelector('.header-actions');
      if(!viewer&&actions){const menu=actions.querySelector('#appMenuBtn');actions.insertBefore(button,menu||null);}
      else body.appendChild(button);
    }
    button.classList.remove('theme-icon-btn');
    button.classList.add('rpg-mist-toggle');
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');
    svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d','M4 10a4 4 0 0 1 4-4 5 5 0 0 1 9-1 4 4 0 0 1 3 5 M3 14h18 M5 18h14 M8 21h8');
    svg.append(path);const label=document.createElement('span');label.className='rpg-mist-label';button.replaceChildren(svg,label);
    function render(){
      body.classList.toggle('rpg-mist-off',!active);
      button.setAttribute('aria-pressed',String(active));
      button.setAttribute('aria-label',active?'Névoa ambiente ligada — desligar':'Névoa ambiente desligada — ligar');
      button.title=active?'Desligar névoa ambiente':'Ligar névoa ambiente';
      label.textContent=active?'Névoa: ON':'Névoa: OFF';
    }
    button.addEventListener('click',()=>{
      active=!active;try{localStorage.setItem(KEY,active?'on':'off');}catch(_){}render();
    });
    window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null){active=read();render();}});
    function visibility(){body.classList.toggle('rpg-mist-hidden',document.hidden);}
    document.addEventListener('visibilitychange',visibility);
    // Do not spend GPU resources on a full-screen projected map.
    document.addEventListener('fullscreenchange',()=>{
      body.classList.toggle('rpg-mist-fullscreen',viewer&&!!document.fullscreenElement);
    });
    render();visibility();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();

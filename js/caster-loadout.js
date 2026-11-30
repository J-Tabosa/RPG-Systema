/* Seleção de grimório para encontros D&D 5e (2014); não gerencia slots/preparo. */
(function(){
  'use strict';
  const classes=['Mago','Feiticeiro','Bruxo','Bardo','Clérigo','Druida','Artífice','Paladino','Patrulheiro','Necromante','Bruxa','Mago de Guerra','Mártir','Investigador'];
  const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  const clone=v=>JSON.parse(JSON.stringify(v));
  const level=v=>Math.max(1,Math.min(20,Math.trunc(Number(v)||1)));
  function profile(cls,l){
    l=level(l);const c=norm(cls);
    if(!classes.some(x=>norm(x)===c))return {max:0,cantrips:0,count:0,enabled:false};
    const half=['paladino','patrulheiro'].includes(c),art=c==='artifice',war=c==='bruxo';
    const max=half?(l<2?0:Math.min(5,Math.ceil(l/4))):art?Math.min(5,Math.ceil(l/4)):Math.min(9,Math.ceil(l/2));
    const baseCantrips={mago:3,feiticeiro:4,bruxo:2,bardo:2,clerigo:3,druida:2,artifice:2,paladino:0,patrulheiro:0}[c];
    const cantrips=half?0:(baseCantrips??2)+(l>=4?1:0)+(l>=10?1:0);
    const bard=[4,5,6,7,8,9,10,11,12,14,15,15,16,18,19,19,20,22,22,22];
    const sorc=[2,3,4,5,6,7,8,9,10,11,12,12,13,13,14,14,15,15,15,15];
    const pact=[2,3,4,5,6,7,8,9,10,10,11,11,12,12,13,13,14,14,15,15];
    const ranger=[0,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11];
    // Encounter loadout; prepared classes use a manageable sample, not ability-dependent RAW prep.
    const count=half?(c==='patrulheiro'?ranger[l-1]:l<2?0:Math.floor(l/2)+2):art?Math.floor(l/2)+2:war?pact[l-1]+Math.max(0,Math.min(4,Math.floor((l-9)/2))):c==='bardo'?bard[l-1]:c==='feiticeiro'?sorc[l-1]:Math.min(20,l+3);
    return {max,cantrips,count,enabled:true,war,pactMax:Math.min(5,Math.ceil(l/2))};
  }
  function eligible(spells,cls,l){
    const p=profile(cls,l);if(!p.enabled)return [];
    return spells.filter(s=>Array.isArray(s.classes)&&s.classes.some(x=>norm(x)===norm(cls))&&Number.isInteger(Number(s.nivel))&&Number(s.nivel)>=0&&Number(s.nivel)<=p.max&&(Number(s.nivel)!==0||p.cantrips>0));
  }
  function randomSpells(spells,cls,l,style='',rng=Math.random){
    const p=profile(cls,l),pool=eligible(spells,cls,l),result=[],used=new Set();
    const role=norm(style);
    function weight(s){
      const r=s.resolucao||{},school=norm(s.escola),text=norm([s.nome,s.descricao,r.efeito].join(' ')),damage=!!r.dano||r.tipo==='ataque',heal=!!r.cura||r.tipo==='cura'||/restaura.*pontos de vida|cura|curar/.test(text);
      if(/suporte|cura/.test(role))return heal?8:(!damage&&/abjuracao|encantamento|transmutacao/.test(school))?4:damage?0.7:2;
      if(/dps|atacante|furtivo|assassino/.test(role))return damage?6:/ilusao|necromancia/.test(school)?3:1;
      if(/controle|utility/.test(role))return /conjuracao|encantamento|ilusao|transmutacao/.test(school)||/impedido|paralisado|restrito|terreno dificil/.test(text)?5:damage?1:2;
      if(/tank|tanque|protetor/.test(role))return /abjuracao/.test(school)||heal?6:damage?2:1;
      if(/diplomatico|social|explorador|scout/.test(role))return /adivinhacao|ilusao|encantamento/.test(school)?6:damage?0.7:2;
      return damage?3:1;
    }
    function pick(circle){
      const list=pool.filter(s=>Number(s.nivel)===circle&&!used.has(s.id));
      if(!list.length)return false;
      let roll=rng()*list.reduce((a,s)=>a+weight(s),0);let sp=list[list.length-1];for(const candidate of list){roll-=weight(candidate);if(roll<=0){sp=candidate;break;}}used.add(sp.id);result.push(sp);return true;
    }
    for(let i=0;i<p.cantrips;i++)if(!pick(0))break;
    // First cover each available circle. Warlock 6–9 = at most one Mystic Arcanum each.
    let remaining=p.count;
    for(let k=p.max;k>=1&&remaining>0;k--)if(pick(k))remaining--;
    while(remaining>0){
      const circles=Array.from({length:p.war?p.pactMax:p.max},(_,i)=>i+1).filter(k=>pool.some(s=>Number(s.nivel)===k&&!used.has(s.id)));
      if(!circles.length)break;
      if(pick(circles[Math.min(circles.length-1,Math.floor(rng()*circles.length))]))remaining--;else break;
    }
    return result.sort((a,b)=>Number(a.nivel)-Number(b.nivel)||String(a.nome).localeCompare(String(b.nome),'pt-BR'));
  }
  function toSpell(s){
    const c=window.RPGCatalogo;
    return {name:s.nome,level:Number(s.nivel)||0,school:s.escola||'',cast:c.formatCasting(s.conjuracao),range:c.formatRange(s.alcance),aoe:c.formatArea(s.area),duration:c.formatDuration(s.duracao),desc:c.formatSpellDescription(s),descricaoCompleta:s.descricaoCompleta||s.descricao||'',escalonamento:s.escalonamento||'',textoStatus:s.textoStatus||'',catalogId:s.id,alcance:clone(s.alcance||{}),area:clone(s.area||{forma:'nenhuma'}),resolucao:clone(s.resolucao||{}),structured:clone(s)};
  }
  function toItem(s){
    const cat=({arma:'arma',armadura:'armadura',equipamento:'item',utilizavel:'item',magico:'magico'})[s.categoria]||'item';
    return {name:s.nome,cat,weight:Number(s.pesoKg)||0,qty:1,desc:s.descricao||'',catalogId:s.id,catalogCategory:s.categoria,catalogData:clone(s),equipped:true};
  }
  window.RPGCaster={classes,norm,level,profile,eligible,randomSpells,toSpell,toItem};
})();
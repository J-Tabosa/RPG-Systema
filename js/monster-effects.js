/* Geometria de habilidades do bestiário. Não confunde alcance individual com área. */
(function(root){
  'use strict';
  const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\u00ad/g,'').replace(/[’‘]/g,"'").toLowerCase().replace(/\s+/g,' ').trim();
  const D=String.raw`(\d+(?:[.,]\d+)?)\s*-?\s*(feet|foot|ft\.?|pes?|metros?|m\b)`;
  const rx=s=>new RegExp(s,'i');
  const meters=(v,u)=>Math.round(Number(v.replace(',','.'))*(/^(feet|foot|ft|pes?)/.test(u)?.3:1)*100)/100;
  function read(s,re){const m=s.match(rx(re));return m?meters(m[1],m[2]):0;}
  const distance=d=>({tipo:'distancia',distancia:d,unidade:'m'});
  const self={tipo:'pessoal',distancia:0,unidade:'m'};
  const unknown={tipo:'especial',distancia:0,unidade:'m'};
  function geometry(h,monster){
    const s=norm(h.descOriginal||h.desc),name=norm(h.nameOriginal||h.name);
    const plain=()=>({area:{forma:'nenhuma',origem:'ponto',unidade:'m'},alcance:unknown,geometriaStatus:'revisar-variante'});
    // Explicit override supplied by editor/import; dimensions are never inferred over it.
    if(h.area?.forma&&h.alcance?.tipo)return {area:h.area,alcance:h.alcance,geometriaStatus:h.geometriaStatus||'personalizado',...(h.trajetoria?{trajetoria:true}:{})};
    if(/\b(?:conjuracao|spellcasting)\b/.test(name)||/destroys? a [\d-]+foot cube|destroi um cubo/.test(s))return plain();
    const base=plain(),area=(forma,dim,origin='conjurador',reach=self,review=false)=>({area:{forma,origem:origin,unidade:'m',...dim},alcance:reach,geometriaStatus:review?'revisar-variante':'habilidade-fonte'});
    const ranged=read(s,String.raw`(?:range|distancia)\s*`+D)||read(s,String.raw`(?:range|distancia|alcance)\s*(\d+(?:[.,]\d+)?)\s*/\s*\d+(?:[.,]\d+)?\s*(feet|foot|ft\.?|pes?|metros?|m\b)`);
    const pointRange=read(s,String.raw`(?:centered on (?:a|one) point|point|ponto|espaco|space|local)\b[^.;]{0,100}?(?:within|a ate|ate)\s*`+D);
    const teleport=read(s,String.raw`(?:teleports? up to|teleporta(?:-se)? ate)\s*`+D);
    const targetPoint=/centered on (?:a|the|one|that) (?:point|target|creature)|centrad[oa] (?:em um ponto|no ponto|nesse ponto|naquele ponto|no alvo|na criatura)|destination space|espaco de destino/.test(s);
    const centeredSelf=/centrad[oa] (?:em si|nele\b|nela\b|na propria|no proprio|no espaco dele|no espaco dela)|centered on (?:itself|the [\w-]+ itself)/.test(s);
    const point=!centeredSelf&&(targetPoint||!!pointRange);
    const targetDistance=read(s,String.raw`(?:choose|chooses|targets?|escolhe|escolher)[^.;]{0,100}?(?:within|a ate|ate)\s*`+D);
    const reach=pointRange||teleport||targetDistance||ranged;
    const origin=point?'ponto':'conjurador',range=point?(reach?distance(reach):unknown):self;
    // A ray that disintegrates part of an object is not a cube-shaped attack.
    const shapeText=s.split(/if the target is a nonmagical object|se o alvo for um objeto nao magico|\bspellcasting\.|\bconjuracao\./)[0];
    const cone=read(shapeText,D+String.raw`\s*(?:-\s*)?cone\b`)||read(shapeText,String.raw`\bcone (?:de|com)\s*(?:[a-z]+\s+){0,4}?`+D);
    const long=read(shapeText,D+String.raw`\s*-?\s*(?:long|de comprimento)\b`);
    const wide=read(shapeText,D+String.raw`\s*-?\s*(?:wide|de largura)\b`);
    const line=read(shapeText,String.raw`\blinha (?:de|com)\s*(?:[a-z]+\s+){0,4}?`+D);
    const lineShape=/\b(?:line|linha)\b/.test(shapeText.replace(/\b(?:line of sight|linha de visao)\b/g,''));
    if(lineShape&&long&&wide&&!cone)return area('linha',{comprimento:long,largura:wide},'conjurador',self);
    if(line&&wide&&!cone&&!/linha reta/.test(shapeText))return area('linha',{comprimento:long||line,largura:wide},'conjurador',self,!long);
    if(cone)return area('cone',{comprimento:cone},'conjurador',self,!!(long&&wide));
    const radius=read(shapeText,D+String.raw`\s*-?\s*(?:radius|de raio)\b`)||read(shapeText,String.raw`\b(?:raio de|raio igual a)\s*`+D);
    const diameter=read(shapeText,D+String.raw`\s*-?\s*(?:diameter|de diametro)\b`)||read(shapeText,String.raw`\bdiametro de\s*`+D);
    const emanation=read(shapeText,D+String.raw`\s*-?\s*emanation\b`)||read(shapeText,String.raw`\bemanacao de\s*`+D);
    const size=shape=>read(shapeText,D+'\\s*-?\\s*'+shape+'\\b')||read(shapeText,'\\b'+shape+' (?:de|com)\\s*'+D);
    const cube=size('(?:cube|cubo)'),square=size('(?:square|quadrado)'),sphere=size('(?:sphere|esfera)');
    const multi=/\b(?:each|every|all|any) (?:\w+ ){0,5}(?:creature|enemy|ally|creatures|enemies|allies)\b|\b(?:cada|qualquer|todas? as|todos? os) (?:\w+ ){0,5}(?:criaturas?|inimigos?|aliados?)\b/.test(shapeText);
    if(emanation)return area('emanacao',{raio:emanation},origin,range,point&&!reach);
    if(/\b(?:cylinder|cilindro)\b/.test(shapeText)&&(radius||diameter))return area('cilindro',{raio:radius||diameter/2,altura:read(shapeText,D+'\\s*-?\\s*(?:high|tall|de altura)')},origin,range,point&&!reach);
    if(/\b(?:sphere|esfera)\b/.test(shapeText)&&(radius||diameter||sphere))return area('esfera',{raio:radius||diameter/2||sphere},origin,range,(!radius&&!diameter)||(point&&!reach));
    if(cube){const d=/brecha extraplanar/.test(shapeText)?read(shapeText,String.raw`a ate\s*`+D):0;return area('cubo',{comprimento:cube,largura:cube,...(/centered on itself|centrad[oa] (?:em si|nele|nela|no espaco dele)/.test(shapeText)?{centrada:true}:{})},d?'ponto':origin,d?distance(d):range,point&&!reach);}
    if(square)return area('quadrado',{comprimento:square,largura:square},origin,range,point&&!reach);
    if(radius&&multi&&!/bright light|luz plena|luz brilhante|tunnel|tunel/.test(shapeText))return area('esfera',{raio:radius},origin,range,point&&!reach);
    // Straight-line charge is a movement guide, not an area attack.
    const charge=read(s,D.replace(String.raw`\s*-?`,String.raw`\+?\s*-?`)+String.raw`\s*(?:straight toward|em linha reta (?:ate|em direcao|na direcao))\b`);
    if(charge&&/\b(?:investida|charge|bote|pounce|trampling)\b/.test(name)&&/target|alvo|criatura|creature/.test(s)){
      const width=({'grande':3,'enorme':4.5,'imenso':6})[norm(monster?.tamanho)]||1.5;
      return {...area('linha',{comprimento:charge,largura:width},'conjurador',self,true),trajetoria:true};
    }
    const near=read(shapeText,String.raw`(?:each|every|all|any|cada|qualquer|todas? as|todos? os)\s+(?:[\w'-]+\s+){0,8}(?:creatures?|enem(?:y|ies)|all(?:y|ies)|criaturas?|inimigos?|aliados?)\b[^.;]{0,85}?(?:within|a ate|ate|a menos de)\s*`+D);
    if(near&&multi&&!/each creature within [^.;]*(?:of the target|of that point)|cada criatura[^.;]*(?:do alvo|desse ponto)/.test(shapeText))return area('emanacao',{raio:near},origin,range,true);
    const melee=read(s,String.raw`(?:reach|alcance)\s*`+D);
    const single=read(s,String.raw`(?:within|a ate|ate)\s*`+D);
    const singleRange=ranged||melee||(/\b(?:one|a single|um|uma) (?:\w+ ){0,4}(?:creature|target|criatura|alvo)\b/.test(s)?single:0);
    if(singleRange)base.alcance=distance(singleRange);
    return base;
  }
  function asEffect(h,m){
    const g=geometry(h,m);
    const generic=/^(acoes|caracteristicas)$/i.test(norm(h.name));
    const title=generic?String(h.desc||'').match(/^([^.!?]{1,85})\.\s+(?=Ataque|O |A |Os |As |Um |Uma |Cada )/u)?.[1]:null;
    const defaultResolution=g.trajetoria?{}:{dano:/\b(?:damage|dano)\b/i.test(h.desc||'')?'manual':'',cura:/\b(?:regains? hit points|recupera pontos de vida)\b/i.test(h.desc||'')?'manual':''};
    const explicitResolution=h.resolucao&&typeof h.resolucao==='object'?h.resolucao:{};
    const explicitField=h.campo&&typeof h.campo==='object'?h.campo:{};
    const flags=Array.isArray(explicitField.flags)?explicitField.flags.filter(flag=>['difficult','damage','effect','cover'].includes(flag)):[];
    return {nome:title||h.name||'Habilidade',descricao:h.desc||'',...g,habilidade:true,habilidadeId:h.id,tipoHabilidade:h.level,resolucao:{...defaultResolution,...explicitResolution},campo:{flags:[],review:g.geometriaStatus==='revisar-variante',...explicitField,flags}};
  }
  function asEffects(h,m){
    // Some abilities explicitly choose between cone and line (e.g. Xarrorn).
    const text=h.descOriginal||h.desc||'';
    if(!h.area&&/\b(?:cone)\b/i.test(text)&&/\b(?:linha|line)\b/i.test(text)){
      const parts=text.split(/\s+(?:ou|or)\s+(?=(?:uma? |an? )?(?:linha|line|cone)\b)/i);
      if(parts.length===2){
        const variants=parts.map(part=>geometry({...h,descOriginal:part},m));
        if(variants.every(v=>v.area.forma!=='nenhuma')&&variants[0].area.forma!==variants[1].area.forma){
          return variants.map(v=>({...asEffect(h,m),...v,nome:(h.name||'Habilidade')+' — '+(v.area.forma==='linha'?'Linha':'Cone'),geometriaStatus:'revisar-variante',campo:{flags:[],review:true}}));
        }
      }
    }
    return [asEffect(h,m)];
  }
  const api={geometry,asEffect,asEffects};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RPGMonsterEffects=api;
})(typeof window==='undefined'?globalThis:window);

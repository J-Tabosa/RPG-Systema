(function(root){
'use strict';
const Q=root.CampaignQoL,{el,button,modal,field}=Q;
function variant(c,f,refresh){const d=modal('Criar variante · '+f.name),form=el('form',undefined,'worldbook-form'),name=field(form,'Nome da variante','text',f.name+' — Variante'),hp=field(form,'Multiplicador de PV','number',1.5),ac=field(form,'Bônus de CA','number',1),nd=field(form,'ND (revise após modificar)','text',f.level??'0'),save=el('button','Criar variante','btn primary');hp.min='.1';hp.step='.1';save.type='submit';form.append(el('p','A criatura original permanecerá intacta. O ND é definido pelo mestre, não recalculado automaticamente.'),button('Cancelar',()=>d.close()),save);form.onsubmit=async e=>{e.preventDefault();try{await Q.update(c,(v,fs)=>{const original=fs.find(x=>x.id===f.id);if(!original)throw Error('Ficha original indisponível.');const copy=Q.variant(original,uid(),name.value,hp.value,ac.value);copy.level=nd.value;v.worldbook={...v.worldbook,bestiario:[...new Set([...Q.arr(v.worldbook?.bestiario),f.id,copy.id])]};return {sheets:[...fs,copy]};});d.close();refresh();}catch(err){alert(err.message);}};d.append(form);d.showModal();}
root.CampaignBestiaryQoL={variant};
})(window);

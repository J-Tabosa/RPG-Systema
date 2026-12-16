/* Validação compartilhada de dados externos; não substitui autorização de servidor. */
(function(root){
 'use strict';
 const MAX_JSON=32*1024*1024,MAX_IMAGE=24*1024*1024;
 const raster=/^data:image\/(?:png|jpe?g|webp|gif|bmp|avif);base64,[A-Za-z0-9+/=\s]+$/i;
 const safeId=/^[A-Za-z0-9_-]{1,160}$/;
 const dangerousKey=new Set(['__proto__','constructor','prototype']);
 function file(file,limit=MAX_JSON){if(!file||!Number.isFinite(file.size)||file.size>limit||file.size<1)throw Error('Arquivo vazio ou acima do limite de tamanho.');}
 function image(value){return typeof value==='string'&&value.length<=MAX_JSON&&raster.test(value);}
 function imageFile(f){file(f,MAX_IMAGE);if(!/^image\/(?:png|jpeg|webp|gif|bmp|avif)$/i.test(f.type))throw Error('Use uma imagem raster PNG, JPEG, WebP, GIF, BMP ou AVIF.');}
 function escape(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 function jsArg(value){return escape(JSON.stringify(String(value??'')));}
 function parse(text,{richText=false}={}){
   if(typeof text!=='string'||text.length>MAX_JSON)throw Error('JSON acima do limite.');
   const data=JSON.parse(text,(k,v)=>{if(dangerousKey.has(k))throw Error('Propriedade proibida no JSON.');return v;});
   let count=0;
   function walk(v,k,depth){
     if(++count>700000||depth>45)throw Error('JSON complexo demais.');
     if(typeof v==='string'){
       if(/^(?:characterImg|fullBodyImg|coverImgBase64|atlasImageBase64)$/i.test(k)){if(v&&!image(v))throw Error('Imagem incorporada inválida.');return;}
       if(k==='id'&&!safeId.test(v))throw Error('Identificador inválido.');
       if(richText&&k==='texto')return;
       if(/<\s*\/?\s*[a-z!]|(?:javascript|vbscript)\s*:|&(?:#x?0*3c|lt);/i.test(v)||/["']\s+(?:on[a-z]+|srcdoc|style|src|href)\s*=/i.test(v))throw Error('Conteúdo HTML ou código inesperado no JSON.');
       if(v.length>1000000)throw Error('Campo muito grande.');
     }else if(v&&typeof v==='object'){for(const [key,value] of Object.entries(v)){if(key.length>200)throw Error('Chave muito grande.');walk(value,key,depth+1);}}
   }
   if(!data||typeof data!=='object')throw Error('Objeto JSON esperado.');
   walk(data,'',0);return data;
 }
 const api={file,image,imageFile,escape,jsArg,parse,MAX_JSON,MAX_IMAGE};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RPGSecurity=api;
})(typeof window==='undefined'?globalThis:window);

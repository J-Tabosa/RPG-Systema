/* Portable square-grid base maps. Inventory and combat state stay in their own records. */
(function(root){
'use strict';
const node=typeof module!=='undefined'&&module.exports;
const dungeon=node?require('./tracker-dungeon-geometry.js'):root.RPGDungeon;
const SCHEMA='rpg-systema-base-map-v1',MAX_DIMENSION=120,CELL_SIZE=48;
const kinds=['npc','player','chest'];
const inside=(point,cols,rows)=>Number.isInteger(point?.x)&&Number.isInteger(point?.y)&&point.x>=0&&point.y>=0&&point.x<cols&&point.y<rows;
function cleanSegments(segments,cols,rows){
 const inBounds=p=>p.x>=-1e-7&&p.y>=-1e-7&&p.x<=cols+1e-7&&p.y<=rows+1e-7;
 return dungeon.clean({segments}).segments.filter(s=>inBounds(s.a)&&inBounds(s.b));
}
function roomWalls(a,b,id){
 const vertices=[a,{x:b.x,y:a.y},b,{x:a.x,y:b.y}];
 return vertices.map((p,i)=>({id:id+'_'+i,kind:'wall',open:false,a:p,b:vertices[(i+1)%4]}));
}
function cleanMarkers(markers,cols,rows){
 return (Array.isArray(markers)?markers:[]).filter(m=>inside(m,cols,rows)&&kinds.includes(m.kind)&&typeof m.name==='string')
   .slice(0,600).map(({kind,x,y,name})=>({kind,x,y,name:name.slice(0,120)}));
}
function imageLayout(image,cols,rows){
 if(!image)return null;
 const scale=Math.min(cols/image.w,rows/image.h);
 return {x:(cols-image.w*scale)/2,y:(rows-image.h*scale)/2,w:image.w*scale,h:image.h*scale};
}
function pack(base,image,markers){
 return {format:SCHEMA,name:base.nome,cols:base.cols,rows:base.rows,
   segments:cleanSegments(base.segments,base.cols,base.rows),markers:cleanMarkers(markers,base.cols,base.rows),
   image:image?{url:image.url,w:image.w,h:image.h}:null};
}
async function read(value,security){
 const {cols,rows}=value||{};
 if(value?.format!==SCHEMA||![cols,rows].every(v=>Number.isInteger(v)&&v>0&&v<=MAX_DIMENSION)||!Array.isArray(value.segments))throw Error('Arquivo de mapa da base inválido.');
 const segments=cleanSegments(value.segments,cols,rows);
 if(segments.length!==value.segments.length)throw Error('O arquivo contém paredes ou portas inválidas.');
 let image=null;
 if(value.image){
   const {url,w,h}=value.image;
   if(!security.image(url)||!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>64000000)throw Error('Imagem do mapa inválida.');
   const source=new Image();source.src=url;await source.decode();
   if(source.naturalWidth!==w||source.naturalHeight!==h)throw Error('As dimensões da imagem não correspondem ao arquivo.');
   const [header,encoded]=url.split(',');
   const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
   image={blob:new Blob([bytes],{type:header.slice(5,-7)}),w,h};
 }
 return {cols,rows,segments,image,markers:cleanMarkers(value.markers,cols,rows)};
}
function trackerState(layout,state){
 const {cols,rows,segments,markers,image}=layout,placement=imageLayout(image,cols,rows);
 return {
   ...state,
   settings:{...state.settings,type:'square',cols,rows,size:CELL_SIZE},
   dungeon:{enabled:false,segments,facing:{},range:18},
   image:image?{...image,x:placement.x*CELL_SIZE,y:placement.y*CELL_SIZE,scale:placement.w*CELL_SIZE/image.w}:null,
   baseMarkers:markers,positions:[],terrain:[],fog:[],fogAll:false,manualAreas:[],terrainExtras:null
 };
}
const api={MAX_DIMENSION,CELL_SIZE,inside,cleanSegments,roomWalls,cleanMarkers,imageLayout,pack,read,trackerState};
if(node)module.exports=api;
else root.RPGBaseMap=api;
})(typeof window==='undefined'?globalThis:window);

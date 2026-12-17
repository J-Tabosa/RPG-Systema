(function(){
const $=id=>document.getElementById(id),theme=$('settingTheme'),mist=$('settingMist'),perf=$('settingPerformance'),status=$('storageStatus');
function read(){theme.value=localStorage.getItem('rpg_theme')==='light'?'light':'dark';mist.checked=localStorage.getItem('rpg_home_mist_motion')!=='off';perf.checked=localStorage.getItem('rpg_performance_mode')==='on';}
function save(key,value){try{localStorage.setItem(key,value);window.dispatchEvent(new StorageEvent('storage',{key,newValue:value}));}catch(e){status.textContent='Não foi possível salvar: '+e.message;read();}}
theme.onchange=()=>save('rpg_theme',theme.value);mist.onchange=()=>save('rpg_home_mist_motion',mist.checked?'on':'off');perf.onchange=()=>save('rpg_performance_mode',perf.checked?'on':'off');
window.addEventListener('storage',read);read();
async function storage(){try{const estimate=await navigator.storage?.estimate?.(),persistent=await navigator.storage?.persisted?.();status.textContent=(estimate?'Uso estimado: '+(estimate.usage/1048576).toFixed(1)+' MB de '+(estimate.quota/1048576).toFixed(0)+' MB disponíveis para a origem. ':'')+(persistent?'Armazenamento persistente concedido.':'O navegador pode remover dados sob pressão de espaço. Faça backups.');}catch(e){status.textContent=e.message;}}
$('persistStorage').onclick=async()=>{try{if(!navigator.storage?.persist)throw Error('Recurso não suportado.');await navigator.storage.persist();await storage();}catch(e){status.textContent=e.message;}};void storage();
const out=$('backupStatus'),exp=$('globalExport'),imp=$('globalImport');let busy=false;
async function run(fn){if(busy)return;busy=true;exp.disabled=imp.disabled=true;try{await fn();}catch(e){out.textContent='Falha: '+e.message;}finally{busy=false;exp.disabled=imp.disabled=false;await storage();}}
exp.onclick=()=>run(async()=>{out.textContent='Preparando backup…';const blob=await RPGGlobalBackup.exportAll();const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download='RPG-Systema_Backup_'+new Date().toISOString().slice(0,10)+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(u),30000);out.textContent='Backup gerado ('+(blob.size/1048576).toFixed(2)+' MB). Guarde o arquivo em local seguro.';});
imp.onchange=()=>{const f=imp.files[0];imp.value='';if(f&&confirm('Restaurar o backup geral? Esta operação só permite um perfil vazio. Feche as outras abas antes de continuar.'))void run(async()=>{out.textContent='Validando backup…';await RPGGlobalBackup.restore(f);out.textContent='Backup restaurado. Abra as ferramentas para conferir os dados.';read();RPGShell.applyPrefs();});};

// A separate destructive action, never triggered by restoring a backup or pressing Enter.
const resetButton=$('resetAccount'),dialog=$('resetDialog'),word=$('resetWord');
const erase=$('confirmReset'),cancel=$('cancelReset'),progress=$('resetProgress');
function updateReset(){erase.disabled=busy||word.value!=='RESETAR';}
resetButton.onclick=()=>{
  if(busy)return;
  word.value='';progress.textContent='';$('resetStatus').textContent='';
  updateReset();dialog.showModal();
};
word.oninput=updateReset;
cancel.onclick=()=>{if(!busy)dialog.close();};
dialog.oncancel=e=>{if(busy)e.preventDefault();};
erase.onclick=async()=>{
  if(busy||!dialog.open||word.value!=='RESETAR')return;
  busy=true;cancel.disabled=word.disabled=erase.disabled=true;
  progress.textContent='Limpando dados locais…';
  try{
    await RPGGlobalBackup.resetLocal();
    dialog.close();out.textContent='';
    window.dispatchEvent(new StorageEvent("storage",{key:null}));
    $('resetStatus').textContent='Conta local zerada. Para importar um ZIP de campanha, abra Backups por campanha.';
    void storage();
  }catch(e){progress.textContent=e.message;}
  finally{busy=false;word.value='';cancel.disabled=word.disabled=false;updateReset();}
};
})();

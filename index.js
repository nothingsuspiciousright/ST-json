import {summarize} from './diagnostics.js';
(function(){
 const id='st-json-diagnostics';
 function init(){
  if(document.getElementById(id))return;
  const ctx=globalThis.SillyTavern?.getContext?.();
  const event=ctx?.eventTypes?.CHAT_COMPLETION_SETTINGS_READY;
  const host=document.querySelector('#extensions_settings2')||document.querySelector('#extensions_settings');
  if(!ctx?.eventSource||!event||!host)return;
  let armed=false,last=null;
  const root=document.createElement('details');root.id=id;root.className='st-json-diagnostics';
  const heading=document.createElement('summary');heading.textContent='ST JSON · Request Diagnostics';
  const note=document.createElement('p');note.textContent='Одноразовый локальный снимок параметров и структуры тестового запроса. Текст истории, ключи и адреса не сохраняются.';
  const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Захват выключен.';
  const row=document.createElement('div');row.className='st-json-actions';
  function btn(label,fn){const b=document.createElement('button');b.type='button';b.className='menu_button';b.textContent=label;b.onclick=fn;row.append(b);return b}
  const start=btn('Захватить следующий запрос',()=>{armed=!armed;last=null;render()});
  const save=btn('Скачать JSON',()=>{if(!last)return;const a=document.createElement('a');const u=URL.createObjectURL(new Blob([JSON.stringify(last,null,2)+'\n'],{type:'application/json'}));a.href=u;a.download='SillyTavern-diagnostics.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)});
  btn('Очистить',()=>{armed=false;last=null;render()});
  function render(){start.textContent=armed?'Отменить захват':'Захватить следующий запрос';save.disabled=!last;status.textContent=armed?'Готово. Запусти нейтральную тестовую генерацию.':last?'Снимок готов · '+last.shape.messages+' сообщений.':'Захват выключен.'}
  root.append(heading,note,row,status);host.append(root);render();
  ctx.eventSource.on(event,data=>{if(!armed)return;try{const snapshot=summarize(data);if(!snapshot)return;last=snapshot;armed=false;render()}catch{armed=false;last=null;render()}});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

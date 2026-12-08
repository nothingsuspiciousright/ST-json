import {capturePayload,isGenerationRequest,createCapture,prepareAutomaticCapture,exportSnapshot} from './diagnostics.js';
(function(){
 const id='st-json-diagnostics';
 function init(){
  if(document.getElementById(id))return;
  const ctx=globalThis.SillyTavern?.getContext?.();
  const events=ctx?.eventTypes||ctx?.event_types;
  const host=document.querySelector('#extensions_settings2')||document.querySelector('#extensions_settings');
  if(!ctx?.eventSource||!events||!events.GENERATION_STARTED||!events.GENERATION_ENDED||!events.MESSAGE_RECEIVED||!host)return;
  const capture=createCapture(capturePayload);
  let last=null,finishTimer=null,expiryTimer=null,enabled=true;
  const root=document.createElement('details');root.id=id;root.className='st-json-diagnostics';
  const heading=document.createElement('summary');heading.textContent='ST JSON · Request Payload';
  const note=document.createElement('p');note.textContent='Автоматический локальный снимок последнего завершённого запроса. Включает текст промпта и историю; проверь файл перед передачей. Данные авторизации, служебные адреса и настройки фильтров исключаются. Скачать можно после завершения ответа: messages — для сравнения, HTTP body — для диагностики браузера.';
  const status=document.createElement('p');status.setAttribute('role','status');
  const row=document.createElement('div');row.className='st-json-actions';
  function btn(label,fn){const b=document.createElement('button');b.type='button';b.className='menu_button';b.textContent=label;b.onclick=fn;row.append(b);return b}
  function clearTimers(){clearTimeout(finishTimer);clearTimeout(expiryTimer);finishTimer=expiryTimer=null}
  function cancel(message){clearTimers();capture.cancel();last=null;render();if(message)status.textContent=message}
  const toggleLabel=document.createElement('label');
  const toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=true;
  toggle.addEventListener('change',()=>{enabled=toggle.checked;cancel()});
  toggleLabel.append(toggle,document.createTextNode(' Автоматический захват'));
  
  function download(format){
   if(capture.state!=='idle')return;
   const file=exportSnapshot(last,format);
   if(!file)return;
   const a=document.createElement('a');
   const u=URL.createObjectURL(new Blob([file.body],{type:'application/json'}));
   a.href=u;a.download=file.filename;document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(u),1000);
  }
  const save=btn('Скачать JSON · messages',()=>download('messages'));
  const savePayload=btn('HTTP body',()=>download('payload'));
  btn('Очистить',()=>cancel());
  function render(){
   const state=capture.state;
   save.disabled=savePayload.disabled=!last||state!=='idle';
   status.textContent=state==='waiting'?'Запрос зафиксирован. Ожидаю завершения ответа…':state==='armed'?'Ожидаю отправки запроса…':last?'Payload готов · '+last.shape.messages+' сообщений'+(last.omitted.length?' · исключено полей: '+last.omitted.length:'')+'.':enabled?'Автозахват включён. Просто отправь сообщение.':'Автозахват выключен.';
  }
  function scheduleFinish(){
   if(finishTimer!==null)return;
   // ST may emit GENERATION_ENDED before MESSAGE_RECEIVED or GENERATION_STOPPED.
   finishTimer=setTimeout(()=>{finishTimer=null;const result=capture.finish();if(result){clearTimers();last=result;render()}},0);
  }
  root.append(heading,note,toggleLabel,row,status);host.append(root);render();
  const on=(key,fn)=>{if(events[key])ctx.eventSource.on(events[key],fn)};
  on('GENERATION_STARTED',(type,_options,dryRun)=>{
   if(!prepareAutomaticCapture(capture,enabled,type,dryRun))return;
   clearTimers();last=null;render();
  });
  // Observe the serialized browser body, without modifying the request or response stream.
  const originalFetch=globalThis.fetch;
  let attempt=0;
  globalThis.fetch=function(input,init){
   let captured=false,requestAttempt=0;
   if(capture.state==='armed'&&isGenerationRequest(input,init,globalThis.location.href)){
    try{captured=capture.request(init?.body);if(captured){requestAttempt=++attempt;render()}}catch{cancel('Не удалось создать снимок.')}
   }
   let response;
   const failed=message=>{if(captured&&requestAttempt===attempt&&capture.state==='waiting')cancel(message)};
   try{response=Reflect.apply(originalFetch,this,arguments)}catch(error){failed('Запрос не отправлен.');throw error}
   if(captured)response.then(r=>{if(!r.ok)failed('HTTP '+r.status+' · снимок отменён.')},()=>failed('Ошибка запроса · снимок отменён.'));
   return response;
  };
  on('MESSAGE_RECEIVED',(messageId,type)=>{const message=globalThis.SillyTavern?.getContext?.()?.chat?.[messageId];if(!message||message.is_user||message.is_system)return;capture.message(type);scheduleFinish()});
  on('GENERATION_ENDED',()=>{
   if(capture.state==='armed'){cancel('Нет подходящего запроса.');return}
   if(capture.state!=='waiting')return;
   capture.end();scheduleFinish();
   clearTimeout(expiryTimer);
   expiryTimer=setTimeout(()=>{if(capture.state==='waiting'&&capture.ended)cancel('Генерация закончилась без подтверждённого сообщения. Следующий запрос будет захвачен автоматически.')},2000);
  });
  on('GENERATION_STOPPED',()=>{if(capture.state!=='idle')cancel('Генерация остановлена. Снимок не сохранён.')});
  on('CHAT_CHANGED',()=>{cancel()});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

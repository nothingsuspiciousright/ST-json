// Read-only metadata export. Never retain messages, credentials, URLs, or headers.
const numericFields=['temperature','top_p','top_k','frequency_penalty','presence_penalty','max_tokens','max_completion_tokens','seed','n'];
export function summarize(data){
 if(!data||typeof data!=='object'||!Array.isArray(data.messages))return null;
 const parameters={};
 for(const key of numericFields){const value=data[key];if(typeof value==='number'&&Number.isFinite(value))parameters[key]=value}
 if(typeof data.stream==='boolean')parameters.stream=data.stream;
 const roles={system:0,user:0,assistant:0,other:0},media={images:0,other:0};
 let characters=0,empty=0;
 for(const m of data.messages){
  const role=['system','user','assistant'].includes(m?.role)?m.role:'other';roles[role]++;
  let length=0;
  if(typeof m?.content==='string')length=m.content.length;
  else if(Array.isArray(m?.content))for(const part of m.content){
   if(part?.type==='text'&&typeof part.text==='string')length+=part.text.length;
   else if(part?.type==='image_url')media.images++;
   else media.other++;
  }
  if(length===0&&(!Array.isArray(m?.content)||m.content.length===0))empty++;
  characters+=length;
 }
 const model=typeof data.model==='string'&&/^[a-zA-Z0-9._:/-]{1,200}$/.test(data.model)?data.model:null;
 return {schema:1,application:'SillyTavern',captureStage:'browser-chat-completion-settings-ready',model,parameters,shape:{messages:data.messages.length,roles,characters,empty,media},limitations:['Text, credentials, URLs and headers omitted.','Server-side transformations and final provider payload are not captured.']};
}

// One-shot lifecycle: retain only the request metadata until a chat reply is recorded.
export function createCapture(summarize, now = () => Date.now()) {
 let armed=false, eligible=false, pending=null, received=false, ended=false, startedAt=0;
 function reset(){armed=false;eligible=false;pending=null;received=false;ended=false;startedAt=0;}
 return {
  arm(){reset();armed=true;},
  cancel:reset,
  get state(){return pending?'waiting':armed?'armed':'idle';},
  get ended(){return ended;},
  begin(type,dryRun){
   if(!armed)return;
   if(pending){if(ended)reset();return;}
   eligible=!dryRun&&['normal','swipe','continue','regenerate'].includes(type);
  },
  request(data){
   if(!armed||!eligible||pending)return false;
   const snapshot=summarize(data);
   if(!snapshot)return false;
   pending=snapshot;startedAt=now();return true;
  },
  message(type){
   if(pending&&type!=='first_message')received=true;
  },
  end(){if(pending)ended=true;},
  finish(){
   if(!pending||!ended||!received)return null;
   const result={...pending,schema:2,completion:{stage:'generation-ended-and-message-received',elapsedMs:Math.max(0,Math.round(now()-startedAt))}};
   reset();return result;
  }
 };
}

// Snapshot the serialized browser request, with sensitive fields omitted.
export function capturePayload(body){
 if(typeof body!=='string')return null;
 let parsed;
 try{parsed=JSON.parse(body)}catch{return null}
 if(!parsed||typeof parsed!=='object'||!Array.isArray(parsed.messages))return null;
 const omitted=[];
 const secretKey=/^(?:apikey|key|token|accesstoken|refreshtoken|authtoken|authorization|proxyauthorization|proxykey|reverseproxykey|password|secret|clientsecret|cookie|setcookie|headers|customheaders|requestheaders|credentials|reverseproxy|proxyurl|customurl|apiurl|baseurl|endpointurl|serverurl|safetysettings|safetyfilters)$/i;
 function clean(value,path){
  if(Array.isArray(value))return value.map((v,i)=>clean(v,path.concat(i)));
  if(!value||typeof value!=='object')return value;
  return Object.fromEntries(Object.entries(value).flatMap(([key,v])=>{
   if(secretKey.test(key.replace(/[^a-z0-9]/gi,''))){omitted.push(path.concat(key).join('.'));return []}
   return [[key,clean(v,path.concat(key))]];
  }));
 }
 return {payload:clean(parsed,[]),omitted,shape:{messages:parsed.messages.length}};
}
export function isGenerationRequest(input,init,base){
 try{
  const url=new URL(typeof input==='string'||input instanceof URL?input:input.url,base);
  return url.origin===new URL(base).origin&&url.pathname==='/api/backends/chat-completions/generate'&&String(init?.method??input?.method??'GET').toUpperCase()==='POST';
 }catch{return false}
}

// Automatically prepare only a visible chat generation; never require a pre-generation click.
export function prepareAutomaticCapture(capture,enabled,type,dryRun){
 if(!enabled||dryRun||!['normal','swipe','continue','regenerate'].includes(type))return false;
 capture.arm();
 capture.begin(type,false);
 return true;
}

// Export the bare messages array for cross-client compatibility, or the browser body separately.
export function exportSnapshot(snapshot,format='messages'){
 if(!snapshot?.payload||!Array.isArray(snapshot.payload.messages))return null;
 if(format==='messages')return {filename:'SillyTavern-messages.json',body:JSON.stringify(snapshot.payload.messages,null,2)+'\n'};
 if(format==='payload')return {filename:'SillyTavern-payload.json',body:JSON.stringify(snapshot.payload,null,2)+'\n'};
 return null;
}

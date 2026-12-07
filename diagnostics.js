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

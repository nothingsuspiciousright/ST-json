import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize,createCapture,capturePayload,isGenerationRequest,prepareAutomaticCapture,exportSnapshot} from './diagnostics.js';
test('exports only allowlisted aggregate metadata, does not mutate input',()=>{
 const body={model:'fixture',temperature:0.7,stream:true,max_tokens:100,api_key:'secret',reverse_proxy:'https://secret.invalid',messages:[{role:'system',content:'private instructions'},{role:'user',content:[{type:'text',text:'hello'},{type:'image_url',image_url:{url:'data:private'}}]}]};
 const original=structuredClone(body),result=summarize(body);
 assert.deepEqual(body,original);
 assert.deepEqual(result.shape.roles,{system:1,user:1,assistant:0,other:0});
 assert.equal(result.shape.media.images,1);assert.equal(result.parameters.max_tokens,100);
 assert.doesNotMatch(JSON.stringify(result),/private|secret|hello|reverse_proxy|api_key/);
 assert.equal(summarize({}),null);
});

test('waits for a completed message in either event order',()=>{
 for(const order of ['message-first','end-first']){
  let time=100;
  const c=createCapture(summarize,()=>time);
  c.arm();c.begin('normal',false);
  assert.equal(c.request({messages:[{role:'user',content:'hello'}],stream:true}),true);
  assert.equal(c.finish(),null);
  if(order==='message-first'){c.message('normal');assert.equal(c.finish(),null);c.end();}
  else{c.end();assert.equal(c.finish(),null);c.message('normal');}
  time=150;
  const result=c.finish();
  assert.equal(result.completion.elapsedMs,50);
  assert.equal(result.schema,2);
  assert.doesNotMatch(JSON.stringify(result),/hello/);
  assert.equal(c.finish(),null);
 }
});
test('ignores quiet and dry runs, greetings and cancelled generation',()=>{
 const c=createCapture(summarize);
 c.arm();c.begin('quiet',false);assert.equal(c.request({messages:[]}),false);
 c.begin('normal',true);assert.equal(c.request({messages:[]}),false);
 c.begin('swipe',false);assert.equal(c.request({messages:[]}),true);
 c.message('first_message');c.end();assert.equal(c.finish(),null);
 c.cancel();c.message('swipe');assert.equal(c.finish(),null);
 assert.equal(c.state,'idle');
});

test('payload preserves messages, ordering, fields and values except excluded keys',()=>{
 const body={model:'fixture',messages:[{role:'system',content:'instruction'},{role:'user',content:'hello'},{role:'assistant',content:'hi'}],temperature:0.7,stream:true,custom:{nested:[{value:3,api_key:'secret'}]},reverse_proxy:'https://secret.invalid',safetySettings:[{}]};
 const original=structuredClone(body);
 const result=capturePayload(JSON.stringify(body));
 assert.deepEqual(result.payload,{model:'fixture',messages:body.messages,temperature:0.7,stream:true,custom:{nested:[{value:3}]}});
 assert.deepEqual(result.omitted,['custom.nested.0.api_key','reverse_proxy','safetySettings']);
 assert.deepEqual(body,original);
 assert.equal(capturePayload('broken'),null);
 assert.equal(capturePayload('{}'),null);
});
test('capture matches only same-origin chat-completion POST',()=>{
 const base='https://st.example/chat';
 assert.equal(isGenerationRequest('/api/backends/chat-completions/generate',{method:'POST'},base),true);
 assert.equal(isGenerationRequest('https://other.example/api/backends/chat-completions/generate',{method:'POST'},base),false);
 assert.equal(isGenerationRequest('/api/backends/chat-completions/generate',{method:'GET'},base),false);
 assert.equal(isGenerationRequest('/api/other',{method:'POST'},base),false);
});
test('actual payload stays unavailable until generation ends',()=>{
 const c=createCapture(capturePayload);
 c.arm();c.begin('normal',false);
 const body={messages:[{role:'user',content:'hello'}],stream:true};
 assert.equal(c.request(JSON.stringify(body)),true);
 c.message('normal');assert.equal(c.finish(),null);
 c.end();assert.deepEqual(c.finish().payload,body);
});

test('automatic capture needs no click, and restarts for each visible generation',()=>{
 const c=createCapture(capturePayload);
 const first=JSON.stringify({messages:[{role:'user',content:'one'}]});
 const second=JSON.stringify({messages:[{role:'user',content:'two'}]});
 assert.equal(prepareAutomaticCapture(c,true,'quiet',false),false);
 assert.equal(prepareAutomaticCapture(c,true,'normal',true),false);
 assert.equal(prepareAutomaticCapture(c,false,'normal',false),false);
 assert.equal(c.request(first),false);
 assert.equal(prepareAutomaticCapture(c,true,'normal',false),true);
 assert.equal(c.request(first),true);
 c.message('normal');assert.equal(c.finish(),null);c.end();
 assert.equal(c.finish().payload.messages[0].content,'one');
 assert.equal(prepareAutomaticCapture(c,true,'swipe',false),true);
 assert.equal(c.request(second),true);
 c.end();c.message('swipe');
 assert.equal(c.finish().payload.messages[0].content,'two');
});

test('comparison export is a bare messages array, not the ST browser wrapper',()=>{
 const messages=[{role:'system',content:'Neutral test'},{role:'user',content:'Hello'},{role:'assistant',content:[{type:'text',text:'Hi'}]}];
 const snapshot=capturePayload(JSON.stringify({model:'fixture',messages,temperature:0.7,stream:true}));
 const file=exportSnapshot(snapshot);
 assert.equal(file.filename,'SillyTavern-messages.json');
 assert.deepEqual(JSON.parse(file.body),messages);
 assert.ok(file.body.startsWith('['));
 assert.equal(exportSnapshot(snapshot,'payload').filename,'SillyTavern-payload.json');
 assert.deepEqual(JSON.parse(exportSnapshot(snapshot,'payload').body),snapshot.payload);
 assert.equal(exportSnapshot(null),null);
 assert.equal(exportSnapshot(snapshot,'invalid'),null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize,createCapture} from './diagnostics.js';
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

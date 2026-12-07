import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize} from './diagnostics.js';
test('exports only allowlisted aggregate metadata, does not mutate input',()=>{
 const body={model:'fixture',temperature:0.7,stream:true,max_tokens:100,api_key:'secret',reverse_proxy:'https://secret.invalid',messages:[{role:'system',content:'private instructions'},{role:'user',content:[{type:'text',text:'hello'},{type:'image_url',image_url:{url:'data:private'}}]}]};
 const original=structuredClone(body),result=summarize(body);
 assert.deepEqual(body,original);
 assert.deepEqual(result.shape.roles,{system:1,user:1,assistant:0,other:0});
 assert.equal(result.shape.media.images,1);assert.equal(result.parameters.max_tokens,100);
 assert.doesNotMatch(JSON.stringify(result),/private|secret|hello|reverse_proxy|api_key/);
 assert.equal(summarize({}),null);
});

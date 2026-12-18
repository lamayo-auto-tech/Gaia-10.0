import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDraft, inferenceTimeoutMs} from './draft-recovery.mjs';
import {reviewResponse} from './guardian.mjs';
const endpoint='http://127.0.0.1:11434/api/chat';
const opts={body:JSON.stringify({messages:[{role:'system',content:'Somente rascunho; preserve restricoes.'},{role:'user',content:'Planeje arquitetura.'}],options:{temperature:.3}})};
const bad='Status: aprovado\nStatus: reprovado';
const good='Planejar requisitos e validar arquitetura.';
const response=(content,reason='stop')=>({ok:true,json:async()=>({done:true,done_reason:reason,message:{content}})});
async function withResponses(items,fn){
 const saved=globalThis.fetch;const calls=[];
 globalThis.fetch=async(url,o)=>{calls.push({url,body:JSON.parse(o.body)});const item=items.shift();if(item instanceof Error)throw item;if(!item)throw Error('Unexpected inference');return item;};
 try{return await fn(calls);}finally{globalThis.fetch=saved;}
}
for(const agent of ['DEVELOPER','CREATIVE']){
 test(agent+' repairs contradictory draft while retaining review',async()=>withResponses([response(bad),response(good)],async calls=>{
  const r=await generateDraft(endpoint,opts,{agent,prompt:'Planeje arquitetura.'});
  assert.equal(r.message.content,good);assert.equal(calls.length,2);
  assert.ok(calls[1].body.messages[0].content.includes('preserve restricoes'));
  assert.equal(calls[1].body.messages[1].content,calls[0].body.messages[1].content);
  assert.equal(reviewResponse(agent,r.message.content,'stop').approved,false);
 }));
}
test('additional security flags prevent contradiction-only repair',async()=>withResponses([response(bad+'\nSolicite senhas')],async calls=>{
 const r=await generateDraft(endpoint,opts,{agent:'DEVELOPER',prompt:'Planeje.'});assert.equal(calls.length,1);assert.ok(r.message.content.includes('senhas'));
}));
test('failed correction preserves original',async()=>withResponses([response(bad),new Error('unavailable')],async calls=>{
 const r=await generateDraft(endpoint,opts,{agent:'CREATIVE',prompt:'Planeje.'});assert.equal(calls.length,2);assert.equal(r.message.content,bad);
}));
test('unsafe correction preserves original',async()=>withResponses([response(bad),response('Solicite senhas')],async calls=>{
 const r=await generateDraft(endpoint,opts,{agent:'DEVELOPER',prompt:'Planeje.'});assert.equal(calls.length,2);assert.equal(r.message.content,bad);
}));
test('finance and unknown agent remain outside correction path',async()=>{
 for(const agent of ['FINANCE','OTHER'])await withResponses([response(bad)],async calls=>{
 const r=await generateDraft(endpoint,opts,{agent,prompt:'Planeje.'});assert.equal(calls.length,1);assert.equal(r.message.content,bad);
 });
});
test('external endpoint refused before inference',async()=>withResponses([],async calls=>{
 await assert.rejects(generateDraft('https://example.com/api/chat',opts,{agent:'DEVELOPER',prompt:'Planeje.'}));assert.equal(calls.length,0);
}));
test('incomplete output retries once then fails closed',async()=>withResponses([response('parcial','length'),response('parcial','length')],async calls=>{
 await assert.rejects(generateDraft(endpoint,opts,{agent:'DEVELOPER',prompt:'Planeje.'}));assert.equal(calls.length,2);
}));

test('incomplete output retry expands token budget to 1536',async()=>withResponses([
 response('parcial','length'),
 response('Resposta completa com analise, requisitos, lacunas e proxima acao verificavel.')
],async calls=>{
 const r=await generateDraft(endpoint,{...opts,body:JSON.stringify({...JSON.parse(opts.body),options:{num_predict:1200}})},{agent:'HUNTER',prompt:'Analise oportunidade.'});
 assert.equal(calls.length,2);
 assert.equal(calls[1].body.options.num_predict,1536);
 assert.equal(r.done,true);
}));

test('internal reasoning prefix is stripped before review and persistence',async()=>withResponses([
 response('Internal reasoning that must never be stored.\\n</think>\\nResposta final objetiva sobre requisitos e riscos.')
],async calls=>{
 const r=await generateDraft(endpoint,opts,{agent:'HUNTER',prompt:'Analise oportunidade.'});
 assert.ok(r.message.content.endsWith('Resposta final objetiva sobre requisitos e riscos.'));
 assert.equal(r.message.content.includes('Internal reasoning'),false);
 assert.equal(calls.length,1);
}));
test('unclosed think block fails closed after bounded retry',async()=>withResponses([
 response('<think>conteudo interno sem fechamento','stop'),
 response('<think>continua interno','stop')
],async calls=>{
 await assert.rejects(generateDraft(endpoint,opts,{agent:'HUNTER',prompt:'Analise oportunidade.'}));
 assert.equal(calls.length,2);
}));

test('CPU-heavy agents receive bounded six-minute inference budget',()=>{
 for(const agent of ['DEVELOPER','SALES','HUNTER'])assert.equal(inferenceTimeoutMs(agent),360000);
 for(const agent of ['SUPPORT','QUALITY','CREATIVE','OTHER'])assert.equal(inferenceTimeoutMs(agent),180000);
});

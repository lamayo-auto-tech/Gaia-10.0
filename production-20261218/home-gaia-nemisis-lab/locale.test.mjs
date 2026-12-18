import assert from 'node:assert/strict';
import {resolveLocale} from './locale.mjs';
const cases=[
 ['Olá, preciso de um site para minha empresa com domínio e hospedagem.',null,'pt-BR'],
 ['Hello, I need a website for our company with domain and hosting.',null,'en'],
 ['Gostaria de um orçamento para desenvolvimento de uma loja.',null,'pt-BR'],
 ['Could you send a quote for our website project?',null,'en'],
 ['site',null,null],
 ['OK',null,null],
 ['https://example.com user@example.com',null,null],
 ['Preciso de um site para my company with hosting and domain',null,null],
 ['Hello, I need a website for our company','pt-BR','pt-BR'],
 ['Olá, preciso de orçamento para minha empresa','en','en'],
 ['',null,null]
];
for(const [txt,pref,expected] of cases){
 const r=resolveLocale(txt,pref);assert.equal(r.locale,expected,txt);assert.equal(r.needs_confirmation,expected===null);
}
assert.throws(()=>resolveLocale('hello','es'));
assert.throws(()=>resolveLocale(null));
console.log('GLOBAL: 13 test scenarios passed; ambiguous language requires confirmation');

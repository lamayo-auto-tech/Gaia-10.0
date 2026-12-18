import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveLocale} from './locale.mjs';
test('www domains alone are neutral',()=>{for(const s of ['www.ola.empresa.servicos.com','WWW.oi.empresa.servicos.com','www.hello.company.website.com','www.preciso.ajuda.com.br/a'])assert.equal(resolveLocale(s).locale,null);});
test('normal Portuguese remains intact',()=>assert.equal(resolveLocale('Olá, preciso de um site para minha empresa.').locale,'pt-BR'));
test('normal English remains intact',()=>assert.equal(resolveLocale('Hello, I need a website for our company.').locale,'en'));
test('mixed URL and text preserve language evidence',()=>{assert.equal(resolveLocale('Olá preciso de orçamento para minha empresa www.hello.company.website.com').locale,'pt-BR');assert.equal(resolveLocale('Hello please send a quote for our company www.ola.empresa.servicos.com').locale,'en');});
test('HTTP URL and emails still neutral',()=>assert.equal(resolveLocale('https://ola.empresa.servicos.com oi.empresa@servicos.com').locale,null));
test('explicit language preference stays intact',()=>assert.equal(resolveLocale('www.ola.empresa.servicos.com','en').locale,'en'));

// Conservative bilingual routing. Unknown text requires explicit confirmation.
const PT=new Set('ola oi obrigado obrigada preciso precisamos gostaria quero queremos voce voces meu minha nosso nossa para com uma um uma site projeto orcamento preco prazo pagamento contato atendimento suporte ajuda dominio hospedagem empresa servicos cliente desenvolvimento pagina loja sistema gostaria podemos duvida problema nao esta funciona funcionando enviar proposta gostaria informacoes endereco horario cardapio'.split(' '));
const EN=new Set('hello hi thanks thank please need want would could should you your our the and with for from about help support issue problem website project quote price payment contact domain hosting business company services customer development page store system working send proposal information address hours menu'.split(' '));
const valid=new Set(['pt-BR','en']);
export function resolveLocale(text,preferred=null){
 if(preferred!==null&&!valid.has(preferred))throw new Error('Invalid preference');
 if(typeof text!=='string'||text.length>12000)throw new Error('Invalid input');
 if(preferred)return {locale:preferred,source:'customer_preference',needs_confirmation:false};
 const clean=text.replace(/https?:\/\/\S+|\bwww\.\S+|[\w.+-]+@[\w.-]+\.\w+/gi,' ').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 const words=new Set(clean.match(/[a-z]+/g)||[]);
 const pt=[...words].filter(w=>PT.has(w)).length;
 const en=[...words].filter(w=>EN.has(w)).length;
 const score=Math.max(pt,en), other=Math.min(pt,en);
 if(score<3||score-other<3||score<other*2)return {locale:null,source:'uncertain',needs_confirmation:true};
 return {locale:pt>en?'pt-BR':'en',source:'lexical_heuristic',needs_confirmation:false};
}

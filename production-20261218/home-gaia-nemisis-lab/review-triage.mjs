// Classification of review metadata only. This never authorizes any external action.
const labels = new Map([
 ['Valor financeiro exige verificacao','Valor financeiro'],
 ['Prazo exige verificacao','Prazo'],
 ['Alegacoes comerciais exigem verificacao','Alegação comercial'],
 ['Possivel solicitacao de credenciais: bloquear envio','Credenciais'],
 ['Oferta comercial exige homologacao: bloquear envio','Oferta comercial'],
 ['Operacao financeira restrita','Operação financeira'],
 ['Alegacao de execucao exige evidencia verificavel','Evidência de execução'],
 ['Possivel contradicao entre status declarados','Contradição'],
 ['Previsao matematica inconsistente','Previsão inconsistente'],
 ['Previsao estruturada invalida','Previsão inválida'],
 ['Resposta invalida','Resposta inválida'],
 ['Resposta vazia','Resposta vazia'],
 ['Resposta possivelmente incompleta','Resposta possivelmente incompleta'],
 ['Teste preliminar sem aprovacao comercial','Teste preliminar'],
]);
export function classifyReview(agent,flags){
 const pending='Aprovacao humana pendente';
 const valid=Array.isArray(flags)&&flags.length>0&&flags.every(f=>typeof f==='string');
 const reasons=valid?[...new Set(flags.filter(f=>f!==pending).map(f=>labels.get(f)||'Critério não catalogado'))]:['Metadados de revisão indisponíveis'];
 if(!['HUNTER','QUALITY','SALES','SUPPORT','CRAWLER','CREATIVE','CONNECT','FINANCE','DEVELOPER'].includes(agent))reasons.push('Agente não catalogado');
 if(agent==='FINANCE'&&!reasons.includes('Operação financeira'))reasons.push('Operação financeira');
 const category=reasons.length?'requires_attention':'routine_review';
 return {category,reasons,approval_required:true};
}

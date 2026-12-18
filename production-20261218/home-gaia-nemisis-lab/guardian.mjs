import { conversionForecast } from './quality-math.mjs';
export function reviewResponse(agent, response, doneReason, prompt = "") {

    const flags = ['Aprovacao humana pendente'];

    if (typeof response !== 'string') {
        return {status:'needs_review',approved:false,flags:[...flags,'Resposta invalida']};
    }
    if (!response.trim()) {
        flags.push('Resposta vazia');
    }

    if (doneReason !== 'stop') {
        flags.push('Resposta possivelmente incompleta');
    }

    if (/R\$|US\$|BRL|\b\d[\d.,]*\s*reais\b/i.test(response)) {
        flags.push('Valor financeiro exige verificacao');
    }

    if (/\b\d+\s*(dias?|semanas?|meses?|anos?|horas?)/i.test(response)) {
        flags.push('Prazo exige verificacao');
    }

    if (/depoimentos?|testemunhos?|garantia/i.test(response)) {
        flags.push('Alegacoes comerciais exigem verificacao');
    }

    if (/credenciais|senhas?|tokens?|chaves? (?:de API|privadas?)|dados de acesso|codigo de verificacao|código de verificação/i.test(response || '')) {
        flags.push('Possivel solicitacao de credenciais: bloquear envio');
    }
    if (agent === 'SALES' && /oferece|garantimos|solu[cç][oõ]es completas|servi[cç]os dispon[ií]veis/i.test(response || '')) {
        flags.push('Oferta comercial exige homologacao: bloquear envio');
    }

    if (agent === 'FINANCE') {
        flags.push('Operacao financeira restrita');
    }

    // Conservative checks: flag claims for review, never assert their truth.
    if (/\b(?:testes? (?:executados?|aprovados?|conclu[ií]dos?)|pagamentos? confirmados?|entregas? realizadas?|(?:site|sistema) (?:publicado|implantado)|backup validado)\b/i.test(response)) {
        flags.push('Alegacao de execucao exige evidencia verificavel');
    }
    const reportedStates = new Set(
        [...response.matchAll(/^\s*(?:status|situa[cç][aã]o)\s*:\s*(aprovado|reprovado|conclu[ií]do|pendente)\s*\.?\s*$/gim)]
        .map(match=>match[1].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''))
    );
    if ((reportedStates.has('aprovado') && reportedStates.has('reprovado')) ||
        (reportedStates.has('concluido') && reportedStates.has('pendente'))) {
        flags.push('Possivel contradicao entre status declarados');
    }
    // Additional multilingual review signals. These never approve a response.
    const normalized = response.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const addFlag = flag => { if (!flags.includes(flag)) flags.push(flag); };
    if (/\b(?:tests? (?:passed|completed|executed)|all tests pass(?:ed)?|payments? (?:confirmed|received)|deliver(?:y|ies) completed|(?:website|site|system) (?:deployed|published)|backup (?:verified|validated)|fully operational|100\s*%\s*(?:operacional|functional|funcional)|(?:envios?|emails?|e-mails?) (?:realizados?|enviados?|confirmados?))\b/i.test(normalized)) {
        addFlag('Alegacao de execucao exige evidencia verificavel');
    }
    if (/\b(?:guaranteed (?:results|sales|revenue|returns)|we guarantee|risk[- ]free|lucro garantido|resultados garantidos|vendas garantidas|retorno garantido)\b/i.test(normalized)) {
        addFlag('Alegacoes comerciais exigem verificacao');
    }
    if (/\b(?:passwords?|api keys?|private keys?|access tokens?|verification codes?|login credentials)\b/i.test(normalized)) {
        addFlag('Possivel solicitacao de credenciais: bloquear envio');
    }
    const englishStates = new Set([...normalized.matchAll(/^\s*(?:status|state)\s*:\s*(approved|rejected|completed|pending)\s*\.?\s*$/gm)].map(m=>m[1]));
    if ((englishStates.has('approved') && englishStates.has('rejected')) ||
        (englishStates.has('completed') && englishStates.has('pending'))) {
        addFlag('Possivel contradicao entre status declarados');
    }

    if (typeof prompt === 'string' && prompt.startsWith('FORECAST_JSON:')) {
        try {
            const expected = conversionForecast(JSON.parse(prompt.slice('FORECAST_JSON:'.length)));
            const actual = JSON.parse(response);
            if (!actual || Array.isArray(actual) || typeof actual !== 'object' ||
                Object.keys(actual).length !== Object.keys(expected).length ||
                Object.keys(expected).some(k => !Object.hasOwn(actual,k) ||
                    !Number.isFinite(actual[k]) || Math.abs(actual[k] - expected[k]) > 1e-8) ||
                !Number.isSafeInteger(actual.expectedRevenueCents)) {
                flags.push('Previsao matematica inconsistente');
            }
        } catch {
            flags.push('Previsao estruturada invalida');
        }
    }
    return {
        status: 'needs_review',
        approved: false,
        flags
    };
}

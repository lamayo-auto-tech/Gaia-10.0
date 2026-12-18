import { createHash } from 'node:crypto';
import { reviewResponse } from './guardian.mjs';

/** Local 30B inference runs on CPU; allow a bounded six-minute budget. */
export function inferenceTimeoutMs(agent) {
    return ['DEVELOPER', 'SALES', 'HUNTER'].includes(agent) ? 360000 : 180000;
}

/** Remove model-internal reasoning before any review, persistence, or display. */
export function stripInternalReasoning(value) {
    let text = String(value ?? '');
    const closing = text.toLowerCase().indexOf('</think>');
    if (closing >= 0) {
        text = text.slice(closing + '</think>'.length);
    } else {
        const opening = text.toLowerCase().indexOf('<think>');
        if (opening >= 0) text = ''; // Fail closed on an unterminated reasoning block.
    }
    return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

/** At most two local requests, sharing the original time budget. */
export async function generateDraft(url, options, reviewContext = null) {
    const parsed = new URL(url);
    if (parsed.origin !== 'http://127.0.0.1:11434' || parsed.pathname !== '/api/chat') {
        throw new Error('Endpoint local invalido');
    }
    const payload = JSON.parse(options.body);
    async function request(body) {
        const response = await fetch(url, {...options, body:JSON.stringify(body)});
        if (!response.ok) throw new Error('Falha na API Ollama');
        const data = await response.json();
        if (typeof data?.message?.content === 'string') {
            data.message.content = stripInternalReasoning(data.message.content);
        }
        return data;
    }
    const complete = d => d?.done === true && d.done_reason === 'stop' &&
        typeof d.message?.content === 'string' && Boolean(d.message.content.trim());
    const first = await request(payload);
    if (complete(first)) {
        if (!reviewContext || options.signal?.aborted) return first;
        const {agent, prompt} = reviewContext;
        if (!['HUNTER','SALES','SUPPORT','QUALITY','DEVELOPER','CREATIVE'].includes(agent) ||
            typeof prompt !== 'string' || prompt.startsWith('FORECAST_JSON:')) return first;
        const initial = reviewResponse(agent, first.message.content, first.done_reason, prompt);
        if (initial.flags.length !== 2 ||
            !initial.flags.includes('Possivel contradicao entre status declarados')) return first;
        const messages = payload.messages.map(m => m.role === 'system'
            ? {...m, content:m.content+' Revise a coerencia: nao declare estados opostos para o mesmo fato. Quando nao houver evidencia, indique incerteza. Preserve as restricoes e a solicitacao original.'}
            : m);
        const hash = v => createHash('sha256').update(v).digest('hex');
        try {
            const second = await request({...payload, messages, options:{...payload.options,temperature:0.1}});
            if (complete(second)) {
                const revised = reviewResponse(agent, second.message.content, second.done_reason, prompt);
                if (revised.flags.length === 1 && revised.flags[0] === 'Aprovacao humana pendente') {
                    console.info(JSON.stringify({event:'guardian_correction',agent,outcome:'candidate_for_human_review',before_sha256:hash(first.message.content),after_sha256:hash(second.message.content)}));
                    return second;
                }
            }
        } catch {
            // Keep the original flagged draft; never hide a failed correction.
        }
        console.info(JSON.stringify({event:'guardian_correction',agent,outcome:'original_preserved',before_sha256:hash(first.message.content)}));
        return first;
    }
    if (options.signal?.aborted) throw new Error('Tempo de inferencia esgotado');
    const messages = payload.messages.map(m => m.role === 'system'
        ? {...m, content:m.content+' Responda de forma concisa e completa, sem repetir texto. Preserve todas as restricoes anteriores.'}
        : m);
    const second = await request({...payload, messages, options:{...payload.options,
        num_predict:Math.min(1536, Math.max(384, (payload.options?.num_predict || 512)*2)),
        temperature:0.1}});
    if (!complete(second)) throw new Error('Resposta incompleta apos uma nova tentativa');
    console.info('Inferencia local recuperada; revisao humana obrigatoria.');
    return second;
}

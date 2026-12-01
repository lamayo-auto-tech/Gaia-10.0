import type { ActivationMessage } from './email-verification.js';
const PUBLIC_ORIGIN = 'https://igmixxbch2.execute-api.us-east-1.amazonaws.com';
export function createActivationMessage(action: ActivationMessage) {
    if (action.purpose !== 'email_verification') throw new Error('Finalidade invalida');
    if (typeof action.email !== 'string' || action.email.length > 254 ||
        !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(action.email)) throw new Error('Destinatario invalido');
    if (!/^[a-f0-9]{64}$/.test(action.token)) throw new Error('Token invalido');
    if (!(action.expiresAt instanceof Date) || !Number.isFinite(action.expiresAt.getTime()) ||
        action.expiresAt.getTime() <= Date.now()) throw new Error('Token expirado');
    const url = new URL('/confirmar-email.html', PUBLIC_ORIGIN);
    url.hash = new URLSearchParams({token:action.token}).toString();
    const subject = 'GAIA NEMISIS | Confirme sua conta';
    const text = ['Bem-vindo à GAIA NEMISIS!','','Para confirmar seu endereço de e-mail,','acesse o link abaixo:','',url.toString(),'','O link de ativação possui validade limitada','e poderá ser utilizado somente uma vez.','','Se você não solicitou este cadastro,','ignore esta mensagem.','','Nunca compartilhe seu link de ativação.','','Equipe GAIA NEMISIS'].join('\n');
    return Object.freeze({to:action.email,subject,text,purpose:'email_verification'});
}

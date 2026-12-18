import crypto from 'node:crypto';
import { createEmailVerification } from './email-verification.js';
import { parseActivationRequest, activationResponse } from './activation-contract.js';
import { validPassword, hashPassword } from './password-security.js';
class WindowLimiter {
    constructor(windowMs, globalMax) {
        this.hits = new Map();
        this.windowStart = Date.now();
        this.globalCount = 0;
        this.windowMs = windowMs;
        this.globalMax = globalMax;
    }
    allow(key, maxPerKey) {
        const now = Date.now();
        if (now - this.windowStart >= this.windowMs) {
            this.windowStart = now;
            this.globalCount = 0;
            this.hits.clear();
        }
        if (this.globalCount >= this.globalMax)
            return false;
        const digest = crypto.createHash('sha256').update(key).digest('hex');
        const current = this.hits.get(digest) ?? 0;
        if (current >= maxPerKey)
            return false;
        if (this.hits.size >= 10000 && !this.hits.has(digest))
            return false;
        this.globalCount++;
        this.hits.set(digest, current + 1);
        return true;
    }
}
function normalizeEmail(raw) {
    if (typeof raw !== 'string')
        return null;
    const email = raw.trim().toLowerCase();
    if (email.length < 3 ||
        email.length > 254 ||
        /[\x00-\x1f\x7f]/.test(email) ||
        !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) {
        return null;
    }
    return email;
}
function normalizeName(raw) {
    if (typeof raw !== 'string')
        return null;
    const nome = raw.trim();
    if (nome.length < 2 || nome.length > 120 || /[\x00-\x1f\x7f]/.test(nome)) {
        return null;
    }
    return nome;
}
function validDocVersion(raw) {
    return typeof raw === 'string' && /^[A-Za-z0-9._-]{1,40}$/.test(raw);
}
export function mountActivationRoutes(app, pool, options) {
    const emailVerification = createEmailVerification(pool, options.deliver);
    const isAvailable = options.isAvailable ?? (() => true);
    const allowedHosts = options.allowedHosts ?? ['127.0.0.1:3101'];
    const allowedOrigins = options.allowedOrigins ?? ['http://127.0.0.1:3101'];
    const resendCooldownMs = options.resendCooldownMs ?? 120000;
    const registerLimiter = new WindowLimiter(15 * 60 * 1000, 60);
    const verifyLimiter = new WindowLimiter(10 * 60 * 1000, 60);
    const resendLimiter = new WindowLimiter(15 * 60 * 1000, 30);
    function guard(req, res) {
        res.set('Cache-Control', 'no-store');
        const remote = req.socket.remoteAddress || '';
        if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote)) {
            res.status(403).json({ success: false, message: 'Acesso negado.' });
            return false;
        }
        const host = String(req.headers.host || '');
        if (!allowedHosts.includes(host)) {
            res.status(403).json({ success: false, message: 'Host não autorizado.' });
            return false;
        }
        const origin = req.headers.origin;
        if (origin && !allowedOrigins.includes(origin)) {
            res.status(403).json({ success: false, message: 'Origem não autorizada.' });
            return false;
        }
        if (!req.is('application/json')) {
            res.status(415).json({ success: false, message: 'Conteúdo deve ser application/json.' });
            return false;
        }
        return true;
    }
    app.post('/auth/register', async (req, res) => {
        if (!guard(req, res))
            return;
        const body = (typeof req.body === 'object' && req.body !== null ? req.body : {});
        const nome = normalizeName(body.nome);
        const email = normalizeEmail(body.email);
        const senha = body.senha;
        const consentAccepted = body.consentAccepted === true;
        const termsVersion = body.termsVersion;
        const privacyVersion = body.privacyVersion;
        if (!nome ||
            !email ||
            !validPassword(senha) ||
            !consentAccepted ||
            !validDocVersion(termsVersion) ||
            !validDocVersion(privacyVersion)) {
            return res.status(400).json({
                success: false,
                message: 'Verifique os dados informados, use senha de pelo menos 12 caracteres e aceite os termos.',
            });
        }
        if (!registerLimiter.allow('register:' + email, 5)) {
            return res.status(429).json({
                success: false,
                message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
            });
        }
        if (!isAvailable()) {
            return res.status(503).json({
                success: false,
                message: 'Serviço de ativação temporariamente indisponível.',
            });
        }
        try {
            const passwordHash = await hashPassword(senha);
            const userId = crypto.randomUUID();
            const inserted = await pool.query(`INSERT INTO public.users (id, email, senha, nome, terms_version, privacy_version, consent_accepted_at)
         VALUES ($1, $2, $3, $4, $5, $6, clock_timestamp())
         ON CONFLICT DO NOTHING
         RETURNING id`, [userId, email, passwordHash, nome, termsVersion, privacyVersion]);
            if (inserted.rowCount === 1) {
                try {
                    const sent = await emailVerification.requestActivation(userId);
                    if (!sent) {
                        await pool.query('DELETE FROM public.users WHERE id = $1 AND email_verified_at IS NULL', [userId]);
                        return res.status(503).json({
                            success: false,
                            message: 'Não foi possível iniciar a confirmação de e-mail. Tente novamente.',
                        });
                    }
                }
                catch {
                    await pool.query('DELETE FROM public.users WHERE id = $1 AND email_verified_at IS NULL', [userId]).catch(() => { });
                    console.error('GAIA_ACTIVATION_REGISTER_DELIVERY_FAILED');
                    return res.status(503).json({
                        success: false,
                        message: 'Não foi possível enviar o e-mail de confirmação. Tente novamente em instantes.',
                    });
                }
            }
            return res.status(202).json({
                success: true,
                message: 'Se o e-mail estiver apto, enviaremos as instruções de confirmação.',
            });
        }
        catch {
            console.error('GAIA_ACTIVATION_REGISTER_ERROR');
            return res.status(503).json({
                success: false,
                message: 'Serviço temporariamente indisponível.',
            });
        }
    });
    app.post('/auth/verify-email', async (req, res) => {
        if (!guard(req, res))
            return;
        const parsed = parseActivationRequest(req.body);
        if (!parsed) {
            return res.status(400).json(activationResponse(false));
        }
        if (!verifyLimiter.allow('verify:' + parsed.token, 5)) {
            return res.status(429).json({
                success: false,
                message: 'Muitas tentativas. Aguarde alguns minutos.',
            });
        }
        try {
            const confirmed = await emailVerification.confirmActivation(parsed.token);
            return res.status(confirmed ? 200 : 400).json(activationResponse(confirmed));
        }
        catch {
            console.error('GAIA_ACTIVATION_VERIFY_ERROR');
            return res.status(503).json({
                success: false,
                message: 'Serviço temporariamente indisponível.',
            });
        }
    });
    app.post('/auth/resend-verification', async (req, res) => {
        if (!guard(req, res))
            return;
        const body = (typeof req.body === 'object' && req.body !== null ? req.body : {});
        const email = normalizeEmail(body.email);
        if (!email) {
            return res.status(400).json({
                success: false,
                message: 'Informe um e-mail válido.',
            });
        }
        if (!resendLimiter.allow('resend:' + email, 3)) {
            return res.status(429).json({
                success: false,
                message: 'Limite de reenvios atingido. Aguarde alguns minutos.',
            });
        }
        if (!isAvailable()) {
            return res.status(503).json({
                success: false,
                message: 'Serviço de ativação temporariamente indisponível.',
            });
        }
        try {
            const result = await pool.query('SELECT id FROM public.users WHERE lower(email) = $1 AND email_verified_at IS NULL LIMIT 2', [email]);
            if (result.rows.length === 1) {
                const userId = result.rows[0].id;
                const recent = await pool.query(`SELECT 1 FROM public.auth_action_tokens
           WHERE user_id = $1
             AND purpose = 'email_verification'
             AND consumed_at IS NULL
             AND created_at > clock_timestamp() - ($2 * interval '1 millisecond')
           LIMIT 1`, [userId, resendCooldownMs]);
                if (recent.rows.length === 0) {
                    try {
                        await emailVerification.requestActivation(userId);
                    }
                    catch {
                        console.error('GAIA_ACTIVATION_RESEND_FAILED');
                    }
                }
            }
            return res.status(202).json({
                success: true,
                message: 'Se o e-mail estiver pendente de confirmação, um novo link será enviado.',
            });
        }
        catch {
            console.error('GAIA_ACTIVATION_RESEND_ERROR');
            return res.status(503).json({
                success: false,
                message: 'Serviço temporariamente indisponível.',
            });
        }
    });
}
//# sourceMappingURL=activation-routes.js.map
import express from 'express';
import jwt from 'jsonwebtoken';
import cors from 'cors';
import crypto from 'node:crypto';
import { validPassword, verifyPassword } from './password-security.js';
import { authRateLimit } from './auth-rate-limit.js';
import { createActivationTransport } from './activation-transport.js';
import { createGmailActivationProvider } from './gmail-activation-provider.js';
import { createUnixSocketGmailClient, isMailerSocketAvailable, DEFAULT_TRANSACTIONAL_MAILER_SOCKET } from './gmail-oauth-client.js';
import { mountActivationRoutes } from './activation-routes.js';
import {mountGoogleRoutes} from './google-routes.js';
export async function createAuthApp(deps) {
    const { pool, jwtSecret } = deps;
    if (!jwtSecret || Buffer.byteLength(jwtSecret, 'utf8') < 32) {
        throw new Error('JWT_SECRET seguro obrigatorio');
    }
    const app = express();
    const corsOrigin = deps.corsOrigin ?? process.env.CORS_ORIGIN ?? 'http://localhost:3000';
    const corsOptions = {
        origin: corsOrigin.split(',').map((origin) => origin.trim()),
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
    };
    app.use(cors(corsOptions));
    app.use(express.json({ limit: '32kb' }));
    app.use((req, _res, next) => {
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
        next();
    });
    async function authenticateToken(req, res, next) {
        const authHeader = req.headers['authorization'];
        const token = typeof authHeader === 'string' && /^Bearer [^ ]+$/.test(authHeader) ? authHeader.slice(7) : undefined;
        if (!token) {
            return res.status(401).json({ success: false, message: 'Token não fornecido' });
        }
        try {
            const decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
            if (typeof decoded !== 'object' ||
                decoded === null ||
                typeof decoded.id !== 'string' ||
                !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(decoded.id) ||
                decoded.isGuest !== false ||
                typeof decoded.sessionVersion !== 'string' ||
                !/^(0|[1-9][0-9]*)$/.test(decoded.sessionVersion)) {
                return res.status(403).json({ success: false, message: 'Sessão inválida' });
            }
            const result = await pool.query('SELECT id, email, session_version, email_verified_at FROM public.users WHERE id = $1', [decoded.id]);
            const current = result.rows[0];
            if (!current || !current.email_verified_at || String(current.session_version) !== decoded.sessionVersion) {
                return res.status(403).json({ success: false, message: 'Sessão expirada ou revogada' });
            }
            req.user = { id: current.id, email: current.email, isGuest: false };
            return next();
        }
        catch {
            return res.status(403).json({ success: false, message: 'Sessão inválida ou indisponível' });
        }
    }
    if (deps.mountRecovery) {
        deps.mountRecovery(app, pool);
    }
    else if (deps.recoveryRoutesPath !== null) {
        const recoveryPath = deps.recoveryRoutesPath ?? '/opt/gaia-auth-recovery/routes.mjs';
        const recoveryMod = (await import(recoveryPath));
        recoveryMod.mountRecoveryRoutes(app, pool);
    }
    const socketPath = deps.mailerSocketPath ?? DEFAULT_TRANSACTIONAL_MAILER_SOCKET;
    const provider = deps.transactionalProvider ?? createGmailActivationProvider(createUnixSocketGmailClient(socketPath));
    const deliver = deps.activationOptions?.deliver ?? createActivationTransport(provider);
    const isAvailable = deps.activationOptions?.isAvailable ??
        (deps.transactionalProvider ? () => true : () => isMailerSocketAvailable(socketPath));
    mountActivationRoutes(app, pool, {
        ...deps.activationOptions,
        deliver,
        isAvailable,
    });
    // GAIA_AUTH_ME_V1
    app.get('/auth/me', authenticateToken, async (req, res) => {
        res.set('Cache-Control', 'no-store');
        try {
            const candidates = [
                req.userId,
                req.user?.id,
            ].filter((x) => typeof x === 'string' &&
                /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x));
            const identities = [...new Set(candidates.map((x) => x.toLowerCase()))];
            if (identities.length !== 1) {
                return res.status(403).json({ success: false });
            }
            const result = await pool.query('SELECT id, email_verified_at IS NOT NULL AS email_verified FROM public.users WHERE id = $1', [identities[0]]);
            if (result.rows.length !== 1 || result.rows[0].email_verified !== true) {
                return res.status(403).json({ success: false });
            }
            return res.json({
                success: true,
                data: {
                    account_subject: result.rows[0].id,
                    email_verified: true,
                },
            });
        }
        catch {
            return res.status(503).json({ success: false });
        }
    });
    app.post('/auth/login', authRateLimit(10, 15 * 60 * 1000), async (req, res) => {
        res.set('Cache-Control', 'no-store');
        try {
            const { email: rawEmail, senha } = req.body ?? {};
            const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
            if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !validPassword(senha)) {
                return res.status(400).json({
                    success: false,
                    message: 'Informe email valido e senha de pelo menos 12 caracteres',
                });
            }
            const result = await pool.query('SELECT id, email, senha, session_version, email_verified_at FROM public.users WHERE lower(email) = $1 LIMIT 2', [email]);
            const user = result.rows.length === 1 ? result.rows[0] : undefined;
            const passwordOk = await verifyPassword(senha, user?.senha);
            if (!user || !passwordOk) {
                return res.status(401).json({
                    success: false,
                    message: 'Email ou senha inválidos',
                });
            }
            if (!user.email_verified_at) {
                return res.status(403).json({
                    success: false,
                    code: 'EMAIL_NOT_VERIFIED',
                    message: 'Confirme seu e-mail antes de acessar sua conta.',
                });
            }
            const token = jwt.sign({ id: user.id, email: user.email, isGuest: false, sessionVersion: String(user.session_version) }, jwtSecret, { expiresIn: '7d' });
            return res.json({
                success: true,
                message: 'Login realizado com sucesso',
                data: {
                    token,
                    userId: user.id,
                    email: user.email,
                },
            });
        }
        catch {
            console.error('Erro no login');
            return res.status(500).json({ success: false, message: 'Erro no servidor' });
        }
    });
mountGoogleRoutes({app,pool,jwt,jwtSecret});
    app.post('/auth/guest', (_req, res) => {
        return res.status(403).json({ success: false, message: 'Modo demonstrativo desabilitado' });
    });
    app.post('/keys/salvar', authenticateToken, async (req, res) => {
        try {
            if (!req.user) {
                return res.status(401).json({ success: false, message: 'Não autenticado' });
            }
            const { google_ads_key, instagram_token, whatsapp_token } = req.body ?? {};
            await pool.query('UPDATE public.users SET google_ads_key = $1, instagram_token = $2, whatsapp_token = $3, atualizado_em = CURRENT_TIMESTAMP WHERE id = $4', [google_ads_key, instagram_token, whatsapp_token, req.user.id]);
            return res.json({
                success: true,
                message: 'Chaves salvas com sucesso',
                data: {
                    userId: req.user.id,
                    email: req.user.email,
                },
            });
        }
        catch {
            console.error('Erro ao salvar chaves');
            return res.status(500).json({ success: false, message: 'Erro no servidor' });
        }
    });
    app.get('/keys/meus-dados', authenticateToken, async (req, res) => {
        try {
            if (!req.user) {
                return res.status(401).json({ success: false, message: 'Não autenticado' });
            }
            const result = await pool.query('SELECT id, email, nome, google_ads_key, instagram_token, whatsapp_token FROM public.users WHERE id = $1', [req.user.id]);
            const user = result.rows[0];
            if (!user) {
                return res.status(404).json({ success: false, message: 'Usuário não encontrado' });
            }
            return res.json({
                success: true,
                data: {
                    usuario: {
                        id: user.id,
                        email: user.email,
                        nome: user.nome,
                    },
                    chaves: {
                        google_ads: user.google_ads_key || null,
                        instagram: user.instagram_token || null,
                        whatsapp: user.whatsapp_token || null,
                    },
                },
            });
        }
        catch {
            console.error('Erro ao buscar dados');
            return res.status(500).json({ success: false, message: 'Erro no servidor' });
        }
    });
    app.get('/campaigns/lista', authenticateToken, async (req, res) => {
        try {
            if (!req.user) {
                return res.status(401).json({ success: false, message: 'Não autenticado' });
            }
            const result = await pool.query('SELECT * FROM public.campaigns WHERE user_id = $1 ORDER BY criado_em DESC', [req.user.id]);
            return res.json({ success: true, data: result.rows });
        }
        catch {
            console.error('Erro ao listar campanhas');
            return res.status(500).json({ success: false, message: 'Erro no servidor' });
        }
    });
    app.post('/campaigns/criar', authenticateToken, async (req, res) => {
        try {
            if (!req.user) {
                return res.status(401).json({ success: false, message: 'Não autenticado' });
            }
            const { nome, descricao, tipo, plataforma, orcamento } = req.body ?? {};
            if (!nome) {
                return res.status(400).json({ success: false, message: 'Nome da campanha é obrigatório' });
            }
            const campaignId = crypto.randomUUID();
            await pool.query('INSERT INTO public.campaigns (id, user_id, nome, descricao, tipo, plataforma, orcamento, status) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)', [campaignId, req.user.id, nome, descricao, tipo, plataforma, orcamento || 0, 'rascunho']);
            return res.json({
                success: true,
                message: 'Campanha criada com sucesso',
                data: {
                    id: campaignId,
                    nome,
                    descricao,
                    tipo,
                    plataforma,
                    orcamento,
                    status: 'rascunho',
                },
            });
        }
        catch {
            console.error('Erro ao criar campanha');
            return res.status(500).json({ success: false, message: 'Erro no servidor' });
        }
    });
    app.post('/campaigns/disparar', authenticateToken, async (req, res) => {
        try {
            if (!req.user) {
                return res.status(401).json({ success: false, message: 'Não autenticado' });
            }
            const { campaignId } = req.body ?? {};
            if (!campaignId) {
                return res.status(400).json({ success: false, message: 'ID da campanha é obrigatório' });
            }
            await pool.query('UPDATE public.campaigns SET status = $1, atualizado_em = CURRENT_TIMESTAMP WHERE id = $2 AND user_id = $3', ['ativa', campaignId, req.user.id]);
            return res.json({
                success: true,
                message: 'Campanha disparada com sucesso',
                data: {
                    campaignId,
                    status: 'ativa',
                    disparoEm: new Date().toISOString(),
                },
            });
        }
        catch {
            console.error('Erro ao disparar campanha');
            return res.status(500).json({ success: false, message: 'Erro no servidor' });
        }
    });
    app.get('/campaigns/:campaignId/metricas', authenticateToken, async (req, res) => {
        try {
            if (!req.user) {
                return res.status(401).json({ success: false, message: 'Não autenticado' });
            }
            const { campaignId } = req.params;
            const result = await pool.query(`SELECT m.* FROM public.metrics m
         INNER JOIN public.campaigns c ON c.id = m.campaign_id
         WHERE m.campaign_id = $1 AND c.user_id = $2
         ORDER BY m.data DESC LIMIT 30`, [campaignId, req.user.id]);
            return res.json({
                success: true,
                data: {
                    campaignId,
                    metricas: result.rows,
                },
            });
        }
        catch {
            console.error('Erro ao buscar métricas');
            return res.status(500).json({ success: false, message: 'Erro no servidor' });
        }
    });
    app.get('/health', async (_req, res) => {
        try {
            await pool.query('SELECT 1');
            return res.json({ success: true, data: { status: 'ok', timestamp: new Date().toISOString(), database: 'connected' } });
        }
        catch {
            return res.status(503).json({ success: false, data: { status: 'degraded', timestamp: new Date().toISOString(), database: 'unavailable' } });
        }
    });
    app.get('/', (_req, res) => {
        return res.json({
            success: true,
            message: 'Gaia 10.0 - API Backend',
            version: '1.0.0',
            endpoints: {
                auth: ['/auth/register', '/auth/verify-email', '/auth/resend-verification', '/auth/login', '/auth/me'],
                keys: ['/keys/salvar', '/keys/meus-dados'],
                campaigns: ['/campaigns/lista', '/campaigns/criar', '/campaigns/disparar', '/campaigns/:campaignId/metricas'],
                health: ['/health'],
            },
        });
    });
    app.use((req, res) => {
        return res.status(404).json({
            success: false,
            message: 'Rota não encontrada',
            path: req.path,
        });
    });
    app.use((err, _req, res, _next) => {
        if (err?.type === 'entity.parse.failed' || err?.status === 400) {
            return res.status(400).json({ success: false, message: 'JSON invalido' });
        }
        console.error('Erro não tratado');
        return res.status(500).json({
            success: false,
            message: 'Erro interno do servidor',
        });
    });
    return app;
}
//# sourceMappingURL=app.js.map
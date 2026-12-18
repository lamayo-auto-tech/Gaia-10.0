import pool, { initializeDatabase } from './db.js';
import { createAuthApp } from './app.js';
const PORT = process.env.PORT || 3001;
const configuredJwtSecret = process.env.JWT_SECRET;
if (!configuredJwtSecret || Buffer.byteLength(configuredJwtSecret, 'utf8') < 32) {
    throw new Error('JWT_SECRET seguro obrigatorio');
}
const JWT_SECRET = configuredJwtSecret;
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3000';
async function start() {
    await initializeDatabase();
    const app = await createAuthApp({
        pool,
        jwtSecret: JWT_SECRET,
        corsOrigin: CORS_ORIGIN,
    });
    app.listen(Number(PORT), '127.0.0.1', () => {
        console.log(`\n✅ Servidor Gaia rodando em http://localhost:${PORT}`);
        console.log(`📊 Modo: Backend Real com PostgreSQL`);
        console.log('Modo visitante desabilitado');
        console.log(`🔐 Autenticação JWT ativada`);
        console.log(`🌐 CORS Origins: ${CORS_ORIGIN}\n`);
    });
}
start().catch(() => {
    console.error('Falha ao inicializar servidor');
    process.exitCode = 1;
    void pool.end();
});
//# sourceMappingURL=index.js.map
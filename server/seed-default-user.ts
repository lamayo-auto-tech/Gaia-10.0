import pool from './db';
import { hashPassword, validPassword } from './password-security';

/**
 * Cria o usuário administrativo inicial no banco.
 *
 * Execução:
 *   SEED_ADMIN_EMAIL=voce@dominio.com SEED_ADMIN_PASSWORD='...' npx tsx server/seed-default-user.ts
 *
 * Nenhuma credencial fica no código: e-mail e senha vêm do ambiente.
 */

const seedDefaultUser = async () => {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('❌ Defina SEED_ADMIN_EMAIL com um e-mail válido.');
    process.exit(1);
  }

  if (!validPassword(password)) {
    console.error('❌ Defina SEED_ADMIN_PASSWORD com pelo menos 12 caracteres.');
    process.exit(1);
  }

  try {
    console.log('🌱 Iniciando seed do usuário administrativo...\n');

    const existing = await pool.query(
      'SELECT id FROM public.users WHERE lower(email) = $1',
      [email]
    );

    if (existing.rows.length > 0) {
      console.log(`⚠️  Usuário ${email} já existe no banco de dados`);
      console.log('   ID:', existing.rows[0].id);
      console.log('\n✅ Seed concluído (usuário já existente)');
      process.exit(0);
    }

    const passwordHash = await hashPassword(password);

    const result = await pool.query(
      `INSERT INTO public.users (email, senha, nome, email_verified_at)
       VALUES ($1, $2, $3, now())
       RETURNING id, email, nome`,
      [email, passwordHash, 'Administrador']
    );

    const user = result.rows[0];
    console.log('✅ Usuário administrativo criado com sucesso!\n');
    console.log('   ID:', user.id);
    console.log('   Email:', user.email);
    console.log('   Nome:', user.nome);
    console.log('\n✅ Seed concluído com sucesso!');

    process.exit(0);
  } catch (error) {
    console.error('❌ Erro ao fazer seed:', error);
    process.exit(1);
  }
};

seedDefaultUser();

/**
 * Configuração de banco de dados para Vercel Postgres
 * Usa @vercel/postgres para conexão serverless
 */

import { sql } from '@vercel/postgres';

/**
 * Inicializar tabelas do banco de dados
 */
export async function initializeDatabase() {
  try {
    // Tabela de usuários
    await sql`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(255) UNIQUE NOT NULL,
        senha VARCHAR(255) NOT NULL,
        nome VARCHAR(255),
        google_ads_key TEXT,
        instagram_token TEXT,
        whatsapp_token TEXT,
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `;

    // Tabela de campanhas
    await sql`
      CREATE TABLE IF NOT EXISTS campaigns (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        nome VARCHAR(255) NOT NULL,
        descricao TEXT,
        tipo VARCHAR(50),
        plataforma VARCHAR(100),
        orcamento DECIMAL(10, 2),
        status VARCHAR(50) DEFAULT 'rascunho',
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `;

    // Tabela de métricas
    await sql`
      CREATE TABLE IF NOT EXISTS metrics (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
        data DATE NOT NULL,
        cliques INTEGER DEFAULT 0,
        impressoes INTEGER DEFAULT 0,
        conversoes INTEGER DEFAULT 0,
        ctr DECIMAL(5, 2),
        cpc DECIMAL(10, 2),
        roi DECIMAL(10, 2),
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `;

    console.log('✅ Banco de dados inicializado com sucesso');
  } catch (error) {
    console.error('❌ Erro ao inicializar banco de dados:', error);
  }
}

/**
 * Buscar usuário por email
 */
export async function getUserByEmail(email: string) {
  try {
    const result = await sql`
      SELECT * FROM users WHERE email = ${email}
    `;
    return result.rows[0] || null;
  } catch (error) {
    console.error('Erro ao buscar usuário:', error);
    return null;
  }
}

/**
 * Criar novo usuário
 */
export async function createUser(email: string, senha: string, nome?: string) {
  try {
    const result = await sql`
      INSERT INTO users (email, senha, nome)
      VALUES (${email}, ${senha}, ${nome || 'Usuário'})
      RETURNING id, email, nome
    `;
    return result.rows[0];
  } catch (error) {
    console.error('Erro ao criar usuário:', error);
    return null;
  }
}

/**
 * Buscar campanhas do usuário
 */
export async function getUserCampaigns(userId: string) {
  try {
    const result = await sql`
      SELECT * FROM campaigns 
      WHERE user_id = ${userId}
      ORDER BY criado_em DESC
    `;
    return result.rows;
  } catch (error) {
    console.error('Erro ao buscar campanhas:', error);
    return [];
  }
}

/**
 * Criar campanha
 */
export async function createCampaign(
  userId: string,
  nome: string,
  descricao?: string,
  tipo?: string,
  plataforma?: string,
  orcamento?: number
) {
  try {
    const result = await sql`
      INSERT INTO campaigns (user_id, nome, descricao, tipo, plataforma, orcamento)
      VALUES (${userId}, ${nome}, ${descricao || null}, ${tipo || null}, ${plataforma || null}, ${orcamento || 0})
      RETURNING *
    `;
    return result.rows[0];
  } catch (error) {
    console.error('Erro ao criar campanha:', error);
    return null;
  }
}

/**
 * Atualizar status da campanha
 */
export async function updateCampaignStatus(campaignId: string, status: string) {
  try {
    const result = await sql`
      UPDATE campaigns 
      SET status = ${status}, atualizado_em = CURRENT_TIMESTAMP
      WHERE id = ${campaignId}
      RETURNING *
    `;
    return result.rows[0];
  } catch (error) {
    console.error('Erro ao atualizar campanha:', error);
    return null;
  }
}

/**
 * Buscar métricas da campanha
 */
export async function getCampaignMetrics(campaignId: string) {
  try {
    const result = await sql`
      SELECT * FROM metrics 
      WHERE campaign_id = ${campaignId}
      ORDER BY data DESC
      LIMIT 30
    `;
    return result.rows;
  } catch (error) {
    console.error('Erro ao buscar métricas:', error);
    return [];
  }
}

/**
 * Salvar chaves de API do usuário
 */
export async function updateUserKeys(
  userId: string,
  googleAdsKey?: string,
  instagramToken?: string,
  whatsappToken?: string
) {
  try {
    const result = await sql`
      UPDATE users 
      SET 
        google_ads_key = COALESCE(${googleAdsKey || null}, google_ads_key),
        instagram_token = COALESCE(${instagramToken || null}, instagram_token),
        whatsapp_token = COALESCE(${whatsappToken || null}, whatsapp_token),
        atualizado_em = CURRENT_TIMESTAMP
      WHERE id = ${userId}
      RETURNING id, email, nome
    `;
    return result.rows[0];
  } catch (error) {
    console.error('Erro ao atualizar chaves:', error);
    return null;
  }
}

/**
 * Buscar dados do usuário com chaves
 */
export async function getUserData(userId: string) {
  try {
    const result = await sql`
      SELECT 
        id,
        email,
        nome,
        google_ads_key,
        instagram_token,
        whatsapp_token,
        criado_em,
        atualizado_em
      FROM users 
      WHERE id = ${userId}
    `;
    return result.rows[0] || null;
  } catch (error) {
    console.error('Erro ao buscar dados do usuário:', error);
    return null;
  }
}


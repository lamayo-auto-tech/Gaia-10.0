import { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '@vercel/postgres';
import { jsonResponse, handleCORS } from './_lib/utils';

/**
 * Edge Function para inicializar o banco de dados
 * Cria as tabelas necessárias se não existirem
 * 
 * Acesso: POST /api/init-db
 * Requer: Authorization header com token de admin (opcional para primeiro setup)
 */
export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  // Handle CORS
  if (req.method === 'OPTIONS') {
    return handleCORS();
  }

  if (req.method !== 'POST') {
    return jsonResponse(
      { success: false, message: 'Método não permitido' },
      405
    );
  }

  try {
    console.log('🔧 Iniciando banco de dados...');

    // Criar tabela de usuários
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
    console.log('✅ Tabela users criada');

    // Criar tabela de campanhas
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
    console.log('✅ Tabela campaigns criada');

    // Criar tabela de métricas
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
    console.log('✅ Tabela metrics criada');

    // Criar índices para melhor performance
    await sql`
      CREATE INDEX IF NOT EXISTS idx_campaigns_user_id ON campaigns(user_id)
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_metrics_campaign_id ON metrics(campaign_id)
    `;

    console.log('✅ Índices criados');

    return jsonResponse(
      {
        success: true,
        message: 'Banco de dados inicializado com sucesso',
        data: {
          tabelas: ['users', 'campaigns', 'metrics'],
          timestamp: new Date().toISOString(),
        },
      },
      200
    );
  } catch (error: any) {
    console.error('❌ Erro ao inicializar banco:', error);

    // Se a tabela já existe, não é erro
    if (error.message?.includes('already exists')) {
      return jsonResponse(
        {
          success: true,
          message: 'Banco de dados já estava inicializado',
          data: {
            timestamp: new Date().toISOString(),
          },
        },
        200
      );
    }

    return jsonResponse(
      {
        success: false,
        message: 'Erro ao inicializar banco de dados',
        data: { error: (error as any).message },
      },
      500
    );
  }
}


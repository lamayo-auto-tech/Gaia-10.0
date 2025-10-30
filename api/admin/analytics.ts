import { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '@vercel/postgres';
import { jsonResponse, handleCORS } from '../_lib/utils';

/**
 * Edge Function para analytics
 * Retorna dados de uso e performance do sistema
 */
export default async function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  // Handle CORS
  if (req.method === 'OPTIONS') {
    return handleCORS();
  }

  if (req.method !== 'GET') {
    return jsonResponse(
      { success: false, message: 'Método não permitido' },
      405
    );
  }

  try {
    const { period = '7d' } = req.query;

    // Calcular data de início baseado no período
    let daysBack = 7;
    if (period === '30d') daysBack = 30;
    if (period === '90d') daysBack = 90;
    if (period === '1d') daysBack = 1;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysBack);

    // Obter dados de campanhas criadas
    const campaignsResult = await sql`
      SELECT 
        DATE(criado_em) as data,
        COUNT(*) as total
      FROM campaigns
      WHERE criado_em >= ${startDate.toISOString()}
      GROUP BY DATE(criado_em)
      ORDER BY data ASC
    `;

    // Obter dados de métricas
    const metricsResult = await sql`
      SELECT 
        data,
        SUM(cliques) as total_cliques,
        SUM(impressoes) as total_impressoes,
        SUM(conversoes) as total_conversoes,
        AVG(ctr) as avg_ctr,
        AVG(cpc) as avg_cpc,
        AVG(roi) as avg_roi
      FROM metrics
      WHERE data >= ${startDate.toISOString().split('T')[0]}
      GROUP BY data
      ORDER BY data ASC
    `;

    // Obter distribuição de campanhas por status
    const statusResult = await sql`
      SELECT 
        status,
        COUNT(*) as total
      FROM campaigns
      GROUP BY status
    `;

    // Obter distribuição de campanhas por plataforma
    const platformResult = await sql`
      SELECT 
        plataforma,
        COUNT(*) as total
      FROM campaigns
      WHERE plataforma IS NOT NULL
      GROUP BY plataforma
    `;

    return jsonResponse(
      {
        success: true,
        data: {
          period,
          daysBack,
          startDate: startDate.toISOString(),
          endDate: new Date().toISOString(),
          campaigns: {
            byDate: campaignsResult.rows,
            byStatus: statusResult.rows,
            byPlatform: platformResult.rows,
          },
          metrics: {
            byDate: metricsResult.rows,
          },
        },
      },
      200
    );
  } catch (error) {
    console.error('Erro ao obter analytics:', error);
    return jsonResponse(
      { success: false, message: 'Erro ao obter analytics' },
      500
    );
  }
}


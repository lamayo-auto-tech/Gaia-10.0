import { VercelRequest, VercelResponse } from '@vercel/node';
import { sql } from '@vercel/postgres';
import { jsonResponse, handleCORS } from '../_lib/utils';

/**
 * Edge Function para monitoramento do sistema
 * Retorna status de saúde, banco de dados, e estatísticas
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
    const startTime = Date.now();

    // Verificar conexão com banco de dados
    let dbStatus = 'disconnected';
    let dbLatency = 0;
    let stats = {
      totalUsers: 0,
      totalCampaigns: 0,
      activeCampaigns: 0,
      totalMetrics: 0,
    };

    try {
      const dbStart = Date.now();
      
      // Testar conexão
      await sql`SELECT 1`;
      dbStatus = 'connected';
      dbLatency = Date.now() - dbStart;

      // Obter estatísticas
      const usersResult = await sql`SELECT COUNT(*) as count FROM users`;
      const campaignsResult = await sql`SELECT COUNT(*) as count FROM campaigns`;
      const activeCampaignsResult = await sql`SELECT COUNT(*) as count FROM campaigns WHERE status = 'ativa'`;
      const metricsResult = await sql`SELECT COUNT(*) as count FROM metrics`;

      stats = {
        totalUsers: parseInt(usersResult.rows[0].count) || 0,
        totalCampaigns: parseInt(campaignsResult.rows[0].count) || 0,
        activeCampaigns: parseInt(activeCampaignsResult.rows[0].count) || 0,
        totalMetrics: parseInt(metricsResult.rows[0].count) || 0,
      };
    } catch (error) {
      console.error('Erro ao conectar com banco:', error);
      dbStatus = 'error';
    }

    const totalTime = Date.now() - startTime;

    return jsonResponse(
      {
        success: true,
        data: {
          status: 'operational',
          timestamp: new Date().toISOString(),
          uptime: process.uptime(),
          responseTime: totalTime,
          database: {
            status: dbStatus,
            latency: dbLatency,
          },
          statistics: stats,
          version: '1.0.0',
          features: [
            'authentication',
            'campaigns',
            'metrics',
            'api-keys',
            'guest-mode',
            'integrations',
          ],
          endpoints: {
            auth: ['/auth/login', '/auth/register', '/auth/guest'],
            campaigns: [
              '/campaigns/list',
              '/campaigns/get',
              '/campaigns/create',
              '/campaigns/update',
              '/campaigns/delete',
              '/campaigns/launch',
              '/campaigns/metrics',
            ],
            metrics: ['/metrics/add'],
            keys: ['/keys/get', '/keys/save'],
            integrations: [
              '/integrations/google-ads',
              '/integrations/instagram',
              '/integrations/whatsapp',
            ],
            admin: ['/admin/status', '/init-db'],
          },
        },
      },
      200
    );
  } catch (error) {
    console.error('Erro ao obter status:', error);
    return jsonResponse(
      { success: false, message: 'Erro ao obter status do sistema' },
      500
    );
  }
}


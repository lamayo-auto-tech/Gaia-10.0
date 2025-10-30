import { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyJWT, extractToken, jsonResponse, handleCORS } from '../_lib/utils';
import { getCampaignMetrics } from '../_lib/db';
import { DEMO_METRICS } from '../_lib/demo-data';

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
    // Verificar token
    const token = extractToken(req.headers.authorization);
    if (!token) {
      return jsonResponse(
        { success: false, message: 'Token não fornecido' },
        401
      );
    }

    const user = await verifyJWT(token);
    if (!user) {
      return jsonResponse(
        { success: false, message: 'Token inválido' },
        403
      );
    }

    const { campaignId } = req.query;

    if (!campaignId) {
      return jsonResponse(
        { success: false, message: 'ID da campanha é obrigatório' },
        400
      );
    }

    // Se for visitante, retornar métricas de demo com valores aleatórios
    if (user.isGuest) {
      return jsonResponse(
        {
          success: true,
          data: {
            campaignId,
            metricas: {
              cliques: Math.floor(Math.random() * 5000),
              impressoes: Math.floor(Math.random() * 20000),
              conversoes: Math.floor(Math.random() * 500),
              ctr: (Math.random() * 5).toFixed(2),
              cpc: (Math.random() * 10).toFixed(2),
              roi: (Math.random() * 300).toFixed(2),
            },
            historico: DEMO_METRICS,
          },
        },
        200
      );
    }

    // Buscar métricas do banco de dados
    const metrics = await getCampaignMetrics(campaignId as string);

    // Se não houver métricas, retornar dados agregados
    if (metrics.length === 0) {
      return jsonResponse(
        {
          success: true,
          data: {
            campaignId,
            metricas: {
              cliques: 0,
              impressoes: 0,
              conversoes: 0,
              ctr: '0.00',
              cpc: '0.00',
              roi: '0.00',
            },
            historico: [],
          },
        },
        200
      );
    }

    // Calcular métricas agregadas
    const totalCliques = metrics.reduce((sum, m) => sum + (m.cliques || 0), 0);
    const totalImpressoes = metrics.reduce((sum, m) => sum + (m.impressoes || 0), 0);
    const totalConversoes = metrics.reduce((sum, m) => sum + (m.conversoes || 0), 0);
    const avgCtr = (totalCliques / totalImpressoes * 100).toFixed(2);
    const avgCpc = metrics.reduce((sum, m) => sum + (m.cpc || 0), 0) / metrics.length;
    const avgRoi = metrics.reduce((sum, m) => sum + (m.roi || 0), 0) / metrics.length;

    return jsonResponse(
      {
        success: true,
        data: {
          campaignId,
          metricas: {
            cliques: totalCliques,
            impressoes: totalImpressoes,
            conversoes: totalConversoes,
            ctr: avgCtr,
            cpc: avgCpc.toFixed(2),
            roi: avgRoi.toFixed(2),
          },
          historico: metrics,
        },
      },
      200
    );
  } catch (error) {
    console.error('Erro ao buscar métricas:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}


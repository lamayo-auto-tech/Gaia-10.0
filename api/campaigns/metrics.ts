import { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyJWT, extractToken, jsonResponse, handleCORS } from '../_lib/utils';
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

    // TODO: Buscar métricas do banco de dados
    // Por enquanto, retornar dados de demo
    return jsonResponse(
      {
        success: true,
        data: {
          campaignId,
          metricas: {
            cliques: 1250,
            impressoes: 45000,
            conversoes: 125,
            ctr: '2.78',
            cpc: '4.50',
            roi: '285.5',
          },
          historico: DEMO_METRICS,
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


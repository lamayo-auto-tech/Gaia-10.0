import { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyJWT, extractToken, jsonResponse, handleCORS } from '../_lib/utils';
import { updateCampaignStatus } from '../_lib/db';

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

    // Visitantes não podem disparar campanhas
    if (user.isGuest) {
      return jsonResponse(
        { success: false, message: 'Visitantes não podem disparar campanhas' },
        403
      );
    }

    const { campaignId } = req.body;

    if (!campaignId) {
      return jsonResponse(
        { success: false, message: 'ID da campanha é obrigatório' },
        400
      );
    }

    // Atualizar status da campanha no banco de dados
    const campaign = await updateCampaignStatus(campaignId, 'ativa');

    if (!campaign) {
      return jsonResponse(
        { success: false, message: 'Campanha não encontrada' },
        404
      );
    }

    return jsonResponse(
      {
        success: true,
        message: 'Campanha disparada com sucesso',
        data: {
          campaignId,
          status: 'ativa',
          disparoEm: new Date().toISOString(),
        },
      },
      200
    );
  } catch (error) {
    console.error('Erro ao disparar campanha:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}


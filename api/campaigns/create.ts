import { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyJWT, extractToken, jsonResponse, handleCORS } from '../_lib/utils';
import { createCampaign } from '../_lib/db';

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

    // Visitantes não podem criar campanhas
    if (user.isGuest) {
      return jsonResponse(
        { success: false, message: 'Visitantes não podem criar campanhas' },
        403
      );
    }

    const { nome, descricao, tipo, plataforma, orcamento } = req.body;

    if (!nome) {
      return jsonResponse(
        { success: false, message: 'Nome da campanha é obrigatório' },
        400
      );
    }

    // Criar campanha no banco de dados
    const campaign = await createCampaign(
      user.id,
      nome,
      descricao,
      tipo,
      plataforma,
      orcamento
    );

    if (!campaign) {
      return jsonResponse(
        { success: false, message: 'Erro ao criar campanha' },
        500
      );
    }

    return jsonResponse(
      {
        success: true,
        message: 'Campanha criada com sucesso',
        data: campaign,
      },
      201
    );
  } catch (error) {
    console.error('Erro ao criar campanha:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}


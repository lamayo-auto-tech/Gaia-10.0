import { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyJWT, extractToken, jsonResponse, handleCORS } from '../_lib/utils';
import { sql } from '@vercel/postgres';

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

    // Visitantes não podem adicionar métricas
    if (user.isGuest) {
      return jsonResponse(
        { success: false, message: 'Visitantes não podem adicionar métricas' },
        403
      );
    }

    const { campaignId, data, cliques, impressoes, conversoes, ctr, cpc, roi } = req.body;

    if (!campaignId || !data) {
      return jsonResponse(
        { success: false, message: 'campaignId e data são obrigatórios' },
        400
      );
    }

    // Verificar se a campanha pertence ao usuário
    const campaign = await sql`
      SELECT id FROM campaigns WHERE id = ${campaignId} AND user_id = ${user.id}
    `;

    if (campaign.rows.length === 0) {
      return jsonResponse(
        { success: false, message: 'Campanha não encontrada' },
        404
      );
    }

    // Adicionar métrica
    const result = await sql`
      INSERT INTO metrics (campaign_id, data, cliques, impressoes, conversoes, ctr, cpc, roi)
      VALUES (${campaignId}, ${data}, ${cliques || 0}, ${impressoes || 0}, ${conversoes || 0}, ${ctr || null}, ${cpc || null}, ${roi || null})
      RETURNING *
    `;

    return jsonResponse(
      {
        success: true,
        message: 'Métrica adicionada com sucesso',
        data: result.rows[0],
      },
      201
    );
  } catch (error) {
    console.error('Erro ao adicionar métrica:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}


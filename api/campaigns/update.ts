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

  if (req.method !== 'PUT') {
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

    // Visitantes não podem atualizar campanhas
    if (user.isGuest) {
      return jsonResponse(
        { success: false, message: 'Visitantes não podem atualizar campanhas' },
        403
      );
    }

    const { campaignId } = req.query;
    const { nome, descricao, tipo, plataforma, orcamento, status } = req.body;

    if (!campaignId) {
      return jsonResponse(
        { success: false, message: 'ID da campanha é obrigatório' },
        400
      );
    }

    // Atualizar campanha
    const result = await sql`
      UPDATE campaigns 
      SET 
        nome = COALESCE(${nome || null}, nome),
        descricao = COALESCE(${descricao || null}, descricao),
        tipo = COALESCE(${tipo || null}, tipo),
        plataforma = COALESCE(${plataforma || null}, plataforma),
        orcamento = COALESCE(${orcamento || null}, orcamento),
        status = COALESCE(${status || null}, status),
        atualizado_em = CURRENT_TIMESTAMP
      WHERE id = ${campaignId as string} AND user_id = ${user.id}
      RETURNING *
    `;

    if (result.rows.length === 0) {
      return jsonResponse(
        { success: false, message: 'Campanha não encontrada' },
        404
      );
    }

    return jsonResponse(
      {
        success: true,
        message: 'Campanha atualizada com sucesso',
        data: result.rows[0],
      },
      200
    );
  } catch (error) {
    console.error('Erro ao atualizar campanha:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}


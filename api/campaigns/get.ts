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

    // Buscar campanha
    const result = await sql`
      SELECT * FROM campaigns 
      WHERE id = ${campaignId as string} AND user_id = ${user.id}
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
        data: result.rows[0],
      },
      200
    );
  } catch (error) {
    console.error('Erro ao buscar campanha:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}


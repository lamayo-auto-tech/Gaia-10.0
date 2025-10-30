import { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyJWT, extractToken, jsonResponse, handleCORS } from '../_lib/utils';
import { DEMO_CAMPAIGNS } from '../_lib/demo-data';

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

    // Se for visitante, retornar campanhas de demo
    if (user.isGuest) {
      return jsonResponse(
        {
          success: true,
          data: DEMO_CAMPAIGNS,
        },
        200
      );
    }

    // TODO: Buscar campanhas do banco de dados
    // Por enquanto, retornar campanhas de demo para usuários reais também
    return jsonResponse(
      {
        success: true,
        data: DEMO_CAMPAIGNS.map((c) => ({
          ...c,
          user_id: user.id,
        })),
      },
      200
    );
  } catch (error) {
    console.error('Erro ao listar campanhas:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}


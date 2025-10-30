import { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyJWT, extractToken, jsonResponse, handleCORS } from '../_lib/utils';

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

    // Visitantes não podem salvar chaves
    if (user.isGuest) {
      return jsonResponse(
        { success: false, message: 'Visitantes não podem salvar chaves de API' },
        403
      );
    }

    const { google_ads_key, instagram_token, whatsapp_token } = req.body;

    // TODO: Salvar chaves no banco de dados ou Vercel KV

    return jsonResponse(
      {
        success: true,
        message: 'Chaves salvas com sucesso',
        data: {
          userId: user.id,
          email: user.email,
          keysUpdated: {
            googleAds: !!google_ads_key,
            instagram: !!instagram_token,
            whatsapp: !!whatsapp_token,
          },
        },
      },
      200
    );
  } catch (error) {
    console.error('Erro ao salvar chaves:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}


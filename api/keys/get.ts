import { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyJWT, extractToken, jsonResponse, handleCORS } from '../_lib/utils';
import { getUserData } from '../_lib/db';
import { DEMO_USER, TEST_KEYS } from '../_lib/demo-data';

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

    // Se for visitante, retornar dados de teste
    if (user.isGuest) {
      return jsonResponse(
        {
          success: true,
          data: {
            usuario: DEMO_USER,
            chaves: {
              google_ads: TEST_KEYS.GOOGLE_ADS,
              instagram: TEST_KEYS.INSTAGRAM,
              whatsapp: TEST_KEYS.WHATSAPP,
            },
            isGuest: true,
          },
        },
        200
      );
    }

    // Buscar dados do usuário real do banco de dados
    const userData = await getUserData(user.id);

    if (!userData) {
      return jsonResponse(
        { success: false, message: 'Usuário não encontrado' },
        404
      );
    }

    return jsonResponse(
      {
        success: true,
        data: {
          usuario: {
            id: userData.id,
            email: userData.email,
            nome: userData.nome,
          },
          chaves: {
            google_ads: userData.google_ads_key || null,
            instagram: userData.instagram_token || null,
            whatsapp: userData.whatsapp_token || null,
          },
          testKeys: {
            google_ads: TEST_KEYS.GOOGLE_ADS,
            instagram: TEST_KEYS.INSTAGRAM,
            whatsapp: TEST_KEYS.WHATSAPP,
          },
        },
      },
      200
    );
  } catch (error) {
    console.error('Erro ao buscar dados:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}


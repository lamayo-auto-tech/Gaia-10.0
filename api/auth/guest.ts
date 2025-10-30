import { VercelRequest, VercelResponse } from '@vercel/node';
import { createJWT, jsonResponse, handleCORS } from '../_lib/utils';
import { DEMO_USER } from '../_lib/demo-data';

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
    const guestToken = await createJWT(DEMO_USER, '24h');

    return jsonResponse(
      {
        success: true,
        message: 'Modo visitante ativado',
        data: {
          token: guestToken,
          userId: DEMO_USER.id,
          email: DEMO_USER.email,
          isGuest: true,
        },
      },
      200
    );
  } catch (error) {
    console.error('Erro no modo visitante:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}


import { VercelRequest, VercelResponse } from '@vercel/node';
import { createJWT, jsonResponse, handleCORS } from '../_lib/utils';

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
    const { email, senha } = req.body;

    if (!email || !senha) {
      return jsonResponse(
        { success: false, message: 'Email e senha são obrigatórios' },
        400
      );
    }

    // TODO: Integrar com banco de dados real
    // Por enquanto, aceitar qualquer email/senha para demo
    if (email && senha) {
      const token = await createJWT(
        { id: `user-${Date.now()}`, email, isGuest: false },
        '7d'
      );

      return jsonResponse(
        {
          success: true,
          message: 'Login realizado com sucesso',
          data: {
            token,
            userId: `user-${Date.now()}`,
            email,
          },
        },
        200
      );
    }

    return jsonResponse(
      { success: false, message: 'Email ou senha inválidos' },
      401
    );
  } catch (error) {
    console.error('Erro no login:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}


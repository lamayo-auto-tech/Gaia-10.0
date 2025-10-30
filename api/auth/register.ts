import { VercelRequest, VercelResponse } from '@vercel/node';
import { createJWT, jsonResponse, handleCORS } from '../_lib/utils';
import crypto from 'crypto';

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
    const { email, senha, nome } = req.body;

    if (!email || !senha) {
      return jsonResponse(
        { success: false, message: 'Email e senha são obrigatórios' },
        400
      );
    }

    // TODO: Integrar com banco de dados real
    // Verificar se usuário já existe
    // Por enquanto, sempre criar novo usuário

    const userId = crypto.randomUUID();
    const token = await createJWT(
      { id: userId, email, isGuest: false },
      '7d'
    );

    return jsonResponse(
      {
        success: true,
        message: 'Usuário registrado com sucesso',
        data: {
          token,
          userId,
          email,
        },
      },
      201
    );
  } catch (error) {
    console.error('Erro no registro:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}


import { VercelRequest, VercelResponse } from '@vercel/node';
import { createJWT, jsonResponse, handleCORS } from '../_lib/utils';
import { getUserByEmail } from '../_lib/db';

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

    // Buscar usuário no banco de dados
    const user = await getUserByEmail(email);

    if (!user || user.senha !== senha) {
      return jsonResponse(
        { success: false, message: 'Email ou senha inválidos' },
        401
      );
    }

    // Gerar token JWT
    const token = await createJWT(
      { id: user.id, email: user.email, isGuest: false },
      '7d'
    );

    return jsonResponse(
      {
        success: true,
        message: 'Login realizado com sucesso',
        data: {
          token,
          userId: user.id,
          email: user.email,
        },
      },
      200
    );
  } catch (error) {
    console.error('Erro no login:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}


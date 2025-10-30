import { VercelRequest, VercelResponse } from '@vercel/node';
import { createJWT, jsonResponse, handleCORS } from '../_lib/utils';
import { getUserByEmail, createUser } from '../_lib/db';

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

    // Verificar se usuário já existe
    const existing = await getUserByEmail(email);
    if (existing) {
      return jsonResponse(
        { success: false, message: 'Usuário já existe' },
        400
      );
    }

    // Criar novo usuário
    const newUser = await createUser(email, senha, nome);

    if (!newUser) {
      return jsonResponse(
        { success: false, message: 'Erro ao criar usuário' },
        500
      );
    }

    // Gerar token JWT
    const token = await createJWT(
      { id: newUser.id, email: newUser.email, isGuest: false },
      '7d'
    );

    return jsonResponse(
      {
        success: true,
        message: 'Usuário registrado com sucesso',
        data: {
          token,
          userId: newUser.id,
          email: newUser.email,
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


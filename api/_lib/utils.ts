import { jwtVerify, SignJWT } from 'jose';

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'gaia-secret-key-2025'
);

export interface User {
  id: string;
  email: string;
  isGuest: boolean;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
}

/**
 * Verificar e decodificar JWT
 */
export async function verifyJWT(token: string): Promise<User | null> {
  try {
    const secret = JWT_SECRET;
    const verified = await jwtVerify(token, secret);
    const payload = verified.payload as any;
    return {
      id: payload.id,
      email: payload.email,
      isGuest: payload.isGuest || false
    };
  } catch (error) {
    return null;
  }
}

/**
 * Criar novo JWT
 */
export async function createJWT(user: User, expiresIn: string = '7d'): Promise<string> {
  const secret = JWT_SECRET;
  const jwt = await new SignJWT(user as any)
    .setAlgorithm('HS256')
    .setExpirationTime(expiresIn)
    .sign(secret);
  return jwt;
}

/**
 * Extrair token do header Authorization
 */
export function extractToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
  return parts[1];
}

/**
 * Resposta JSON com CORS
 */
export function jsonResponse<T>(
  data: ApiResponse<T>,
  status: number = 200
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}

/**
 * Tratamento de CORS preflight
 */
export function handleCORS(): Response {
  return new Response(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}


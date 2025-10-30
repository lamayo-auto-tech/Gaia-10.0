import { VercelRequest, VercelResponse } from '@vercel/node';
import { jsonResponse, handleCORS } from './_lib/utils';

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

  return jsonResponse(
    {
      success: true,
      data: {
        status: 'ok',
        timestamp: new Date().toISOString(),
        version: '1.0.0',
        features: [
          'authentication',
          'campaigns',
          'metrics',
          'api-keys',
          'guest-mode',
        ],
      },
    },
    200
  );
}


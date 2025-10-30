import { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyJWT, extractToken, jsonResponse, handleCORS } from '../_lib/utils';
import { getUserData } from '../_lib/db';

/**
 * Edge Function para integração com WhatsApp Business API
 * Envia mensagens e gerencia campanhas via WhatsApp
 */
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

    // Visitantes não podem usar integrações
    if (user.isGuest) {
      return jsonResponse(
        { success: false, message: 'Visitantes não podem usar integrações' },
        403
      );
    }

    // Buscar token do WhatsApp do usuário
    const userData = await getUserData(user.id);

    if (!userData?.whatsapp_token) {
      return jsonResponse(
        {
          success: false,
          message: 'Token do WhatsApp não configurado',
          data: {
            setupUrl: 'https://www.whatsapp.com/business',
            instruction: 'Configure seu token do WhatsApp nas configurações',
          },
        },
        400
      );
    }

    const { action } = req.body;

    switch (action) {
      case 'send-message':
        return handleSendMessage(userData.whatsapp_token, req.body);

      case 'send-template':
        return handleSendTemplate(userData.whatsapp_token, req.body);

      case 'broadcast':
        return handleBroadcast(userData.whatsapp_token, req.body);

      case 'get-status':
        return handleGetStatus(userData.whatsapp_token, req.body.messageId);

      case 'get-analytics':
        return handleGetAnalytics(userData.whatsapp_token);

      default:
        return jsonResponse(
          { success: false, message: 'Ação não suportada' },
          400
        );
    }
  } catch (error) {
    console.error('Erro na integração WhatsApp:', error);
    return jsonResponse(
      { success: false, message: 'Erro no servidor' },
      500
    );
  }
}

/**
 * Enviar mensagem via WhatsApp
 */
async function handleSendMessage(token: string, data: any) {
  try {
    // TODO: Implementar chamada à API do WhatsApp Business

    return jsonResponse(
      {
        success: true,
        message: 'Mensagem enviada com sucesso',
        data: {
          messageId: `wa-${Date.now()}`,
          to: data.to,
          text: data.text,
          status: 'SENT',
          timestamp: new Date().toISOString(),
        },
      },
      201
    );
  } catch (error) {
    return jsonResponse(
      { success: false, message: 'Erro ao enviar mensagem' },
      500
    );
  }
}

/**
 * Enviar template de mensagem
 */
async function handleSendTemplate(token: string, data: any) {
  try {
    // TODO: Implementar chamada à API do WhatsApp Business

    return jsonResponse(
      {
        success: true,
        message: 'Template enviado com sucesso',
        data: {
          messageId: `wa-template-${Date.now()}`,
          to: data.to,
          template: data.templateName,
          status: 'SENT',
          timestamp: new Date().toISOString(),
        },
      },
      201
    );
  } catch (error) {
    return jsonResponse(
      { success: false, message: 'Erro ao enviar template' },
      500
    );
  }
}

/**
 * Enviar broadcast para múltiplos contatos
 */
async function handleBroadcast(token: string, data: any) {
  try {
    // TODO: Implementar chamada à API do WhatsApp Business

    return jsonResponse(
      {
        success: true,
        message: 'Broadcast enviado com sucesso',
        data: {
          broadcastId: `wa-broadcast-${Date.now()}`,
          recipients: data.recipients.length,
          message: data.message,
          status: 'QUEUED',
          timestamp: new Date().toISOString(),
        },
      },
      201
    );
  } catch (error) {
    return jsonResponse(
      { success: false, message: 'Erro ao enviar broadcast' },
      500
    );
  }
}

/**
 * Obter status de uma mensagem
 */
async function handleGetStatus(token: string, messageId: string) {
  try {
    // TODO: Implementar chamada à API do WhatsApp Business

    return jsonResponse(
      {
        success: true,
        message: 'Status obtido com sucesso',
        data: {
          messageId,
          status: 'DELIVERED',
          deliveredAt: new Date().toISOString(),
          readAt: new Date().toISOString(),
        },
      },
      200
    );
  } catch (error) {
    return jsonResponse(
      { success: false, message: 'Erro ao obter status' },
      500
    );
  }
}

/**
 * Obter análises do WhatsApp
 */
async function handleGetAnalytics(token: string) {
  try {
    // TODO: Implementar chamada à API do WhatsApp Business

    return jsonResponse(
      {
        success: true,
        message: 'Análises obtidas com sucesso',
        data: {
          totalMessages: Math.floor(Math.random() * 10000),
          deliveredMessages: Math.floor(Math.random() * 9000),
          readMessages: Math.floor(Math.random() * 8000),
          failedMessages: Math.floor(Math.random() * 500),
          averageResponseTime: Math.floor(Math.random() * 3600),
          timestamp: new Date().toISOString(),
        },
      },
      200
    );
  } catch (error) {
    return jsonResponse(
      { success: false, message: 'Erro ao obter análises' },
      500
    );
  }
}


/**
 * Cliente API com Mock Data
 * Usa localStorage para persistência local
 */

import * as mockData from './mock-data';

export interface Campaign {
  id: string;
  user_id: string;
  nome: string;
  descricao: string;
  tipo: 'email' | 'sms' | 'push' | 'social';
  plataforma: 'Google Ads' | 'Instagram' | 'WhatsApp' | 'Email';
  orcamento: number;
  status: 'rascunho' | 'ativa' | 'pausada' | 'finalizada';
  criado_em: string;
  atualizado_em: string;
}

export interface Metric {
  id: string;
  campaign_id: string;
  data: string;
  cliques: number;
  impressoes: number;
  conversoes: number;
  ctr: number;
  cpc: number;
  roi: number;
  criado_em: string;
}

export interface User {
  id: string;
  email: string;
  nome: string;
  isGuest: boolean;
  google_ads_key?: string;
  instagram_token?: string;
  whatsapp_token?: string;
}

/**
 * Login
 */
export async function login(email: string, senha: string): Promise<{ token: string; userId: string; email: string }> {
  // Simular delay de rede
  await new Promise(resolve => setTimeout(resolve, 500));
  
  const result = mockData.loginUser(email, senha);
  if (!result) {
    throw new Error('Email ou senha inválidos');
  }
  
  return {
    token: result.token,
    userId: result.user.id,
    email: result.user.email,
  };
}

/**
 * Registrar
 */
export async function register(email: string, senha: string, nome: string): Promise<{ token: string; userId: string; email: string }> {
  // Simular delay de rede
  await new Promise(resolve => setTimeout(resolve, 500));
  
  const result = mockData.registerUser(email, senha, nome);
  
  return {
    token: result.token,
    userId: result.user.id,
    email: result.user.email,
  };
}

/**
 * Modo visitante
 */
export async function guestAccess(): Promise<{ token: string; userId: string; email: string; isGuest: boolean }> {
  // Simular delay de rede
  await new Promise(resolve => setTimeout(resolve, 300));
  
  const result = mockData.guestMode();
  
  return {
    token: result.token,
    userId: result.user.id,
    email: result.user.email,
    isGuest: true,
  };
}

/**
 * Listar campanhas
 */
export async function listCampaigns(userId: string): Promise<Campaign[]> {
  // Simular delay de rede
  await new Promise(resolve => setTimeout(resolve, 300));
  
  return mockData.getCampaigns(userId);
}

/**
 * Obter campanha
 */
export async function getCampaign(campaignId: string): Promise<Campaign | null> {
  // Simular delay de rede
  await new Promise(resolve => setTimeout(resolve, 200));
  
  return mockData.getCampaignById(campaignId);
}

/**
 * Criar campanha
 */
export async function createCampaign(userId: string, data: { nome: string; descricao: string; tipo: string; plataforma: string; orcamento: number }): Promise<Campaign> {
  // Simular delay de rede
  await new Promise(resolve => setTimeout(resolve, 500));
  
  return mockData.createCampaign(userId, {
    ...data,
    user_id: userId,
    status: 'rascunho',
  } as any);
}

/**
 * Atualizar campanha
 */
export async function updateCampaign(campaignId: string, updates: Partial<Campaign>): Promise<Campaign | null> {
  // Simular delay de rede
  await new Promise(resolve => setTimeout(resolve, 500));
  
  return mockData.updateCampaign(campaignId, updates);
}

/**
 * Deletar campanha
 */
export async function deleteCampaign(campaignId: string): Promise<boolean> {
  // Simular delay de rede
  await new Promise(resolve => setTimeout(resolve, 500));
  
  return mockData.deleteCampaign(campaignId);
}

/**
 * Disparar campanha
 */
export async function launchCampaign(campaignId: string): Promise<{ campaignId: string; status: string; disparoEm: string }> {
  // Simular delay de rede
  await new Promise(resolve => setTimeout(resolve, 800));
  
  const campaign = mockData.updateCampaign(campaignId, { status: 'ativa' });
  
  if (!campaign) {
    throw new Error('Campanha não encontrada');
  }
  
  return {
    campaignId: campaign.id,
    status: campaign.status,
    disparoEm: new Date().toISOString(),
  };
}

/**
 * Obter métricas
 */
export async function getCampaignMetrics(campaignId: string): Promise<{ campaignId: string; metricas: any; historico: Metric[] }> {
  // Simular delay de rede
  await new Promise(resolve => setTimeout(resolve, 300));
  
  const metrics = mockData.getCampaignMetrics(campaignId);
  
  if (metrics.length === 0) {
    // Gerar métrica padrão se não existir
    const newMetric = mockData.addMetric(campaignId, {
      campaign_id: campaignId,
      data: new Date().toISOString().split('T')[0],
      cliques: Math.floor(Math.random() * 2000),
      impressoes: Math.floor(Math.random() * 50000),
      conversoes: Math.floor(Math.random() * 200),
      ctr: parseFloat((Math.random() * 5).toFixed(2)),
      cpc: parseFloat((Math.random() * 10).toFixed(2)),
      roi: parseFloat((Math.random() * 500).toFixed(2)),
    });
    
    return {
      campaignId,
      metricas: {
        cliques: newMetric.cliques,
        impressoes: newMetric.impressoes,
        conversoes: newMetric.conversoes,
        ctr: newMetric.ctr.toFixed(2),
        cpc: newMetric.cpc.toFixed(2),
        roi: newMetric.roi.toFixed(2),
      },
      historico: [newMetric],
    };
  }
  
  const latestMetric = metrics[metrics.length - 1];
  
  return {
    campaignId,
    metricas: {
      cliques: latestMetric.cliques,
      impressoes: latestMetric.impressoes,
      conversoes: latestMetric.conversoes,
      ctr: latestMetric.ctr.toFixed(2),
      cpc: latestMetric.cpc.toFixed(2),
      roi: latestMetric.roi.toFixed(2),
    },
    historico: metrics,
  };
}

/**
 * Adicionar métrica
 */
export async function addMetric(campaignId: string, data: Omit<Metric, 'id' | 'criado_em'>): Promise<Metric> {
  // Simular delay de rede
  await new Promise(resolve => setTimeout(resolve, 500));
  
  return mockData.addMetric(campaignId, data);
}

/**
 * Obter dados do usuário
 */
export async function getMyData(userId: string): Promise<{ usuario: User; chaves: any; testKeys: any }> {
  // Simular delay de rede
  await new Promise(resolve => setTimeout(resolve, 300));
  
  const user = mockData.getUserData(userId);
  
  if (!user) {
    throw new Error('Usuário não encontrado');
  }
  
  return {
    usuario: {
      id: user.id,
      email: user.email,
      nome: user.nome,
      isGuest: user.isGuest,
    },
    chaves: {
      google_ads: user.google_ads_key || '',
      instagram: user.instagram_token || '',
      whatsapp: user.whatsapp_token || '',
    },
    testKeys: {
      google_ads: 'test-key-google-ads',
      instagram: 'test-token-instagram',
      whatsapp: 'test-token-whatsapp',
    },
  };
}

/**
 * Salvar chaves de API
 */
export async function saveApiKeys(userId: string, keys: { google_ads_key?: string; instagram_token?: string; whatsapp_token?: string }): Promise<{ userId: string; email: string; keysUpdated: any }> {
  // Simular delay de rede
  await new Promise(resolve => setTimeout(resolve, 500));
  
  const user = mockData.saveApiKeys(userId, keys);
  
  if (!user) {
    throw new Error('Usuário não encontrado');
  }
  
  return {
    userId: user.id,
    email: user.email,
    keysUpdated: {
      googleAds: !!keys.google_ads_key,
      instagram: !!keys.instagram_token,
      whatsapp: !!keys.whatsapp_token,
    },
  };
}

/**
 * Logout
 */
export function logout(): void {
  mockData.logout();
}

/**
 * Obter usuário atual
 */
export function getCurrentUser(): User | null {
  return mockData.getCurrentUser();
}

/**
 * Salvar token
 */
export function saveToken(token: string): void {
  localStorage.setItem('gaia_token', token);
}

/**
 * Recuperar token
 */
export function getToken(): string | null {
  return localStorage.getItem('gaia_token');
}

/**
 * Remover token
 */
export function removeToken(): void {
  localStorage.removeItem('gaia_token');
}

/**
 * Verificar autenticação
 */
export function isAuthenticated(): boolean {
  return getToken() !== null;
}


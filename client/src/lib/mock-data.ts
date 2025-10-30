/**
 * Sistema de Mock Data com localStorage
 * Simula um backend completo com persistência local
 */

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

const STORAGE_KEY_CAMPAIGNS = 'gaia_campaigns';
const STORAGE_KEY_METRICS = 'gaia_metrics';
const STORAGE_KEY_USERS = 'gaia_users';
const STORAGE_KEY_CURRENT_USER = 'gaia_current_user';

/**
 * Inicializar dados de exemplo
 */
function initializeMockData() {
  if (!localStorage.getItem(STORAGE_KEY_CAMPAIGNS)) {
    const mockCampaigns: Campaign[] = [
      {
        id: '1',
        user_id: 'demo-user',
        nome: 'Black Friday 2025',
        descricao: 'Campanha de desconto especial',
        tipo: 'email',
        plataforma: 'Google Ads',
        orcamento: 5000,
        status: 'ativa',
        criado_em: new Date().toISOString(),
        atualizado_em: new Date().toISOString(),
      },
      {
        id: '2',
        user_id: 'demo-user',
        nome: 'Promoção Instagram',
        descricao: 'Campanha de engajamento no Instagram',
        tipo: 'social',
        plataforma: 'Instagram',
        orcamento: 2000,
        status: 'ativa',
        criado_em: new Date().toISOString(),
        atualizado_em: new Date().toISOString(),
      },
    ];
    localStorage.setItem(STORAGE_KEY_CAMPAIGNS, JSON.stringify(mockCampaigns));
  }

  if (!localStorage.getItem(STORAGE_KEY_METRICS)) {
    const mockMetrics: Metric[] = [
      {
        id: '1',
        campaign_id: '1',
        data: new Date().toISOString().split('T')[0],
        cliques: 1250,
        impressoes: 45000,
        conversoes: 125,
        ctr: 2.78,
        cpc: 4.0,
        roi: 285.5,
        criado_em: new Date().toISOString(),
      },
      {
        id: '2',
        campaign_id: '2',
        data: new Date().toISOString().split('T')[0],
        cliques: 890,
        impressoes: 32000,
        conversoes: 95,
        ctr: 2.78,
        cpc: 2.25,
        roi: 450.0,
        criado_em: new Date().toISOString(),
      },
    ];
    localStorage.setItem(STORAGE_KEY_METRICS, JSON.stringify(mockMetrics));
  }

  if (!localStorage.getItem(STORAGE_KEY_USERS)) {
    const mockUsers: User[] = [
      {
        id: 'demo-user',
        email: 'demo@gaia.app',
        nome: 'Usuário Demo',
        isGuest: false,
        google_ads_key: 'demo-key-123',
        instagram_token: 'demo-token-456',
        whatsapp_token: 'demo-token-789',
      },
    ];
    localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(mockUsers));
  }
}

/**
 * Obter todas as campanhas do usuário
 */
export function getCampaigns(userId: string): Campaign[] {
  initializeMockData();
  const campaigns = JSON.parse(localStorage.getItem(STORAGE_KEY_CAMPAIGNS) || '[]');
  return campaigns.filter((c: Campaign) => c.user_id === userId);
}

/**
 * Obter campanha por ID
 */
export function getCampaignById(id: string): Campaign | null {
  initializeMockData();
  const campaigns = JSON.parse(localStorage.getItem(STORAGE_KEY_CAMPAIGNS) || '[]');
  return campaigns.find((c: Campaign) => c.id === id) || null;
}

/**
 * Criar nova campanha
 */
export function createCampaign(userId: string, data: Omit<Campaign, 'id' | 'criado_em' | 'atualizado_em'>): Campaign {
  initializeMockData();
  const campaigns = JSON.parse(localStorage.getItem(STORAGE_KEY_CAMPAIGNS) || '[]');
  
  const newCampaign: Campaign = {
    ...data,
    id: Date.now().toString(),
    criado_em: new Date().toISOString(),
    atualizado_em: new Date().toISOString(),
  };
  
  campaigns.push(newCampaign);
  localStorage.setItem(STORAGE_KEY_CAMPAIGNS, JSON.stringify(campaigns));
  
  return newCampaign;
}

/**
 * Atualizar campanha
 */
export function updateCampaign(id: string, updates: Partial<Campaign>): Campaign | null {
  initializeMockData();
  const campaigns = JSON.parse(localStorage.getItem(STORAGE_KEY_CAMPAIGNS) || '[]');
  
  const index = campaigns.findIndex((c: Campaign) => c.id === id);
  if (index === -1) return null;
  
  campaigns[index] = {
    ...campaigns[index],
    ...updates,
    atualizado_em: new Date().toISOString(),
  };
  
  localStorage.setItem(STORAGE_KEY_CAMPAIGNS, JSON.stringify(campaigns));
  return campaigns[index];
}

/**
 * Deletar campanha
 */
export function deleteCampaign(id: string): boolean {
  initializeMockData();
  const campaigns = JSON.parse(localStorage.getItem(STORAGE_KEY_CAMPAIGNS) || '[]');
  
  const filtered = campaigns.filter((c: Campaign) => c.id !== id);
  if (filtered.length === campaigns.length) return false;
  
  localStorage.setItem(STORAGE_KEY_CAMPAIGNS, JSON.stringify(filtered));
  
  // Deletar métricas associadas
  const metrics = JSON.parse(localStorage.getItem(STORAGE_KEY_METRICS) || '[]');
  const filteredMetrics = metrics.filter((m: Metric) => m.campaign_id !== id);
  localStorage.setItem(STORAGE_KEY_METRICS, JSON.stringify(filteredMetrics));
  
  return true;
}

/**
 * Obter métricas de uma campanha
 */
export function getCampaignMetrics(campaignId: string): Metric[] {
  initializeMockData();
  const metrics = JSON.parse(localStorage.getItem(STORAGE_KEY_METRICS) || '[]');
  return metrics.filter((m: Metric) => m.campaign_id === campaignId);
}

/**
 * Adicionar métrica
 */
export function addMetric(campaignId: string, data: Omit<Metric, 'id' | 'criado_em'>): Metric {
  initializeMockData();
  const metrics = JSON.parse(localStorage.getItem(STORAGE_KEY_METRICS) || '[]');
  
  const newMetric: Metric = {
    ...data,
    id: Date.now().toString(),
    criado_em: new Date().toISOString(),
  };
  
  metrics.push(newMetric);
  localStorage.setItem(STORAGE_KEY_METRICS, JSON.stringify(metrics));
  
  return newMetric;
}

/**
 * Autenticação local
 */
export function loginUser(email: string, senha: string): { user: User; token: string } | null {
  initializeMockData();
  const users = JSON.parse(localStorage.getItem(STORAGE_KEY_USERS) || '[]');
  
  const user = users.find((u: User) => u.email === email);
  if (!user) return null;
  
  // Simular JWT
  const token = btoa(JSON.stringify({ id: user.id, email: user.email, isGuest: false }));
  
  localStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify(user));
  localStorage.setItem('gaia_token', token);
  
  return { user, token };
}

/**
 * Registrar novo usuário
 */
export function registerUser(email: string, senha: string, nome: string): { user: User; token: string } {
  initializeMockData();
  const users = JSON.parse(localStorage.getItem(STORAGE_KEY_USERS) || '[]');
  
  const newUser: User = {
    id: Date.now().toString(),
    email,
    nome,
    isGuest: false,
  };
  
  users.push(newUser);
  localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
  
  const token = btoa(JSON.stringify({ id: newUser.id, email: newUser.email, isGuest: false }));
  
  localStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify(newUser));
  localStorage.setItem('gaia_token', token);
  
  return { user: newUser, token };
}

/**
 * Modo visitante
 */
export function guestMode(): { user: User; token: string } {
  const guestUser: User = {
    id: 'guest-' + Date.now(),
    email: 'visitante@gaia.app',
    nome: 'Visitante',
    isGuest: true,
  };
  
  const token = btoa(JSON.stringify({ id: guestUser.id, email: guestUser.email, isGuest: true }));
  
  localStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify(guestUser));
  localStorage.setItem('gaia_token', token);
  
  return { user: guestUser, token };
}

/**
 * Obter usuário atual
 */
export function getCurrentUser(): User | null {
  const userStr = localStorage.getItem(STORAGE_KEY_CURRENT_USER);
  return userStr ? JSON.parse(userStr) : null;
}

/**
 * Logout
 */
export function logout(): void {
  localStorage.removeItem(STORAGE_KEY_CURRENT_USER);
  localStorage.removeItem('gaia_token');
}

/**
 * Salvar chaves de API
 */
export function saveApiKeys(userId: string, keys: { google_ads_key?: string; instagram_token?: string; whatsapp_token?: string }): User | null {
  initializeMockData();
  const users = JSON.parse(localStorage.getItem(STORAGE_KEY_USERS) || '[]');
  
  const index = users.findIndex((u: User) => u.id === userId);
  if (index === -1) return null;
  
  users[index] = {
    ...users[index],
    ...keys,
  };
  
  localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
  localStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify(users[index]));
  
  return users[index];
}

/**
 * Obter dados do usuário
 */
export function getUserData(userId: string): User | null {
  initializeMockData();
  const users = JSON.parse(localStorage.getItem(STORAGE_KEY_USERS) || '[]');
  return users.find((u: User) => u.id === userId) || null;
}


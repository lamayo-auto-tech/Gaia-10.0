/**
 * Serviço de API para comunicação com o backend Gaia (Vercel Edge Functions)
 */

// Detectar URL da API automaticamente
const getApiUrl = () => {
  // Em desenvolvimento local
  if (import.meta.env.DEV) {
    return 'http://localhost:3000/api';
  }
  
  // Em produção no Vercel
  return `${window.location.origin}/api`;
};

const API_BASE_URL = import.meta.env.VITE_API_URL || getApiUrl();

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
}

/**
 * Faz uma requisição para o backend
 */
async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const url = `${API_BASE_URL}${endpoint}`;
  const token = localStorage.getItem('gaia_token');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (options.headers) {
    Object.assign(headers, options.headers);
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    const data = await response.json();

    if (!response.ok) {
      console.error(`Erro na API: ${response.status}`, data);
      return {
        success: false,
        message: data.message || 'Erro na requisição',
        error: data.error,
      };
    }

    return data;
  } catch (error) {
    console.error('Erro ao fazer requisição:', error);
    return {
      success: false,
      message: 'Erro ao conectar com o servidor',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// ============ AUTENTICAÇÃO ============

/**
 * Faz login no backend
 */
export async function login(email: string, senha: string): Promise<ApiResponse<{
  token: string;
  userId: string;
  email: string;
}>> {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, senha }),
  });
}

/**
 * Registra um novo usuário
 */
export async function register(email: string, senha: string): Promise<ApiResponse<{
  token: string;
  userId: string;
  email: string;
}>> {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, senha }),
  });
}

/**
 * Acesso ao modo visitante
 */
export async function guestAccess(): Promise<ApiResponse<{
  token: string;
  userId: string;
  email: string;
  isGuest: boolean;
}>> {
  return apiRequest('/auth/guest', {
    method: 'POST',
  });
}

// ============ CAMPANHAS ============

/**
 * Listar campanhas
 */
export async function listCampaigns(): Promise<ApiResponse<any[]>> {
  return apiRequest('/campaigns/list', {
    method: 'GET',
  });
}

/**
 * Obter campanha por ID
 */
export async function getCampaign(campaignId: string): Promise<ApiResponse<any>> {
  return apiRequest(`/campaigns/get?campaignId=${campaignId}`, {
    method: 'GET',
  });
}

/**
 * Criar campanha
 */
export async function createCampaign(
  nome: string,
  descricao?: string,
  tipo?: string,
  plataforma?: string,
  orcamento?: number
): Promise<ApiResponse<any>> {
  return apiRequest('/campaigns/create', {
    method: 'POST',
    body: JSON.stringify({
      nome,
      descricao,
      tipo,
      plataforma,
      orcamento,
    }),
  });
}

/**
 * Atualizar campanha
 */
export async function updateCampaign(
  campaignId: string,
  nome?: string,
  descricao?: string,
  tipo?: string,
  plataforma?: string,
  orcamento?: number,
  status?: string
): Promise<ApiResponse<any>> {
  return apiRequest(`/campaigns/update?campaignId=${campaignId}`, {
    method: 'PUT',
    body: JSON.stringify({
      nome,
      descricao,
      tipo,
      plataforma,
      orcamento,
      status,
    }),
  });
}

/**
 * Deletar campanha
 */
export async function deleteCampaign(campaignId: string): Promise<ApiResponse<any>> {
  return apiRequest(`/campaigns/delete?campaignId=${campaignId}`, {
    method: 'DELETE',
  });
}

/**
 * Disparar campanha
 */
export async function launchCampaign(campaignId: string): Promise<ApiResponse<any>> {
  return apiRequest('/campaigns/launch', {
    method: 'POST',
    body: JSON.stringify({ campaignId }),
  });
}

/**
 * Obter métricas da campanha
 */
export async function getCampaignMetrics(campaignId: string): Promise<ApiResponse<any>> {
  return apiRequest(`/campaigns/metrics?campaignId=${campaignId}`, {
    method: 'GET',
  });
}

// ============ MÉTRICAS ============

/**
 * Adicionar métrica à campanha
 */
export async function addCampaignMetric(
  campaignId: string,
  data: string,
  cliques?: number,
  impressoes?: number,
  conversoes?: number,
  ctr?: number,
  cpc?: number,
  roi?: number
): Promise<ApiResponse<any>> {
  return apiRequest('/metrics/add', {
    method: 'POST',
    body: JSON.stringify({
      campaignId,
      data,
      cliques,
      impressoes,
      conversoes,
      ctr,
      cpc,
      roi,
    }),
  });
}

// ============ CHAVES DE API ============

/**
 * Salva as chaves de API
 */
export async function saveApiKeys(
  google_ads_key?: string,
  instagram_token?: string,
  whatsapp_token?: string
): Promise<ApiResponse<{ userId: string; email: string }>> {
  return apiRequest('/keys/save', {
    method: 'POST',
    body: JSON.stringify({
      google_ads_key,
      instagram_token,
      whatsapp_token,
    }),
  });
}

/**
 * Busca os dados do usuário com chaves
 */
export async function getMyData(): Promise<ApiResponse<{
  usuario: {
    id: string;
    email: string;
    nome?: string;
  };
  chaves: {
    google_ads?: any;
    instagram?: any;
    whatsapp?: any;
  };
  testKeys?: {
    google_ads: any;
    instagram: any;
    whatsapp: any;
  };
  isGuest?: boolean;
}>> {
  return apiRequest('/keys/get', {
    method: 'GET',
  });
}

// ============ SAÚDE ============

/**
 * Verifica a saúde do servidor
 */
export async function checkHealth(): Promise<ApiResponse<{
  status: string;
  timestamp: string;
  version?: string;
  features?: string[];
}>> {
  return apiRequest('/health', {
    method: 'GET',
  });
}

/**
 * Inicializa o banco de dados
 */
export async function initializeDatabase(): Promise<ApiResponse<any>> {
  return apiRequest('/init-db', {
    method: 'POST',
  });
}

// ============ TOKEN ============

/**
 * Salva o token no localStorage
 */
export function saveToken(token: string): void {
  localStorage.setItem('gaia_token', token);
}

/**
 * Recupera o token do localStorage
 */
export function getToken(): string | null {
  return localStorage.getItem('gaia_token');
}

/**
 * Remove o token do localStorage
 */
export function removeToken(): void {
  localStorage.removeItem('gaia_token');
}

/**
 * Verifica se o usuário está autenticado
 */
export function isAuthenticated(): boolean {
  return getToken() !== null;
}


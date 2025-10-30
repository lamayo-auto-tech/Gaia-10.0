export const DEMO_USER = {
  id: 'demo-user-123',
  email: 'visitante@gaia.app',
  nome: 'Visitante Demo',
  isGuest: true,
};

export const DEMO_CAMPAIGNS = [
  {
    id: 'camp-001',
    user_id: 'demo-user-123',
    nome: 'Campanha Black Friday 2025',
    descricao: 'Promoção especial para Black Friday',
    tipo: 'email',
    plataforma: 'Google Ads',
    orcamento: 5000,
    status: 'ativa',
    criado_em: new Date('2025-10-15').toISOString(),
    atualizado_em: new Date('2025-10-25').toISOString(),
  },
  {
    id: 'camp-002',
    user_id: 'demo-user-123',
    nome: 'Anúncio Instagram - Produtos Novos',
    descricao: 'Divulgação de produtos recém-lançados',
    tipo: 'social',
    plataforma: 'Instagram',
    orcamento: 3000,
    status: 'ativa',
    criado_em: new Date('2025-10-10').toISOString(),
    atualizado_em: new Date('2025-10-26').toISOString(),
  },
  {
    id: 'camp-003',
    user_id: 'demo-user-123',
    nome: 'WhatsApp - Notificações de Pedido',
    descricao: 'Notificações automáticas via WhatsApp',
    tipo: 'whatsapp',
    plataforma: 'WhatsApp Business',
    orcamento: 1500,
    status: 'rascunho',
    criado_em: new Date('2025-10-20').toISOString(),
    atualizado_em: new Date('2025-10-20').toISOString(),
  },
];

export const DEMO_METRICS = [
  {
    data: new Date('2025-10-26').toISOString(),
    cliques: 1250,
    impressoes: 45000,
    conversoes: 125,
    ctr: 2.78,
    cpc: 4.5,
    roi: 285.5,
  },
  {
    data: new Date('2025-10-25').toISOString(),
    cliques: 1180,
    impressoes: 42000,
    conversoes: 118,
    ctr: 2.81,
    cpc: 4.3,
    roi: 290.2,
  },
  {
    data: new Date('2025-10-24').toISOString(),
    cliques: 1320,
    impressoes: 48000,
    conversoes: 132,
    ctr: 2.75,
    cpc: 4.6,
    roi: 280.1,
  },
];

export const TEST_KEYS = {
  GOOGLE_ADS: {
    key: 'test-google-ads-key-12345',
    status: 'conectado',
    ultimaVerificacao: new Date().toISOString(),
  },
  INSTAGRAM: {
    token: 'test-instagram-token-67890',
    status: 'conectado',
    ultimaVerificacao: new Date().toISOString(),
  },
  WHATSAPP: {
    token: 'test-whatsapp-token-11111',
    status: 'conectado',
    ultimaVerificacao: new Date().toISOString(),
  },
};


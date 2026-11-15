export const problemCatalog = {
  BILLING_NOT_CONFIGURED: [
    409,
    "A cobrança ainda não foi configurada nesta instalação.",
  ],
  BILLING_ACCESS_REQUIRED: [
    402,
    "Este recurso requer uma assinatura confirmada. Confira Assinatura e cobrança.",
  ],
  BILLING_SYNC_PENDING: [
    409,
    "A confirmação da assinatura está sendo atualizada. Aguarde e tente novamente.",
  ],
  BILLING_PROVIDER_UNAVAILABLE: [
    503,
    "Não foi possível confirmar os dados de cobrança no provedor de pagamento. Tente novamente mais tarde.",
  ],
  BILLING_RECONCILIATION_REQUIRED: [
    409,
    "A cobrança precisa de conferência antes de uma nova tentativa. Nenhuma cobrança substituta foi criada.",
  ],
  BILLING_WEBHOOK_INVALID: [
    400,
    "Não foi possível validar a notificação de cobrança.",
  ],
  BILLING_PRICE_UNAVAILABLE: [
    409,
    "A oferta não corresponde à configuração aprovada ou está indisponível.",
  ],
  BILLING_SUBSCRIPTION_EXISTS: [
    409,
    "Este espaço já possui uma assinatura em andamento. Use Gerenciar assinatura.",
  ],
  DESTINATION_SELECTION_REQUIRED: [
    409,
    "Selecione explicitamente os destinos desta ação. A seleção não altera outras plataformas.",
  ],
  ACCOUNT_LIMIT_REQUIRED: [
    409,
    "Configure um limite explícito para a plataforma, conta e moeda em Limites e segurança antes de novas ações financeiras.",
  ],
  JOB_ALREADY_STARTED: [
    409,
    "A execução já iniciou ou tem resultado incerto. Cancelar não desfaz ações enviadas à plataforma.",
  ],
  RESTART_REQUIRED: [
    503,
    "Os dados foram restaurados. Feche e abra o GAIA para continuar.",
  ],
  BACKUP_INVALID: [
    422,
    "Não foi possível validar a cópia. Confira a senha e use um backup compatível com esta versão.",
  ],
  INVALID_INPUT: [422, "Revise os campos informados e tente novamente."],
  UNAUTHENTICATED: [401, "Entre na sua conta para continuar."],
  SESSION_EXPIRED: [401, "Sua sessão terminou. Entre novamente."],
  LOGIN_INVALID: [
    401,
    "Não foi possível entrar com esses dados. Confira o e-mail e a senha.",
  ],
  CSRF_INVALID: [
    403,
    "A confirmação de segurança expirou. Atualize a tela e tente novamente.",
  ],
  PERMISSION_MISSING: [403, "Sua conta não tem permissão para essa ação."],
  BOOTSTRAP_REQUIRED: [
    403,
    "Conclua a configuração inicial na janela do GAIA.",
  ],
  REGISTRATION_CLOSED: [
    403,
    "Use um convite para criar outra conta nesta instalação.",
  ],
  INVITATION_INVALID: [
    422,
    "O convite não é válido para esta conta ou já expirou. Peça outro convite.",
  ],
  LAST_OWNER_REQUIRED: [
    409,
    "O espaço precisa manter pelo menos um proprietário.",
  ],
  SELF_ROLE_CHANGE: [409, "Peça a outro proprietário para alterar seu acesso."],
  WORKSPACE_LIMIT: [409, "O limite de espaços desta conta foi atingido."],
  NOT_FOUND: [
    404,
    "O item não foi encontrado ou não está disponível para sua conta.",
  ],
  CONFLICT: [
    409,
    "O item foi alterado. Atualize a tela antes de tentar novamente.",
  ],
  IDEMPOTENCY_CONFLICT: [
    409,
    "Esta confirmação já foi usada para outra solicitação. Atualize a tela.",
  ],
  RATE_LIMITED: [
    429,
    "Muitas tentativas em pouco tempo. Aguarde antes de tentar novamente.",
  ],
  AI_WORKSPACE_DAILY_LIMIT: [
    429,
    "O limite diário de IA deste espaço foi atingido. Confira Limites e segurança ou aguarde a renovação diária no fuso configurado.",
  ],
  AI_USER_DAILY_LIMIT: [
    429,
    "Você atingiu o limite diário de solicitações de IA. Confira o limite por usuário deste fluxo ou aguarde a renovação diária no fuso do espaço.",
  ],
  PROVIDER_QUOTA_EXCEEDED: [
    429,
    "A OpenAI informou cota ou saldo insuficiente para a API. Confira o faturamento, os créditos e o limite de gastos do projeto na plataforma OpenAI.",
  ],
  PROVIDER_RATE_LIMITED: [
    429,
    "A OpenAI informou um limite temporário de requisições ou tokens. Aguarde antes de tentar novamente e confira os limites do projeto.",
  ],
  PROVIDER_USAGE_LIMIT: [
    429,
    "A OpenAI bloqueou o pedido por um limite de uso, sem informar uma causa específica. Confira saldo, cota e limites na plataforma OpenAI.",
  ],
  INTEGRATION_NOT_CONFIGURED: [
    409,
    "Configure a conexão necessária para continuar.",
  ],
  PROVIDER_REJECTED: [
    422,
    "A plataforma recusou a configuração. Revise os dados, permissões e requisitos da conta.",
  ],
  PROVIDER_UNAVAILABLE: [
    503,
    "Não foi possível consultar o provedor. Tente novamente mais tarde.",
  ],
  PROVIDER_CREDENTIAL_INVALID: [
    409,
    "O provedor recusou a credencial. Substitua-a na tela de conexões.",
  ],
  PROVIDER_PERMISSION_MISSING: [
    403,
    "A credencial não possui a permissão necessária no provedor.",
  ],
  CAPABILITY_NOT_SUPPORTED: [
    422,
    "Esta operação não está disponível para a configuração selecionada.",
  ],
  DEPENDENCY_UNAVAILABLE: [
    503,
    "Não foi possível acessar seus dados locais. Tente novamente.",
  ],
  POLICY_BLOCKED: [
    409,
    "A ação foi bloqueada pelos limites ou pela parada de segurança.",
  ],
  APPROVAL_EXPIRED: [
    409,
    "A revisão expirou ou os dados mudaram. Revise novamente.",
  ],
  AI_OUTPUT_INVALID: [
    422,
    "A IA retornou uma proposta inválida. Nenhuma ação externa foi executada.",
  ],
  REMOTE_OUTCOME_UNKNOWN: [
    409,
    "O provedor não confirmou o resultado. Confira a plataforma antes de repetir.",
  ],
  RESOURCE_NOT_VERIFIED: [
    409,
    "Verifique a conta e os recursos selecionados antes de publicar.",
  ],
  MEDIA_INVALID: [
    422,
    "Use uma imagem PNG ou JPEG válida, de até 5 MB e 8192 pixels por lado.",
  ],
  QUEUE_FULL: [503, "A aplicação está ocupada. Aguarde e tente novamente."],
  ACTION_NOT_ALLOWED: [
    409,
    "Esta ação não é permitida no estado atual da campanha.",
  ],
  INTERNAL_ERROR: [
    500,
    "Não foi possível concluir a solicitação. Tente novamente.",
  ],
} as const;
export type ApplicationCode = keyof typeof problemCatalog;
export class ApplicationError extends Error {
  readonly status: number;
  constructor(
    readonly code: ApplicationCode,
    readonly fields?: Record<string, string>,
    readonly retryAfterSeconds?: number
  ) {
    super(problemCatalog[code][1]);
    this.status = problemCatalog[code][0];
  }
}

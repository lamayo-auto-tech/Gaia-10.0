export const problemCatalog = {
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
  INTEGRATION_NOT_CONFIGURED: [
    409,
    "Configure a conexão necessária para continuar.",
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
    readonly fields?: Record<string, string>
  ) {
    super(problemCatalog[code][1]);
    this.status = problemCatalog[code][0];
  }
}

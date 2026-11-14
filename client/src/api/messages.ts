import { t } from "../i18n";
// Only controlled product messages are displayed; provider/server text stays private.
const messages: Record<string, string> = {
  BILLING_NOT_CONFIGURED:
    "A assinatura web ainda não está disponível nesta instalação. Contate o responsável.",
  BILLING_ACCESS_REQUIRED:
    "Este recurso requer uma assinatura confirmada. Confira Assinatura e cobrança.",
  BILLING_SYNC_PENDING:
    "A confirmação da assinatura está sendo atualizada. Aguarde e tente novamente.",
  BILLING_PROVIDER_UNAVAILABLE:
    "Não foi possível confirmar os dados de cobrança no Stripe. Tente novamente mais tarde.",
  BILLING_RECONCILIATION_REQUIRED:
    "A cobrança precisa de conferência antes de outra contratação. Contate o responsável.",
  BILLING_WEBHOOK_INVALID:
    "Não foi possível validar a notificação de cobrança.",
  BILLING_PRICE_UNAVAILABLE:
    "A oferta está indisponível ou precisa de conferência pelo responsável.",
  BILLING_SUBSCRIPTION_EXISTS:
    "Este espaço já possui uma assinatura em andamento. Use Gerenciar assinatura.",
  CANCELLED_BEFORE_SEND: "Cancelado antes de enviar à plataforma.",
  DESTINATION_SELECTION_REQUIRED:
    "Selecione explicitamente os destinos desta ação. A seleção não altera outras plataformas.",
  ACCOUNT_LIMIT_REQUIRED:
    "Configure um limite explícito para a plataforma, conta e moeda em Limites e segurança antes de novas ações financeiras.",
  JOB_ALREADY_STARTED:
    "A execução já iniciou ou tem resultado incerto. Cancelar não desfaz ações enviadas à plataforma.",
  RESTART_REQUIRED:
    "Os dados foram restaurados. Feche e abra o GAIA para continuar.",
  BACKUP_INVALID:
    "Não foi possível validar a cópia. Confira a senha e use um backup compatível com esta versão.",
  INVALID_INPUT: "Revise os campos informados e tente novamente.",
  UNAUTHENTICATED: "Entre na sua conta para continuar.",
  SESSION_EXPIRED: "Sua sessão terminou. Entre novamente.",
  LOGIN_INVALID:
    "Não foi possível entrar com esses dados. Confira o e-mail e a senha.",
  CSRF_INVALID:
    "A confirmação de segurança expirou. Atualize a tela e tente novamente.",
  PERMISSION_MISSING: "Sua conta não tem permissão para essa ação.",
  BOOTSTRAP_REQUIRED: "Conclua a configuração inicial na janela do GAIA.",
  REGISTRATION_CLOSED:
    "Use um convite para criar outra conta nesta instalação.",
  INVITATION_INVALID:
    "O convite não é válido para esta conta ou já expirou. Peça outro convite.",
  LAST_OWNER_REQUIRED: "O espaço precisa manter pelo menos um proprietário.",
  SELF_ROLE_CHANGE: "Peça a outro proprietário para alterar seu acesso.",
  WORKSPACE_LIMIT: "O limite de espaços desta conta foi atingido.",
  NOT_FOUND: "O item não foi encontrado ou não está disponível para sua conta.",
  CONFLICT: "O item foi alterado. Atualize a tela antes de tentar novamente.",
  IDEMPOTENCY_CONFLICT:
    "Esta confirmação já foi usada para outra solicitação. Atualize a tela.",
  RATE_LIMITED:
    "Muitas tentativas em pouco tempo. Aguarde antes de tentar novamente.",
  AI_WORKSPACE_DAILY_LIMIT:
    "O limite diário de IA deste espaço foi atingido. Confira Limites e segurança ou aguarde a renovação diária no fuso configurado.",
  AI_USER_DAILY_LIMIT:
    "Você atingiu o limite diário de solicitações de IA. Confira o limite por usuário deste fluxo ou aguarde a renovação diária no fuso do espaço.",
  PROVIDER_QUOTA_EXCEEDED:
    "A OpenAI informou cota ou saldo insuficiente para a API. Confira o faturamento, os créditos e o limite de gastos do projeto na plataforma OpenAI.",
  PROVIDER_RATE_LIMITED:
    "A OpenAI informou um limite temporário de requisições ou tokens. Aguarde antes de tentar novamente e confira os limites do projeto.",
  PROVIDER_USAGE_LIMIT:
    "A OpenAI bloqueou o pedido por um limite de uso, sem informar uma causa específica. Confira saldo, cota e limites na plataforma OpenAI.",
  INTEGRATION_NOT_CONFIGURED: "Configure a conexão necessária para continuar.",
  PROVIDER_REJECTED:
    "A plataforma recusou a configuração. Revise os dados, permissões e requisitos da conta.",
  PROVIDER_UNAVAILABLE:
    "Não foi possível consultar o provedor. Tente novamente mais tarde.",
  PROVIDER_CREDENTIAL_INVALID:
    "O provedor recusou a credencial. Substitua-a na tela de conexões.",
  PROVIDER_PERMISSION_MISSING:
    "A credencial não possui a permissão necessária no provedor.",
  CAPABILITY_NOT_SUPPORTED:
    "Esta operação não está disponível para a configuração selecionada.",
  DEPENDENCY_UNAVAILABLE:
    "Não foi possível acessar seus dados locais. Tente novamente.",
  POLICY_BLOCKED:
    "A ação foi bloqueada pelos limites ou pela parada de segurança.",
  APPROVAL_EXPIRED: "A revisão expirou ou os dados mudaram. Revise novamente.",
  AI_OUTPUT_INVALID:
    "A IA retornou uma proposta inválida. Nenhuma ação externa foi executada.",
  REMOTE_OUTCOME_UNKNOWN:
    "O provedor não confirmou o resultado. Confira a plataforma antes de repetir.",
  RESOURCE_NOT_VERIFIED:
    "Verifique a conta e os recursos selecionados antes de publicar.",
  MEDIA_INVALID:
    "Use uma imagem PNG ou JPEG válida, de até 5 MB e 8192 pixels por lado.",
  QUEUE_FULL: "A aplicação está ocupada. Aguarde e tente novamente.",
  ACTION_NOT_ALLOWED: "Esta ação não é permitida no estado atual da campanha.",
  INTERNAL_ERROR: "Não foi possível concluir a solicitação. Tente novamente.",
  NETWORK_ERROR:
    "Não foi possível conectar. Confira sua internet e tente novamente.",
  INVALID_RESPONSE: "Não foi possível concluir a solicitação. Tente novamente.",
  REQUEST_FAILED: "Não foi possível concluir a solicitação. Tente novamente.",
  INVALID_JSON:
    "Não foi possível processar os dados. Revise as informações e tente novamente.",
};
export function userMessage(code?: string) {
  return (
    (code && Object.hasOwn(messages, code) ? messages[code] : undefined) ??
    t("Não foi possível concluir a solicitação. Tente novamente.")
  );
}

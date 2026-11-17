/**
 * Public Supabase Auth error codes are safe to classify, but never echo raw
 * provider bodies, tokens, passwords or email-address-specific information.
 */
export function commercialAuthErrorMessage(
  status: number,
  code: string,
  operation: "login" | "signup" | "recover"
): string {
  if (status===429 || code==="over_request_rate_limit" ||
      code==="over_email_send_rate_limit" || code==="over_email_send_rate_limit") {
    return "Muitas tentativas de acesso ou envio de e-mail. Aguarde antes de tentar novamente.";
  }
  if (code==="email_not_confirmed") {
    return "Seu cadastro comercial ainda precisa de confirmação. Abra o e-mail de verificação e confirme antes de entrar.";
  }
  if (code==="invalid_credentials" || code==="invalid_grant") {
    return "E-mail ou senha da conta comercial inválidos. O cadastro local do GAIA é separado. Se ainda não criou sua conta comercial, clique em Criar conta.";
  }
  if (code==="email_address_not_authorized") {
    return "O servidor de autenticação não está autorizado a enviar e-mails de confirmação para este endereço. O administrador precisa configurar o SMTP comercial.";
  }
  if (code==="email_provider_disabled" || code==="signup_disabled") {
    return "O cadastro comercial por e-mail está desabilitado no servidor. Contate o suporte GAIA.";
  }
  if (code==="email_exists" || code==="user_already_exists") {
    return "Não foi possível criar esta conta. Se você já tem cadastro comercial, use Entrar na assinatura ou Esqueci minha senha.";
  }
  if (status>=500) {
    return "O serviço de autenticação comercial está temporariamente indisponível. Nenhuma cobrança foi iniciada.";
  }
  if (status===401 || status===403) {
    return "A autenticação do aplicativo foi recusada pelo servidor. Verifique a configuração da conta comercial com o suporte GAIA.";
  }
  if (operation==="login") {
    return "Não foi possível entrar na assinatura. Confira os dados da conta comercial ou selecione Criar conta se ainda não tiver uma.";
  }
  if (operation==="signup") {
    return "Não foi possível criar sua conta comercial. Confira os dados e tente novamente.";
  }
  return "Não foi possível processar a solicitação de recuperação. Tente novamente mais tarde.";
}

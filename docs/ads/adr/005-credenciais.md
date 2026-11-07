# ADR 005 — cofre, grants e OAuth por tipo de cliente

Estado: **arquitetura aprovada pelo usuário na Fase 3**; implementação por marcos. Este registro não comprova a entrega de todos os recursos propostos. Data: 06/11/2026.

## Contexto

O cofre atual autentica contexto e cifra credenciais; as conexões ainda usam configuração manual. Um instalador distribuído não consegue manter confidencial um segredo do mantenedor apenas cifrando-o localmente.

## Decisão proposta

Reusar Vault/DPAPI, versões e RBAC/RLS. Adicionar consentimento/state de uso único, expiração, refresh/revogação oficiais e grants por conta. PKCE somente onde comprovado; nunca incluir app secrets no frontend ou instalador. Fluxos confidenciais para clientes públicos dependem de backend controlado futuro, sem hospedagem nova nesta etapa.

## Alternativas e trade-offs

Tokens na UI/storage ou um segredo compartilhado embutido seriam simples e inseguros. Trocar todo o cofre é desnecessário. Modo técnico com credenciais próprias pode ser preservado; a experiência comercial guiada demanda regras específicas do provedor e decisão sobre backend confidencial.

## Validação e retorno seguro

Testar CSRF/state, callback/redirect, replay, renovação concorrente, rotação, revogação em voo e ausência de segredos em erros/logs. Desconexão local e revogação remota devem ser diferenciadas. Revogar grants bloqueia novos jobs; conservar auditoria e evidência sem guardar tokens em payloads.

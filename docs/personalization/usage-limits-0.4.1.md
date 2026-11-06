# OpenAI: saldo, cota e limites no GAIA 0.4.1

Na versão anterior, uma resposta 429 da OpenAI aparecia como “muitas tentativas”
mesmo quando o código era `insufficient_quota`. A imagem enviada pelo usuário
mostra essa mensagem genérica; ela não permite recuperar a causa específica da
requisição antiga. Nenhuma chave real ou conta OpenAI foi consultada nesta sessão.

A versão 0.4.1 apresenta códigos distintos:

| Código                     | Significado e próxima ação                                                                                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PROVIDER_QUOTA_EXCEEDED`  | A OpenAI informou cota/saldo ou bloqueio de faturamento. Confira créditos, cobrança e limite de gastos do projeto. Não há prazo de renovação automática inferido. |
| `PROVIDER_RATE_LIMITED`    | A OpenAI informou limite temporário de requisições/tokens. Aguarde o prazo informado e confira os limites do projeto/modelo.                                      |
| `PROVIDER_USAGE_LIMIT`     | Resposta de limite sem motivo reconhecido. Confira saldo, cota e limites; o GAIA não presume uma causa.                                                           |
| `AI_USER_DAILY_LIMIT`      | Limite diário local por usuário atingido. Confira Limite de uso da IA no formulário ou aguarde a renovação diária.                                                |
| `AI_WORKSPACE_DAILY_LIMIT` | Limite diário local total atingido. O proprietário pode revisar Limites e segurança.                                                                              |

A assinatura ChatGPT e os créditos da API são serviços separados. Consultar os
modelos com uma chave válida não comprova saldo para gerar respostas. Consulte:

- [Saldo e faturamento OpenAI](https://platform.openai.com/settings/organization/billing/overview)
- [Limites OpenAI](https://platform.openai.com/settings/organization/limits)

No GAIA, solicitações com falha também contam no limite diário local, de forma
conservadora. Todas as conexões compartilham os limites do espaço. Alterar o
limite local não cria créditos no provedor. Não houve aumento automático de
limites, limpeza de contadores ou repetição automática de solicitações.

O limite local renova na meia-noite do fuso do espaço. O `Retry-After` da API
corresponde a esse horário, não a 15 segundos. Para erro OpenAI de cota/saldo,
o GAIA não anuncia uma espera temporária que resolveria o faturamento.

Somente códigos conhecidos de `error.code`/`error.type` são usados na
classificação. A mensagem privada do provedor não é devolvida. A auditoria de
falha armazena o código seguro, sem chaves, prompts ou o corpo do erro remoto.

A correção foi testada com respostas controladas de provedor, API compilada,
PostgreSQL e interface reais locais. Os testes não resolvem nem confirmam o
saldo/cota da conta do usuário. O pacote permanece sem assinatura digital;
consulte o [guia de confiança Windows](windows-trust.md).

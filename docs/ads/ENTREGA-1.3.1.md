# GAIA1.3.1 — escopo da atualização

Atualização do motor nativo introduzido no checkpoint3b01913. Esta versão não conclui os sete publicadores solicitados.

- Pinterest CONSIDERATION: campanha/grupo/anúncio pausados com Pin existente, controles e métricas UTC. Microsoft Search RSA e Amazon Sponsored Products: publicação pausada, controles e observação; reporting continua indisponível.
- TikTok: contratos de assets/publicação incompletos. Spotify, LinkedIn e Snapchat: envio permanece bloqueado. Nenhum sucesso é simulado.
- Corrigidos orçamento canônico aprovado, preflight de pausa e persistência de ACKs antes das consultas que podem falhar. IDs conhecidos não equivalem a configuração confirmada e não permitem repetir escrita incerta.
- Backups0015 preservam destinos/execuções/recibos; restauração invalida revisões e sessões, cancela fila e coloca execução iniciada em estado incerto. Prefixes exatos0007..0014 são compatíveis; formatos/ledgers adulterados são recusados.
- Interface de limites por conta inclui todas as redes; interface nativa possui testes reais de HTTP/PostgreSQL/Chromium, idempotência e permissões.

Validação:171 funcionais completos sob cobertura,14 desktop Linux e13 unidade/contrato passaram. Cobertura96,59% linhas/84,90% ramos; zero falhos/pulados/cancelados. Registro em VALIDACAO-1.3.1.json. O instalador ainda será gerado e verificado. Sem homologação Windows, assinatura digital ou contas Ads reais. Os cinco portais documentais precisam ser liberados nas configurações; deploy público depende de infraestrutura, acesso e composição de hospedagem, pois o produto atual usa armazenamento seguro local do Electron/DPAPI.

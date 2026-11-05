# GAIA 0.2 — especificação funcional e decisões

## Auditoria inicial e evidência

A instalação M0 abre o PostgreSQL e exibe apenas health. Isso foi verificado no
código e na captura enviada pelo usuário; não havia CRUD de campanhas ou tela de
conta funcional nesse runtime. O PDF “PROMPT PRINCIPAL — TRANSFORMAR O GAIA EM UM
APLICATIVO PROFISSIONAL E FÁCIL DE USAR” orienta esta evolução. A autorização direta
para construir campanhas → conexões → assistente permanece vigente; seus
checkpoints não são apresentados como aprovação nova recebida.

O inventário inicial completo foi salvo durante a execução e é resumido aqui:

| Área inicial | Evidência              | Problema                               | Resposta implementada                                  |
| ------------ | ---------------------- | -------------------------------------- | ------------------------------------------------------ |
| Entrada      | App.tsx somente health | Usuário não consegue trabalhar         | Cadastro/login e Início com próximas ações             |
| Campanhas    | Rotas ausentes         | Nenhum planejamento persistente        | CRUD de rascunhos PostgreSQL, versão e auditoria       |
| Credenciais  | Nenhum formulário real | Configuração impossível                | Campos específicos, cofre, ajuda e teste explícito     |
| IA           | Nenhum adaptador       | Sem modelo real                        | Gemini com seleção verificada e envio autorizado       |
| Diagnóstico  | Tela principal M0      | Detalhes técnicos na entrada           | Ajuda → Diagnóstico avançado                           |
| Atualização  | Uma migration          | Upgrade futuro sem proteção de negócio | Manifest aditivo, backup autenticado e restore isolado |

Persona de trabalho: pessoa que administra um negócio no Windows, em português,
sem precisar instalar ferramentas de desenvolvimento. Essa é uma hipótese de UX;
Windows, nome do executável e a sequência das atividades são requisitos diretos.

## Navegação e sequência

```mermaid
flowchart TD
  A[Abrir GAIA] --> B{Primeiro acesso?}
  B -->|Sim| C[Criar conta e espaço]
  B -->|Não| D[Entrar ou restaurar sessão]
  C --> E[Início]
  D --> E
  E --> F[Campanhas: criar e gerenciar rascunhos]
  F --> G[Conexões: campos específicos e verificação real]
  G --> H[Gemini: selecionar modelo retornado]
  H --> I[Assistente: revisar e autorizar pergunta]
  E --> J[Configurações: equipe, sessões e histórico]
  E --> K[Ajuda e diagnóstico avançado]
```

Rascunhos não exigem uma conexão. Conexões salvas começam não verificadas;
somente respostas reais podem marcar conectado. Uma resposta sem recursos gera
atenção; erro mantém código seguro e data da tentativa. Trocar credenciais limpa
a verificação e as contas anteriores. Desconectar remove o valor criptografado;
revogação definitiva do token precisa ser feita no provedor.

## Design e acessibilidade

Tokens CSS: fundo #0b141d, painel #142330, borda #345164, texto #e9f1f5,
secundário #adbecb, ação #8ce1d0 sobre #05201d, foco #ffdb82. Texto usa fontes do
sistema, tamanho base 16px; ações têm área mínima 44px. Grid adapta a 390px.

Cada campo tem rótulo associado por id e ajuda por aria-describedby. Formulários
usam tipos, required e limites; erros do servidor são seguros e têm referência.
Estados de envio usam role=status, erros role=alert. Diálogos nativos prendem foco,
fecham por Escape e têm título acessível. Há link para pular ao conteúdo, indicação
aria-current e foco visível. A checagem axe de WCAG A/AA é evidência automática dos
estados testados, não certificação completa de WCAG ou teste humano com leitor.

## Catálogo de credenciais

| Serviço    | Campos                                                                                     | Obtenção/permissões                                              | Verificação                                                 |
| ---------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ----------------------------------------------------------- |
| Meta       | Nome, token de acesso                                                                      | Meta for Developers; acesso à conta, ads_read para leitura       | GET v26.0/me/adaccounts com Bearer no header                |
| Google Ads | Nome, client ID, client secret, refresh token, developer token, login customer ID opcional | Google Cloud OAuth com escopo adwords; Central da API Google Ads | POST OAuth token; GET v26/customers:listAccessibleCustomers |
| Gemini     | Nome, API key; modelo escolhido após verificar                                             | Google AI Studio, cota/faturamento/permissões do projeto         | GET v1beta/models; gerações usam x-goog-api-key             |

Os formulários têm links oficiais. Valores secretos são write-only: não são
recuperados na UI nem salvos no armazenamento do navegador. Substituição pede
novos valores completos. O ID público do cliente Google e o modelo podem ser
exibidos. Contas Google Ads são rotuladas pelo ID; moeda/fuso ficam desconhecidos,
pois esse endpoint não os retorna. A primeira página tem limite e a UI avisa
quando o provedor informa mais recursos. Não segue links de paginação arbitrários.

Referências oficiais consultadas em 2026-11-05: SDK Meta
https://github.com/facebook/facebook-nodejs-business-sdk/blob/main/src/api.js
(VERSION v26.0), cliente Google Ads
https://github.com/googleads/google-ads-python/blob/main/google/ads/googleads/client.py
(v26 suportada), SDK Google GenAI
https://github.com/googleapis/js-genai e documentação
https://ai.google.dev/gemini-api/docs/api-key . Versões de API exigem manutenção;
consulta de SDK não prova autorização de uma conta do usuário.

## Decisões de arquitetura

- ADR-01: manter React/TypeScript/Express/PostgreSQL/Electron/NSIS. Não há troca de
  framework nem serviço externo obrigatório para gerenciar rascunhos.
- ADR-02: Argon2id WASM (64 MiB, 3 iterações, paralelismo 1) evita addon nativo
  específico do Electron; duas operações simultâneas e fila limitada. Bibliotecas
  novas de produção: hash-wasm e cookie, versões fixas. Axe/c8 só desenvolvimento.
- ADR-03: refresh HttpOnly/SameSite Strict, access token opaco só em memória, CSRF
  pré-autenticação e de sessão. HTTP sem Secure somente no loopback do desktop;
  HTTPS usa Secure. Host/Origin exatos e CSP restringem a janela. Uma sessão por
  janela nativa; renovação simultânea duplicada revoga a família por replay.
- ADR-04: primeiro proprietário exige segredo de instalação de uso único,
  injetado pelo processo principal apenas no POST de cadastro da janela local.
  Segredo não passa em URL ou bootstrap JSON. Contas seguintes exigem convite
  vinculado ao e-mail. Cadastro não semeia conta/senha padrão.
- ADR-05: papéis de banco separados (migrator/auth/app), auth NOINHERIT, RLS forçado
  por workspace, contexto SET LOCAL e FKs compostas. Proprietário/admin escrevem;
  leitura não pode mudar campanhas/conexões nem fazer consulta cobrável de IA.
- ADR-06: AES-256-GCM com chaves derivadas por propósito e AAD incluindo workspace,
  integração, credencial e versão. Chaves ficam em DPAPI. Resultados idempotentes
  com convites também são criptografados. Rotação de chave do cofre requer reter
  chaves antigas; não há UI para esse procedimento nesta versão.
- ADR-07: auditoria somente append, encadeada com HMAC. A verificação cobre os
  registros/página consultada, não certifica ausência de truncamento de cauda ou
  proteção contra administrador do SO que obtém as chaves.
- ADR-08: assistente só produz orientação textual. Contexto restrito ao espaço;
  sem ferramentas, shell, publicação ou execução de texto do modelo. Reserva
  persistente antes da chamada e resultado idempotente depois; uma falha com
  resultado incerto não é reenviada automaticamente com a mesma chave.

## Critérios de aceite e pendências

| Fluxo     | Aceite verificável                                                    | Evidência                                                 |
| --------- | --------------------------------------------------------------------- | --------------------------------------------------------- |
| Conta     | Cadastro inicial restrito, sem senha padrão; sessão e convites reais  | identity/product/UI tests                                 |
| Campanhas | CRUD persistente, centavos inteiros, conflitos de versão, RLS         | product/UI/identity tests                                 |
| Conexões  | Escrita criptografada, nenhuma chave em URL/GET, teste explícito      | security/product/providers tests                          |
| IA        | Modelo verificado, limite diário, resposta real ou erro, sem execução | product/providers tests; homologação real pendente        |
| Upgrade   | Backup autenticado, restore isolado, preservação de M0                | identity/native tests                                     |
| Windows   | Instalar/abrir/reabrir sem pré-requisitos externos                    | workflow Windows; resultado do SO alvo deve ser conferido |

Ordem restante para uma plataforma completa: publicação/estado remoto e
aprovações de orçamento; ingestão e reconciliação de métricas; automação com
limites; exportação/recuperação portátil; WhatsApp/voz/biometria. Esses recursos
não são representados como entregues por esta versão e exigem especificação,
credenciais, permissões, limites e homologação próprios antes de habilitar gasto.

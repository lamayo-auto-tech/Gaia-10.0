# Spotify Ads — formato integrado no código1.4.0

O OpenAPIv3 completo foi obtido de `https://developer.spotify.com/reference/ads-api/v3/api.yaml`, SHA-256 `1ea6ac0383f0662debfc8dd544b78b1e23ff4b1a79ead9a84e339f049c5c76ff`. URLs e fontes complementares no [registro atual](CONTRACTS-ACCESS-2026-11-13.json). O bloqueio documental abaixo é histórico.

`audio_existing_assets` exige conta ACTIVE, currency_code e papel ADMIN/CONTRIBUTOR, áudio READY até30s, imagens/logo READY do escopo da conta e país/idade. Usa os endpoints diretos de campanha/adset/ad, não a publicação de drafts versionados descrita na investigação histórica. Como create campaign não aceita status, cria somente a raiz vazia e a pausa antes de qualquer filho capaz de entregar; conjuntos e anúncios nascem OFF. ACKs precedem confirmação; delivery PATCH é enviado separadamente dos demais campos, conforme contrato.

Pausa/retomada/orçamento integram aprovação e reservas do motor, observam os três níveis e não repetem escrita incerta. Aggregate totals CAMPAIGN com IMPRESSIONS/CLICKS/SPEND usa UTC e SPEND decimal convertido com aritmética inteira em micros; dados sujeitos a revisão. Conta Spotify não declara timezone: UTC vem da semântica documentada de agenda/relatório, não de propriedade inventada. Listagem autenticada de assets/países e editor guiado integrados; verificação da conexão usa currency_code. Upload de áudio/imagens, outros produtos e drafts ficam fora deste formato. Sem homologação real. [Escopo atual](../REPORTING-NATIVO.md).

---

Histórico documental anterior:

# Spotify Ads — contrato atual e bloqueio de documentação

Consulta em 12/11/2026. Estado: fluxo oficial de rascunho e publicação revalidado documentalmente; contrato OpenAPI completo ainda não obtido. Nenhum payload de publicação foi inventado ou habilitado. Nenhuma chamada de escrita, token pessoal ou conta real foi usada.

## Fontes e observação atual

A referência anterior era [spotify/ads-agentic-tools em `2d95208cfd30a0c7ce670dea4c9f6c65d6183d92`](https://github.com/spotify/ads-agentic-tools/tree/2d95208cfd30a0c7ce670dea4c9f6c65d6183d92). O `git ls-remote ... HEAD` agora retornou [`1647e6c6fbd7304f5e3c721045d75be641584a0b`](https://github.com/spotify/ads-agentic-tools/tree/1647e6c6fbd7304f5e3c721045d75be641584a0b); ambas as referências foram baixadas por HTTPS para comparação. Os arquivos `fetch-openapi-schema.sh` e `api-behaviors.md` abaixo têm o mesmo conteúdo nas duas referências. O documento de drafts mudou; a referência mais recente foi examinada.

| Arquivo na referência atual                        | SHA-256                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------ |
| `scripts/fetch-openapi-schema.sh`                  | `2af2db855fb58d6e2adfbe8b1f3c7dcd7d28c4c03bbad9e64af90dcc483dd479` |
| `skills/api-reference/references/api-behaviors.md` | `2495bc70fc41ea1e20ac83d9cf300f7748886718be3bab0350f0bc2a9f2be4b1` |
| `skills/drafts/SKILL.md`                           | `a53d358bfe84520df01d33d03535c40f6e280765979088180f82e76936d804d5` |

O fetcher oficial aponta para `https://developer.spotify.com/reference/ads-api/v3/api.yaml`. Uma nova tentativa nesta máquina, com proxy e TLS herdados, falhou antes de transferir o documento: `curl: (56) CONNECT tunnel failed, response 403`; resposta do túnel `HTTP/1.1 403 Forbidden`. Não é prova de token inválido ou erro de uma conta Ads. O host `developer.spotify.com` precisa ser permitido na política do ambiente para uma nova verificação. Não foi desativado TLS nem alterado checksum.

Os exemplos e fixtures do repositório oficial não substituem o OpenAPI vigente. O próprio `live-openapi.md` exige o documento atual para conferir parâmetros, schemas efetivos, campos obrigatórios, enums e composição antes de usar Ads API v3. Nenhuma chamada v3 de produção foi feita por este trabalho.

## Fluxo encontrado e limites do que comprova

| Área                 | Evidência oficial examinada                                                                                                      | Uso permitido agora                                                                                       |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Conta                | Conector GAIA existente consulta conta informada pelo usuário                                                                    | Manter leitura; consulta não prova publicação permitida                                                   |
| Produto              | Catálogo `GET /ad_product_catalog`; `CONTENT` e `FPMNG` têm regras próprias; `AUCTION` não é default universal de qualquer plano | Exigir catálogo vivo por conta/produto; sem inferir objetivo, placements ou orçamento                     |
| Rascunho             | Campanha → conjuntos → anúncios em endpoints de drafts                                                                           | Registrar o desenho; payloads finais ainda dependem do OpenAPI                                            |
| Validação/publicação | `POST /ad_accounts/{ad_account_id}/drafts/campaigns/{draft_id}` com ação e `draft_hierarchy_version`                             | Não implementar com exemplos incompletos                                                                  |
| Versionamento        | Versão vem da campanha e muda após qualquer edição na hierarquia; filhos retornam versão nula                                    | Reconsultar a campanha imediatamente antes da validação/publicação; vincular aprovação à hierarquia exata |
| Resposta             | Documentação descreve 200 com `validation_errors=null`; erro de hierarquia em 400 com lista por entidade                         | Decoder completo aguardando schemas; nunca transformar qualquer 200 em sucesso                            |
| Identidade           | Publish usa os mesmos IDs dos drafts                                                                                             | Preservar identidade/reconciliação; não criar IDs fictícios                                               |
| Mídia                | Assets e anúncios de áudio exigem estruturas e processamento próprios                                                            | Implementar pipeline de áudio/companheiro antes de publicar; imagem sozinha não vira áudio                |
| Relatórios           | `fields` repetido na query; vocabulários de aggregate, insights e CSV distintos; janelas/limites por endpoint                    | Não reutilizar nomes do Google/Meta; confirmar enums, unidade, moeda/fuso e cobertura no contrato         |
| Escrita incerta      | Referência proíbe repetir POST/PATCH automaticamente; 5xx pode ocorrer após efeito                                               | Manter incerteza e consultar/reconciliar; sem retry cego                                                  |

O documento oficial informa ainda: leitura de geo deve resolver a localização pedida, estimativas por conjunto usam contrato próprio e `bid_micro_amount`, Reserved usa preço fixo e moeda retornados; não inventar preço nem generalizar unidades para orçamento de todos os produtos. O catálogo contém requisitos de antecedência de agenda, que podem vencer entre draft e publish. Essas regras não foram tratadas como sucesso validado na conta.

## Ações que desbloqueiam a implementação

1. Permitir `developer.spotify.com` no ambiente e obter novamente o OpenAPI atual com TLS verificado; salvar hash/versão e conferir todas as operações de interesse.
2. Completar spec nativa por produto e pipeline de assets de áudio/companheiro com checksums e processamento remoto; fixtures ficam somente nos testes.
3. Integrar drafts, versão da hierarquia, aprovação, limites e etapas duráveis por destino. Publicação deve preservar estado incerto e identidade, sem repetir uma escrita de resultado desconhecido.
4. Implementar decoder, controle, relatórios e regras de catálogo com testes de contrato e falhas. Habilitar cada capability somente quando o caminho correspondente existir.
5. Homologação real é opt-in com credenciais do usuário final e limites explícitos. A falta dessa evidência deve ser informada; não exige a conta pessoal do mantenedor para escrever/testar código.

O bloqueio externo confirmado nesta sessão é o acesso ao contrato OpenAPI. As demais etapas acima são trabalho de implementação dependente desse contrato e dos fundamentos comuns, não funções já entregues.

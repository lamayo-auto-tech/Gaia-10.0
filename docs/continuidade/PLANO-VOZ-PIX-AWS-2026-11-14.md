# Continuidade: voz, idiomas, ajuda de tokens, assinatura e AWS (14/11/2026)

## Decisão atual: Pix direto no PicPay

- O usuário escolheu **Pix direto PicPay** com chave do tipo CPF/CNPJ. Nunca pedir nem registrar o valor do documento em mensagens, código, logs ou GitHub.
- A chave deve permanecer cadastrada no próprio app PicPay. A documentação PicPay Empresas menciona CNPJ; confirmar se o usuário possui conta empresarial/API comercial antes de tentar recebimentos por integração.
- O cartão continua com a Stripe e nenhuma cobrança real Stripe/PicPay foi feita.
- Incluído `server/src/adapters/providers/picpay-pix-sandbox.ts` apenas para OAuth sandbox e leitura autenticada do estado de uma cobrança, com conferência estrita de referência, valor, status Pix e estorno. Não cria cobranças nem concede acesso pago.
- Incluídos testes `tests/unit/picpay-pix-sandbox.test.ts` com transportes simulados, e conteúdo informativo `PicPayPixInfo.tsx` no GAIA web e local. A UI informa que o Pix real está indisponível.
- Para homologação, PicPay Empresas disponibiliza credenciais **separadas de sandbox** em Painel Lojista → Integrações → Teste Checkout API. `client_id`, `client_secret` e token de webhook devem entrar em armazenamento protegido do servidor, nunca no chat.
- Falta integrar cobranças por `merchantChargeId` único com ledger durável por espaço/ciclo, webhook autenticado, consulta do status real ao PSP, tratamento de respostas incertas, reembolso, repetição e reconciliação antes de liberar qualquer acesso.
- API PicPay documenta cobrança única; não anunciar renovação automática nem converter chave estática em recibo verificável. O licenciamento Windows e o plano web demandam mecanismos distintos de entitlement.
- Referências: https://developers-business.picpay.com/pix/docs/sandbox/credentials ; https://developers-business.picpay.com/pix/docs/api/find-charge ; https://developers-business.picpay.com/pix/docs/webhook.
- AWS segue bloqueada por SCP; nenhum deploy web efetuado.

## Código atualizado nesta sessão

- Seleção explícita do idioma da conversa Realtime: português brasileiro, inglês e espanhol. Usa a implementação WebRTC e a conexão OpenAI já presentes, com consentimento e encerramento. Não houve teste de conversa paga real/peer remoto; não chamar o recurso de homologado.
- Conexões: todos os provedores do cadastro exibem documentação oficial e endereço selecionável para copiar quando a nova aba não abrir; URL do WhatsApp adicionada à allowlist rigorosa do Electron. Há teste de allowlist e rejeição de URLs adulteradas.
- Web e Windows: apresentação de vantagens da assinatura (campanhas, revisão, limites, relatórios, IA, voz e equipe), explicando APIs externas e sem alegar garantias de venda. O Windows continua local, sem assinatura cobrada nesta versão; mostrar vantagens não é ativar licenciamento.
- Os catálogos inglês/espanhol receberam as novas mensagens. É necessário validar o build, UX e Windows CI antes de gerar instalador novo. Os commits aparecem na feature, não devem ser confundidos com a release 1.4.0 imutável.
- Esta sessão NÃO alterou o faturamento real nem ativou funcionalidades não testadas. Não houve deploy AWS nem novo instalador validado.

## AWS: bloqueio de identidade/permissão confirmado

- AWS Core STS:GetCallerIdentity funcionou, mas a identidade vinculada à conta AWS 956519721600 teve **explicit deny por Service Control Policy (SCP)** em CloudFormation ListStacks, ECS ListClusters, ECR DescribeRepositories e RDS DescribeDBInstances, em us-east-1 e sa-east-1.
- S3 ListBuckets e CloudFront ListDistributions retornaram listas vazias no escopo visível. Isso não demonstra inexistência de stacks/ECS/RDS, pois a leitura deles foi proibida.
- Essa negação organizacional não é resolvida aumentando IAM do papel nem tentando outro serviço. É preciso administrador da organização ajustar a SCP apropriada ou conectar uma identidade autorizada à conta de destino. Somente depois confirmar região, custo/projeção e criar recursos.
- Não solicitar chave AWS pelo chat. Não criar nem anunciar domínio, endereço público ou cobrança.

## Stripe: decidir um único fluxo financeiro com segurança

- Conexão Stripe encontrada: conta Lamayo Publi em livemode. Nenhuma cobrança foi executada. O código anterior usa cartão e apenas web R$79,90/mês por workspace, com Stripe Checkout, Customer Portal, webhooks, reconciliação e proteção por entitlement.
- Documentação atual: Pix Automático permite assinatura recorrente via **mandato autorizado pelo cliente no banco**. Stripe Checkout subscription com Pix + opções de mandato; ver https://docs.stripe.com/billing/subscriptions/pix?api-integration=checkout e https://docs.stripe.com/payments/pix/pix-automatico.
- Para Pix processado pela Stripe, **não é necessária chave Pix própria do comerciante** no checkout, e a elegibilidade precisa ser confirmada no Dashboard/ambiente de testes. Para Pix diretamente a uma chave bancária, seria outro trilho de cobrança, com PSP/webhook de confirmação e conciliação independente; não conceder acesso por foto de comprovante ou retorno do browser.
- Recomendar Stripe Pix Automático + cartão na mesma infraestrutura, com seleção de método e comunicação do atraso de pré-débito (3 dias; normalmente até 7 com tentativas), sem suspender acesso a meses já quitados. Atualizar reconciliação de mandatos e eventos `mandate.updated` e contratos/testes antes de ativar.
- A Stripe só disponibilizou contexto **live** nesta conversa. Não mudar preços, produtos, webhooks ou cobranças live. Criar ambiente sandbox autorizado e testar pagamentos, cancelamento, reembolso, falha, revogação de mandato e idempotência antes de solicitar aprovação para live.
- Não colocar chave PIX, CPF, CNPJ, credenciais Stripe ou dados bancários em arquivo versionado. Se usuário insistir em chave própria, coletar **tipo** da chave e instituição/PSP não sensíveis; a chave e dados pessoais devem ir por canal administrativo privado/protegido.
- Desktop: apenas conteúdo informativo foi acrescentado. Licenciamento local por assinatura exigiria validação de licença vinculada à instalação/conta, tolerância offline e revogação segura, com autorização comercial e testes de atualização. Não impor bloqueio novo nos dados locais existentes sem migração/consentimento.

## Próximas verificações técnicas obrigatórias

1. Acompanhar os workflows de GitHub Actions no HEAD da feature para `GAIA checks`, imagem web/AWS e Windows. Se falharem, corrigir erros antes de chamar voz/idiomas de finalizados.
2. Testar sessão Realtime com conta OpenAI e acesso ao modelo, confirmação de microfone, transcrição PT/EN/ES, reconexão, encerramento e quota.
3. Testar abertura/cópia dos 13 links em Windows real; não enfraquecer a allowlist a hosts arbitrários.
4. Stripe sandbox: implementar Pix Automático sob confirmação da conta e atualização das proteções financeiras; depois implementar a licença desktop com endpoint seguro, sem pagar duas vezes por falha de resposta.
5. AWS: aguardar remoção do explicit deny/identidade autorizada, definir região e teto de custo, implantar staging, verificar TLS/health/backups e só publicar URL comprovadamente funcional.

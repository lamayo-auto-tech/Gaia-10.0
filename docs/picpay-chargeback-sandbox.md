# PicPay Empresas: contestações (Chargeback API)

Implementação inicial de **leitura, exclusivamente no sandbox**. Este recurso é diferente da API Pix e das credenciais de Checkout.

## Evidência e ambiente
- As credenciais de contestações foram fornecidas em documento privado, contendo Client ID e Client Secret. Apenas o formato foi validado offline. O arquivo e os valores secretos **não** devem ser enviados ao repositório ou ao site.
- O documento não especifica se os valores pertencem ao ambiente de teste ou produção. Não tentar produção e não considerar a autenticação concluída.
- Documentação PicPay: https://picpay.github.io/picpay-docs-chargeback-seller-external-api/docs/authentication/
- Sandbox OAuth: `POST https://acquirer-platform.svc.ppay.me/oauth2/token`
- Sandbox consulta: `GET https://acquirer-platform.svc.ppay.me/v2/chargebacks`
- Produção `acquirer-platform.svc.picpay.com` **NÃO** está habilitada neste código.
- O manual informa que o uso da API pode gerar custos adicionais. A página de segurança exige conformidade PCI DSS. Consultar o PicPay sobre habilitação e obrigações antes de produção.

## Arquivos
- `services/licensing/chargeback-sandbox.mjs`: injeção de credenciais server-side, token OAuth com cache limitado e consulta apenas de leitura, sem devolver ou persistir respostas privadas.
- `tests/licensing/picpay-chargeback-sandbox.test.mjs`: transporte simulado. Prova GET-only, URL sandbox fixa, cache e rejeição de erros, mas **não prova login real**.
- `services/licensing/chargeback-review-schema.sql`: fila privada no Supabase `GAIA-Licensing-Sandbox`. Sem número de cartão, CVV, imagens ou respostas integrais do provedor. A ligação com assinatura exige validação independente do identificador da compra; nenhuma contestação suspende o plano automaticamente.
- `scripts/check-picpay-chargeback-docx.py`: conferência local; `--sandbox-auth` só para credenciais geradas na seção **Credenciais de teste → Contestações** do painel PicPay. Sem `--sandbox-auth`, apenas confere formato.
- `services/licensing/.env.example`: chaves de configuração vazias, para cofre do servidor.

## Segurança, homologação e custo
- Não incluir Client Secret em `.env` commitado, SQL, site Wix, mensagens, logs ou Windows `.exe`.
- Sem gestor de segredos do backend remoto conectado nesta sessão, **nenhuma credencial foi instalada em um runtime público**.
- Consulta de contestações exige associação inequívoca ao pagamento de **cartão**, nunca assumir que o ID do chargeback corresponde ao ID do Pix.
- Envio de defesa ou aceite de chargeback pode gerar efeitos financeiros, portanto não implementado nem autorizado.
- Confirmar previamente com PicPay eventual custo do serviço e condição PCI DSS. Sem plano pago nem recursos faturáveis provisionados.
- O GAIA Windows 1.4.0 estável não inclui este recurso; não foi recompilado.

## Verificação somente operacional (sem endpoints públicos)
O script `services/licensing/check-chargeback-sandbox.mjs` exige `GAIA_COMMERCE_MODE=sandbox`, `GAIA_PICPAY_CHARGEBACK_SANDBOX_READ_ENABLED=true` e credenciais de **sandbox** disponibilizadas exclusivamente por cofre seguro no backend. Ele executa somente OAuth e GET de leitura de contestações. Por padrão fica desativado. A saída informa apenas sucesso/falha, sem dados privados. O teste local de bloqueio sem configuração retornou `CHARGEBACK_SANDBOX_PROBE_DISABLED`, conforme esperado.

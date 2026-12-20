# Lacunas e backups

## O Git não resolve sozinho

- Banco PostgreSQL de usuários, assinaturas, entitlements, conversas, Tax, prospecção e auditoria.
- Banco MariaDB do Mautic, contatos, segmentos, campanhas e histórico.
- DynamoDB `gaia-nemisis-ofertas-v1` e mensagens SQS em voo.
- Uploads, arquivos de clientes, mídia gerada, modelos Ollama, caches e artefatos binários grandes.
- Segredos, chaves privadas, certificados, tokens e credenciais de provedores.
- Configuração interna dos painéis Mercado Pago, Stripe, Google, Meta, Azure e GitHub.
- Snapshots EBS/AMI e backups S3 se a conta AWS inteira for suspensa/apagada.
- Estado da VM Azure, disco de dados e worker A10.

## Backups conhecidos

- Bucket S3 `gaia-nemisis-backups-495331822182-us-east-1`.
- Bucket S3 `gaia-correcoes-495331822182-20261216`.
- Diretórios locais `/root/backup-*` na Pandora 3, incluindo backups de ondas e correções de dezembro/2026.
- Serviços/timers de backup e evidência existentes na Pandora 3, incluindo `gaia-backup-offsite-s3`, `gaia-nemisis-backup`, `gaia-nemisis-auth-backup` e `gaia-backup-evidence-v1`.
- Extrato histórico de produção em `production-20261218/`.

## Risco principal

Se a AWS suspender a conta e não houver cópia externa recente de bancos/dados/segredos, o repositório permite reconstruir código e arquitetura, mas não recupera clientes, assinaturas, conversas, leads ou histórico. Portanto, restauração completa exige backup externo fora da AWS, criptografado, testado e com retenção.

## Próximas proteções recomendadas

1. Dump diário PostgreSQL/MariaDB criptografado fora da AWS.
2. Exportação DynamoDB/SQS crítica e inventário S3.
3. Snapshot EBS/AMI com cópia em outra conta/região quando possível.
4. Cofre de segredos com acesso de emergência do proprietário.
5. Teste mensal de restauração em ambiente isolado.
6. Alerta de falha de backup e de fatura/suspensão.

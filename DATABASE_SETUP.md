# 🗄️ SETUP DO BANCO DE DADOS - GAIA 10.0

## 📋 PASSO 1: Criar Banco Postgres no Vercel

1. Acesse o **Vercel Dashboard**: https://vercel.com/dashboard
2. Selecione seu projeto **Gaia 10.0**
3. Vá para a aba **Storage**
4. Clique em **Create Database** → **Postgres**
5. Escolha um nome (ex: `gaia-postgres`)
6. Selecione a região mais próxima
7. Clique em **Create**

## 📋 PASSO 2: Copiar Connection String

1. Após criar o banco, você verá a **Connection String**
2. Copie a string que começa com `postgres://`
3. Vá para **Settings** → **Environment Variables**
4. Adicione uma nova variável:
   - **Name**: `DATABASE_URL`
   - **Value**: Cole a connection string
5. Clique em **Save**

## 📋 PASSO 3: Inicializar Tabelas

Após fazer deploy no Vercel, execute:

```bash
curl -X POST https://seu-projeto.vercel.app/api/init-db
```

Você deve receber uma resposta:
```json
{
  "success": true,
  "message": "Banco de dados inicializado com sucesso",
  "data": {
    "tabelas": ["users", "campaigns", "metrics"],
    "timestamp": "2025-10-30T18:00:00.000Z"
  }
}
```

## 🗂️ SCHEMA DO BANCO

### Tabela: users
```sql
id (UUID) - Identificador único
email (VARCHAR) - Email único do usuário
senha (VARCHAR) - Senha do usuário
nome (VARCHAR) - Nome do usuário
google_ads_key (TEXT) - Chave da API Google Ads
instagram_token (TEXT) - Token da API Instagram
whatsapp_token (TEXT) - Token da API WhatsApp
criado_em (TIMESTAMP) - Data de criação
atualizado_em (TIMESTAMP) - Data de atualização
```

### Tabela: campaigns
```sql
id (UUID) - Identificador único
user_id (UUID) - ID do usuário (FK)
nome (VARCHAR) - Nome da campanha
descricao (TEXT) - Descrição
tipo (VARCHAR) - Tipo (email, social, whatsapp, etc)
plataforma (VARCHAR) - Plataforma (Google Ads, Instagram, etc)
orcamento (DECIMAL) - Orçamento em reais
status (VARCHAR) - Status (rascunho, ativa, pausada, finalizada)
criado_em (TIMESTAMP) - Data de criação
atualizado_em (TIMESTAMP) - Data de atualização
```

### Tabela: metrics
```sql
id (UUID) - Identificador único
campaign_id (UUID) - ID da campanha (FK)
data (DATE) - Data das métricas
cliques (INTEGER) - Número de cliques
impressoes (INTEGER) - Número de impressões
conversoes (INTEGER) - Número de conversões
ctr (DECIMAL) - Click-Through Rate
cpc (DECIMAL) - Custo por clique
roi (DECIMAL) - Retorno sobre investimento
criado_em (TIMESTAMP) - Data de criação
```

## 🔐 VARIÁVEIS DE AMBIENTE

Adicione no Vercel (Settings → Environment Variables):

```
DATABASE_URL=postgres://...
JWT_SECRET=gaia-secret-key-2025
```

## 🧪 TESTAR CONEXÃO

```bash
# Testar health check
curl https://seu-projeto.vercel.app/api/health

# Testar modo visitante
curl -X POST https://seu-projeto.vercel.app/api/auth/guest \
  -H "Content-Type: application/json"

# Testar login (após criar usuário)
curl -X POST https://seu-projeto.vercel.app/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","senha":"password123"}'
```

## 🚀 FLUXO COMPLETO

1. ✅ Criar banco Postgres no Vercel
2. ✅ Adicionar `DATABASE_URL` nas variáveis de ambiente
3. ✅ Fazer deploy (git push)
4. ✅ Chamar `/api/init-db` para inicializar tabelas
5. ✅ Testar modo visitante
6. ✅ Registrar novo usuário
7. ✅ Fazer login
8. ✅ Criar campanhas
9. ✅ Adicionar métricas

## ⚠️ TROUBLESHOOTING

### Erro: "Could not connect to database"
- Verifique se `DATABASE_URL` está configurada
- Verifique se o banco foi criado no Vercel
- Aguarde alguns minutos após criar o banco

### Erro: "relation does not exist"
- Execute `/api/init-db` novamente
- Verifique os logs no Vercel Dashboard

### Erro: "permission denied"
- Verifique se a `DATABASE_URL` está correta
- Tente recriar o banco

## 📞 SUPORTE

Para mais informações sobre Vercel Postgres:
https://vercel.com/docs/storage/vercel-postgres


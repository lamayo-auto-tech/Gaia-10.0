# 🚀 GUIA DE DEPLOYMENT - GAIA 10.0

## 📋 PRÉ-REQUISITOS

- ✅ Conta Vercel (https://vercel.com)
- ✅ Repositório GitHub (https://github.com/keday49c/Gaia-10.0)
- ✅ Git instalado localmente
- ✅ Node.js 18+ instalado

---

## 🔧 PASSO 1: PREPARAR O REPOSITÓRIO

```bash
# Clonar repositório
git clone https://github.com/keday49c/Gaia-10.0.git
cd Gaia-10.0

# Verificar branch
git branch -a
git checkout eterno

# Instalar dependências
npm install --legacy-peer-deps

# Fazer build local
npm run build

# Verificar se não há erros
npm run check
```

---

## 🌐 PASSO 2: CONECTAR COM VERCEL

### Opção A: Via CLI (Recomendado)

```bash
# Instalar Vercel CLI
npm install -g vercel

# Fazer login
vercel login

# Fazer deploy
vercel --prod
```

### Opção B: Via GitHub (Automático)

1. Acesse https://vercel.com/dashboard
2. Clique em **Add New** → **Project**
3. Selecione **GitHub**
4. Autorize Vercel no GitHub
5. Selecione o repositório `Gaia-10.0`
6. Clique em **Import**
7. Configure as variáveis de ambiente (próximo passo)
8. Clique em **Deploy**

---

## 🗄️ PASSO 3: CRIAR BANCO DE DADOS POSTGRES

### 3.1 No Vercel Dashboard

1. Acesse seu projeto no Vercel
2. Vá para a aba **Storage**
3. Clique em **Create Database** → **Postgres**
4. Configure:
   - **Database Name**: `gaia-postgres`
   - **Region**: Escolha a mais próxima
5. Clique em **Create**

### 3.2 Copiar Connection String

1. Após criar o banco, copie a **Connection String**
2. Vá para **Settings** → **Environment Variables**
3. Adicione:
   - **Name**: `DATABASE_URL`
   - **Value**: Cole a connection string
4. Clique em **Save**

---

## 🔑 PASSO 4: CONFIGURAR VARIÁVEIS DE AMBIENTE

No Vercel Dashboard, vá para **Settings** → **Environment Variables** e adicione:

```
DATABASE_URL=postgres://user:password@host:5432/database
JWT_SECRET=gaia-secret-key-2025
```

Opcional (para integrações):
```
GOOGLE_ADS_API_KEY=sua-chave-google-ads
INSTAGRAM_API_TOKEN=seu-token-instagram
WHATSAPP_API_TOKEN=seu-token-whatsapp
```

---

## 🔄 PASSO 5: INICIALIZAR BANCO DE DADOS

Após o deploy, execute:

```bash
# Obter URL do projeto
VERCEL_URL="seu-projeto.vercel.app"

# Inicializar banco de dados
curl -X POST https://$VERCEL_URL/api/init-db

# Resposta esperada:
# {
#   "success": true,
#   "message": "Banco de dados inicializado com sucesso",
#   "data": {
#     "tabelas": ["users", "campaigns", "metrics"],
#     "timestamp": "2025-10-30T18:00:00.000Z"
#   }
# }
```

---

## ✅ PASSO 6: VERIFICAR DEPLOYMENT

### 6.1 Health Check

```bash
curl https://seu-projeto.vercel.app/api/health
```

**Resposta esperada:**
```json
{
  "success": true,
  "data": {
    "status": "ok",
    "version": "1.0.0",
    "features": ["authentication", "campaigns", "metrics", "api-keys", "guest-mode"]
  }
}
```

### 6.2 Status do Sistema

```bash
curl https://seu-projeto.vercel.app/api/admin/status
```

### 6.3 Testar Modo Visitante

```bash
curl -X POST https://seu-projeto.vercel.app/api/auth/guest \
  -H "Content-Type: application/json"
```

---

## 🧪 PASSO 7: TESTES COMPLETOS

### 7.1 Registrar usuário

```bash
curl -X POST https://seu-projeto.vercel.app/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "senha": "password123",
    "nome": "Test User"
  }'
```

### 7.2 Fazer login

```bash
curl -X POST https://seu-projeto.vercel.app/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "senha": "password123"
  }'
```

### 7.3 Criar campanha

```bash
TOKEN="<token_do_login>"

curl -X POST https://seu-projeto.vercel.app/api/campaigns/create \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "nome": "Minha Campanha",
    "descricao": "Uma campanha de teste",
    "tipo": "email",
    "plataforma": "Google Ads",
    "orcamento": 1000
  }'
```

---

## 📊 PASSO 8: MONITORAR DEPLOYMENT

### Ver Logs

```bash
# Via Vercel CLI
vercel logs --prod

# Via Dashboard
# Vá para Deployments → Clique no deployment → Logs
```

### Ver Métricas

```bash
# Status do sistema
curl https://seu-projeto.vercel.app/api/admin/status

# Analytics
curl https://seu-projeto.vercel.app/api/admin/analytics?period=7d
```

---

## 🔄 PASSO 9: ATUALIZAÇÕES FUTURAS

Para fazer deploy de novas alterações:

```bash
# Fazer alterações no código
git add .
git commit -m "feat: Nova funcionalidade"

# Fazer push
git push origin eterno

# Vercel fará deploy automaticamente (se configurado com GitHub)
# Ou manualmente:
vercel --prod
```

---

## ⚠️ TROUBLESHOOTING

### Erro: "Could not connect to database"

```bash
# Verificar DATABASE_URL
vercel env ls

# Verificar se banco foi criado
# Vá para Vercel Dashboard → Storage → Postgres

# Reinicializar banco
curl -X POST https://seu-projeto.vercel.app/api/init-db
```

### Erro: "relation does not exist"

```bash
# Executar init-db novamente
curl -X POST https://seu-projeto.vercel.app/api/init-db

# Verificar logs
vercel logs --prod
```

### Erro: "Token inválido"

```bash
# Verificar JWT_SECRET
vercel env ls

# Deve ser igual ao que você configurou
```

### Erro 404 em endpoints

```bash
# Verificar se os arquivos estão em /api
# Estrutura esperada:
# api/
# ├── auth/
# ├── campaigns/
# ├── keys/
# ├── metrics/
# ├── integrations/
# ├── admin/
# └── _lib/

# Fazer rebuild
vercel --prod --force
```

---

## 📈 PRÓXIMOS PASSOS

1. ✅ Configurar domínio customizado (opcional)
   - Vá para Settings → Domains
   - Adicione seu domínio
   - Configure DNS

2. ✅ Configurar CI/CD
   - Vercel já faz isso automaticamente com GitHub
   - Cada push faz deploy automático

3. ✅ Configurar backups
   - Vercel Postgres faz backups automáticos
   - Vá para Storage → Postgres → Backups

4. ✅ Monitorar performance
   - Use `/api/admin/analytics` para dados
   - Verifique logs regularmente
   - Configure alertas no Vercel

---

## 📞 SUPORTE

- Documentação Vercel: https://vercel.com/docs
- Documentação Postgres: https://vercel.com/docs/storage/vercel-postgres
- GitHub Issues: https://github.com/keday49c/Gaia-10.0/issues
- Manus Support: https://help.manus.im

---

## ✨ CHECKLIST FINAL

- [ ] Repositório clonado e atualizado
- [ ] Dependências instaladas
- [ ] Build local sem erros
- [ ] Conectado com Vercel
- [ ] Banco Postgres criado
- [ ] DATABASE_URL configurada
- [ ] JWT_SECRET configurada
- [ ] Deploy realizado
- [ ] `/api/init-db` executada
- [ ] `/api/health` retorna sucesso
- [ ] Modo visitante funciona
- [ ] Login/registro funciona
- [ ] Criar campanha funciona
- [ ] Logs verificados
- [ ] Analytics acessível

**Parabéns! Seu Gaia 10.0 está em produção! 🎉**


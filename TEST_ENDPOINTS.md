# 🧪 TESTES DOS ENDPOINTS - GAIA 10.0

## 📋 SETUP INICIAL

```bash
# Variáveis
BASE_URL="https://seu-projeto.vercel.app/api"
# ou localmente:
BASE_URL="http://localhost:3000/api"
```

---

## ✅ 1. HEALTH CHECK

```bash
curl -X GET $BASE_URL/health
```

**Resposta esperada:**
```json
{
  "success": true,
  "data": {
    "status": "ok",
    "timestamp": "2025-10-30T18:00:00.000Z",
    "version": "1.0.0",
    "features": ["authentication", "campaigns", "metrics", "api-keys", "guest-mode"]
  }
}
```

---

## ✅ 2. MODO VISITANTE

### 2.1 Acessar como visitante

```bash
curl -X POST $BASE_URL/auth/guest \
  -H "Content-Type: application/json"
```

**Resposta esperada:**
```json
{
  "success": true,
  "message": "Modo visitante ativado",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "userId": "demo-user-123",
    "email": "visitante@gaia.app",
    "isGuest": true
  }
}
```

### 2.2 Listar campanhas (modo visitante)

```bash
GUEST_TOKEN="<token_do_passo_anterior>"

curl -X GET $BASE_URL/campaigns/list \
  -H "Authorization: Bearer $GUEST_TOKEN"
```

**Resposta esperada:**
```json
{
  "success": true,
  "data": [
    {
      "id": "camp-001",
      "nome": "Campanha Black Friday 2025",
      "descricao": "Promoção especial para Black Friday",
      "tipo": "email",
      "plataforma": "Google Ads",
      "orcamento": 5000,
      "status": "ativa"
    }
  ]
}
```

---

## ✅ 3. AUTENTICAÇÃO

### 3.1 Registrar novo usuário

```bash
curl -X POST $BASE_URL/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "senha": "password123",
    "nome": "Test User"
  }'
```

**Resposta esperada:**
```json
{
  "success": true,
  "message": "Usuário registrado com sucesso",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "userId": "550e8400-e29b-41d4-a716-446655440000",
    "email": "test@example.com"
  }
}
```

### 3.2 Fazer login

```bash
curl -X POST $BASE_URL/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "senha": "password123"
  }'
```

**Resposta esperada:**
```json
{
  "success": true,
  "message": "Login realizado com sucesso",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "userId": "550e8400-e29b-41d4-a716-446655440000",
    "email": "test@example.com"
  }
}
```

---

## ✅ 4. CAMPANHAS

### 4.1 Criar campanha

```bash
USER_TOKEN="<token_do_login>"

curl -X POST $BASE_URL/campaigns/create \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $USER_TOKEN" \
  -d '{
    "nome": "Minha Primeira Campanha",
    "descricao": "Uma campanha de teste",
    "tipo": "email",
    "plataforma": "Google Ads",
    "orcamento": 1000
  }'
```

**Resposta esperada:**
```json
{
  "success": true,
  "message": "Campanha criada com sucesso",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440001",
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "nome": "Minha Primeira Campanha",
    "status": "rascunho",
    "criado_em": "2025-10-30T18:00:00.000Z"
  }
}
```

### 4.2 Listar campanhas do usuário

```bash
curl -X GET $BASE_URL/campaigns/list \
  -H "Authorization: Bearer $USER_TOKEN"
```

### 4.3 Obter campanha por ID

```bash
CAMPAIGN_ID="550e8400-e29b-41d4-a716-446655440001"

curl -X GET "$BASE_URL/campaigns/get?campaignId=$CAMPAIGN_ID" \
  -H "Authorization: Bearer $USER_TOKEN"
```

### 4.4 Atualizar campanha

```bash
curl -X PUT "$BASE_URL/campaigns/update?campaignId=$CAMPAIGN_ID" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $USER_TOKEN" \
  -d '{
    "nome": "Campanha Atualizada",
    "orcamento": 2000,
    "status": "ativa"
  }'
```

### 4.5 Disparar campanha

```bash
curl -X POST $BASE_URL/campaigns/launch \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $USER_TOKEN" \
  -d '{
    "campaignId": "'$CAMPAIGN_ID'"
  }'
```

### 4.6 Deletar campanha

```bash
curl -X DELETE "$BASE_URL/campaigns/delete?campaignId=$CAMPAIGN_ID" \
  -H "Authorization: Bearer $USER_TOKEN"
```

---

## ✅ 5. MÉTRICAS

### 5.1 Obter métricas da campanha

```bash
curl -X GET "$BASE_URL/campaigns/metrics?campaignId=$CAMPAIGN_ID" \
  -H "Authorization: Bearer $USER_TOKEN"
```

### 5.2 Adicionar métrica

```bash
curl -X POST $BASE_URL/metrics/add \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $USER_TOKEN" \
  -d '{
    "campaignId": "'$CAMPAIGN_ID'",
    "data": "2025-10-30",
    "cliques": 1250,
    "impressoes": 45000,
    "conversoes": 125,
    "ctr": 2.78,
    "cpc": 4.5,
    "roi": 285.5
  }'
```

---

## ✅ 6. CHAVES DE API

### 6.1 Obter dados do usuário

```bash
curl -X GET $BASE_URL/keys/get \
  -H "Authorization: Bearer $USER_TOKEN"
```

### 6.2 Salvar chaves de API

```bash
curl -X POST $BASE_URL/keys/save \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $USER_TOKEN" \
  -d '{
    "google_ads_key": "sua-chave-google-ads",
    "instagram_token": "seu-token-instagram",
    "whatsapp_token": "seu-token-whatsapp"
  }'
```

---

## ✅ 7. INTEGRAÇÕES

### 7.1 Google Ads - Sincronizar campanhas

```bash
curl -X POST $BASE_URL/integrations/google-ads \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $USER_TOKEN" \
  -d '{
    "action": "sync-campaigns"
  }'
```

### 7.2 Instagram - Obter insights

```bash
curl -X POST $BASE_URL/integrations/instagram \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $USER_TOKEN" \
  -d '{
    "action": "get-insights",
    "accountId": "seu-account-id"
  }'
```

### 7.3 WhatsApp - Enviar mensagem

```bash
curl -X POST $BASE_URL/integrations/whatsapp \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $USER_TOKEN" \
  -d '{
    "action": "send-message",
    "to": "5511999999999",
    "text": "Olá! Esta é uma mensagem de teste."
  }'
```

---

## 🔐 ERROS COMUNS

### 401 - Token não fornecido
```json
{
  "success": false,
  "message": "Token não fornecido"
}
```
**Solução:** Adicione o header `Authorization: Bearer <token>`

### 403 - Token inválido
```json
{
  "success": false,
  "message": "Token inválido"
}
```
**Solução:** Verifique se o token está correto e não expirou

### 403 - Visitantes não podem...
```json
{
  "success": false,
  "message": "Visitantes não podem criar campanhas"
}
```
**Solução:** Use um token de usuário real (não visitante)

### 404 - Campanha não encontrada
```json
{
  "success": false,
  "message": "Campanha não encontrada"
}
```
**Solução:** Verifique se o ID da campanha está correto

---

## 📊 FLUXO COMPLETO DE TESTE

```bash
#!/bin/bash

BASE_URL="http://localhost:3000/api"

# 1. Registrar usuário
echo "1. Registrando usuário..."
REGISTER=$(curl -s -X POST $BASE_URL/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "senha": "password123",
    "nome": "Test User"
  }')

TOKEN=$(echo $REGISTER | grep -o '"token":"[^"]*' | cut -d'"' -f4)
echo "Token: $TOKEN"

# 2. Criar campanha
echo "2. Criando campanha..."
CAMPAIGN=$(curl -s -X POST $BASE_URL/campaigns/create \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "nome": "Test Campaign",
    "descricao": "Uma campanha de teste",
    "tipo": "email",
    "plataforma": "Google Ads",
    "orcamento": 1000
  }')

CAMPAIGN_ID=$(echo $CAMPAIGN | grep -o '"id":"[^"]*' | cut -d'"' -f4 | head -1)
echo "Campaign ID: $CAMPAIGN_ID"

# 3. Listar campanhas
echo "3. Listando campanhas..."
curl -s -X GET $BASE_URL/campaigns/list \
  -H "Authorization: Bearer $TOKEN" | jq .

# 4. Adicionar métrica
echo "4. Adicionando métrica..."
curl -s -X POST $BASE_URL/metrics/add \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "campaignId": "'$CAMPAIGN_ID'",
    "data": "2025-10-30",
    "cliques": 1250,
    "impressoes": 45000,
    "conversoes": 125,
    "ctr": 2.78,
    "cpc": 4.5,
    "roi": 285.5
  }' | jq .

echo "✅ Testes concluídos!"
```

---

## 📞 SUPORTE

Para mais informações:
- Documentação: https://seu-projeto.vercel.app/api/health
- GitHub: https://github.com/keday49c/Gaia-10.0


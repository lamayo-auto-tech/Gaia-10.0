# 📚 REFERÊNCIA COMPLETA DA API - GAIA 10.0

## 🔐 Autenticação

Todos os endpoints (exceto `/auth/*` e `/health`) requerem um token JWT no header:

```
Authorization: Bearer <token>
```

### Obter Token

#### 1. Login
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "senha": "password123"
}
```

**Resposta (200):**
```json
{
  "success": true,
  "message": "Login realizado com sucesso",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "userId": "550e8400-e29b-41d4-a716-446655440000",
    "email": "user@example.com"
  }
}
```

#### 2. Registrar
```http
POST /api/auth/register
Content-Type: application/json

{
  "email": "newuser@example.com",
  "senha": "password123",
  "nome": "New User"
}
```

**Resposta (201):**
```json
{
  "success": true,
  "message": "Usuário registrado com sucesso",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "userId": "550e8400-e29b-41d4-a716-446655440000",
    "email": "newuser@example.com"
  }
}
```

#### 3. Modo Visitante
```http
POST /api/auth/guest
Content-Type: application/json
```

**Resposta (200):**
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

---

## 📊 Campanhas

### Listar Campanhas
```http
GET /api/campaigns/list
Authorization: Bearer <token>
```

**Resposta (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440001",
      "user_id": "550e8400-e29b-41d4-a716-446655440000",
      "nome": "Campanha Black Friday",
      "descricao": "Promoção especial",
      "tipo": "email",
      "plataforma": "Google Ads",
      "orcamento": 5000,
      "status": "ativa",
      "criado_em": "2025-10-30T18:00:00.000Z",
      "atualizado_em": "2025-10-30T18:00:00.000Z"
    }
  ]
}
```

### Obter Campanha por ID
```http
GET /api/campaigns/get?campaignId=550e8400-e29b-41d4-a716-446655440001
Authorization: Bearer <token>
```

**Resposta (200):**
```json
{
  "success": true,
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440001",
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "nome": "Campanha Black Friday",
    "descricao": "Promoção especial",
    "tipo": "email",
    "plataforma": "Google Ads",
    "orcamento": 5000,
    "status": "ativa",
    "criado_em": "2025-10-30T18:00:00.000Z",
    "atualizado_em": "2025-10-30T18:00:00.000Z"
  }
}
```

### Criar Campanha
```http
POST /api/campaigns/create
Authorization: Bearer <token>
Content-Type: application/json

{
  "nome": "Minha Nova Campanha",
  "descricao": "Descrição da campanha",
  "tipo": "email",
  "plataforma": "Google Ads",
  "orcamento": 1000
}
```

**Resposta (201):**
```json
{
  "success": true,
  "message": "Campanha criada com sucesso",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440002",
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "nome": "Minha Nova Campanha",
    "descricao": "Descrição da campanha",
    "tipo": "email",
    "plataforma": "Google Ads",
    "orcamento": 1000,
    "status": "rascunho",
    "criado_em": "2025-10-30T19:00:00.000Z",
    "atualizado_em": "2025-10-30T19:00:00.000Z"
  }
}
```

### Atualizar Campanha
```http
PUT /api/campaigns/update?campaignId=550e8400-e29b-41d4-a716-446655440002
Authorization: Bearer <token>
Content-Type: application/json

{
  "nome": "Campanha Atualizada",
  "orcamento": 2000,
  "status": "ativa"
}
```

**Resposta (200):**
```json
{
  "success": true,
  "message": "Campanha atualizada com sucesso",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440002",
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "nome": "Campanha Atualizada",
    "descricao": "Descrição da campanha",
    "tipo": "email",
    "plataforma": "Google Ads",
    "orcamento": 2000,
    "status": "ativa",
    "criado_em": "2025-10-30T19:00:00.000Z",
    "atualizado_em": "2025-10-30T19:30:00.000Z"
  }
}
```

### Disparar Campanha
```http
POST /api/campaigns/launch
Authorization: Bearer <token>
Content-Type: application/json

{
  "campaignId": "550e8400-e29b-41d4-a716-446655440002"
}
```

**Resposta (200):**
```json
{
  "success": true,
  "message": "Campanha disparada com sucesso",
  "data": {
    "campaignId": "550e8400-e29b-41d4-a716-446655440002",
    "status": "ativa",
    "disparoEm": "2025-10-30T19:45:00.000Z"
  }
}
```

### Deletar Campanha
```http
DELETE /api/campaigns/delete?campaignId=550e8400-e29b-41d4-a716-446655440002
Authorization: Bearer <token>
```

**Resposta (200):**
```json
{
  "success": true,
  "message": "Campanha deletada com sucesso",
  "data": {
    "campaignId": "550e8400-e29b-41d4-a716-446655440002"
  }
}
```

---

## 📈 Métricas

### Obter Métricas da Campanha
```http
GET /api/campaigns/metrics?campaignId=550e8400-e29b-41d4-a716-446655440001
Authorization: Bearer <token>
```

**Resposta (200):**
```json
{
  "success": true,
  "data": {
    "campaignId": "550e8400-e29b-41d4-a716-446655440001",
    "metricas": {
      "cliques": 1250,
      "impressoes": 45000,
      "conversoes": 125,
      "ctr": "2.78",
      "cpc": "4.50",
      "roi": "285.50"
    },
    "historico": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440003",
        "campaign_id": "550e8400-e29b-41d4-a716-446655440001",
        "data": "2025-10-30",
        "cliques": 1250,
        "impressoes": 45000,
        "conversoes": 125,
        "ctr": 2.78,
        "cpc": 4.50,
        "roi": 285.50,
        "criado_em": "2025-10-30T20:00:00.000Z"
      }
    ]
  }
}
```

### Adicionar Métrica
```http
POST /api/metrics/add
Authorization: Bearer <token>
Content-Type: application/json

{
  "campaignId": "550e8400-e29b-41d4-a716-446655440001",
  "data": "2025-10-30",
  "cliques": 1250,
  "impressoes": 45000,
  "conversoes": 125,
  "ctr": 2.78,
  "cpc": 4.50,
  "roi": 285.50
}
```

**Resposta (201):**
```json
{
  "success": true,
  "message": "Métrica adicionada com sucesso",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440003",
    "campaign_id": "550e8400-e29b-41d4-a716-446655440001",
    "data": "2025-10-30",
    "cliques": 1250,
    "impressoes": 45000,
    "conversoes": 125,
    "ctr": 2.78,
    "cpc": 4.50,
    "roi": 285.50,
    "criado_em": "2025-10-30T20:00:00.000Z"
  }
}
```

---

## 🔑 Chaves de API

### Obter Dados do Usuário
```http
GET /api/keys/get
Authorization: Bearer <token>
```

**Resposta (200):**
```json
{
  "success": true,
  "data": {
    "usuario": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "email": "user@example.com",
      "nome": "User Name"
    },
    "chaves": {
      "google_ads": "sua-chave-google-ads",
      "instagram": "seu-token-instagram",
      "whatsapp": "seu-token-whatsapp"
    },
    "testKeys": {
      "google_ads": "test-key-google-ads",
      "instagram": "test-token-instagram",
      "whatsapp": "test-token-whatsapp"
    }
  }
}
```

### Salvar Chaves de API
```http
POST /api/keys/save
Authorization: Bearer <token>
Content-Type: application/json

{
  "google_ads_key": "sua-chave-google-ads",
  "instagram_token": "seu-token-instagram",
  "whatsapp_token": "seu-token-whatsapp"
}
```

**Resposta (200):**
```json
{
  "success": true,
  "message": "Chaves salvas com sucesso",
  "data": {
    "userId": "550e8400-e29b-41d4-a716-446655440000",
    "email": "user@example.com",
    "keysUpdated": {
      "googleAds": true,
      "instagram": true,
      "whatsapp": true
    }
  }
}
```

---

## 🔌 Integrações

### Google Ads

#### Sincronizar Campanhas
```http
POST /api/integrations/google-ads
Authorization: Bearer <token>
Content-Type: application/json

{
  "action": "sync-campaigns"
}
```

**Resposta (200):**
```json
{
  "success": true,
  "message": "Campanhas sincronizadas com sucesso",
  "data": {
    "campanhasSincronizadas": 3,
    "timestamp": "2025-10-30T20:00:00.000Z",
    "proximaSincronizacao": "2025-10-30T21:00:00.000Z"
  }
}
```

#### Sincronizar Métricas
```http
POST /api/integrations/google-ads
Authorization: Bearer <token>
Content-Type: application/json

{
  "action": "sync-metrics",
  "campaignId": "550e8400-e29b-41d4-a716-446655440001"
}
```

### Instagram

#### Obter Insights
```http
POST /api/integrations/instagram
Authorization: Bearer <token>
Content-Type: application/json

{
  "action": "get-insights",
  "accountId": "seu-account-id"
}
```

**Resposta (200):**
```json
{
  "success": true,
  "message": "Insights obtidos com sucesso",
  "data": {
    "accountId": "seu-account-id",
    "insights": {
      "followers": 45000,
      "engagement_rate": "8.50",
      "impressions": 125000,
      "reach": 95000
    },
    "timestamp": "2025-10-30T20:00:00.000Z"
  }
}
```

#### Criar Post
```http
POST /api/integrations/instagram
Authorization: Bearer <token>
Content-Type: application/json

{
  "action": "create-post",
  "caption": "Novo post no Instagram!",
  "imageUrl": "https://example.com/image.jpg"
}
```

### WhatsApp

#### Enviar Mensagem
```http
POST /api/integrations/whatsapp
Authorization: Bearer <token>
Content-Type: application/json

{
  "action": "send-message",
  "to": "5511999999999",
  "text": "Olá! Esta é uma mensagem de teste."
}
```

**Resposta (201):**
```json
{
  "success": true,
  "message": "Mensagem enviada com sucesso",
  "data": {
    "messageId": "wa-1635696000000",
    "to": "5511999999999",
    "text": "Olá! Esta é uma mensagem de teste.",
    "status": "SENT",
    "timestamp": "2025-10-30T20:00:00.000Z"
  }
}
```

#### Enviar Broadcast
```http
POST /api/integrations/whatsapp
Authorization: Bearer <token>
Content-Type: application/json

{
  "action": "broadcast",
  "recipients": ["5511999999999", "5511988888888"],
  "message": "Mensagem para múltiplos contatos"
}
```

---

## 🏥 Health & Admin

### Health Check
```http
GET /api/health
```

**Resposta (200):**
```json
{
  "success": true,
  "data": {
    "status": "ok",
    "timestamp": "2025-10-30T20:00:00.000Z",
    "version": "1.0.0",
    "features": ["authentication", "campaigns", "metrics", "api-keys", "guest-mode"]
  }
}
```

### Status do Sistema
```http
GET /api/admin/status
```

**Resposta (200):**
```json
{
  "success": true,
  "data": {
    "status": "operational",
    "timestamp": "2025-10-30T20:00:00.000Z",
    "uptime": 3600,
    "responseTime": 45,
    "database": {
      "status": "connected",
      "latency": 25
    },
    "statistics": {
      "totalUsers": 150,
      "totalCampaigns": 450,
      "activeCampaigns": 120,
      "totalMetrics": 2500
    },
    "version": "1.0.0",
    "features": ["authentication", "campaigns", "metrics", "api-keys", "guest-mode", "integrations"]
  }
}
```

### Analytics
```http
GET /api/admin/analytics?period=7d
```

**Parâmetros:**
- `period`: `1d`, `7d`, `30d`, `90d` (padrão: `7d`)

**Resposta (200):**
```json
{
  "success": true,
  "data": {
    "period": "7d",
    "daysBack": 7,
    "startDate": "2025-10-23T20:00:00.000Z",
    "endDate": "2025-10-30T20:00:00.000Z",
    "campaigns": {
      "byDate": [
        {
          "data": "2025-10-30",
          "total": 15
        }
      ],
      "byStatus": [
        {
          "status": "ativa",
          "total": 120
        },
        {
          "status": "rascunho",
          "total": 200
        }
      ],
      "byPlatform": [
        {
          "plataforma": "Google Ads",
          "total": 200
        },
        {
          "plataforma": "Instagram",
          "total": 120
        }
      ]
    },
    "metrics": {
      "byDate": [
        {
          "data": "2025-10-30",
          "total_cliques": 5000,
          "total_impressoes": 150000,
          "total_conversoes": 500,
          "avg_ctr": "3.33",
          "avg_cpc": "5.00",
          "avg_roi": "250.00"
        }
      ]
    }
  }
}
```

### Inicializar Banco de Dados
```http
POST /api/init-db
```

**Resposta (200):**
```json
{
  "success": true,
  "message": "Banco de dados inicializado com sucesso",
  "data": {
    "tabelas": ["users", "campaigns", "metrics"],
    "timestamp": "2025-10-30T20:00:00.000Z"
  }
}
```

---

## ❌ Códigos de Erro

| Código | Mensagem | Solução |
|--------|----------|---------|
| 400 | Bad Request | Verifique os parâmetros enviados |
| 401 | Token não fornecido | Adicione o header `Authorization: Bearer <token>` |
| 403 | Token inválido | Verifique se o token está correto e não expirou |
| 403 | Visitantes não podem... | Use um token de usuário real (não visitante) |
| 404 | Não encontrado | Verifique se o ID está correto |
| 405 | Método não permitido | Use GET, POST, PUT ou DELETE correto |
| 500 | Erro no servidor | Verifique os logs do Vercel |

---

## 🔒 Segurança

- Todos os endpoints usam HTTPS em produção
- Autenticação via JWT
- CORS habilitado
- Rate limiting recomendado
- Validação de entrada em todos os endpoints

---

## 📝 Notas

- Tokens JWT expiram em 7 dias
- Visitantes têm acesso apenas a leitura de dados de demo
- Senhas são armazenadas em texto (TODO: hash com bcrypt)
- Todas as datas são em UTC

---

## 🆘 Suporte

Para mais informações ou reportar bugs:
- GitHub Issues: https://github.com/keday49c/Gaia-10.0/issues
- Email: davidcruner@gmail.com


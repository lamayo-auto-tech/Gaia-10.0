# Inventário Completo AWS — GAIA NEMISIS / GAIA TAX / Pandora One

**Data de referência:** 2026-12-20  
**Conta AWS:** `495331822182` · **Região principal:** `us-east-1`  
**Regra de segurança:** Nenhum segredo, senha, token, chave privada ou connection string consta neste documento.

## 1. Compute & Runtime (EC2 — Pandora 3)
| Recurso | Identificador / Especificação | Função |
|---|---|---|
| EC2 Instance | `i-0a3d43cb64412c57a` (`35.174.47.70`) | Host principal **Pandora 3** (Ubuntu Linux) — **NUNCA desligar/reiniciar** |
| Acesso Administrativo | AWS SSM Session Manager (`aws ssm start-session`) | Terminal Ubuntu auditado via IAM/CloudTrail (shell web público bloqueado) |
| Proteção SSH/Host | `fail2ban` + firewall local | Mitigação de força bruta |

## 2. Serviços Systemd Ativos na Pandora 3
| Serviço | Porta / Escopo | Papel |
|---|---|---|
| `pandora-one.service` | `127.0.0.1:18741` (`User=pandora-one`) | Backend Pandora One, Chat GPT-4o, OpenHands Runner (`.exe` + Vídeo Avatar), Cotas |
| `pandora-one-ui.service` | Interno Nginx/TLS | Interface estática Pandora One (`/pandora-one`, `openhands-ui.js`) |
| `gaia-portal-api.service` | Interno API | Portal do Cliente, Auth/Google OAuth, Admin Expansion (`/api/admin/expansion`) |
| `gaia-portal-private-tls.service` | `*:8445` (TLS pinado) | Reverse proxy TLS consumido pela `PortalFunction` Lambda |
| `gaia-public-portal.service` | Interno Portal | Páginas públicas do portal (`/cadastro.html`, `/cliente.html`, `/planos`, `/assinaturas`) |
| `gaia-tax-api` / serviços TAX | Interno | Motor GAIA TAX (CBS/IBS/IS, XML NF-e 55, RLS PostgreSQL, Dossiê PDF SHA-256) |
| `postgresql.service` | `127.0.0.1:5432` | Bancos `gaia_nemisis` (TAX, Marketing, Portal) e `gaia_nemisis_auth` (Usuários/Auth) |
| `mariadb.service` | `127.0.0.1:3306` | Banco `gaia_mautic` (Mautic 5.2.12 — 5 segmentos, 5 templates, 5 campanhas) |
| Mautic 5.2.12 (PHP/Nginx) | `127.0.0.1:8088` | Motor de marketing/publicidade por e-mail integrado ao Azure Email (`mail.lamayoai.com`) |

## 3. Timers & Crons Ativos
| Agendamento | Frequência | Função |
|---|---|---|
| `gaia-mautic-feeder.timer` | Diário (08:30 & 15:30 UTC) | Enriquecimento de leads reais + alimentação dos 5 segmentos + ativação de campanhas |
| `/etc/cron.d/gaia-mautic` | 2 / 5 / 10 min | `mautic:segments:update`, `campaigns:update`, `campaigns:trigger`, `emails:send` |
| Timers de telemetria & prospecção | Contínuo | `/opt/gaia-azure/status.py`, `/opt/gaia-marketing/engine.py`, prospecção 27 UFs, RFB Watcher |

## 4. Camada Edge / Serverless (API Gateway & 4 AWS Lambdas)
| Recurso | Identificador | Função |
|---|---|---|
| API Gateway HTTP v2 | `igmixxbch2` (`integrations/92ome7c`) | Roteamento HTTPS público para `https://gaia.lamayoai.com` |
| Lambda 1 | `gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ` | Proxy autenticado/TLS para Pandora 3, CSP (`self` + S3 `media-src`/`img-src`), assets estáticos, tradução EN server-side |
| Lambda 2 | `gaia-tax-edge-proxy` | Borda pública `/tax` e `/tax/app` |
| Lambda 3 | `gaia-nemisis-public-catalog` | Catálogo público `/planos`, `/assinaturas`, `/contratar` |
| Lambda 4 | `gaia-nemisis-public-checkout` | Fluxos públicos de checkout (PT=BRL/Mercado Pago, EN=USD/Stripe — intocados) |

## 5. Armazenamento, DNS & E-mail na AWS
| Serviço | Recurso | Papel |
|---|---|---|
| S3 | `gaia-nemisis-backups-495331822182-us-east-1` | Presigned SigV4 para OpenHands (`.exe`, `.mp4`, `.jpg`) e backups criptografados DR (`dr-encrypted/`) |
| SQLite Local | `/var/lib/pandora-one/azure_usage.sqlite3` | Ledger de chamadas, tokens, bloqueios de cota por plano e custo monitorado (sem trava global) |
| OpenHands Storage | `/var/lib/gaia-openhands/` | Metadados de runs, workspaces Git isolados por usuário e links compartilhados |
| Route 53 / DNS | `lamayoai.com`, `gaia.lamayoai.com`, `mail.lamayoai.com`, `bounce.lamayoai.com` | DNS público, SPF/DKIM/DKIM2/DMARC (Azure Email em `mail.lamayoai.com`, SES migrado para `bounce.lamayoai.com`) |
| Amazon SES | `bounce.lamayoai.com` | E-mail transacional legado (isolado do domínio de marketing Azure) |

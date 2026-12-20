# Checklist Pós-Restore — Validação Obrigatória em DR Azure

Execute todos os itens abaixo em ordem após restaurar a GAIA na Azure:

- [ ] **HTTPS / TLS / HSTS:** `curl -I https://gaia.lamayoai.com/` retorna `200 OK`, certificado válido e `strict-transport-security`.
- [ ] **Home 3D intacta:** `/` carrega cena WebGL/3D sem erros de console.
- [ ] **Auth & Google OAuth:** `/cliente.html` e `/cadastro.html` exibem login com Google (`#cadastro-google-btn`); login e sessão funcionam.
- [ ] **PostgreSQL & RLS:** `gaia_nemisis` (leads, `gaia_marketing.suppression` >= 293 hashes) e `gaia_nemisis_auth` íntegros.
- [ ] **Pandora One & GPT-4o:** Chat autenticado responde com `gpt-4o` (Azure Australia East) e registra no ledger SQLite.
- [ ] **Cotas por Plano:** Free (10 total), Starter (50/dia), Pro (150/dia), Studio (400/dia), Tax pago (300/dia) bloqueiam no estouro (`HTTP 429`).
- [ ] **Conectividade VM A10 (`8787`):** `GET /health` autenticado retorna `200` (`pyinstaller_ready`, `ffmpeg_ready`, `edge_tts_ready`, `defender_ready`).
- [ ] **OpenHands `.exe`:** Tarefa desktop gera `.exe` portátil (`MZ` PE), SHA-256 válido, Defender `clean`, isolamento cross-user `403`.
- [ ] **Estúdio de Vídeo Avatar:** Render 9:16 e 16:9 gera MP4 H.264+AAC + capa JPG, toca prévia embutida em `Meus Projetos` e `/cliente.html` (CSP `media-src`/`img-src` sem bloqueios).
- [ ] **GAIA TAX:** `/tax` e `/tax/app` carregam, calculadora CBS/IBS/IS e auditoria XML NF-e 55 respondem.
- [ ] **Pagamentos (PT vs EN):** PT = BRL + Mercado Pago (zero Stripe); EN = USD + Stripe (zero Mercado Pago); webhooks validados.
- [ ] **Mautic & Azure Email:** Somente após validar que `gaia_marketing.suppression` está restaurada, ativar `gaia-mautic-feeder.timer` e `/etc/cron.d/gaia-mautic`.
- [ ] **Admin Expansion:** `/api/admin/expansion` retorna `401` sem auth e `200` com auth admin, exibindo métricas reais e CSV válido.
- [ ] **Segurança:** `/.env` e `/.git/config` retornam `404`; `fail2ban` ativo; zero segredos em logs ou respostas HTTP.

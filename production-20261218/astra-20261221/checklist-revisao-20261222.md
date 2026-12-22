# Checklist completo — pedidos da noite 21–22/12/2026 (David)

Montado em 22/12/2026 a partir dos relatórios em
`~/workspace/proactivity/astra-openhands-video-20261221/*.md` e
`~/workspace/proactivity/azure-ponte-cli-20261221/*.md`.
**Não é verificação ao vivo nova**: cada estado abaixo é o que o relatório
correspondente provou/registrou. Homologação visual/auditiva de David decide
prontidão — item aplicado/provado tecnicamente não é "pronto" antes dela.

Legenda: ✅ provado no relatório · 🟡 parcial/aplicado sem prova completa ·
⛔ bloqueado (causa exata) · 👁 homologação de David pendente

---

## 1. Astra no chat da Pandora One (tela 6.3)

- [x] ✅ Modo Astra chama Azure `gpt-6.3-astra` (Global Standard,
  pandora-astra-australiaeast, Responses API) via roteador com cota
  por usuário/plano + ledger; só o modo Astra queima cota Astra.
  Prova PT 43 tokens, EN 40 tokens, sem fallback.
- [x] ✅ Fallback local honesto provado (rotulado local, nunca Astra).
- [x] ✅ Identidade corrigida após teste de David 22:38: Astra se apresenta
  como Astra 6.3, não nega o modelo (prova 441 tokens). Causa: a chamada
  dele já era Azure (739 tokens); o system prompt compartilhado fazia negar.
- [x] ✅ Rodapé dinâmico: "Processamento Azure GPT-6.3 Astra" no modo Astra
  (EN idem), atualizado continuamente; status Bedrock corrigido p/ Azure.
  👁 visual na tela dele.
- [ ] 🟡 Streaming token a token incremental: não provado; resposta chega
  inteira via Responses API e sai pelo on_chunk existente.
- [ ] 👁 Badge/aparência do modo 6.3 na tela — homologação de David.
- [ ] 🟡 Preço oficial GPT-6.3 sem linha publicada; ledger usa estimativa
  configurável US$ 9/US$ 45 por 1M tokens. Custos citados são estimados.

## 2. OpenHands com Astra

- [x] ✅ Programando com Astra: prova simples (soma, 232 tokens, ZIP +
  Meus Projetos) e bloqueio de cota provado sem chamar Azure.
- [x] ✅ Tarefa complexa FREE (clientes/financeiro): teto de saída subiu
  p/ 6.000 tokens nos modos openhands/video_director; prova 4.869 tokens,
  5 testes OK, ZIP, .exe 11,28 MB Defender clean/smoke OK.
- [x] ✅ Geração iterativa multi-etapa (plano → 1 arquivo/chamada com
  checkpoint → testes → reparo), job assíncrono 202 + progresso persistido
  com polling. Prova mesmo prompt gaia-tax-auditor-desktop: 9 chamadas,
  36.116 tokens (~US$ 1,25 est.), cota exatamente 1, ZIP + .exe 12,15 MB.
- [x] ✅ Cota conta tarefa concluída, não chamada interna; falha de serviço
  estorna (quota_refunded) — provado; estorno retroativo devolveu a cota
  de David de 10/10 para 6/10.
- [x] ✅ Erros PT/EN com causa + próximo passo (cota, truncamento, A10
  indisponível, 503) — nunca só "falha".
- [x] ✅ Barra de progresso no detalhe (progress_pct, etapa, tempo, PT/EN);
  prova 42% "Gerando arquivo 5/8". Selo FAILED com .exe pronto corrigido
  (status efetivo + backfill de 13 tarefas).
- [ ] ⛔ ERP GAIA gerado (run 20261222T034111Z-92b151): sem usuário/senha
  padrão nem tela de primeiro acesso — defeito do programa gerado.
  Correção necessária: primeiro acesso na interface ou padrão no README.
- [ ] 👁 Reteste de David: tarefa complexa gerando programa + .exe sem
  erro genérico, progresso e selo na tela.

## 3. Vídeo dirigido pelo Astra + avatar + voz

- [x] ✅ Diretor Astra (roteiro/storyboard/legendas) + render A10 + revisão:
  vídeo 9:16 1080x1920, 20,1s, voz pt-BR, SHA/ffprobe conferidos,
  Meus Projetos. Render ~R$ 0,19 (21s a ~R$ 32,62/h).
- [x] ✅ GPU de verdade no encode: h264_nvenc (FFmpeg 7.1.1 lado a lado;
  driver 596.86 é o suportado na família NVads A10 v5). Bench NVENC 3,51s.
- [x] ✅ Avatar neural Wav2Lip+GAN CUDA na A10 (modelo permanente no F:,
  SHA conferido): prova standalone 218 frames, GPU pico 5–22%, VRAM
  1.963 MiB; vídeo ponta a ponta roteiro longo 35,0s, 720x1280,
  avatar_engine=wav2lip-gan-cuda-a10, legendas, capa, S3, Meus Projetos.
  MuseTalk 1.5 inviável no ambiente (Python 3.10/mmcv) — registrado.
- [x] ✅ Roteiro longo sem erro 400: aceita 5–12.000 caracteres (antes
  >800 = 400); erro só vazio/curto/gigante com causa PT/EN; falha de
  render estorna cota (provado 3 runs com VM desligada, 0 consumidas).
- [x] ✅ Voz EN corrigida e provada no serviço: EN kokoro-enus-af_heart,
  PT kokoro-ptbr-pf_dora (antes EN saía com voz PT). 👁 auditiva de David.
- [x] ✅ Voz ao vivo modo astra_voice (transcrição → Astra → TTS) aplicado;
  👁 homologação visual/auditiva pendente.
- [x] ✅ Vídeo pela ferramenta do chat: run dedicado 19,5s, 1080x1920,
  voz pt-BR, legendas, avatar Wav2Lip, Meus Projetos.
- [ ] 👁 Qualidade visual do avatar/lip sync, player embutido em
  Meus Projetos/área do cliente — julgamento de David, não declarado pronto.
- [ ] 🟡 Vídeo comercial 40s calmo: gerado p/ aprovação (plano de ação);
  publicação só com aprovação de David — sem registro de publicação.

## 4. Imagem na GPU

- [x] ✅ SDXL base 1.0 fp16 CUDA na A10 (modelo no F:), fila serializada,
  cota 1/imagem concluída com estorno, ledger, Meus Projetos, PT/EN.
  Prova 1024x1024, geração 4,79s, GPU pico 97%, VRAM 14.937 MiB.
- [x] ✅ Imagem pela ferramenta do chat Astra: prova passed, SDXL CUDA ready.
- [ ] ⛔ FLUX.1-schnell: repo gated no Hugging Face, 401 sem aceite de
  licença/autenticação. SDXL é a alternativa provada em uso.

## 5. Anexo, câmera e ferramentas no chat Astra

- [x] ✅ Anexo analisado de verdade: vídeo → até 6 frames + transcrição;
  documento (txt/md/csv/json/pdf/docx/xlsx/pptx) → texto extraído;
  imagem ≤25 MB, áudio/documento ≤100 MB, vídeo ≤500 MB na análise;
  upload comum até 200 MB. Prova: vídeo vermelho→azul descrito por
  trecho (2.492 tokens entrada). Causa raiz era anexo ignorado em silêncio.
- [x] ✅ Imagem anexada vira input_image (prova: texto/cores descritos);
  áudio anexado transcrito e entendido pelo Astra (prova registrada).
- [x] ✅ Câmera ao vivo no chat: botão abre getUserMedia só com clique,
  indicador "● Câmera ligada", Parar/X/Esc encerram tracks, nada enviado
  sem ação explícita; frame → Astra (prova frame vermelho: "Vermelho.").
  Painel no canto sem escurecer o chat, erro PT/EN com próximo passo,
  fallback foto/anexo. 👁 câmera real na tela de David.
- [x] ✅ Ferramentas no chat ("faça um vídeo/imagem/jogo/programa/
  documento") → runner/worker A10, progresso real por polling, entrega
  em Meus Projetos, cota com estorno. Provas imagem e vídeo acima;
  jogo/programa/documento pelo mesmo caminho, sem prova dedicada citada.

## 6. Executável real Windows / Mobile / macOS

- [x] ✅ Windows .exe real compilado na A10 (várias provas: 10,35 MB,
  11,28 MB e 12,15 MB; Defender clean, smoke OK sem Python, download).
- [x] ✅ Mobile: PWA instalável completa provada (index/manifest/sw/ícone).
  🟡 Limite honesto: APK assinado de loja exige conta/assinatura do dev.
- [x] ✅ macOS: bundle .app (Contents/MacOS + Info.plist) provado.
  🟡 Limite honesto: assinatura/notarização exige conta Apple Developer.
- [x] ✅ UI ui7 (ordem 05:15): botões executáveis saíram do chat e foram
  p/ tela detalhe do projeto OpenHands/Meus Projetos (seletor
  Windows/Mobile/macOS + "⚙ Gerar executável"), downloads .exe/ZIP
  existentes intocados. 👁 visual desktop/mobile.
- [ ] 👁 David baixar/abrir um .exe gerado e confirmar na máquina dele.

## 7. UI mobile e Google

- [x] ✅ ui6: barra Câmera/Executável servida de verdade (causa era rota
  404 do astra-tools.js), relocada p/ composer, acabamento premium
  mantendo identidade, light mode, foco visível.
- [x] ✅ Mobile: chat/composer/barra visíveis, sidebar fechada sem cobrir,
  overflow-x contido; OpenHands grids responsivos sem vazar; ui7 wrap
  100%, alvos ≥44px. Prova é HTML servido (200 + marcadores).
- [ ] 👁 Homologação visual desktop E mobile de David (ui6/ui7) pendente.
- [x] ✅ Google duplicado resolvido na raiz: único sistema = slot GIS
  oficial (cliente/cadastro), botão estático e gx-google-btn removidos;
  prova externa 200, uma área Google. 👁 visual (cache pode segurar JS
  antigo; recarregar forçado).

## 8. Prospecção / Mautic / bounce

- [x] ✅ Diagnóstico com causa raiz: captação roda (timers ativos, ciclos
  46–69), gargalo é e-mail utilizável (só 55 leads não-opt-out com e-mail
  no início; base 9.141 leads, 8.101 opt-out) → drafts 0 → envio 0.
- [x] ✅ Mautic público de verdade: descadastro e pixel HTTPS 200 de fora
  (antes links 127.0.0.1), site_url/trusted_proxies/rotas corrigidos.
- [x] ✅ Automação dentro do sistema Gaia: feeder horário com
  enriquecimento contínuo via CNPJ público (BrasilAPI/publica.cnpj.ws),
  validação MX, supressão/opt-out, templates PT/EN com destaque Astra
  6.3 e preços canônicos, métricas diárias. Com e-mail utilizável
  55→66→71; Mautic leads com e-mail 8→23.
- [x] ✅ Envio real Mautic dentro do limite Azure (30/min, 100/hora):
  19 enviados no dia, aberturas 1→3, cliques 0, descadastro 1.
- [x] ✅ Agente Astra dedicado de prospecção 24h (separado de
  chat/OpenHands, timer horário): score de leads, variantes PT/EN draft,
  recomendações, custo por ciclo registrado. Prova final: 39 leads
  scored, 6 variantes, 8 recomendações, US$ 0,298 no ciclo; teto
  configurável 60 mil tokens/dia ≈ até ~US$ 1,50/dia (cota interna do
  agente, não trava global).
- [x] ✅ Prévia HTML Astra PT enviada e confirmada na caixa de David
  03:11; arquivos PT/EN na pasta.
- [ ] 🟡 Bounce: auditoria Gmail 72 bounces/7d (~48% dos envios recentes),
  131 falhas duras/60d → 124 endereços extraídos p/ supressão; script
  variant-bounce pronto (variante ativa no template 1 + 124 hashes).
  ⛔ Deploy bloqueado: slot único da ponte AWS ocupado por outra frente
  (2 tentativas em fila). Supressão automática ainda NÃO ativa.
- [ ] 🟡 Yield de enriquecimento baixo (6/240 via CNPJ); busca web B2B
  bloqueada p/ IP do servidor (Bing casca JS, DuckDuckGo bloqueia,
  Brave 429); querido_diario sem resposta útil; inbound sem linhas novas.
  Captação segue por PNCP/OSM/Apontador/entidades/GitHub/HN/global.
- [ ] 🟡 Variantes Astra ficam draft; ligar vencedora ao template exige
  métrica abertura/clique (script pronto, deploy bloqueado acima).
- [ ] 🟡 Respostas/clientes capturados: sem registro confiável (0 cliques,
  aberturas 3); clientes pagantes via prospecção: não registrado.

## 9. Ponte Azure v5/v6 e orçamento Azure

- [x] ✅ Ponte v5 provada (plano de ação 03:42): recursos, custos,
  orçamentos (leitura), rede, e-mail, Quantum. Operações em lista
  fechada auditável, sem segredo no código/pacote.
- [ ] 🟡 Orçamento Azure: `budgets_list` lê orçamentos/alertas/gasto;
  `budget_upsert` (criar/atualizar orçamento mensal com alertas por
  e-mail, só alerta, não desliga nada) está documentado e NÃO executado
  — usar só por ordem de David. Nenhum valor de orçamento criado consta
  nos relatórios.
- [ ] ⛔ Ponte v6 modelos: causa provada (lista subscription-level vem
  vazia p/ contas Foundry AIServices; são 3 contas: brazilsouth, eastus,
  australiaeast). Pacote muse-bridge-v6-src.zip pronto e compilado;
  publicação pendente no Centro de Implantação pelo navegador (agente
  principal). Depois provar health 2026-12-22.6, models_accounts (=3),
  models_deployments (gpt-6.3-astra/gpt-4o), models_quotas, vm_status.
- [ ] 🟡 Identidade gerenciada da Function segue Owner na assinatura
  (mais ampla que a lista fechada); estreitar só com aprovação + reteste.
- [ ] 🟡 Quantum: só leitura; nenhum job enviado (exige ordem expressa);
  data plane pode dar 401/403 por papel de dados — registrar, não conceder.

## 10. Vídeos sociais / grupos tech IA

- [ ] 🟡 Campanhas de redes sociais do Astra: publicar só com aprovação
  de David (plano de ação). Vídeo comercial 40s calmo aguardando
  aprovação. **Nenhuma publicação em rede social ou grupo tech IA consta
  nos relatórios da noite** — sem registro de post, grupo ou métrica.

## 11. GitHub, backup F: e replicação Azure

- [x] ✅ GitHub sincronizado sem merge: commit b3b216a no branch
  feat/gaia-lote-execucao-20261220 (11 arquivos, scan de segredo limpo)
  via conector oficial com card; token direto 403 confirmado.
- [ ] 🟡 Patches posteriores ao commit (chat ampliado/anexo, ui6, ui7,
  variant-bounce) prontos localmente, aguardando caminho com card —
  repo ainda NÃO contém tudo que está em produção. Sem merge sem David.
- [x] ✅ Backup completo no F: permanente: 37,56 GB, 175.761 arquivos,
  GPG, SHA-256 conferido no F: igual à origem, manifest + runbook,
  S3 temporário apagado, restauração isolada dos dumps provada.
- [x] ✅ Backup atualizado no F:: 5,41 GB, 165.426 arquivos, SHA conferido,
  dumps PostgreSQL+MariaDB, usuários preservados (public.users=9).
  🟡 É anterior a ui6/ui7/chat ampliado — próximo backup deve incluí-los.
- [x] ✅ Runbook de replicação Azure (WSL/VM Linux, dumps, modelos do
  completo, DNS/webhooks só com ordem) no F: e no repo.
- [ ] 🟡 Réplica Azure não executada (é runbook p/ se AWS cair); restauração
  em máquina limpa ponta a ponta não provada.
- [ ] 👁 Chave privada GPG fora de GitHub/F:: David precisa cópia
  independente em cofre — sem ela o backup não abre.
- [ ] 🟡 Dump diário automático: só se David ordenar agendar. Regra
  registrada: toda mudança termina com commit + backup F: + hash.

## 12. VM Azure — ligar só p/ testar, desligar ao final

- [x] ✅ Regra aplicada nas provas: VM desligada/desalocada e confirmada
  `VM deallocated` às 03:14 (avatar/voz) e às 04:58 -03 (chat ampliado).
  Custo referência: ~R$ 32,62/h ligada + ~R$ 37/dia discos/IP.
- [ ] 🟡 **Estado final da VM não confirmado nos relatórios**: no backup
  ela foi mantida ligada (frentes chat/anexo ativas, "desligar quando
  fecharem"); ui6/ui7 não precisaram ligar. Falta confirmar vm_status e
  desligar/desalocar ao fechar as frentes, pela regra de David.

---

## Resumo aritmético do checklist

- Frentes: 12. Itens: 66 no total —
  ✅ provados: 42 · 🟡 parciais: 15 · ⛔ bloqueados: 3
  (FLUX gated 401, ERP sem primeiro acesso, publicação da ponte v6;
  o deploy variant-bounce também está travado no slot da ponte, dentro
  de item 🟡) · 👁 homologação de David como estado principal: 6 itens,
  e aparece ainda dentro de vários ✅/🟡 (visual/auditiva/câmera/mobile/
  Google/.exe/chave GPG).
- Nada publicado em rede social, nenhum orçamento Azure criado, nenhuma
  cobrança real, nenhum merge — tudo aguardando palavra de David onde cabe.
- Próximos passos exatos: (1) David homologa telas/câmera/mobile/vídeo/voz;
  (2) publicar ponte v6 e provar modelos; (3) rodar variant-bounce quando
  o slot liberar; (4) commit dos patches ui6/ui7/chat + novo backup F:;
  (5) confirmar e desligar a VM ao final.

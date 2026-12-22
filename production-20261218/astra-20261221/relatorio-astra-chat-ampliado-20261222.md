# Chat Astra ampliado — câmera, executável, ferramentas e anexo — 2026-12-22

Autorização: David 03:15 -03 (câmera, botão executável Windows/Mobile/macOS,
ferramentas no chat usando Azure A10), 04:24–04:25 -03 (anexo vídeo recusado,
rodapé "Processamento local", limite de anexo). Backup antes:
`/root/backup-astra-chat-20261222T063513Z` e `/root/backup-anexo-astra-*`.
Sem merge, sem cobrança real, aparência preservada, cotas/ledger existentes.

## 1. Câmera ao vivo no chat Astra
- `astra-tools.js` (novo, servido na Pandora One): botão 📷 Câmera abre
  `getUserMedia` só com clique do usuário, indicador "● Câmera ligada",
  botão Parar encerra os tracks, nada é enviado sem ação explícita.
- Frame capturado vai para `POST /v1/astra/camera` → `input_image` no
  GPT-6.3 Astra (Azure), resposta em texto + voz (speechSynthesis PT/EN).
- Prova (mesmo caminho de código, frame vermelho): Azure `gpt-6.3-astra`
  respondeu "Vermelho." (24 tokens entrada, 8 saída). Homologação na tela
  com a câmera real é de David.

## 2. Botão Executável no chat Astra
- Botão ⬇ Executável + seletor Windows .exe / Mobile / macOS no chat;
  descreve o programa, toca, gera com progresso e entrega em Meus Projetos.
- Windows: compilação .exe real na Azure A10. Prova run
  `20261222T063805Z-872ee2` passed/ready, exe disponível 10.349.889 bytes.
- Mobile: PWA instalável completa (index.html, manifest, sw.js, ícone,
  README). Prova `20261222T063845Z-7a19a1` passed. Limite honesto: APK
  assinado de loja exige conta/assinatura do desenvolvedor.
- macOS: bundle `Ola.app/Contents/MacOS/ola` + Info.plist + README. Prova
  `20261222T064145Z-50ec3f` passed. Limite honesto: assinatura/notarização
  Apple exige conta Apple Developer.

## 3. Ferramentas no chat (pedir faz)
- Intenção detectada no módulo Astra: "faça um vídeo/imagem/jogo/programa/
  documento" → `POST /v1/astra/tool` → runner/worker Azure A10, progresso
  real por polling, entrega em Meus Projetos, cota por plano com estorno
  em falha (runner existente).
- Imagem prova: `20261222T064325Z-imgb54e` passed, SDXL CUDA A10 ready.
- Vídeo prova dedicada: run `20261222T075650Z-vid-22e72` passed/ready,
  MP4 9:16 1080x1920, 19,5s, 1.970.736 bytes, voz pt-BR, legendas,
  avatar `wav2lip-gan-cuda-a10`, disponível em Meus Projetos.
- VM desligada/desalocada pela ponte e confirmada `VM deallocated` às
  04:58 -03, depois das provas.

## 4. Anexo analisado de verdade + limite maior
- Causa raiz da recusa: `_astra_attachment_parts` só tratava imagem/áudio e
  ignorava vídeo/documento em silêncio — o Astra não recebia o anexo.
- Correção: vídeo → até 6 frames cronológicos (ffmpeg) + transcrição do
  áudio; documento (txt/md/csv/json/pdf/docx/xlsx/pptx) → texto extraído;
  imagem até 25 MB, áudio/documento até 100 MB, vídeo até 500 MB na análise;
  limites de upload comuns elevados para 200 MB; `accept` liberado para
  imagem/vídeo/áudio/documento; instrução anti-recusa com o conteúdo real.
- Prova: vídeo anexo vermelho→azul (6s) gerou 7 parts (6 frames +
  transcrição) e o Astra descreveu: "Vermelho (0–3s), Azul (3–6s),
  transição direta" (2.492 tokens entrada, 50 saída, Azure).
- Incidente no caminho: primeira versão do patch tinha erro de sintaxe e o
  deploy parou no compile antes do restart (serviço seguiu no ar, home
  200); corrigido e redeployado com COMPILE_OK, home/Pandora 200.

## 5. Rodapé/status
- No módulo Astra o `processing-label` passa a mostrar "Processamento
  Azure GPT-6.3 Astra" (EN: "Azure GPT-6.3 Astra processing"), atualizado
  continuamente pelo `astra-tools.js`. Homologação visual é de David.

## Custos e VM
- VM ligada só para provas e desligada depois, pela regra de David
  (02:36 -03). Provas duplicadas por disputa do slot da ponte AWS
  consumiram tarefas do usuário de prova studio (15 tarefas, ~78,7 mil
  tokens Astra no fechamento parcial) — registrado com honestidade.
- Pendência repo: patches prontos para commit no branch
  `feat/gaia-lote-execucao-20261220` (`patch_astra_chat_ampliado.py`,
  `patch_anexo_astra.py`, `astra-tools.js`); escrita direta conhecida com
  403/card de David. Sem merge.

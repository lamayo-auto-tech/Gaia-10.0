# Avatar neural GPU + voz EN + roteiro longo — 2026-12-22

Autorização: David 02:13 -03 "prossiga com tudo"; 02:21 -03 print do erro 400
em vídeo com roteiro longo. Backup antes do deploy Pandora:
`/root/backup-avatar-voz-20261222T053901Z`. Sem merge, sem cobrança real,
cotas canônicas intactas.

## 1. Vídeo roteiro longo 400 — CORRIGIDO E PROVADO (aceite/estorno)
- Causa raiz: `app.py` rejeitava prompt > 800 caracteres com
  `400 prompt_invalid`; a UI mapeava para "falha ao gerar o programa".
- Correção: aceita 5–12.000 caracteres; Astra diretor estrutura/resume em
  cenas (spoken 25–45 palavras + storyboard, já existente e agora alcançável
  com roteiro longo); fallback de narração limitado a 60/90 palavras.
- Erro só para vazio/curto/gigante: `video_script_invalid` com causa e
  próximo passo PT/EN falando de vídeo; UI OpenHands idem.
- Cota: vídeo conta tarefa concluída (`task_completed`); falha de render
  registra `task_failed_refunded` + `quota_refunded=true`, sem consumir cota.
- Prova: roteiro de 3.491 caracteres (3 cenas repetidas) aceito sem 400,
  runs `20261222T054045Z-vid-334b7`, `...054334Z-vid-56968`,
  `...054630Z-vid-4729b` (repetições por colisão no slot da ponte AWS).
  Diretor Astra estruturou storyboard nas 3 (1.054 tokens entrada +
  414–474 saída cada, US$ 0,028–0,031 cada, total ≈ US$ 0,087).
  Render falhou porque a VM estava desligada (connection timed out) e as 3
  fecharam `failed` com `quota_refunded=true`; uso do usuário de prova:
  0 tarefas consumidas. Vídeo gerado ponta a ponta depende de religar a VM.

## 2. Voz em inglês — CORRIGIDO E PROVADO
- Causa: frontend não enviava `lang` e `app.py` não repassava; voice_server
  já tinha af_heart/en-us, mas nunca recebia o idioma.
- Correção: UI envia `lang` (gaia-lang-v1), app.py repassa pt/en,
  fallback speechSynthesis com en-US/pt-BR.
- Prova no serviço: EN `kokoro-enus-af_heart` (47.164 chars b64),
  PT `kokoro-ptbr-pf_dora` (48.188 chars b64). Homologação auditiva: David.

## 3. Avatar neural na GPU — FINALIZADO E PROVADO ponta a ponta
- MuseTalk 1.5 avaliado: exige Python 3.10 + mmcv/MMLab, incompatível com o
  ambiente atual da VM (Python 3.12, torch 2.6 cu124). Alternativa viável
  mais forte instalada: **Wav2Lip+GAN CUDA**.
- Modelo em F: permanente: `F:\GaiaModels\Wav2Lip\wav2lip_gan.pth`
  (435.801.865 bytes, SHA-256
  ca9ab7b7b812c0e80a6e70a5977c545a1e8a365a6c49d5e533023c034d7ac3d8,
  confere com o Hugging Face Nekochu/Wav2Lip), código em
  `F:\GaiaModels\Wav2Lip\code`, librosa instalado.
- Retratos apresentadora/apresentador gerados por SDXL na A10 em
  `F:\GaiaModels\Wav2Lip\presenter_female.png` / `presenter_male.png`.
- Módulo `neural_avatar.py` (animate: mel + inferência CUDA em batch +
  métricas nvidia-smi) e patch do worker
  `patch_worker_avatar_neural.py` prontos: painel neural no lugar do desenho
  PIL, fallback rotulado `pil-drawn-fallback`, health `avatar_neural_ready`,
  retorno com `avatar_engine` + `neural_metrics`.
- Primeira prova standalone falhou por OpenCV 5.1 sem CascadeClassifier;
  módulo corrigido com fallback de caixa de rosto para retrato centrado.
- **Finalização 2026-12-22 02:54–03:14 -03** (regra de David 02:36: ligar
  só para testar, desligar depois): VM ligada pela ponte, patch aplicado
  no worker (`PATCH_WORKER_AVATAR_NEURAL_OK`, backup
  `worker_v2.py.bak-avatar-*`, py_compile OK), worker reiniciado,
  health 200 com `avatar_neural_ready=true`, `video_encoder=h264_nvenc`,
  A10-24Q driver 596.86.
- Correção extra: librosa novo exige keyword-only em `filters.mel`;
  `neural_avatar.py` ganhou wrapper de compatibilidade
  (SHA-256 `6ff2642efc4a83f36b64ce5af57ebc4061cadf23f732a3b97c6b1b9c332db853`,
  idêntico local e na VM).
- **Prova standalone CUDA:** `proof_neural.py` → 218 frames a 25 fps,
  GPU pico 5% (amostragem), VRAM pico 1.963 MiB, animate 6,2s,
  device NVIDIA A10-24Q, MP4 637.210 bytes, ffmpeg_rc 0.
- **Vídeo ponta a ponta com roteiro longo** (~3,4 mil caracteres, 4 cenas
  repetidas): run `20261222T060300Z-vid-b4be9`, status `passed`, stage
  `ready`, em Meus Projetos do usuário de prova (1 projeto listado).
  MP4 9:16 720x1280, 35,0s, 2.458.577 bytes, H.264+AAC, voz
  pt-BR-FranciscaNeural, legendas ligadas, capa JPG, arquivo no S3
  (`video_info.available=true`, SHA-256
  `9f4a1528354efec9516158a6edd50e4f69c13d8324849a8f3e9d3c93b8d9a04a`),
  player/download pela tela existente de Meus Projetos.
  `avatar_engine=wav2lip-gan-cuda-a10`; métricas neurais: 894 frames a
  24 fps, GPU pico 22%, VRAM pico 1.963 MiB, animate 3,31s.
  Diretor Astra: 1.114 tokens entrada + 700 saída, US$ 0,041526
  estimado. Cota FREE do usuário de prova: 0→1/10, restante 9,
  tokens 2.067 — tarefa concluída conta 1; falha continua com estorno
  (provado na seção 1). Render no worker: 24.789 ms.
  Home e Pandora One responderam 200 após a prova.
- **VM desligada/desalocada pela ponte ao fim** e confirmada
  `VM deallocated` às 03:14 -03. Homologação visual/auditiva: David.

## Repo
- Token direto deu 403 na escrita do repo Gaia-10.0 (conhecido). Patches
  prontos localmente para commit pelo conector GitHub oficial com card:
  `patch_video_longo_voz_en.py`, `patch_worker_avatar_neural.py`,
  `neural_avatar.py`. Sem merge.

# Repo + backup F: + replicação Azure — 22/12/2026 (ordem David 04:31 -03)

## GitHub sincronizado (sem merge)
- Token direto: 403 confirmado. Resolvido pelo conector oficial GitHub
  (card aprovado): push_files em lamayo-auto-tech/Gaia-10.0, branch
  feat/gaia-lote-execucao-20261220, commit
  b3b216ab517a6b5753b914b75365aecff9afcd84.
- 11 arquivos em production-20261218/astra-20261221/: patch_video_longo_voz_en,
  patch_worker_avatar_neural, neural_avatar, patch_google_raiz,
  patch_prospeccao_auto, astra_prospecting_agent, patch_astra_chat_ampliado,
  relatórios avatar/prospecção/Astra-prospecção, plano de ação.
- Scan de segredo nos patches: nenhum. Segredo/banco fora do GitHub.

## Backup atualizado no F: permanente
- F:\GaiaBackupAtualizado-20261222\gaia-atualizado-20261222T074043Z.tar.zst.gpg
- 5.408.033.239 bytes, 165.426 arquivos, SHA-256
  43efa7379f85bd7ba3f2881f4671a8527a6425696078ed86f0eb66c41b2c789c
  conferido no F: igual à origem Pandora 3.
- Conteúdo: /opt/gaia*, /opt/pandora-one, /var/lib/gaia*, /var/lib/pandora-one,
  /etc/pandora-one, nginx, systemd, dumps PostgreSQL (gaia_nemisis 32M,
  auth, restore, postgres) + MariaDB all 2,8M, contagem de usuários.
  Excluído: node_modules/.cache/logs/modelos Ollama (no completo anterior).
- MANIFEST.json + RESTORE-RUNBOOK.md na mesma pasta do F:.
- Completo anterior mantido: F:\GaiaBackupCompleto-20261222\ 37,6 GB c/ modelos.
- Criptografia GPG Gaia External Backup 20261220; chave privada fora de
  GitHub/F: — David precisa cópia independente em cofre.
- S3 temporário de transferência: bucket já inexistente na limpeza.

## Prova de restauração isolada
- Extração isolada dos dumps: PostgreSQL gaia_nemisis 81 CREATE TABLE,
  auth 6, MariaDB 316. Usuários preservados: public.users = 9 (só contagem).
- Runbook de replicação Azure no F: e no repo: WSL/VM Linux, restaurar
  dumps/código/systemd, modelos do completo, DNS/webhooks só com ordem.

## VM
- Já estava ligada por outras frentes; usada para gravar/conferir F: e
  mantida ligada (frentes chat/anexo ativas). Desligar quando frentes fecharem.

## Regra permanente registrada
Toda mudança termina: commit repo (sem merge sem David) + backup
criptografado atualizado no F: + manifest/hash. Usuários futuros entram
no próximo backup; dump diário automático só se David ordenar agendar.

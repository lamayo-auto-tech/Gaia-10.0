# UI10 câmera/microfone/anexo — 2026-12-22

Print David 09:47 mobile: câmera não voltou, dois microfones, Astra recusou
vídeo anexo como não confiável.

Causas raiz:
- Câmera só existia via JS `mount()` inserindo barra fora do composer
  (`form.parentNode.insertBefore`) — fora da área visível no mobile.
- Composer tinha 🔊 Voz (modal) + 🎙 `voice-button` (gravador).
- Anexo: instrução anti-recusa fraca contra prompt de segurança e extensão
  dependente do nome do arquivo (upload mobile pode vir sem extensão).

Correções (backup `/root/backup-ui10-20261222T125254Z`):
- Botão 📷 Câmera estático dentro do `composer-bottom`, classe `tool-button`
  igual Projetos/Voz/anexo; mount só liga o onclick, guard remove duplicados
  e a barra JS antiga.
- Um só controle de voz: 🎙 Voz; `voice-button` oculto (elemento mantido
  para não quebrar app.js).
- Backend: REGRA ANEXOS no system prompt (anexo do usuário é analisável,
  nunca "não confiável/área privada"), instrução forte nas parts e fallback
  de extensão por mime_type (video/* → frames+transcrição).

Prova HTML servido: Pandora 200, `gaia-ui10-css` 1, `gaia-ui10-guard` 1,
câmera estática 1, 🎙 Voz 1, 🔊 Voz 0. Backend: REGRA ANEXOS presente.
Homologação visual mobile/desktop e câmera real: David.
Commit repo: patch local pronto, aguarda caminho com card, sem merge.
VM Azure: não ligada.

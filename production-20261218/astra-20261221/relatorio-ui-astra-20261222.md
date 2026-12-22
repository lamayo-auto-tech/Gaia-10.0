# UI Astra/OpenHands — correção 2026-12-22 ui6

Causa raiz botões ausentes: HTML chamava `astra-tools.js` relativo/rota 404 e versão antiga; arquivo existia em `/opt/pandora-one/ui-v1/astra-tools.js`, mas não era servido nessa rota.

Correções deployadas com backup `/root/backup-ui-astra-*`:
- Barra estática Câmera/Executável/plataforma no HTML servido (`data-ui-version=20261222ui6`), JS inline versionado, sem Ctrl+F5; relocação para `.composer-bottom` junto anexo/voz/projetos.
- Acabamento premium mantendo identidade: pílulas douradas/escuras, foco visível, hover, light mode.
- Mobile: chat/composer/barra visíveis, sidebar fechada sem cobrir, overflow-x contido.
- OpenHands: grids `minmax(min(220px,100%),1fr)`, selects/inputs `min-width:0/max-width:100%/ellipsis`, labels quebram sem vazar.
- Câmera: painel canto inferior sem escurecer chat, X visível + Esc param tracks, erro PT/EN por causa com próximo passo, fallback foto/anexo, preview vídeo quando houver dispositivo.

Prova HTML servido: `20261222ui6` 1, `astra-cam-btn` 4, mensagem câmera PT presente, Pandora 200. Homologação visual desktop/mobile e câmera real é de David. VM Azure não precisou ligar. Repo: patches locais prontos; commit branch aguarda caminho com card (403 direto conhecido), sem merge.

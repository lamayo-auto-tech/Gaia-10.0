# Executável no detalhe OpenHands — ui7 2026-12-22

Ordem David 05:15: tirar botões executáveis mal posicionados e mandar para tela detalhe projeto OpenHands (print gaia-teste).

Deployado com backup `/root/backup-exe-detail-20261222T081646Z`:
- Barra estática Câmera/Executável/plataforma removida do HTML do chat; CSS `#astra-tools-bar{display:none}` impede recriação visual pelo JS antigo. Função textual no chat preservada.
- Na tela detalhe/Meus Projetos, junto à linha existente Baixar .exe/ZIP/Compartilhar/Gerar nova versão, injeção premium dourada: seletor Windows .exe/Mobile/macOS + botão “⚙ Gerar executável” + status, chamando `/v1/astra/tool` kind=executable com prompt do projeto e plataforma; sucesso volta para Meus Projetos.
- Downloads .exe/ZIP existentes intocados (openhands-ui.js sem alteração, 200).
- Mobile: wrap 100%, botão/seletor flexíveis min-height 44px, sem overflow.

Prova servido: Pandora 200, `oh-exe-detail-ui7` presente, `oh-exe-gen-btn` presente, barra estática ausente. Homologação visual desktop/mobile é de David. Commit repo: patch local pronto; escrita direta 403 conhecida, aguarda caminho com card, sem merge.

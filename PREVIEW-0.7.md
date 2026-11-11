# GAIA 0.7.0-dev.1 — pacote experimental

Esta prévia é incompleta e não substitui a distribuição histórica 0.5.0.
Não é release estável nem atualização automática. A missão integral 0.7 ainda
possui itens pendentes descritos em docs/retomada/MATRIZ-0.7.md.

- Arquivo: executavelgaia2.exe (objeto real distribuído via Git LFS).
- Versão interna: 0.7.0-dev.1; versão PE do instalador: 0.7.0.1.
- Origem: 82eeae1cdaa3bb7957b307c410dfe3d3e8bfa659.
- SHA-256: dd79f948931fb176c440319bf844f98d0647083a10ea8118bb443f5af0508c47.
- Tamanho: 154417573 bytes.
- Build: Linux, 11/11/2026; manifesto em executavelgaia2.exe.build.json.
- Sem assinatura digital; execução manual e atualização reais no Windows e
  análise antivírus não foram confirmadas. SmartScreen pode exibir editor desconhecido.
- Criado por David Cruner; esse nome não representa um editor digitalmente verificado.

O pacote inclui Electron, PostgreSQL e recursos do aplicativo. Não exige instalar
Node.js ou Docker separadamente. Testes locais de aplicação, migração, restauração,
permissões, limites e UI estão registrados em docs/retomada/VALIDACAO-0.7-dev.1.json.
O teste sustentado tem escopo e commit próprios em docs/retomada/CARGA-0.7-dev.1.json.
Isso não constitui homologação com provedores reais ou validação Windows.

Feche o GAIA antes de instalar. Preserve uma cópia recuperável dos seus dados.
Um banco migrado para 0009/0010 não deve ser aberto com o executável 0.5 antigo.
Google OAuth e homologação de Google/Meta continuam pendentes; TikTok/Spotify
permanecem indisponíveis para execução. Nenhum anúncio real foi enviado nos testes.

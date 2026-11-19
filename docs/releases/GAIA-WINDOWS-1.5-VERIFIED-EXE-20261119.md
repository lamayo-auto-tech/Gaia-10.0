# GAIA Windows 1.5.0: executável publicado e verificado

Data: 19/11/2026. Canal: Candidate de avaliação, sem pagamentos.

## Links e integridade

- Site permanente: https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/baixar.html
- EXE: https://xxd0pxdalras0ymh.public.blob.vercel-storage.com/gaia/windows/1.5.0/49abc33b7603ebbd/gaia-1.5.0-candidate-4acc0c40601c-windows-x64.exe?download=1
- Nome do EXE: gaia-1.5.0-candidate-4acc0c40601c-windows-x64.exe
- Bytes: 156887334
- SHA-256: 49abc33b7603ebbd32c9eb0df15cd5b8020d06f74978a7f4d4962a1e42ab5e8c
- Commit EXATO do binário: 4acc0c40601c502d97b6a6a235f4e1301342e95d

## Evidência

- Build Vercel dpl_EG9CQa1bKsA3DeKwYgSopRdn3J3Q: READY; Node 24, 48/48 testes unitários/contrato e montagem NSIS/LZMA concluídos.
- Upload multipart Vercel Blob e download integral verificado no próprio build: GAIA_INSTALLER_PUBLIC_GET_SHA256_PASS.
- Segundo download integral por HTTPS em sandbox independente: 156887334 bytes e SHA-256 idêntico. Formato reconhecido como instalador PE32 Windows/Nullsoft.
- O Wix publicou os arquivos da central de download, o manifesto e o link do EXE. Testes de segurança e versão do canal: 11/11 PASS com Node 24.
- Commits posteriores ao fonte do EXE alteraram apenas código de distribuição, site, scripts e documentação. Não são bytes adicionais no arquivo já publicado.

## Status e limitações

- Candidato sem assinatura Authenticode e sem execução em Windows nativo comprovada; falha histórica db_connect requer verificação prática.
- Pagamentos reais Stripe/Pix e ativação Premium DESABILITADOS neste EXE. É download de avaliação, não versão comercial aprovada.
- O binário completo está no Vercel Blob, não nos assets de GitHub Releases. O código-fonte, manifestos, testes e links estão versionados no repositório.
- A release 1.4.0 que ainda existe no GitHub Releases é histórica e não deve ser anunciada como última versão disponível.
- O endereço gaia-site-staging.onrender.com originalmente divulgado permanece suspenso por faturamento Render. O site Wix é separado e está operacional.

## Atualizações futuras

Manter a URL Wix /baixar.html. Para 1.6+, alterar o manifesto website/download-channel.json somente após build, upload e verificação integral do novo EXE. O canal comercial estável permanece bloqueado até testes nativos e assinatura digital.

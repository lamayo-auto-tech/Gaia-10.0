# Retomar GAIA1.4.0, Windows, AWS e assinatura web

O código está em `feature/gaia-0.7-reconstrucao`, no repositório `keday49c/Gaia-10.0`. A master contém código histórico e apenas o README é atualizado ali por autorização; não partir do código da master por engano. Consultar o HEAD remoto e [ESTADO-ATUAL.md](ESTADO-ATUAL.md) antes de alterar qualquer arquivo.

O código atual inclui os sete formatos nativos iniciais (Pinterest, Microsoft, Amazon, TikTok, Spotify, LinkedIn e Snapchat), recursos guiados, revisão/aprovação, publicação pausada, controles e reporting. Outros formatos/uploads e reconciliação ampliada continuam no roadmap. Meta/Google/IA/WhatsApp existentes devem ser preservados. [Escopo e fontes](../ads/REPORTING-NATIVO.md).

A assinatura confirmada pelo usuário é **R$79,90 por mês para a web**, incluindo gestão/publicação de anúncios. Windows mantém uso local sem assinatura nesta etapa. A verba de mídia é paga diretamente às redes, sem carteira ou Stripe Connect. A unidade desta implementação é workspace, informada antes do Checkout. Não ativar preços/cobranças live; o PDF exige sandbox/staging e aprovação explícita. [Operação Stripe](../billing/OPERACAO-STRIPE.md) · [Operação AWS](../operations-aws.md).

## Estado de entrega e verificações

O relatório atual é [VALIDACAO-1.4.0.json](../VALIDACAO-1.4.0.json). Os registros em `docs/ads/VALIDACAO-1.4.0.json` são históricos e estão marcados como suplantados. Não inferir disponibilidade do executável só porque um workflow antigo passou.

O candidato Windows do source `be2ebf0`, hash `2834faf65f9771a26f8fcb0d9dcec4cf815f83c9ef97d4e10e6c0e6bd4c44cb3`, foi retirado: os testes de instalação passaram, mas o arquivo continha scripts SQL convertidos para CRLF, incompatíveis com os checksums LF da1.3.1 publicada. **Não entregar esse arquivo.** A correção `9853718321508ed539070581be705cc6c9191774` fixa LF por atributos Git e verifica bytes do source/stage antes do NSIS. Os15 hashes publicados foram extraídos do instalador1.3.1 preservado e congelados em `tests/fixtures/released-1.3.1-migrations.json`.

Um ensaio PostgreSQL real migrou schema15 com esses hashes para17, fez backup criptografado e preservou login/campanha/orçamento/notas. Não reescrever checksums na base nem editar SQL histórico. O novo pacote precisa de execução Windows e inspeção do arquivo baixado: todas as17 migrações e o manifesto devem corresponder exatamente aos bytes Git/LF. Normalização textual é aceitável para comparar JavaScript, nunca para aprovar hashes de migração.

O usuário pediu inicialmente o executável apenas ao terminar tudo e depois solicitou explicitamente o link da **1.4.0**. Atender a entrega Windows assim que o pacote corrigido estiver validado, deixando explícitas as pendências AWS/Stripe. Não entregar um candidato conhecido como incompatível nem declarar o projeto inteiro concluído por publicar o instalador. A release Windows pode ser hospedada no GitHub; o repositório é privado e o usuário precisa entrar na conta para baixar.

## Conexões e ambiente

O usuário confirmou que Stripe e AWS Core aparecem conectados na interface, mas esses apps não expuseram qualquer ferramenta ao executor desta sessão. O runtime está saudável/unrestricted, sem outbound identity, variáveis ou secrets. Isso não prova falta de login das contas. Não pedir tags/login outra vez nem buscar credenciais em logs. Não solicitar chaves, cartões ou tokens pelo chat.

Em uma sessão com ferramentas AWS/Stripe disponíveis, preferir esses plugins, verificar identidade/conta/ambiente e executar os ensaios pendentes com recursos reais autorizados. A autorização para deploy AWS já foi dada; não pedir confirmação genérica novamente. Os scripts/infra estão prontos para revisão/execução com identidade válida. Stripe plugin conectado não significa que a aplicação de produção recebeu uma chave API: usar o canal seguro/Secrets Manager conforme o guia.

O ambiente Codex já foi publicado pelo usuário. Não reaplicar alterações antigas nem publicar novamente suas configurações. Publicação do ambiente não equivale a deploy da aplicação AWS.

## Prompt copiável

```text
Continue o GAIA em keday49c/Gaia-10.0, branch feature/gaia-0.7-reconstrucao.
Leia AGENTS.md, docs/continuidade/ESTADO-ATUAL.md, docs/VALIDACAO-1.4.0.json,
 docs/billing/OPERACAO-STRIPE.md e docs/operations-aws.md.
Confira o HEAD remoto e preserve o checkout existente e todos os dados.

Descubra as ferramentas Stripe/AWS Core disponíveis nesta nova sessão antes de
pedir informações. As contas apareciam conectadas, mas os tools não estavam expostos
na sessão anterior. Nunca peça segredos/cartões no chat e não simule deploy/pagamento.

Modelo aprovado: assinatura WEB mensal BRL7990 inclui ferramentas de anúncios.
Windows local sem assinatura nesta etapa; mídia paga às redes. Sem live até ensaio
Stripe test/staging e aprovação explícita. Não confundir pagamento com aprovação de anúncio.

Confira o estado atual do pacote Windows corrigido. Não entregar o candidato be2
hash2834faf6, retirado por CRLF/checksums. Source9853718 tem correção e testes de
upgrade15→17. Validar CI, bytes NSIS, PE/hash/proveniência e as17 migrações exatas
antes de disponibilizar o.exe/manifesto. O usuário pediu explicitamente o link1.4.0.

Continue deploy web e hospedagem AWS com identidade válida. Não declarar URL existente
sem aplicação/health/download integral verificados. Checkout/Portal/webhook devem
ser exercitados em Stripe test real; as fixtures automáticas não equivalem a esse ensaio.

Preserve RLS/RBAC, cofre, sessões, limites financeiros e recibos incertos.
Nunca repetir escrita remota incerta nem converter ausência de métricas em zero.
Não reescrever checksums de banco para tolerar um pacote com bytes diferentes.

Salve checkpoints/push na branch e confirme SHA com git ls-remote. Na master só README
está autorizado; não fazer merge de código ou force push. Não republicar o ambiente
Codex já publicado. Manter GAIA com versão convencional e mensagens claras.
```

# Retomar campanhas e dashboard unificado do GAIA

Documento de entrada para outro chat. O objetivo completo ainda está em implementação: a versão 1.1.1 contém as guardas iniciais de roteamento, mas não o dashboard ou os sete publicadores novos descritos no plano.

- Repositório: `keday49c/Gaia-10.0`.
- Branch de código: `feature/gaia-0.7-reconstrucao`.
- Baseline examinado pelo plano original: `bd17bafb7273c82aff2c39fe41f6a4d108640277`.
- A master tem README atualizado e código histórico; não partir de seu código por engano.
- Plano completo: [PLANO-OPERACAO-UNIFICADA-ADS.md](../planejamento/PLANO-OPERACAO-UNIFICADA-ADS.md).
- Estado e histórico: [ESTADO-ATUAL.md](ESTADO-ATUAL.md).
- Executável disponível: [GAIA 1.1.1](https://github.com/keday49c/Gaia-10.0/blob/5a96fb20b897d4f57f93416b08f8b56ce23934a3/gaia-1.1.1-windows-x64.exe). Ele entrega a primeira fatia do núcleo, não a implementação completa do plano.

## Prompt copiável para o novo chat

```text
Continue o GAIA no repositório keday49c/Gaia-10.0, branch feature/gaia-0.7-reconstrucao.
Leia AGENTS.md, docs/continuidade/ESTADO-ATUAL.md e
 docs/planejamento/PLANO-OPERACAO-UNIFICADA-ADS.md antes de alterar o código.
Confira o HEAD remoto, preserve alterações e use o checkout isolado existente.

Objetivo: criar/publicar/operar campanhas reais nas redes suportadas e oferecer
um dashboard unificado de campanhas, ações, métricas e gastos observados,
incluindo campanhas externas das contas autorizadas. Leitura não autoriza adoção/escrita.
Cada usuário configura as próprias credenciais. Não solicite a conta pessoal
ou segredos do mantenedor e não bloqueie desenvolvimento offline por sua ausência.
Nenhuma conexão, campanha, métrica, gasto ou confirmação pode ser simulada no produto.
Fixtures só nos testes; informe a falta de evidência real sem prometer homologação.

Desde a 1.1.0 há sete conectores de consulta de contas; a 1.1.1 acrescenta guardas de roteamento. Isso ainda não implementa
publicação/métricas nessas redes. Google/Meta têm caminhos existentes que devem
ser preservados e auditados. Não habilite capacidades apenas trocando enums/botões.

Leia também docs/planejamento/PROGRESSO-OPERACAO-ADS.md.
Revalide o inventário e execute o próximo item pendente, sem repetir os já concluídos.
Mantenha os IDs das tarefas, critérios de aceite e evidências por checkpoint.
Preserve dados/migrations antigas, RLS/RBAC, cofre, limites e reservas incertas.
Não repita uma escrita remota incerta. Não confunda orçamento com gasto reportado.
Dados atrasados/incompletos devem ser explícitos; nenhuma promessa falsa de tempo real.

Mantenha a marca GAIA, mensagens claras e detalhes técnicos no suporte.
Atualize continuidade e README a cada entrega, publique checkpoints na branch de
trabalho e confira cada SHA com git ls-remote. Na master, só README está autorizado;
não faça merge do código da aplicação, force push ou reset destrutivo.

Implemente uma fatia verificável por vez, começando pelos fundamentos necessários
à operação por destino e à proveniência das métricas. Salve testes úteis, documentos,
manifestos e origem do instalador. Não declare concluída uma função sem evidência.
```

Não colar valores de tokens ou credenciais nesse prompt. Se o ambiente estiver suspenso, reativá-lo antes de inferir que arquivos foram perdidos. Processos não são garantidos após restauração; seguir os scripts e verificações do plano.

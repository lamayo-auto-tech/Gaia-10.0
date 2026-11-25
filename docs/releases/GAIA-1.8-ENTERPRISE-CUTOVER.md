# GAIA 1.8 — Transição controlada para GitHub Enterprise

Data da inspeção: 25/11/2026. Nenhuma transferência ou mudança de produção autorizada por este documento.

## Inventário confirmado

- Origem privada: keday49c/Gaia-10.0, ID 1084513658, branch padrão master.
- Destino pretendido: lamayo-auto-tech/Gaia-10.0. A instalação do conector ChatGPT/Codex da organização foi confirmada; ainda não há repositórios acessíveis nessa instalação.
- 27 branches e 12 pull requests abertos no inventário anterior.
- Candidato atual: fix/gaia-18-windows-smoke-isolation-20261124, commit d75266741f697933c9c8755b4c9c9ef33d2d4f34 antes deste documento.
- CodeBuild Ohio: gaia-18-web-image-ohio e gaia-18-windows-candidate-ohio.
- CodeBuild Virgínia: gaia-18-windows-candidate.
- As duas conexões usadas pelos projetos atuais estão AVAILABLE. Manter ambas intactas.
- Conexão adicional em Ohio: gaia18-github-source-relink, PENDING, não usada por esses três projetos. Avaliar autorização para a organização, sem modificar as conexões existentes.

## Gates de transição

1. Proprietário confirma permissões de criação/transferência na organização e limites/faturamento do Enterprise. Não assumir que o trial resolve falhas de Actions.
2. Autorizar AWS Connector for GitHub para a organização na conexão pendente; conferir status AVAILABLE e acesso a um repositório de validação da organização. Criar repositório privado de validação apenas com autorização; não enviar segredos ou código produtivo para repositório público.
3. Inventariar referências ao proprietário anterior em workflows, políticas OIDC, templates de infraestrutura, CodeBuild, webhooks e integrações. Não copiar valores de secrets. Registrar branch/commit e artefatos conhecidos; manter backup Git seguro conforme política de retenção.
4. Confirmar que o destino está livre e que a organização preservará a visibilidade privada. Operador autorizado efetua a transferência na interface GitHub somente após os gates anteriores. Não criar repositório com o nome de destino antes da transferência.
5. Comparar ID do repositório, branches, tags, commits e pull requests. Confirmar acesso do conector e configurações de segurança. Verificar escopo das credenciais, GitHub Actions e eventuais políticas da organização.
6. Atualizar referências de origem de CodeBuild e autorizações de conexão somente após validar acesso à nova origem. Se houver OIDC, limitar a confiança ao novo repositório e ambiente/branch autorizados; não usar curingas amplos. Validar com build candidato fixado em SHA.
7. Exigir testes de Windows e backend, assinatura digital, verificação de artefatos e homologação; não liberar cobranças ou promover a produção por causa da transferência.

## Bloqueios independentes

Roles administrativas RDS, migrações, integração SES, segurança da imagem, homologação Stripe e domínio não são resolvidos pelo plano Enterprise. Nenhuma mudança em PostgreSQL, DNS ou Stripe deve ocorrer como efeito da transferência.

## Referências oficiais

- https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository
- https://docs.aws.amazon.com/dtconsole/latest/userguide/welcome-connections-how-it-works-github-organizations.html
- https://docs.aws.amazon.com/codebuild/latest/userguide/connections-github-app.html

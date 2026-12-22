# Replicar Gaia na Azure se AWS cair — runbook 22/12/2026

Ordem de David 04:31 -03: repo sempre atualizado; backup no F:; replicar tudo
na máquina Azure incluindo usuários atuais e futuros.

## Fontes
1. Código: GitHub lamayo-auto-tech/Gaia-10.0, branch
   feat/gaia-lote-execucao-20261220 (commit b3b216a em 22/12), patches em
   production-20261218/astra-20261221/.
2. Backup atualizado F:\GaiaBackupAtualizado-20261222\
   gaia-atualizado-20261222T074043Z.tar.zst.gpg (5.408.033.239 bytes,
   SHA-256 43efa737...c789c, 165.426 arquivos): código/config/dados,
   dumps PostgreSQL+MariaDB, usuários (public.users=9 na contagem).
3. Backup completo anterior F:\GaiaBackupCompleto-20261222\ (37,6 GB,
   inclui modelos Ollama) para modelos/pesos.
4. Chave privada GPG: fora do GitHub e do F:; sem ela backup não abre.
   David deve manter cópia independente em cofre/gerenciador.

## Réplica na Azure (vm-a10-david, Windows Server 2025, F: permanente)
1. Ligar VM; nunca usar D: temporário como destino final.
2. Instalar WSL2/Ubuntu ou VM Linux Azure separada se WSL indisponível;
   PostgreSQL, MariaDB, nginx, Python, Node, Ollama.
3. Descriptografar backup com chave privada; conferir SHA-256 antes.
4. Extrair tar em /opt, /var/lib, /etc conforme caminhos originais;
   restaurar dumps: psql < pg-*.sql; mysql < mariadb-all.sql.
5. Modelos Ollama do backup completo anterior ou baixar de novo.
6. systemd units de /etc/systemd/system; ajustar IPs/paths Windows->Linux.
7. Segredos de ambiente vêm do backup criptografado, nunca do GitHub.
8. DNS lamayoai.com: apontar gaia para IP Azure só com ordem de David;
   Mercado Pago/Stripe webhooks reapontar e testar sem cobrança real.
9. Validar: home, login, usuários/contagem, planos/cotas, OpenHands,
   Astra API (independe da VM), Mautic descadastro público.
10. Usuários futuros: rotina de backup atualizado a cada frente fechada
    (repo + F:) mantém réplica corrente; agendar dump diário se David ordenar.

## Regra permanente
Toda mudança termina com: commit no repo (sem merge sem David) +
backup atualizado criptografado no F: + manifest/hash. Segredo e banco
nunca no GitHub.

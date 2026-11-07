# ADR 006 — métricas com origem e unidade explícitas

Estado: **arquitetura aprovada pelo usuário na Fase 3**; implementação por marcos. Este registro não comprova a entrega de todos os recursos propostos. Data: 06/11/2026.

## Contexto

Métricas de fontes diferentes não têm necessariamente a mesma definição de clique, conversão ou atribuição. A referência Spotify documenta unidades diferentes para budget e SPEND de relatório.

## Decisão proposta

Persistir origem, recurso, período/fuso, moeda/unidade, instante de coleta, definição/atribuição quando fornecida e disponibilidade. Representar ausente como ausente. Exibir totais por moeda e comparabilidade; não converter moeda, deduplicar conversões ou somar alcance de redes sem regra/evidência. Preservar dados existentes com metadados desconhecidos explicitamente.

## Alternativas e trade-offs

Normalização cega deixa dashboards fáceis, mas fabrica comparabilidade. Relatórios inteiramente separados perdem visão de conjunto. Modelo comum com proveniência suporta comparação limitada e explicações, com mais metadados e cuidados na UI/CSV.

## Validação e retorno seguro

Testar zero informado versus ausência, coleta parcial/vazia, moedas e unidades, períodos, arredondamento e falha de sincronização. Não transformar fixture em resultado de campanha. Desabilitar agregações novas preservando relatórios por origem e histórico.

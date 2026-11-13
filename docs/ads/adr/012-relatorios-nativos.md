# ADR012 — relatórios nativos assíncronos

Pedido de relatório é uma escrita, registrada no journal de intenções e recibos. O ID retornado é durável; URLs assinadas de download não são armazenadas, auditadas ou enviadas ao cliente. Poll/download não reenviam o pedido. Um pedido sem ACK permanece incerto, sem retry automático.

Migration0016 acrescenta agendamento e prazo de coleta aos jobs nativos. Um ticket reconhecido pode aguardar, retomar após lease expirado e ser consultado mesmo depois de expirar a confirmação original; cada leitura continua revalidando sessão, papel, destino, credencial e política. Nenhuma nova escrita é permitida com aprovação expirada. Prazo local de24h, máximo2880 consultas, espera progressiva30..300s. Pausa tem prioridade e coleta não ocupa a trava financeira do destino.

Downloads aceitam somente URLs HTTPS retornadas pelo provedor; resolvem e fixam IP público, conservam hostname/SNI e TLS, não seguem redirects nem enviam credenciais/cookies. O CONNECT usa o IP público fixado quando há proxy herdado. Limites explícitos de8MiB comprimidos/32MiB expandidos, parsing estrito e sem arquivos extraídos. Resultado parcial/corrompido não gera observação nem zeros.

Microsoft Reporting v13: CampaignPerformanceReportRequest Summary, uma campanha/conta, CSV2.0 em ZIP, ReturnOnlyCompleteData e janela histórica. Consulta Pending mantém fila; Success com URL nula confirma ausência documentada. CSV verifica IDs/moeda, inteiros e Spend exato convertido a micros; dados em UTC conforme guia oficial. Completude de coleta não significa gasto final faturado.

Restore mantém recibos e cancela fila/torna execução iniciada incerta; não retoma chamadas externas por restaurar um backup. Prefix15 recebe defaults dos novos campos. Fontes/hashes e casos positivos/negativos de worker/download/ZIP/CSV devem acompanhar a implementação antes de habilitar a capability.

# Aviso do Windows e assinatura

O aviso relatado pelo usuário foi **SmartScreen: aplicativo desconhecido/editor
não identificado**. Esse aviso, por si só, não informa uma detecção específica de
malware. Ele também não comprova que um arquivo está seguro.

O instalador 0.3 foi distribuído sem assinatura Authenticode. A identidade visual,
o campo de criador e o SHA-256 não constituem um editor verificado pelo Windows.
A nova identidade visual não é apresentada como correção do aviso.

## Assinatura opcional preparada no build

Com certificado de assinatura de código válido disponível no repositório pessoal
de certificados do Windows e o Windows SDK instalado:

1. Configure `GAIA_SIGN_CERT_SHA1` com a impressão digital pública do certificado.
2. Se necessário, configure `GAIA_SIGNTOOL` com o caminho de `signtool.exe`.
3. Execute `npm run desktop:build` no Windows. O build assina e verifica o
   `GAIA.exe` e o instalador com SHA-256 e carimbo de tempo antes do checksum final.

A chave privada permanece no armazenamento do certificado. Não há certificado
particular incluído no projeto nem assinatura fictícia. Sem essa configuração,
o build continua **não assinado**. O desinstalador gerado pelo NSIS também precisa
ser considerado no processo final de homologação da distribuição.

O nome de editor exibido pela assinatura depende do certificado emitido. Mesmo
um aplicativo assinado pode depender de reputação para deixar de exibir avisos.
Não desative o Defender ou o SmartScreen para testar a aplicação. Se surgir uma
detecção com nome específico de ameaça, preserve o arquivo em quarentena e o
nome da detecção para análise; não suponha que seja falso positivo.

Não houve consulta a múltiplos mecanismos antivírus nem envio do executável a
serviços de terceiros nesta sessão. Verificação de dependências, hashes, CRC e
payload não equivale a uma análise antimalware ou certificação de segurança.

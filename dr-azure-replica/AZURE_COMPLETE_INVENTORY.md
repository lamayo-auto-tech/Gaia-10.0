# Inventário Completo Azure — GAIA NEMISIS / Pandora One / Mautic

**Data de referência:** 2026-12-20  
**Assinatura Azure:** `270259ad-aac5-4d76-9ddc-a44bd316606d`  
**Política Operacional (Ordem explícita do David):** Máquina `vm-a10-david` ligada **24/7**, sem auto-shutdown, sem desligamento por ociosidade e sem travas globais de custo.

## 1. Motor GPU 24/7 (`RG-VM-A10-DAVID`)
| Recurso | Especificação | Estado Verificado |
|---|---|---|
| VM | `vm-a10-david` (`Standard_NV36ads_A10_v5`) | **VM running (24/7)** · IP público `40.117.141.103` |
| GPU | `NVIDIA A10-24Q` (24.512 MiB VRAM · Driver `596.86`) | Ativa |
| Auto-Shutdown | Schedules = **0** (deletado) | Removido permanentemente |
| Armazenamento | ~2,5 TB livres (discos `C:\`, `D:\`, `F:\`) | Operacional + pasta de réplica DR `D:\GaiaDRBackups\` |
| Serviço Worker | `GaiaA10Worker` (`C:\GaiaA10Worker\worker_v2.py` — v2.5) | Porta `8787`, autenticação por Bearer/Header token + firewall restrito à Pandora 3 (`35.174.47.70`) |
| Stack de Produção | Python `3.12.8`, PyInstaller `6.22.3`, FFmpeg `9.1`, `edge-tts`, Pillow, NumPy, OpenCV `5.1.0`, SciPy `1.18.1`, Windows Defender (`MpCmdRun.exe`) | Verificado via `/health` (`pyinstaller_ready`, `ffmpeg_ready`, `defender_ready`, `edge_tts_ready` = `true`) |
| Motores Ativos | `code_exe` (builds `.exe` portáteis + AST scan + Defender + smoke test), `video` (Avatar + Voz Neural PT-BR/EN + Lip-Sync + Legendas + 9:16/16:9/1:1 H.264/AAC + capa JPG), `image`, `voice`, `batch` | Em produção |

## 2. Azure AI Foundry / OpenAI (`pandora-astra-australiaeast`)
| Deployment | Região | SKU / Capacidade | Papel |
|---|---|---|---|
| `gpt-4o` | `australiaeast` | Standard | Motor principal de Chat, OpenHands (código/testes) e roteirização comercial de vídeos |
| `gpt-5.4-mini` (`2026-03-17`) | `australiaeast` | `DataZoneStandard` (200K TPM) | Modelo rápido adicional (nunca disfarçado de Astra 6.3) |
| Astra 6.3 | — | Não disponível no catálogo Azure atual | Status honesto: bloqueio externo de catálogo (nunca simulado) |

## 3. Azure Communication Services — E-mail em Escala (`rg-gaia-mautic-email`)
| Recurso | Identificador | Estado |
|---|---|---|
| Email Communication Service | `gaia-email-mautic` | Ativo |
| Communication Service | `gaia-mautic-comunicacao` | Vinculado ao domínio |
| Domínio de Envio | `mail.lamayoai.com` | Domain / SPF / DKIM / DKIM2 **Verified**; DMARC publicado |
| Remetentes | `DoNotReply`, `noreply`, `contato` (`@mail.lamayoai.com`) | Verificados (teste real HTTP 202 `Succeeded`) |
| Transporte | `smtp.azurecomm.net:587` / ACS REST | Pacing seguro `<=25/min`, `<=80/h` (teto Azure `30/min`, `100/h`) |

## 4. Repositório Externo de Backup DR na Azure
- Destino na `vm-a10-david`: `D:\GaiaDRBackups\gaia-dr-backup-YYYYMMDD.tar.gz.enc`
- Criptografia: **AES-256-CBC (PBKDF2 SHA-256)** — chave armazenada exclusivamente fora do Git (`/root/.gaia-dr-backup.key` `0600` e cofre offline do David).

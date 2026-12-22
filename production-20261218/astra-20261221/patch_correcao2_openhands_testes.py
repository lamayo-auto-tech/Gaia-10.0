#!/usr/bin/env python3
"""Correcao 2 (2026-12-21): OpenHands sempre gera teste e codigo compacto desde a 1a chamada."""
import pathlib
RUNNER = pathlib.Path("/opt/gaia-developer/openhands_runner.py")
s = RUNNER.read_text(encoding="utf-8")
old = '''    compact_hint = (
        " Seja muito conciso e compacto (código curto sem comentários longos; NÃO gere README.md pois o sistema gera automaticamente)."
        if norm_plan == "free" else " NÃO gere README.md pois o sistema gera automaticamente."
    )'''
new = '''    compact_hint = (
        " Seja muito conciso e compacto (código curto sem comentários longos; NÃO gere README.md pois o sistema gera automaticamente)."
        " OBRIGATÓRIO: inclua sempre um arquivo test_*.py com testes unittest reais e executáveis sem interface gráfica"
        " (importe a lógica sem abrir janela; proteja a GUI com if __name__ == '__main__')."
        " Limite total aproximado de 300 linhas somando todos os arquivos; prefira 1 arquivo principal + 1 arquivo de teste."
        if norm_plan == "free" else
        " NÃO gere README.md pois o sistema gera automaticamente."
        " OBRIGATÓRIO: inclua sempre um arquivo test_*.py com testes unittest reais executáveis sem interface gráfica."
    )'''
if new in s:
    print("ja aplicado")
elif old in s:
    RUNNER.write_text(s.replace(old, new, 1), encoding="utf-8"); print("patch: teste obrigatorio + compacto")
else:
    raise SystemExit("anchor nao encontrado")
print("OK")

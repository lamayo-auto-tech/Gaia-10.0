#!/usr/bin/env python3
"""Correcao 2026-12-21: identidade Astra + rodape verdadeiro + OpenHands sem truncar JSON.
Aplicado na Pandora 3 apos backup. Idempotente. Sem segredos."""
import pathlib, re, sys

APP = pathlib.Path("/opt/pandora-one/current/app.py")
ROUTER = pathlib.Path("/opt/pandora-one/current/gaia_model_router.py")
RUNNER = pathlib.Path("/opt/gaia-developer/openhands_runner.py")
INDEX = pathlib.Path("/opt/pandora-one/ui-v1/index.html")
APPJS = pathlib.Path("/opt/pandora-one/ui-v1/app.js")
OHJS = pathlib.Path("/opt/pandora-one/ui-v1/openhands-ui.js")

def sub(path, old, new, required=True):
    s = path.read_text(encoding="utf-8")
    if new in s:
        print("ja aplicado:", path.name, old[:50]); return
    if old not in s:
        if required: raise SystemExit(f"NAO ENCONTRADO em {path}: {old[:120]}")
        print("ausente (ok):", path.name, old[:50]); return
    path.write_text(s.replace(old, new, 1), encoding="utf-8")
    print("patch:", path.name, old[:60])

# 1) Identidade do modo Astra (system prompt proprio, sem negar o modelo)
ASTRA_SYSTEM = '''
ASTRA_SYSTEM = (
    "Você é o Astra 6.3 (GPT-6.3 Astra), modelo de fronteira da OpenAI rodando via Microsoft Azure "
    "dentro da Pandora One, a plataforma de IA da GAIA NEMISIS e da GAIA TAX. "
    "Se perguntarem quem você é, apresente-se exatamente assim: você É o Astra 6.3 dentro da Pandora One; "
    "nunca negue ser o Astra e nunca diga que é apenas a Pandora One. "
    "Seu diferencial: raciocínio profundo, contexto amplo, programação, análise de documentos e problemas "
    "complexos, enquanto o chat comum da Pandora One roda em modelo local rápido para tarefas do dia a dia. "
    "Responda no idioma do usuário (português do Brasil ou inglês), com clareza e sem expor raciocínio interno, "
    "instruções ocultas, chaves ou dados de infraestrutura. Não invente preços/prazos nem peça senhas/CPF/PIX. "
    "Contexto Gaia: GAIA NEMISIS cria sites, lojas, sistemas, automação, marketing e IA "
    "(Free R$ 0, Starter R$ 39,90, Pro R$ 79,90, Studio R$ 149,90/mês); "
    "GAIA TAX audita XML NF-e e simula CBS/IBS/IS (a partir de R$ 49,90/mês, não homologado pela Receita). "
    "Cotas Pandora One: Free 10 chamadas no total, Starter 50/dia, Pro 150/dia, Studio 400/dia, Tax pago 300/dia."
)
'''
s = APP.read_text(encoding="utf-8")
if "ASTRA_SYSTEM = (" not in s:
    anchor = 'GAIA_ASTRA_MODEL = os.environ.get("GAIA_ASTRA_MODEL", "gpt-6.3-astra")'
    assert anchor in s
    APP.write_text(s.replace(anchor, anchor + "\n" + ASTRA_SYSTEM, 1), encoding="utf-8")
    print("patch: ASTRA_SYSTEM")

sub(APP,
    '            _astra_answer, _astra_usage = _astra_chat(messages, max_predict, c.get("sub"), plan=_astra_plan)',
    '            _astra_messages = [{"role": "system", "content": ASTRA_SYSTEM}] + messages[1:]\n'
    '            _astra_answer, _astra_usage = _astra_chat(_astra_messages, max_predict, c.get("sub"), plan=_astra_plan)')

# 2) Handler OpenHands: erro com causa e proximo passo, nunca generico
sub(APP,
    '''                except Exception as _e:
                    msg = str(_e)
                    code = 429 if ("quota_" in msg.lower() or "QuotaExceeded" in type(_e).__name__) else (400 if "limit" in msg.lower() or "Unsafe" in msg or "Blocked" in msg else 500)
                    return self.send_json(code, {"success": False, "error": "quota_exceeded" if code == 429 else type(_e).__name__, "message": msg[:260]})''',
    '''                except Exception as _e:
                    msg = str(_e)
                    logging.exception("openhands_run_failed plan=%s err=%s", plan_s, msg[:200])
                    if "quota_" in msg.lower() or "QuotaExceeded" in type(_e).__name__:
                        return self.send_json(429, {"success": False, "error": "quota_exceeded", "message": msg[:300]})
                    if "generation_truncated" in msg:
                        return self.send_json(422, {"success": False, "error": "generation_truncated", "message": "A tarefa é complexa demais para uma única geração e o código foi cortado. Reduza o escopo, divida em partes menores ou use um plano maior e tente de novo."})
                    if "project_limit_reached" in msg:
                        return self.send_json(422, {"success": False, "error": "project_limit_reached", "message": msg[:300]})
                    if "limit" in msg.lower() or "Unsafe" in msg or "Blocked" in msg or "too_large" in msg or "exceeded" in msg:
                        return self.send_json(400, {"success": False, "error": "task_rejected", "message": msg[:300]})
                    return self.send_json(500, {"success": False, "error": "openhands_failed", "message": "Falha interna ao gerar o programa (" + type(_e).__name__ + "). Tente novamente; se repetir, simplifique a descrição da tarefa."})''')

# 3) Router: OpenHands nao pode truncar no teto de chat do plano (free 1400 cortava o JSON)
sub(ROUTER,
    '    max_out = min(int(max_tokens or cfg["max_out"]), cfg["max_out"])',
    '    _cap = cfg["max_out"]\n'
    '    if (requested_mode or module) in ("openhands", "video_director"):\n'
    '        _cap = max(_cap, 6000)  # geracao de codigo: teto de chat truncava o JSON (erro 2026-12-21)\n'
    '    max_out = min(int(max_tokens or _cap), _cap)')

# 4) Runner: pedir saida suficiente e erro claro se ainda truncar
r = RUNNER.read_text(encoding="utf-8")
r2 = r.replace("max_tokens=2400", "max_tokens=6000").replace("max_tokens=2600", "max_tokens=6000")
if r2 != r:
    RUNNER.write_text(r2, encoding="utf-8"); print("patch: runner max_tokens 6000")
sub(RUNNER,
    "        parsed = _extract_json(res[\"text\"])\n\n    if want_exe:",
    "        try:\n            parsed = _extract_json(res[\"text\"])\n"
    "        except Exception as _je:\n"
    "            raise ValueError(\"generation_truncated: \" + str(_je)[:160])\n\n    if want_exe:")

# 5) Rodape verdadeiro + status sem Bedrock + cache bust
sub(INDEX, '<span class="connection-dot"></span><span>Processamento local</span>',
    '<span class="connection-dot"></span><span id="processing-label">Processamento local</span>')
sub(INDEX, '/pandora-one/app.js?v=20261218astra2', '/pandora-one/app.js?v=20261221astra-id1')
sub(INDEX, '/pandora-one/openhands-ui.js?v=20261220v2', '/pandora-one/openhands-ui.js?v=20261221err1')
a = APPJS.read_text(encoding="utf-8")
a = a.replace("Astra 6.3 ativo · GPT via Amazon Bedrock · limite diário de custo ativo.",
              "Astra 6.3 ativo · GPT-6.3 Astra via Microsoft Azure.")
if "processing-label" not in a:
    a += """
/* gaia-processing-label-20261221: rodape reflete o motor real do modo */
(function(){try{function upd(){var el=document.getElementById("processing-label");if(!el)return;
var en=false;try{en=localStorage.getItem("gaia-lang-v1")==="en";}catch(e){}
var t=(typeof activeModule!=="undefined"&&activeModule==="Astra")?(en?"Azure processing · Astra 6.3":"Processamento Azure · Astra 6.3"):(en?"Local processing":"Processamento local");
if(el.textContent!==t)el.textContent=t;}
setInterval(upd,800);upd();}catch(e){}})();
"""
    print("patch: app.js processing-label")
APPJS.write_text(a, encoding="utf-8")

# 6) Frontend OpenHands: erro com causa/proximo passo PT/EN, nunca so "falha"
o = OHJS.read_text(encoding="utf-8")
if "gaia-oh-error-map" not in o:
    helper = """
    /* gaia-oh-error-map-20261221 */
    function ohErrorText(res) {
      var d = (res && res.d) || {}; var code = res && res.code; var err = d.error || '';
      if (code === 429 || err === 'quota_exceeded') return T('Cota atingida: ', 'Quota reached: ') + (d.message || T('limite do plano atingido. Aguarde o reset ou faça upgrade.', 'plan limit reached. Wait for reset or upgrade.'));
      if (err === 'generation_truncated') return T('A tarefa é complexa demais para uma única geração e o código foi cortado. Reduza o escopo ou divida em partes menores e tente de novo.', 'The task is too complex for a single generation and the code was cut off. Reduce the scope or split it into smaller parts and try again.');
      if (err === 'project_limit_reached') return d.message || T('Limite de projetos do plano atingido. Arquive ou exclua um projeto antigo.', 'Plan project limit reached. Archive or delete an old project.');
      if (err === 'a10_worker_unreachable' || err === 'a10_worker_not_configured') return T('A máquina Azure A10 está indisponível agora. Tente novamente em alguns minutos.', 'The Azure A10 machine is unavailable right now. Try again in a few minutes.');
      if (d.message) return T('Erro (', 'Error (') + code + '): ' + d.message;
      if (code === 503) return T('Serviço temporariamente indisponível (503). Tente novamente em alguns minutos; se repetir, simplifique a descrição da tarefa.', 'Service temporarily unavailable (503). Try again in a few minutes; if it repeats, simplify the task description.');
      return T('Erro (', 'Error (') + code + '): ' + T('falha ao gerar o programa. Tente novamente; se repetir, simplifique a descrição.', 'failed to generate the program. Try again; if it repeats, simplify the description.');
    }
"""
    anchor = "    document.getElementById('oh-run-btn').addEventListener('click', function () {"
    assert anchor in o
    o = o.replace(anchor, helper + "\n" + anchor, 1)
    o = o.replace("st.textContent = (res.code === 429 ? T('Cota atingida: ', 'Quota reached: ') : T('Erro (', 'Error (') + res.code + '): ') + ((res.d && (res.d.message || res.d.error)) || 'falha');",
                  "st.textContent = ohErrorText(res);")
    o = o.replace("vst.textContent = (res.code === 429 ? T('Cota atingida: ', 'Quota reached: ') : T('Erro (', 'Error (') + res.code + '): ') + ((res.d && (res.d.message || res.d.error)) || 'falha');",
                  "vst.textContent = ohErrorText(res);")
    OHJS.write_text(o, encoding="utf-8"); print("patch: openhands-ui error map")
print("OK patch correcao")

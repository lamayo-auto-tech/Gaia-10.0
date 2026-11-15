import { useEffect, useRef, useState } from "react";
import { api, ApiError, type Schemas } from "../api/product";
import { getLanguage, t, useLanguage } from "../i18n";
import { Field } from "./ui";
import { parseVoiceEvent } from "./live-voice-events";
type Phase =
  "idle" | "connecting" | "listening" | "closing" | "ended" | "error";
type Line = { id: string; role: "user" | "assistant"; text: string };
export default function LiveVoice({
  workspace,
  connections,
  onSetup,
}: {
  workspace: Schemas["Workspace"];
  connections: Schemas["Integration"][];
  onSetup: () => void;
}) {
  useLanguage();
  const base = `/workspaces/${workspace.id}/live-voice`;
  const available = connections.filter(
    c => c.provider === "openai" && c.configured && c.status === "connected"
  );
  const [connectionId, setConnectionId] = useState(""),
    [model, setModel] = useState<Schemas["LiveVoiceRequest"]["model"]>(
      "gpt-realtime-2.1-mini"
    ),
    [voice, setVoice] = useState<"marin" | "cedar">("marin"),
    [conversationLanguage, setConversationLanguage] = useState<
      "pt-BR" | "en" | "es"
    >(getLanguage()),
    [instructions, setInstructions] = useState(""),
    [consent, setConsent] = useState(false),
    [phase, setPhase] = useState<Phase>("idle"),
    [muted, setMuted] = useState(false),
    [error, setError] = useState(""),
    [lines, setLines] = useState<Line[]>([]),
    [audioBlocked, setAudioBlocked] = useState(false),
    [connectionInterrupted, setConnectionInterrupted] = useState(false),
    [transcriptUnavailable, setTranscriptUnavailable] = useState(false);
  const peer = useRef<RTCPeerConnection>(),
    microphone = useRef<MediaStream>(),
    events = useRef<RTCDataChannel>(),
    audio = useRef<HTMLAudioElement>(null),
    sessionId = useRef<string>(),
    attempt = useRef(0),
    timer = useRef<ReturnType<typeof setTimeout>>(),
    disconnectTimer = useRef<ReturnType<typeof setTimeout>>(),
    handshakeTimer = useRef<ReturnType<typeof setTimeout>>(),
    ending = useRef<Promise<void>>(),
    starting = useRef(false),
    mounted = useRef(true),
    recent = useRef(new Set<string>());
  const selected = available.find(c => c.id === connectionId) ?? available[0];
  const active = ["connecting", "listening", "closing"].includes(phase);
  function release() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = undefined;
    if (disconnectTimer.current) clearTimeout(disconnectTimer.current);
    disconnectTimer.current = undefined;
    if (handshakeTimer.current) clearTimeout(handshakeTimer.current);
    handshakeTimer.current = undefined;
    microphone.current?.getTracks().forEach(track => track.stop());
    microphone.current = undefined;
    if (events.current) {
      events.current.onopen = null;
      events.current.onmessage = null;
      events.current.onclose = null;
      events.current.close();
    }
    events.current = undefined;
    if (peer.current) {
      peer.current.onconnectionstatechange = null;
      peer.current.ontrack = null;
      peer.current.close();
    }
    peer.current = undefined;
    if (audio.current) {
      audio.current.pause();
      audio.current.srcObject = null;
    }
  }
  function end(): Promise<void> {
    if (ending.current) return ending.current;
    attempt.current++;
    starting.current = false;
    const id = sessionId.current;
    sessionId.current = undefined;
    release();
    if (mounted.current) {
      setPhase(id ? "closing" : "ended");
      setMuted(false);
      setConsent(false);
      setConnectionInterrupted(false);
    }
    const pending = (async () => {
      try {
        if (id) await api<"LiveVoiceEndResult">(`${base}/${id}/end`, "POST");
        if (mounted.current) setPhase("ended");
      } catch {
        if (mounted.current) {
          setPhase("error");
          setError(
            "O microfone foi desligado, mas o encerramento remoto não foi confirmado. Confira o uso na OpenAI antes de iniciar outra conversa."
          );
        }
      }
    })();
    ending.current = pending;
    void pending.then(() => {
      if (ending.current === pending) ending.current = undefined;
    });
    return pending;
  }
  useEffect(() => {
    mounted.current = true;
    const leave = () => {
      void end();
    };
    window.addEventListener("pagehide", leave);
    window.addEventListener("gaia-session-expired", leave);
    return () => {
      mounted.current = false;
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("gaia-session-expired", leave);
      void end();
    };
  }, [workspace.id]);
  useEffect(() => {
    if (peer.current || microphone.current) void end();
  }, [conversationLanguage]);
  function transcript(
    id: string,
    role: Line["role"],
    text: string,
    append = false
  ) {
    if (!mounted.current || !text) return;
    setLines(old => {
      const existing = old.find(line => line.id === id);
      const next = {
        id,
        role,
        text: (append ? (existing?.text ?? "") + text : text).slice(0, 12000),
      };
      return existing
        ? old.map(line => (line.id === id ? next : line))
        : [...old, next].slice(-40);
    });
  }
  async function start() {
    if (active || starting.current || ending.current || !selected || !consent)
      return;
    starting.current = true;
    const current = ++attempt.current;
    setError("");
    setPhase("connecting");
    setLines([]);
    setMuted(false);
    setAudioBlocked(false);
    setConnectionInterrupted(false);
    setTranscriptUnavailable(false);
    recent.current.clear();
    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof RTCPeerConnection === "undefined" ||
        !window.isSecureContext
      )
        throw new ApiError(
          "A voz ao vivo precisa de microfone, WebRTC e uma conexão HTTPS ou instalação local compatível.",
          "CAPABILITY_NOT_SUPPORTED"
        );
      let capture: MediaStream;
      try {
        capture = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
          video: false,
        });
      } catch {
        throw new ApiError(
          "Não foi possível acessar o microfone. Confira a permissão do navegador ou do Windows.",
          "CAPABILITY_NOT_SUPPORTED"
        );
      }
      if (current !== attempt.current || !mounted.current) {
        capture.getTracks().forEach(track => track.stop());
        return;
      }
      microphone.current = capture;
      const pc = new RTCPeerConnection();
      peer.current = pc;
      for (const track of capture.getAudioTracks()) {
        track.enabled = false;
        pc.addTrack(track, capture);
      }
      pc.ontrack = event => {
        if (current !== attempt.current || !audio.current) return;
        audio.current.srcObject =
          event.streams[0] ?? new MediaStream([event.track]);
        void audio.current.play().catch(() => {
          if (mounted.current) setAudioBlocked(true);
        });
      };
      pc.onconnectionstatechange = () => {
        if (current !== attempt.current) return;
        if (pc.connectionState === "disconnected") {
          setConnectionInterrupted(true);
          if (!disconnectTimer.current)
            disconnectTimer.current = setTimeout(() => {
              disconnectTimer.current = undefined;
              if (
                current === attempt.current &&
                pc.connectionState === "disconnected"
              )
                void end();
            }, 8000);
          return;
        }
        if (disconnectTimer.current) clearTimeout(disconnectTimer.current);
        disconnectTimer.current = undefined;
        setConnectionInterrupted(false);
        if (["failed", "closed"].includes(pc.connectionState)) void end();
      };
      const channel = pc.createDataChannel("oai-events");
      events.current = channel;
      channel.onopen = () => {
        if (current !== attempt.current) return;
        if (handshakeTimer.current) clearTimeout(handshakeTimer.current);
        handshakeTimer.current = undefined;
        capture.getAudioTracks().forEach(track => {
          track.enabled = true;
        });
        setPhase("listening");
      };
      channel.onclose = () => {
        if (current === attempt.current) void end();
      };
      channel.onmessage = event => {
        if (
          current !== attempt.current ||
          typeof event.data !== "string" ||
          event.data.length > 65536
        )
          return;
        try {
          const data = JSON.parse(event.data) as unknown;
          const normalized = parseVoiceEvent(data);
          if (!normalized) return;
          if (
            typeof normalized.eventId === "string" &&
            recent.current.has(normalized.eventId)
          )
            return;
          if (typeof normalized.eventId === "string") {
            recent.current.add(normalized.eventId);
            if (recent.current.size > 128)
              recent.current.delete(recent.current.values().next().value!);
          }
          if (normalized.kind === "transcript")
            transcript(
              normalized.id,
              normalized.role,
              normalized.text,
              normalized.append
            );
          if (normalized.kind === "transcription_failed")
            setTranscriptUnavailable(true);
          if (normalized.kind === "error") {
            setError(
              "A OpenAI interrompeu a conversa. Confira a conexão, a cota e o acesso ao modelo."
            );
            void end();
          }
        } catch {
          /* Ignore malformed events without displaying provider error payloads. */
        }
      };
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const result = await api<"LiveVoiceSession">(base, "POST", {
        integrationId: selected.id,
        offerSdp: offer.sdp,
        model,
        voice,
        language: conversationLanguage,
        instructions,
        consent: true,
      });
      if (current !== attempt.current || !mounted.current) {
        void api<"LiveVoiceEndResult">(
          `${base}/${result.sessionId}/end`,
          "POST"
        ).catch(() => {});
        return;
      }
      sessionId.current = result.sessionId;
      await pc.setRemoteDescription({ type: "answer", sdp: result.answerSdp });
      if (channel.readyState !== "open")
        handshakeTimer.current = setTimeout(() => {
          handshakeTimer.current = undefined;
          if (current === attempt.current && channel.readyState !== "open") {
            setError(
              "O canal de áudio não foi estabelecido. O microfone foi desligado."
            );
            void end();
          }
        }, 20000);
      timer.current = setTimeout(
        () => void end(),
        Math.max(0, Date.parse(result.expiresAt) - Date.now())
      );
    } catch (e) {
      if (current !== attempt.current || !mounted.current) return;
      const message =
        e instanceof ApiError
          ? e.message
          : "Não foi possível iniciar a voz ao vivo. Confira a conexão e tente novamente.";
      await end();
      if (mounted.current) {
        setError(message);
        setPhase("error");
      }
    } finally {
      if (current === attempt.current) starting.current = false;
    }
  }
  if (workspace.role === "analyst") return null;
  return (
    <section className="card live-voice" aria-labelledby="live-voice-title">
      <p className="eyebrow">{t("CONVERSA EM TEMPO REAL")}</p>
      <h2 id="live-voice-title">{t("Assistente pessoal de voz ao vivo")}</h2>
      <p>
        {t(
          "Converse por voz com o GAIA usando sua própria conta OpenAI. O assistente responde e orienta; ações em anúncios continuam nas telas de revisão e aprovação."
        )}
      </p>
      {!available.length ? (
        <div className="notice">
          <ol>
            <li>{t("Adicione sua chave OpenAI em Conexões.")}</li>
            <li>{t("Verifique a conexão e volte a esta tela.")}</li>
            <li>
              {t("Escolha o modelo, autorize o microfone e inicie a conversa.")}
            </li>
          </ol>
          <button type="button" onClick={onSetup}>
            {t("Conectar minha OpenAI")}
          </button>
        </div>
      ) : (
        <>
          <fieldset disabled={active}>
            <div className="two">
              <Field label={t("Conexão OpenAI para voz ao vivo")}>
                <select
                  value={selected?.id ?? ""}
                  onChange={e => {
                    setConnectionId(e.target.value);
                    setConsent(false);
                  }}
                >
                  {available.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("Modelo de voz ao vivo")}>
                <select
                  value={model}
                  onChange={e => {
                    setModel(e.target.value as typeof model);
                    setConsent(false);
                  }}
                >
                  <option value="gpt-realtime-2.1-mini">
                    gpt-realtime-2.1-mini
                  </option>
                  <option value="gpt-realtime-2.1">gpt-realtime-2.1</option>
                </select>
              </Field>
            </div>
            <Field label={t("Idioma da conversa por voz")}>
              <select
                value={conversationLanguage}
                onChange={event => {
                  setConversationLanguage(
                    event.target.value as "pt-BR" | "en" | "es"
                  );
                  setConsent(false);
                }}
              >
                <option value="pt-BR">Português (Brasil)</option>
                <option value="en">English</option>
                <option value="es">Español</option>
              </select>
            </Field>
            <Field label={t("Voz do assistente")}>
              <select
                value={voice}
                onChange={e => setVoice(e.target.value as typeof voice)}
              >
                <option value="marin">Marin</option>
                <option value="cedar">Cedar</option>
              </select>
            </Field>
            <Field
              label={t("Orientações pessoais (opcional)")}
              hint={t(
                "Exemplo: responda de forma breve e me ajude a organizar minhas ideias. Estas orientações serão enviadas à OpenAI."
              )}
            >
              <textarea
                maxLength={1000}
                value={instructions}
                onChange={e => {
                  setInstructions(e.target.value);
                  setConsent(false);
                }}
              />
            </Field>
            <p className="muted">
              {t(
                "Sua conta precisa de acesso ao modelo Realtime escolhido. A assinatura do ChatGPT não inclui créditos de API. A OpenAI pode cobrar pelo áudio e pela transcrição; consulte os limites do seu projeto."
              )}
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={consent}
                onChange={e => setConsent(e.target.checked)}
              />
              {t(
                "Autorizo transmitir meu áudio e estas orientações à OpenAI durante a conversa e aceito os custos da minha conta de API."
              )}
            </label>
          </fieldset>
          <div className="actions">
            <button
              type="button"
              disabled={active || !consent}
              onClick={() => void start()}
            >
              {t("Iniciar conversa ao vivo")}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={!["connecting", "listening"].includes(phase)}
              onClick={() => void end()}
            >
              {t("Encerrar conversa")}
            </button>
            <button
              type="button"
              className="quiet"
              disabled={phase !== "listening"}
              aria-pressed={muted}
              onClick={() => {
                const next = !muted;
                microphone.current?.getAudioTracks().forEach(track => {
                  track.enabled = !next;
                });
                setMuted(next);
              }}
            >
              {muted ? t("Ativar microfone") : t("Silenciar microfone")}
            </button>
          </div>
          <p role="status">
            {t(
              {
                idle: "Microfone desligado.",
                connecting:
                  "Conectando… o áudio será transmitido quando a sessão estiver pronta.",
                listening: muted
                  ? "Conectado · microfone silenciado."
                  : "Ao vivo · microfone ligado. Pode falar.",
                closing:
                  "Microfone desligado. Confirmando encerramento remoto…",
                ended: "Conversa encerrada. Microfone desligado.",
                error: "Microfone desligado. Confira a orientação abaixo.",
              }[phase]
            )}
          </p>
          {connectionInterrupted && (
            <p className="notice" role="status">
              {t(
                "Conexão instável. Tentando recuperar o áudio por até oito segundos."
              )}
            </p>
          )}
          {transcriptUnavailable && (
            <p className="notice" role="status">
              {t(
                "A transcrição de um trecho falhou. Você pode continuar falando."
              )}
            </p>
          )}
          <audio
            ref={audio}
            controls
            autoPlay
            aria-label={t("Áudio do assistente ao vivo")}
          />
          {audioBlocked && (
            <button
              type="button"
              className="secondary"
              onClick={() =>
                void audio.current
                  ?.play()
                  .then(() => setAudioBlocked(false))
                  .catch(() =>
                    setError("Use os controles de áudio para ouvir a resposta.")
                  )
              }
            >
              {t("Ouvir áudio ao vivo")}
            </button>
          )}
          <p className="muted">
            {t(
              "Esta interface encerra a sessão após cinco minutos. O limite de chamadas de IA também se aplica. Esses limites não são um teto financeiro na OpenAI. Sair desta tela desliga o microfone. O idioma da conversa é independente do idioma da interface."
            )}
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="notice danger">
          {t(error)}
        </p>
      )}
      {lines.length > 0 && (
        <details open>
          <summary>{t("Transcrição desta conversa")}</summary>
          <p className="muted">
            {t(
              "A transcrição pode conter erros e fica apenas nesta tela. O áudio é transmitido diretamente à OpenAI; consulte as políticas de retenção do provedor."
            )}
          </p>
          <ol className="live-transcript">
            {lines.map(line => (
              <li key={line.id}>
                <strong>{line.role === "user" ? t("Você") : "GAIA"}: </strong>
                {line.text}
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}

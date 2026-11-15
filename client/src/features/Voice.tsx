import { t, getLocale, getLanguage } from "../i18n";
import { userMessage } from "../api/messages";
import { useEffect, useRef, useState } from "react";
import { currentAccess, ApiError, type Schemas } from "../api/product";
import { Field, Feedback, useAction } from "./ui";
export default function Voice({
  base,
  integrationId,
  onText,
  readText,
  connections = [],
}: {
  base: string;
  integrationId: string;
  onText: (text: string) => void;
  readText?: string;
  connections?: Schemas["Integration"][];
}) {
  const action = useAction(),
    [recording, setRecording] = useState(false),
    [blob, setBlob] = useState<Blob>(),
    [consent, setConsent] = useState(false),
    [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]),
    [voiceName, setVoiceName] = useState(""),
    [rate, setRate] = useState(1),
    [speaking, setSpeaking] = useState(false),
    [voiceConnection, setVoiceConnection] = useState(""),
    mounted = useRef(true),
    recorder = useRef<MediaRecorder>(),
    stream = useRef<MediaStream>(),
    timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    mounted.current = true;
    const load = () => setVoices(window.speechSynthesis?.getVoices() ?? []);
    load();
    window.speechSynthesis?.addEventListener("voiceschanged", load);
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
      if (recorder.current?.state === "recording") recorder.current.stop();
      stream.current?.getTracks().forEach(t => t.stop());
      window.speechSynthesis?.removeEventListener("voiceschanged", load);
      window.speechSynthesis?.cancel();
    };
  }, []);
  const compatible = connections.filter(
    c =>
      ["gemini", "openai"].includes(c.provider) &&
      c.status === "connected" &&
      c.settings.model
  );
  const chosen =
    compatible.find(c => c.id === voiceConnection) ??
    compatible.find(c => c.id === integrationId) ??
    compatible[0];
  const transcriptionId = connections.length
    ? (chosen?.id ?? "")
    : integrationId;
  async function start() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    )
      throw new ApiError(
        "A gravação não está disponível. Selecione um arquivo de áudio ou digite seu pedido.",
        "CAPABILITY_NOT_SUPPORTED"
      );
    let capture: MediaStream;
    try {
      capture = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });
    } catch {
      throw new ApiError(
        "Não foi possível abrir o microfone. Confira a permissão de microfone do GAIA nas configurações de privacidade do Windows ou escolha um arquivo de áudio.",
        "CAPABILITY_NOT_SUPPORTED"
      );
    }
    if (!mounted.current) {
      capture.getTracks().forEach(t => t.stop());
      return;
    }
    stream.current = capture;
    const type = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/ogg;codecs=opus",
    ].find(v => MediaRecorder.isTypeSupported(v));
    if (!type) {
      capture.getTracks().forEach(t => t.stop());
      throw new ApiError(
        "O gravador deste sistema não suporta um formato compatível.",
        "CAPABILITY_NOT_SUPPORTED"
      );
    }
    const parts: Blob[] = [];
    let size = 0;
    const r = new MediaRecorder(capture, {
      mimeType: type,
      audioBitsPerSecond: 32000,
    });
    recorder.current = r;
    r.ondataavailable = e => {
      size += e.data.size;
      if (size <= 5242880) parts.push(e.data);
      else if (r.state === "recording") r.stop();
    };
    r.onstop = () => {
      if (timer.current) clearTimeout(timer.current);
      capture.getTracks().forEach(t => t.stop());
      setRecording(false);
      if (size <= 5242880)
        setBlob(new Blob(parts, { type: type.split(";")[0] }));
    };
    r.start(1000);
    setBlob(undefined);
    setRecording(true);
    timer.current = setTimeout(
      () => r.state === "recording" && r.stop(),
      60000
    );
  }
  return (
    <details className="voice">
      <summary>{t("Assistente de voz")}</summary>
      {compatible.length > 0 && (
        <Field label={t("Conexão para transcrever a voz")}>
          <select
            value={transcriptionId}
            onChange={e => setVoiceConnection(e.target.value)}
            disabled={recording || action.busy}
          >
            {compatible.map(c => (
              <option key={c.id} value={c.id}>
                {c.label} ·{" "}
                {c.provider === "openai" ? t("OpenAI Whisper") : "Gemini"}
              </option>
            ))}
          </select>
        </Field>
      )}
      {!transcriptionId && (
        <p role="status">
          {t(
            "Para transcrever, configure uma conexão Gemini ou OpenAI verificada e selecione um modelo. A leitura usa as vozes disponíveis no sistema."
          )}
        </p>
      )}
      <p className="muted">
        {t(
          "Grave até um minuto ou selecione áudio de até 5 MB. A transcrição será enviada ao provedor de transcrição selecionado e ficará no campo de comando para sua revisão."
        )}
      </p>
      <div className="actions">
        <button
          type="button"
          className="secondary"
          disabled={action.busy || !transcriptionId}
          onClick={() =>
            recording ? recorder.current?.stop() : void action.run(start)
          }
        >
          {recording ? t("Parar gravação") : t("Gravar meu pedido")}
        </button>
        {recording && (
          <span role="status">
            {t("Gravando… o microfone será desligado ao parar.")}
          </span>
        )}
      </div>
      <Field label={t("Ou selecione um arquivo de áudio")}>
        <input
          disabled={recording || action.busy}
          type="file"
          accept="audio/webm,audio/ogg,audio/wav,audio/mpeg"
          onChange={e => {
            setBlob(e.target.files?.[0]);
            setConsent(false);
          }}
        />
      </Field>
      {blob && (
        <>
          <p>
            {Math.ceil(blob.size / 1024)} {t(" KB de áudio selecionado.")}
          </p>
          <label className="check">
            <input
              type="checkbox"
              checked={consent}
              onChange={e => setConsent(e.target.checked)}
            />
            {t(
              "Autorizo enviar este áudio ao provedor selecionado para transcrição. A chamada pode ser cobrada pelo provedor."
            )}
          </label>
          <button
            type="button"
            className="secondary"
            disabled={!consent || !transcriptionId || action.busy}
            onClick={() =>
              void action.run(async () => {
                if (blob.size > 5242880)
                  throw new ApiError(
                    "O áudio precisa ter até 5 MB.",
                    "INVALID_INPUT"
                  );
                const r = await fetch(
                  "/api/v1" +
                    base +
                    "/integrations/" +
                    transcriptionId +
                    "/transcribe",
                  {
                    method: "POST",
                    headers: {
                      Authorization: "Bearer " + (await currentAccess()),
                      "Content-Type": blob.type.split(";")[0] ?? "",
                      "Idempotency-Key": crypto.randomUUID(),
                    },
                    body: blob,
                    signal: AbortSignal.timeout(65000),
                  }
                );
                const output = await r.json();
                if (!r.ok)
                  throw new ApiError(userMessage(output.code), output.code);
                const transcript = output as Schemas["VoiceTranscript"];
                if (
                  typeof transcript.text !== "string" ||
                  transcript.text.length > 6000
                )
                  throw new ApiError(
                    "A transcrição é longa demais. Grave um pedido mais curto, de até 6.000 caracteres.",
                    "INVALID_INPUT"
                  );
                onText(transcript.text);
                setBlob(undefined);
                setConsent(false);
              }, "Transcrição inserida no comando. Revise antes de enviar.")
            }
          >
            {t("Transcrever para o comando")}
          </button>
        </>
      )}
      <Feedback action={action} />
      {readText && voices.length > 0 && (
        <div className="voice-options">
          <Field label={t("Voz para ouvir a resposta")}>
            <select
              value={voiceName}
              onChange={e => setVoiceName(e.target.value)}
            >
              <option value="">
                {t("Voz do sistema para o idioma escolhido")}
              </option>
              {voices.map(v => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} · {v.lang}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("Velocidade de leitura")}>
            <select
              value={rate}
              onChange={e => setRate(Number(e.target.value))}
            >
              <option value={0.8}>{t("Mais lenta")}</option>
              <option value={1}>{t("Normal")}</option>
              <option value={1.2}>{t("Mais rápida")}</option>
            </select>
          </Field>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              window.speechSynthesis.cancel();
              const utterance = new SpeechSynthesisUtterance(readText);
              utterance.lang = getLocale();
              utterance.rate = rate;
              utterance.voice =
                voices.find(v => v.voiceURI === voiceName) ??
                voices.find(v => v.lang === getLocale()) ??
                voices.find(v =>
                  v.lang.startsWith(getLanguage().split("-")[0]!)
                ) ??
                null;
              utterance.onend = () => setSpeaking(false);
              utterance.onerror = () => setSpeaking(false);
              setSpeaking(true);
              window.speechSynthesis.speak(utterance);
            }}
          >
            {t("Ouvir resposta")}
          </button>
          <button
            type="button"
            className="quiet"
            disabled={!speaking}
            onClick={() => {
              window.speechSynthesis.cancel();
              setSpeaking(false);
            }}
          >
            {t("Parar leitura")}
          </button>
        </div>
      )}
      {readText && !voices.length && (
        <p className="muted">
          {t(
            "Nenhuma voz de leitura foi disponibilizada pelo sistema. A resposta permanece disponível em texto."
          )}
        </p>
      )}
    </details>
  );
}

import { useEffect, useRef, useState } from "react";
import { currentAccess, ApiError, type Schemas } from "../api/product";
import { Field, Feedback, useAction } from "./ui";
export default function Voice({
  base,
  integrationId,
  onText,
  readText,
}: {
  base: string;
  integrationId: string;
  onText: (text: string) => void;
  readText?: string;
}) {
  const action = useAction(),
    [recording, setRecording] = useState(false),
    [blob, setBlob] = useState<Blob>(),
    [consent, setConsent] = useState(false),
    [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]),
    recorder = useRef<MediaRecorder>(),
    stream = useRef<MediaStream>(),
    timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    const load = () => setVoices(window.speechSynthesis?.getVoices() ?? []);
    load();
    window.speechSynthesis?.addEventListener("voiceschanged", load);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      if (recorder.current?.state === "recording") recorder.current.stop();
      stream.current?.getTracks().forEach(t => t.stop());
      window.speechSynthesis?.removeEventListener("voiceschanged", load);
      window.speechSynthesis?.cancel();
    };
  }, []);
  async function start() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    )
      throw new ApiError(
        "A gravação não está disponível. Selecione um arquivo de áudio ou digite seu pedido.",
        "CAPABILITY_NOT_SUPPORTED"
      );
    const capture = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: false,
    });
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
      <summary>Usar voz ou ouvir a proposta</summary>
      <p className="muted">
        Grave até um minuto ou selecione áudio de até 5 MB. A transcrição será
        enviada ao Gemini e ficará no campo de comando para sua revisão.
      </p>
      <div className="actions">
        <button
          type="button"
          className="secondary"
          disabled={action.busy || !integrationId}
          onClick={() =>
            recording ? recorder.current?.stop() : void action.run(start)
          }
        >
          {recording ? "Parar gravação" : "Gravar meu pedido"}
        </button>
        {recording && (
          <span role="status">
            Gravando… o microfone será desligado ao parar.
          </span>
        )}
      </div>
      <Field label="Ou selecione um arquivo de áudio">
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
          <p>{Math.ceil(blob.size / 1024)} KB de áudio selecionado.</p>
          <label className="check">
            <input
              type="checkbox"
              checked={consent}
              onChange={e => setConsent(e.target.checked)}
            />
            Autorizo enviar este áudio ao Gemini selecionado para transcrição. A
            chamada pode ser cobrada pelo provedor.
          </label>
          <button
            type="button"
            className="secondary"
            disabled={!consent || !integrationId || action.busy}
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
                    integrationId +
                    "/transcribe",
                  {
                    method: "POST",
                    headers: {
                      Authorization: "Bearer " + (await currentAccess()),
                      "Content-Type": blob.type.split(";")[0] ?? "",
                      "Idempotency-Key": crypto.randomUUID(),
                    },
                    body: blob,
                  }
                );
                const output = await r.json();
                if (!r.ok)
                  throw new ApiError(
                    output.title ?? "Não foi possível transcrever.",
                    output.code
                  );
                const transcript = output as Schemas["VoiceTranscript"];
                onText(transcript.text);
                setBlob(undefined);
                setConsent(false);
              }, "Transcrição inserida no comando. Revise antes de enviar.")
            }
          >
            Transcrever para o comando
          </button>
        </>
      )}
      <Feedback action={action} />
      {readText && voices.length > 0 && (
        <button
          type="button"
          className="quiet"
          onClick={() => {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(readText);
            utterance.lang = "pt-BR";
            utterance.voice =
              voices.find(v => v.lang === "pt-BR") ??
              voices.find(v => v.lang.startsWith("pt")) ??
              null;
            window.speechSynthesis.speak(utterance);
          }}
        >
          Ouvir a proposta com a voz do sistema
        </button>
      )}
    </details>
  );
}

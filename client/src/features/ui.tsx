import { t, getLocale } from "../i18n";
import {
  useEffect,
  useRef,
  useState,
  useId,
  Children,
  isValidElement,
  cloneElement,
  type ReactNode,
  type FormEvent,
} from "react";
import { ApiError } from "../api/product";
export function useAction() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<Error>(),
    [message, setMessage] = useState("");
  return {
    busy,
    error,
    message,
    clear() {
      setError(undefined);
      setMessage("");
    },
    async run(action: () => Promise<void>, success = "") {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      setError(undefined);
      setMessage("");
      try {
        await action();
        setMessage(success);
      } catch (e) {
        setError(
          e instanceof Error
            ? e
            : new Error("Não foi possível concluir a ação.")
        );
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
  };
}
export function Feedback({ action }: { action: ReturnType<typeof useAction> }) {
  return (
    <>
      {action.error && (
        <div className="notice danger" role="alert">
          <p>
            {action.error instanceof ApiError
              ? t(action.error.message)
              : t("Não foi possível concluir a ação. Tente novamente.")}
          </p>
          {action.error instanceof ApiError && action.error.requestId && (
            <details>
              <summary>{t("Informações para suporte")}</summary>
              <small>
                {t("Referência: ")}
                {action.error.requestId}
              </small>
            </details>
          )}
        </div>
      )}
      {action.message && (
        <p className="notice success" role="status">
          {t(action.message)}
        </p>
      )}
      {action.busy && (
        <p role="status" className="muted">
          {t("Concluindo a solicitação…")}
        </p>
      )}
    </>
  );
}
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  const id = useId(),
    hintId = id + "-hint";
  const decorate = (child: ReactNode): ReactNode => {
    if (
      !isValidElement<{
        children?: ReactNode;
        id?: string;
        "aria-describedby"?: string;
      }>(child)
    )
      return child;
    if (
      typeof child.type === "string" &&
      ["input", "select", "textarea"].includes(child.type)
    )
      return cloneElement(child, {
        id,
        "aria-describedby": hint ? hintId : undefined,
      });
    return child.props.children
      ? cloneElement(child, {
          children: Children.map(child.props.children, decorate),
        })
      : child;
  };
  return (
    <div className="field">
      <label htmlFor={id}>{t(label)}</label>
      {Children.map(children, decorate)}
      {hint && <small id={hintId}>{t(hint)}</small>}
    </div>
  );
}
export function Secret({
  label,
  name,
  hint,
  required = true,
  autoComplete = "off",
  minLength = 1,
}: {
  label: string;
  name: string;
  hint?: string;
  required?: boolean;
  autoComplete?: string;
  minLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} hint={hint}>
      <span className="secret">
        <input
          name={name}
          type={visible ? "text" : "password"}
          required={required}
          minLength={minLength}
          maxLength={8192}
          autoComplete={autoComplete}
          spellCheck={false}
        />
        <button
          type="button"
          className="quiet"
          aria-label={(visible ? t("Ocultar ") : t("Mostrar ")) + label}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? t("Ocultar") : t("Mostrar")}
        </button>
      </span>
    </Field>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={e => {
        e.preventDefault();
        onClose();
      }}
      aria-labelledby="modal-title"
    >
      <header className="modal-head">
        <h2 id="modal-title">{t(title)}</h2>
        <button
          type="button"
          className="quiet"
          aria-label={t("Fechar janela")}
          onClick={onClose}
        >
          {t("Fechar")}
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function data(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}
export function value(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="empty">
      <h2>{t(title)}</h2>
      <p>{children}</p>
    </div>
  );
}
export const date = (value: string | null) =>
  value
    ? new Date(value).toLocaleString(getLocale())
    : t("Ainda não verificada");

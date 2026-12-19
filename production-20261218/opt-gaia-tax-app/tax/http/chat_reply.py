"""Small, fail-safe helpers for customer-facing chat replies."""
from typing import Any, Callable


def sanitize_reply_never_empty(
    text: Any,
    fallback: Any,
    sanitizer: Callable[[str], Any] | None = None,
) -> str:
    """Return sanitized text or a safe fallback, never an empty success payload."""
    original = str(text or "").strip()
    candidate = original
    if callable(sanitizer):
        try:
            sanitized = sanitizer(original)
        except Exception:
            sanitized = original
        candidate = sanitized.strip() if isinstance(sanitized, str) else ""
    if candidate:
        return candidate
    fallback_text = str(fallback or "").strip()
    if fallback_text:
        return fallback_text
    return "Não consegui compor uma resposta agora. Reformule sua pergunta, por favor."

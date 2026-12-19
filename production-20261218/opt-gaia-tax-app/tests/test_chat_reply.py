"""Unit tests for the customer-chat non-empty reply guard."""
import unittest

from tax.http.chat_reply import sanitize_reply_never_empty


class SanitizeReplyNeverEmptyTests(unittest.TestCase):
    def test_preserves_nonempty_reply(self):
        self.assertEqual(sanitize_reply_never_empty("  Olá  ", "fallback"), "Olá")

    def test_uses_fallback_for_empty_reply(self):
        self.assertEqual(sanitize_reply_never_empty("", "Resposta segura"), "Resposta segura")

    def test_uses_fallback_for_whitespace_reply(self):
        self.assertEqual(sanitize_reply_never_empty("   \t", "Resposta segura"), "Resposta segura")

    def test_uses_default_when_both_are_empty(self):
        self.assertTrue(sanitize_reply_never_empty("", "").strip())

    def test_sanitizer_output_is_used(self):
        self.assertEqual(
            sanitize_reply_never_empty("resposta", "fallback", lambda value: value.upper()),
            "RESPOSTA",
        )

    def test_empty_sanitizer_output_uses_fallback(self):
        self.assertEqual(
            sanitize_reply_never_empty("resposta", "fallback", lambda value: "  "),
            "fallback",
        )

    def test_sanitizer_exception_preserves_original(self):
        def broken(_value):
            raise RuntimeError("sanitizer unavailable")

        self.assertEqual(sanitize_reply_never_empty(" resposta ", "fallback", broken), "resposta")

    def test_non_string_sanitizer_output_uses_fallback(self):
        self.assertEqual(
            sanitize_reply_never_empty("resposta", "fallback", lambda _value: None),
            "fallback",
        )


if __name__ == "__main__":
    unittest.main()

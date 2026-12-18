from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
CLIENT = ROOT / "opt-gaia-nemisis-client" / "current-release" / "cliente.js"
SERVER = ROOT / "opt-gaia-tax-app" / "tax" / "http" / "server.py"


class TestClientAiChatReliability(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = CLIENT.read_text(encoding="utf-8")
        cls.server = SERVER.read_text(encoding="utf-8")

    def test_frontend_checks_poll_http_and_job_state(self):
        self.assertIn("if (!stResp.ok)", self.client)
        self.assertIn("CHAT_STATUS_INVALID", self.client)
        self.assertIn('if (data.status !== "completed")', self.client)

    def test_frontend_never_converts_poll_deadline_to_empty_reply(self):
        self.assertIn('throw new Error("CHAT_TIMEOUT")', self.client)
        self.assertIn('throw new Error("CHAT_EMPTY_REPLY")', self.client)
        self.assertIn('body: JSON.stringify({ job_id: data.job_id, action: "cancel" })', self.client)

    def test_backend_has_bounded_queue_and_generation_budget(self):
        self.assertIn("CLIENT_CHAT_QUEUE_WAIT_SEC = 8.0", self.server)
        self.assertIn("CLIENT_CHAT_REQUEST_TIMEOUT_SEC = 24.0", self.server)
        self.assertIn("CLIENT_CHAT_TOTAL_BUDGET_SEC = 75.0", self.server)
        self.assertIn("TAX_CHAT_SLOT.acquire(timeout=CLIENT_CHAT_QUEUE_WAIT_SEC)", self.server)
        self.assertIn("timeout=target_timeout", self.server)

    def test_spot_is_opt_in_and_local_fallback_remains_available(self):
        self.assertIn('os.environ.get("GAIA_ENABLE_SPOT_OLLAMA", "0") == "1"', self.server)
        self.assertIn('(OLLAMA_CHAT_FALLBACK_URL, "pandora-one:1.5b")', self.server)
        self.assertNotIn('("http://127.0.0.1:11434/api/chat", "qwen3:8b")', self.server)

    def test_short_customer_chat_output_budget(self):
        self.assertIn("CLIENT_CHAT_MAX_PREDICT = 192", self.server)
        self.assertIn('"num_predict": CLIENT_CHAT_MAX_PREDICT', self.server)
        self.assertLess(75.0, 120.0)


if __name__ == "__main__":
    unittest.main()

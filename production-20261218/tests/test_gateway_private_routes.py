"""Regression tests for private portal route registration."""
import ast
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GATEWAY = ROOT / "opt-gaia-public-portal" / "gateway.py"


def assignments(source: str) -> dict:
    tree = ast.parse(source)
    found = {}
    for node in tree.body:
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id in {"PRIVATE_GET", "AUTH_POST"}:
                    found[target.id] = ast.literal_eval(node.value)
    return found


class TestGatewayPrivateRoutes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = GATEWAY.read_text(encoding="utf-8")
        cls.registry = assignments(cls.source)

    def test_client_admin_users_alias_is_private(self):
        self.assertIn("/api/client/admin/users", self.registry["PRIVATE_GET"])
        self.assertIn("/api/admin/users", self.registry["PRIVATE_GET"])
        self.assertRegex(self.source, r"path\\.path in \\(\x27/api/admin/users\x27, \'/api/client/admin/users\x27\\) and re\\.fullmatch")

    def test_sensitive_post_routes_remain_authenticated(self):
        self.assertIn("/api/admin/users/delete", self.registry["AUTH_POST"])
        self.assertIn("/api/portal/lgpd/delete", self.registry["AUTH_POST"])

    def test_private_registry_participates_in_auth_gate(self):
        self.assertIn("path.path in PRIVATE_GET", self.source)
        self.assertIn("needs_auth = not guest_ok", self.source)


if __name__ == "__main__":
    unittest.main()

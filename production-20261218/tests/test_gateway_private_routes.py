import ast
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GATEWAY = ROOT / "opt-gaia-public-portal" / "gateway.py"
PRIVATE_TLS = ROOT / "opt-gaia-public-portal" / "private_tls.py"
SERVER = ROOT / "opt-gaia-portal-api" / "server.py"
LAMBDA = ROOT / "lambdas" / "gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ" / "index.py"


def assignment_value(source, name):
    tree = ast.parse(source)
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(
            isinstance(target, ast.Name) and target.id == name
            for target in node.targets
        ):
            return ast.literal_eval(node.value)
    raise AssertionError(f"assignment {name!r} not found")


class TestPrivatePortalAdminAlias(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.gateway = GATEWAY.read_text(encoding="utf-8")
        cls.private_tls = PRIVATE_TLS.read_text(encoding="utf-8")
        cls.server = SERVER.read_text(encoding="utf-8")
        cls.lambda_source = LAMBDA.read_text(encoding="utf-8")

    def test_private_get_allowlist_includes_alias(self):
        private_get = assignment_value(self.gateway, "PRIVATE_GET")
        self.assertIn("/api/admin/users", private_get)
        self.assertIn("/api/client/admin/users", private_get)

    def test_alias_query_guard_matches_canonical_and_is_bounded(self):
        self.assertIn(
            "path.path in ('/api/admin/users', '/api/client/admin/users') and re.fullmatch",
            self.gateway,
        )
        pattern = r"((search=[A-Za-z0-9@._%+-]{0,120}|limit=[0-9]{1,3}|offset=[0-9]{1,6})&?){0,3}"
        self.assertIsNotNone(re.fullmatch(pattern, "limit=10"))
        self.assertIsNone(re.fullmatch(pattern, "limit=1000"))

    def test_gateway_dispatches_alias_to_existing_admin_backend_handler(self):
        self.assertIn(
            "path.path in ('/api/admin/users','/api/client/admin/users','/api/admin/users/delete'",
            self.gateway,
        )
        self.assertIn(
            "if self.path.split('?')[0] in ('/api/admin/users', '/api/client/admin/users'):",
            self.server,
        )

    def test_private_tls_service_uses_the_gateway_handler(self):
        self.assertIn("from gateway import Server,Handler", self.private_tls)
        self.assertIn("TLS((sys.argv[1],8445),Handler)", self.private_tls)

    def test_lambda_wrapper_forwards_alias_to_private_tls_listener(self):
        self.assertIn("if p in ('/api/admin/users','/api/client/admin/users'):", self.lambda_source)
        self.assertIn("http.client.HTTPSConnection(os.environ['TARGET_IP'],8445", self.lambda_source)
        self.assertIn("8445", self.lambda_source)

    def test_admin_list_requires_admin_before_database_reads(self):
        start = self.server.index("def _handle_admin_users_list(self):")
        end = self.server.index("def _handle_admin_users_delete(self):", start)
        handler = self.server[start:end]
        self.assertIn("subject, info = self._require_admin()", handler)
        self.assertIn("if not subject:", handler)
        self.assertLess(handler.index("self._require_admin()"), handler.index("auth_query("))

    def test_admin_delete_remains_admin_protected(self):
        start = self.server.index("def _handle_admin_users_delete(self):")
        end = self.server.index("def _handle_lgpd_export(self):", start)
        handler = self.server[start:end]
        self.assertIn("subject, info = self._require_admin()", handler)
        self.assertIn("if not subject:", handler)


if __name__ == "__main__":
    unittest.main()

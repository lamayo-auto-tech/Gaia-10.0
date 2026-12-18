import ast
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LAMBDA = ROOT / "lambdas" / "gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ" / "index.py"
SERVER = ROOT / "opt-gaia-portal-api" / "server.py"
GATEWAY = ROOT / "opt-gaia-public-portal" / "gateway.py"


def assignment_value(source, name):
    tree = ast.parse(source)
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(
            isinstance(target, ast.Name) and target.id == name
            for target in node.targets
        ):
            return ast.literal_eval(node.value)
    raise AssertionError(f"assignment {name!r} not found")


class TestAdminUsersAliasLambda(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lambda_source = LAMBDA.read_text(encoding="utf-8")
        cls.server_source = SERVER.read_text(encoding="utf-8")
        cls.gateway_source = GATEWAY.read_text(encoding="utf-8")
        cls.private_get = assignment_value(cls.gateway_source, "PRIVATE_GET")
        cls.extra_routes = assignment_value(cls.lambda_source, "EXTRA_ROUTES")

    def test_client_alias_is_explicitly_allowlisted(self):
        self.assertIn("GET /api/admin/users", self.extra_routes)
        self.assertIn("GET /api/client/admin/users", self.extra_routes)

    def test_alias_query_validation_matches_canonical_route(self):
        guard = (
            "if q and route in ('GET /api/admin/users', "
            "'GET /api/client/admin/users') and re.fullmatch("
        )
        self.assertIn(guard, self.lambda_source)
        pattern = r"((search=[A-Za-z0-9@._%+-]{0,120}|limit=[0-9]{1,3}|offset=[0-9]{1,6})&?){0,3}"
        self.assertIsNotNone(re.fullmatch(pattern, "limit=10"))
        self.assertIsNone(re.fullmatch(pattern, "limit=1000"))

    def test_lambda_still_forwards_session_credentials(self):
        self.assertIn(
            "if incoming.get('authorization'):headers['Authorization']=incoming['authorization']",
            self.lambda_source,
        )
        self.assertIn(
            "elif incoming.get('cookie'):headers['Cookie']=incoming['cookie']",
            self.lambda_source,
        )

    def test_backend_alias_uses_the_same_admin_handler(self):
        self.assertIn(
            "if self.path.split('?')[0] in ('/api/admin/users', '/api/client/admin/users'):",
            self.server_source,
        )

    def test_admin_list_requires_admin_before_database_reads(self):
        start = self.server_source.index("def _handle_admin_users_list(self):")
        end = self.server_source.index("def _handle_admin_users_delete(self):", start)
        handler = self.server_source[start:end]
        self.assertIn("subject, info = self._require_admin()", handler)
        self.assertIn("if not subject:", handler)
        self.assertLess(handler.index("self._require_admin()"), handler.index("auth_query("))

    def test_gateway_alias_is_private_and_query_allowlisted(self):
        self.assertIn("/api/client/admin/users", self.private_get)
        self.assertIn("path.path in ('/api/admin/users', '/api/client/admin/users') and re.fullmatch(", self.gateway_source)
        self.assertIn("path.path in PRIVATE_GET", self.gateway_source)
        self.assertIn("elif path.path in ('/api/admin/users','/api/client/admin/users','/api/admin/users/delete'", self.gateway_source)

    def test_gateway_fail_sends_no_body_for_head(self):
        start = self.gateway_source.index("    def fail(self, code):")
        end = self.gateway_source.index("    def _handle_alias(self, method):", start)
        fail = self.gateway_source[start:end]
        self.assertIn("if self.command != 'HEAD':", fail)
        self.assertIn("self.wfile.write(raw)", fail)
        self.assertLess(fail.index("if self.command != 'HEAD':"), fail.index("self.wfile.write(raw)"))

    def test_admin_delete_remains_admin_protected(self):
        start = self.server_source.index("def _handle_admin_users_delete(self):")
        end = self.server_source.index("def _handle_lgpd_export(self):", start)
        handler = self.server_source[start:end]
        self.assertIn("subject, info = self._require_admin()", handler)
        self.assertIn("if not subject:", handler)


if __name__ == "__main__":
    unittest.main()

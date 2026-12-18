import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SERVER = ROOT / "opt-gaia-portal-api" / "server.py"


class TestAdminUsersAliasBackend(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = SERVER.read_text(encoding="utf-8")

    def test_alias_dispatches_to_the_same_admin_handler(self):
        self.assertIn(
            "if self.path.split('?')[0] in ('/api/admin/users', '/api/client/admin/users'):",
            self.source,
        )

    def test_admin_list_requires_admin_before_database_reads(self):
        start = self.source.index("def _handle_admin_users_list(self):")
        end = self.source.index("def _handle_admin_users_delete(self):", start)
        handler = self.source[start:end]
        self.assertIn("subject, info = self._require_admin()", handler)
        self.assertIn("if not subject:", handler)
        self.assertLess(handler.index("self._require_admin()"), handler.index("auth_query("))

    def test_admin_delete_remains_admin_protected(self):
        start = self.source.index("def _handle_admin_users_delete(self):")
        end = self.source.index("def _handle_lgpd_export(self):", start)
        handler = self.source[start:end]
        self.assertIn("subject, info = self._require_admin()", handler)
        self.assertIn("if not subject:", handler)


if __name__ == "__main__":
    unittest.main()

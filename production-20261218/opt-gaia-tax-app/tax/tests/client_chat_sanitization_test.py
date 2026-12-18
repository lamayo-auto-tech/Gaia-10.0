import ast
import re
import unittest
from pathlib import Path


def load_sanitizer():
    source_path = Path(__file__).parents[1] / "http" / "server.py"
    tree = ast.parse(source_path.read_text(encoding="utf-8"))
    function = next(
        node for node in tree.body
        if isinstance(node, ast.FunctionDef) and node.name == "_sanitize_client_chat_text"
    )
    module = ast.Module(body=[function], type_ignores=[])
    namespace = {"Any": object, "re": re}
    exec(compile(module, str(source_path), "exec"), namespace)
    return namespace["_sanitize_client_chat_text"]


sanitize = load_sanitizer()


class ClientChatSanitizationTests(unittest.TestCase):
    def test_twenty_messages_are_clean_and_bounded(self):
        for index in range(1, 21):
            raw = f"Mensagem {index}" + chr(0) + chr(7) + " válida"
            clean = sanitize(raw, 2000)
            self.assertIn(f"Mensagem {index}", clean)
            self.assertTrue(all(ord(ch) >= 32 for ch in clean))
            self.assertLessEqual(len(clean), 2000)

    def test_length_cap_and_whitespace(self):
        self.assertEqual(len(sanitize("X" * 3000, 2000)), 2000)
        self.assertEqual(sanitize("  mensagem válida  "), "mensagem válida")

    def test_line_endings_are_normalized(self):
        self.assertEqual(sanitize("linha 1" + chr(13) + chr(10) + "linha 2"), "linha 1" + chr(10) + "linha 2")


if __name__ == "__main__":
    unittest.main()

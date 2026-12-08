import importlib.util
from pathlib import Path
import shutil
import tempfile
import unittest


DIRECTORY = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("configure", DIRECTORY / "configure.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class DeploymentConfigurationTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.directory = Path(self.temporary.name)
        for name in (".env.example", "judge0.conf.example", "backend.env.example", "ai-agent.env.example"):
            shutil.copyfile(DIRECTORY / name, self.directory / name)

    def test_generated_secrets_match_services_and_existing_application_keys_are_preserved(self):
        backend = self.directory / "backend.env"
        backend.write_text("EXAM_ENCRYPTION_KEY=existing-key\n", encoding="utf-8")
        module.configure(self.directory, "https://demo.vercel.app")
        first = (self.directory / ".env").read_text(encoding="utf-8")
        config = (self.directory / "judge0.conf").read_text(encoding="utf-8")
        values = dict(line.split("=", 1) for line in first.splitlines())
        self.assertEqual(len({values[key] for key in module.SECRET_KEYS}), len(module.SECRET_KEYS))
        self.assertIn(f"POSTGRES_PASSWORD={values['JUDGE_POSTGRES_PASSWORD']}", config)
        self.assertIn(f"AUTHN_TOKEN={values['JUDGE_API_TOKEN']}", config)
        module.configure(self.directory, "https://demo.vercel.app/")
        self.assertEqual((self.directory / ".env").read_text(encoding="utf-8"), first)
        self.assertEqual(backend.read_text(encoding="utf-8"), "EXAM_ENCRYPTION_KEY=existing-key\n")

    def test_partial_existing_config_is_rejected_instead_of_silently_rotating_database_passwords(self):
        path = self.directory / ".env"
        original = "API_DOMAIN=soes-api.duckdns.org\nPOSTGRES_PASSWORD=\n"
        path.write_text(original, encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "refusing to rotate"):
            module.configure(self.directory, "https://demo.vercel.app")
        self.assertEqual(path.read_text(encoding="utf-8"), original)

    def test_invalid_frontend_origins_are_rejected_before_writing_secrets(self):
        for origin in ("http://demo.vercel.app", "https://demo.vercel.app/path", "https://user:pass@demo.vercel.app", "https://demo.vercel.app\nINJECTED=value"):
            with self.subTest(origin=origin), self.assertRaises(ValueError):
                module.configure(self.directory, origin)
        self.assertFalse((self.directory / ".env").exists())


if __name__ == "__main__":
    unittest.main()

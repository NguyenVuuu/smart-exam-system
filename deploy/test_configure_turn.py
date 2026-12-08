import importlib.util
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("configure_turn", Path(__file__).with_name("configure-turn.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class TurnConfigurationTests(unittest.TestCase):
    def test_preserves_secrets_and_updates_ip_without_rotating_turn_secret(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            (directory / ".env").write_text("# Keep settings\nPOSTGRES_PASSWORD=existing\nPOSTGRES_DB=soes_db_refactor\n")
            module.configure_turn(directory, "52.197.134.143", "172.31.11.243")
            first = (directory / ".env").read_text()
            config = (directory / "turnserver.conf").read_text()
            self.assertIn("external-ip=52.197.134.143/172.31.11.243", config)
            self.assertIn("denied-peer-ip=169.254.0.0-169.254.255.255", config)
            self.assertIn("use-auth-secret", config)
            self.assertIn("POSTGRES_PASSWORD=existing", first)
            self.assertIn("POSTGRES_DB=soes_db_refactor", first)
            secret = first.split("TURN_SHARED_SECRET=")[1].splitlines()[0]
            self.assertIn(f"static-auth-secret={secret}", config)
            module.configure_turn(directory, "52.197.134.144", "172.31.11.243")
            second = (directory / ".env").read_text()
            self.assertIn(f"TURN_SHARED_SECRET={secret}", second)
            self.assertEqual(second.count("TURN_URLS="), 1)
            self.assertIn("turn:52.197.134.144:3478?transport=tcp", second)

    def test_rejects_invalid_ips_before_writing(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            (directory / ".env").write_text("UNCHANGED=yes\n")
            for public in ("127.0.0.1", "169.254.169.254", "52.197.134.143\nno-auth"):
                with self.assertRaises(ValueError):
                    module.configure_turn(directory, public, "172.31.11.243")
            self.assertEqual((directory / ".env").read_text(), "UNCHANGED=yes\n")
            self.assertFalse((directory / "turnserver.conf").exists())


if __name__ == "__main__":
    unittest.main()

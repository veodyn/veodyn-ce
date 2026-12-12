import base64
import json
import tempfile
import unittest
from pathlib import Path

from known_values_test_support import derive

FAKE = "synthetic-fixture-value-0001"
FAKE_WORD = "zebrafixturequiltsynthetic"


def values(key, value):
    return [component for _suffix, component in derive.components(key, value)]


class Components(unittest.TestCase):
    def test_plain_value_and_its_base64_form(self):
        self.assertEqual(values("API_KEY", FAKE), [FAKE, base64.b64encode(FAKE.encode()).decode()])

    def test_short_values_are_skipped(self):
        self.assertEqual(values("API_KEY", "abc1234"), [])

    def test_obvious_non_secrets_are_skipped(self):
        for key, value in (
            ("DB_HOST", "postgres-primary.svc.cluster.local"),
            ("SOMETHING", "redis.internal.example.com"),
            ("PORT", "543254325432"),
            ("ENABLED", "false"),
            ("POSTGRES_USER", "postgresadmin"),
            ("BASE_URL", "https://api.example.com/v1/items"),
            ("NOTIFY", "someone@example.com"),
        ):
            with self.subTest(key=key):
                self.assertEqual(values(key, value), [])

    def test_access_key_ids_are_kept_despite_the_id_suffix(self):
        self.assertIn("AKIASYNTHETICFIXTURE01", values("S3_ACCESS_KEY_ID", "AKIASYNTHETICFIXTURE01"))

    def test_connection_url_yields_its_password(self):
        found = values("DATABASE_URL", f"postgresql://app:{FAKE_WORD}@db.example:5432/app")
        self.assertIn(FAKE_WORD, found)

    def test_url_with_a_long_path_token_is_kept(self):
        url = "https://hooks.example.com/services/" + FAKE.replace("-", "") + "Zx9"
        self.assertIn(url, values("WEBHOOK", url))

    def test_json_leaves_are_extracted(self):
        blob = json.dumps({"type": "service_account", "client_secret": FAKE, "nested": {"token": FAKE_WORD}})
        found = values("credentials.json", blob)
        self.assertIn(FAKE, found)
        self.assertIn(FAKE_WORD, found)
        self.assertNotIn("service_account", found)

    def test_dockerconfig_auth_yields_the_password(self):
        auth = base64.b64encode(f"robot:{FAKE_WORD}".encode()).decode()
        blob = json.dumps({"auths": {"registry.example": {"username": "robot", "auth": auth}}})
        self.assertIn(FAKE_WORD, values(".dockerconfigjson", blob))

    def test_private_key_body_lines_are_extracted(self):
        body = (FAKE.replace("-", "") * 3)[:64]
        pem = f"-----BEGIN PRIVATE KEY-----\n{body}\n{body[::-1]}\n-----END PRIVATE KEY-----\n"
        found = values("tls.key", pem)
        self.assertIn(body, found)
        self.assertIn(body[::-1], found)

    def test_certificates_are_public_and_skipped(self):
        pem = "-----BEGIN CERTIFICATE-----\n" + "A" * 64 + "\n-----END CERTIFICATE-----\n"
        self.assertEqual(values("tls.crt", pem), [])

    def test_env_file_lines_are_split(self):
        found = values("app.env", f"MODE=prod\nAPI_TOKEN={FAKE}\n")
        self.assertIn(FAKE, found)
        self.assertNotIn("MODE=prod", found)

    def test_config_file_keeps_only_secret_named_keys(self):
        found = values("broker.conf", f"queue_locator = balanced_everywhere\nadmin_password = {FAKE_WORD}\n")
        self.assertEqual(found, [FAKE_WORD, base64.b64encode(FAKE_WORD.encode()).decode()])

    def test_script_text_keeps_only_random_looking_pieces(self):
        script = "#!/usr/bin/env bash\nclickhouse-client --database historical_stage \\\n  --key Zq8wPLm3TrV0aXc9Yu\n"
        self.assertEqual(values("init.sh", script)[:1], ["Zq8wPLm3TrV0aXc9Yu"])

    def test_placeholders_are_skipped(self):
        for value in ("REPLACE_ME", "changeme-please", "placeholder-value", "your-api-key-here", "xxxxxxxxxxxx"):
            with self.subTest(value=value):
                self.assertEqual(values("API_KEY", value), [])


class Document(unittest.TestCase):
    def test_entries_carry_sources_and_live_flag(self):
        records = [
            derive.Record("ns/s/A", FAKE, ("k8s:ns/s/A",), True),
            derive.Record("dump/s/A", FAKE, ("dump:s/A",), False),
        ]
        doc = derive.build_document(records)
        (entry,) = doc["entries"]
        self.assertTrue(entry["live"])
        self.assertEqual(entry["sources"], ["dump:s/A", "k8s:ns/s/A"])
        self.assertEqual(entry["label"], "ns/s/A")

    def test_rebuild_keeps_salt_and_carries_old_entries_as_not_live(self):
        first = derive.build_document([derive.Record("a/K", FAKE, ("k8s:a/K",), True)])
        second = derive.build_document([derive.Record("b/K", FAKE_WORD, ("k8s:b/K",), True)], previous=first)
        self.assertEqual(first["salt"], second["salt"])
        by_label = {entry["label"]: entry for entry in second["entries"]}
        self.assertFalse(by_label["a/K"]["live"])
        self.assertTrue(by_label["b/K"]["live"])

    def test_written_file_is_owner_only_and_has_no_plaintext(self):
        path = Path(tempfile.mkdtemp()) / "fp.json"
        records = [
            derive.Record("a/K", FAKE, ("k8s:a/K",), True),
            derive.Record("a/W", FAKE_WORD, ("k8s:a/W",), True),
        ]
        derive.write_document(derive.build_document(records), path)
        self.assertEqual(path.stat().st_mode & 0o777, 0o600)
        written = path.read_text()
        self.assertNotIn(FAKE, written)
        self.assertNotIn(FAKE_WORD, written)


if __name__ == "__main__":
    unittest.main()

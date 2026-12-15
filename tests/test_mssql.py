"""Offline tests. No user profiles, agent sockets or SQL servers are used."""

import io
import json
import os
import stat
import sys
import tempfile
import unittest
from pathlib import Path
from subprocess import CompletedProcess
from unittest.mock import patch

SKILLS = Path(__file__).resolve().parents[1] / "skills"
ONPREM = SKILLS / "mssql-onprem"
QUERIES = SKILLS / "mssql-procedure-inspect" / "queries"
sys.path.insert(0, str(ONPREM / "scripts"))

import connection
import credentials
import mssql


class MSSQLTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        home = patch.dict(os.environ, HOME=tmp.name)
        home.start()
        self.addCleanup(home.stop)
        self.data = json.loads((ONPREM / "templates/connections.example.json").read_text())
        self.data["password"] = "test-only!'한글 $()"

    def cli(self, *args):
        with patch.object(sys, "argv", ["mssql.py", *args]):
            return mssql.main()

    def test_empty_and_invalid_profile(self):
        with patch("shutil.which", return_value="present"):
            with self.assertRaisesRegex(credentials.ProfileError, "NOT_CONFIGURED"):
                self.cli("status")
        self.assertFalse(credentials.directory().exists())
        for name in ("", "../other", "a/b", "-override"):
            with self.assertRaisesRegex(credentials.ProfileError, "INVALID_PROFILE"):
                credentials.profile_path(name)
        for key, value in [("port", 0), ("port", 65536), ("password", ""),
                           ("host", "a,123"), ("trust_server_certificate", "false")]:
            with self.assertRaisesRegex(credentials.ProfileError, "INVALID_PROFILE"):
                credentials.save("dev", {**self.data, key: value})

    def test_store_only_ciphertext_and_preserve_it_on_failed_edit(self):
        with patch.object(credentials, "_gpg", return_value=b"ciphertext") as gpg:
            credentials.save("dev", self.data)
            self.assertEqual(json.loads(gpg.call_args.args[0]), self.data)
            self.assertTrue(gpg.call_args.kwargs["encrypt"])
            with self.assertRaisesRegex(credentials.ProfileError, "ALREADY_EXISTS"):
                credentials.save("dev", self.data)
            gpg.side_effect = credentials.ProfileError("GPG_ERROR")
            with self.assertRaisesRegex(credentials.ProfileError, "GPG_ERROR"):
                credentials.save("dev", self.data, replace=True)
        path = credentials.profile_path("dev")
        self.assertEqual(list(path.parent.iterdir()), [path])
        self.assertEqual(path.read_bytes(), b"ciphertext")
        self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600)
        self.assertEqual(stat.S_IMODE(path.parent.stat().st_mode), 0o700)
        self.assertEqual(credentials.profiles(), ["dev"])
        path.chmod(0o644)
        with self.assertRaisesRegex(credentials.ProfileError, "UNSAFE_PATH"):
            credentials.load("dev")

    def test_locked_never_prompts_or_calls_sqlcmd(self):
        with patch.object(credentials, "_gpg", return_value=b"ciphertext"):
            credentials.save("dev", self.data)
        failure = CompletedProcess([], 2, b"", b"[GNUPG:] ERROR get_passphrase 85")
        with patch("subprocess.run", return_value=failure) as run:
            with self.assertRaisesRegex(credentials.ProfileError, "LOCKED"):
                self.cli("query", "dev", "SELECT 1")
            run.assert_called_once()
            args = run.call_args.args[0]
            self.assertEqual(args[0], "gpg")
            self.assertIn("--batch", args)
            self.assertEqual(args[args.index("--pinentry-mode") + 1], "error")

    def test_edit_and_confirmed_removal_affect_only_selected_alias(self):
        with patch.object(credentials, "_gpg", return_value=b"original"):
            credentials.save("dev", self.data)
            credentials.save("demo", self.data)
        path = credentials.profile_path("dev")
        stdout = io.StringIO()
        with patch.object(sys.stdin, "isatty", return_value=True), \
             patch.object(sys, "stdout", stdout), \
             patch("builtins.input", side_effect=["", "", "NewDB", "", "y", "demo", "dev"]), \
             patch("getpass.getpass", return_value="replacement"), \
             patch.object(credentials, "_gpg", side_effect=[
                 json.dumps(self.data).encode(), b"updated"
             ]) as gpg:
            self.assertEqual(self.cli("edit", "dev"), 0)
            updated = json.loads(gpg.call_args.args[0])
            self.assertEqual(updated["database"], "NewDB")
            self.assertTrue(updated["trust_server_certificate"])
            self.assertEqual(updated["password"], "replacement")
            with self.assertRaisesRegex(credentials.ProfileError, "CANCELLED"):
                self.cli("remove", "dev")
            self.assertEqual(path.read_bytes(), b"updated")
            self.assertEqual(self.cli("remove", "dev"), 0)
            self.assertFalse(path.exists())
        self.assertEqual(credentials.profile_path("demo").read_bytes(), b"original")
        self.assertNotIn("replacement", stdout.getvalue())
        self.assertNotIn(self.data["password"], stdout.getvalue())

    def test_bad_decryption_is_not_reported_as_ready(self):
        with patch.object(credentials, "_gpg", return_value=b"ciphertext"):
            credentials.save("dev", self.data)
        with patch("shutil.which", return_value="present"), \
             patch.object(credentials, "_gpg", return_value=b"not-json"), \
             patch.object(connection, "execute") as execute:
            with self.assertRaisesRegex(credentials.ProfileError, "INVALID_PROFILE"):
                self.cli("status", "dev")
            with self.assertRaisesRegex(credentials.ProfileError, "INVALID_PROFILE"):
                self.cli("test", "dev")
            execute.assert_not_called()

    def test_interactive_commands_require_a_terminal(self):
        with patch.object(sys, "stdin", io.StringIO("")):
            for cmd in ("init", "add", "edit", "unlock", "remove"):
                with self.assertRaisesRegex(credentials.ProfileError, "TERMINAL_REQUIRED"):
                    self.cli(cmd, "dev")

    def test_connection_and_sql_errors(self):
        with patch.dict(os.environ, SQLCMDINI="unwanted.sql", SQLCMDPASSWORD="old"), \
             patch("subprocess.run", return_value=CompletedProcess([], 7)) as run:
            self.assertEqual(connection.execute(self.data, "SELECT 1"), 7)
            args = run.call_args.args[0]
            self.assertEqual(args[0], "sqlcmd")
            self.assertTrue({"-N", "-x", "-b", "-W"}.issubset(args))
            self.assertFalse({"-C", "-P", self.data["password"]}.intersection(args))
            self.assertEqual(args[args.index("-d") + 1], self.data["database"])
            self.assertEqual(run.call_args.kwargs["env"]["SQLCMDPASSWORD"], self.data["password"])
            self.assertNotIn("SQLCMDINI", run.call_args.kwargs["env"])
            self.assertEqual(os.environ["SQLCMDPASSWORD"], "old")
            self.assertNotIn(self.data["password"].encode(), run.call_args.kwargs["input"])

    def test_batches_and_parameters(self):
        sql = connection.batch("\ufeffSELECT @term\nGO\nSELECT 1", ["term=O'Brien_한글%"])
        self.assertEqual(sql.decode(), "DECLARE @term nvarchar(max) = N'O''Brien_한글%';\n"
                         "SELECT @term\nGO\nSELECT 1\nGO\n")
        for unsafe in (" :setvar X 1", "SELECT 1\n!! echo", "\ufeff:r file", ":connect other"):
            with self.assertRaisesRegex(credentials.ProfileError, "INVALID_SQL"):
                connection.batch(unsafe, [])
        for value in ("bad key=test", "key=x\nGO", "key=x\r:connect", "missing"):
            with self.assertRaisesRegex(credentials.ProfileError, "INVALID_PARAM"):
                connection.batch("SELECT 1", [value])

    def test_procedure_files_through_the_shared_cli(self):
        self.data["trust_server_certificate"] = True
        with patch.object(credentials, "load", return_value=self.data), \
             patch("subprocess.run", return_value=CompletedProcess([], 0)) as run:
            for stem in ("find", "find-in-source", "inspect", "definition"):
                path = QUERIES / (stem + ".sql")
                params = ["--param", "term=Order"] if stem.startswith("find") else [
                    "--param", "schema=sales", "--param", "name=GetOrder"]
                if stem == "definition":
                    params.append("--full")
                self.assertEqual(self.cli("query", "dev", "-d", "Other", "-i", str(path), *params), 0)
                args = run.call_args.args[0]
                self.assertEqual(args[args.index("-d") + 1], "Other")
                self.assertIn("-C", args)
                self.assertEqual("-y" in args, stem == "definition")
                self.assertEqual("-W" in args, stem != "definition")
                sql = run.call_args.kwargs["input"].decode()
                self.assertIn(path.read_text(), sql)
                self.assertNotRegex(sql, r"(?im)^\s*EXEC(?:UTE)?\b")
                self.assertIn("DECLARE @term" if stem.startswith("find") else "DECLARE @schema", sql)


if __name__ == "__main__":
    unittest.main()

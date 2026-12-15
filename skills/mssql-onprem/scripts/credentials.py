"""Store one complete SQL login per profile. Only ciphertext goes to disk."""

import json
import os
import re
import stat
import subprocess
import tempfile
from pathlib import Path

ALIAS = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,63}")


class ProfileError(Exception):
    """An error that can be shown without revealing credentials."""


def directory():
    return Path.home() / ".config" / "ai-skills" / "mssql"


def profile_path(name):
    if not ALIAS.fullmatch(name):
        raise ProfileError("INVALID_PROFILE: use a short alias such as dev or team-dev.")
    return directory() / f"{name}.json.gpg"


def profiles():
    folder = directory()
    if not folder.exists():
        return []
    _check_private(folder, folder=True)
    names = (p.name.removesuffix(".json.gpg") for p in folder.glob("*.json.gpg"))
    return sorted(name for name in names if ALIAS.fullmatch(name))


def validate(data):
    if not isinstance(data, dict):
        raise ProfileError("INVALID_PROFILE: expected a JSON object.")
    for key in ("host", "database", "username", "password"):
        value = data.get(key)
        if not isinstance(value, str) or not value or any(c in value for c in "\r\n\0"):
            raise ProfileError(f"INVALID_PROFILE: check {key}.")
    if not re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.-]*", data["host"]):
        raise ProfileError("INVALID_PROFILE: enter a hostname or IPv4 address and a separate port.")
    if type(data.get("port")) is not int or not 1 <= data["port"] <= 65535:
        raise ProfileError("INVALID_PROFILE: port must be between 1 and 65535.")
    if not isinstance(data.get("trust_server_certificate", False), bool):
        raise ProfileError("INVALID_PROFILE: trust_server_certificate must be a boolean.")


def _gpg(data, *, encrypt=False, interactive=False):
    args = ["gpg", "--quiet", "--status-fd", "2", "--output", "-"]
    env = os.environ.copy()
    if interactive:
        if not os.isatty(0):
            raise ProfileError("TERMINAL_REQUIRED: run this command in your own terminal.")
        env["GPG_TTY"] = os.ttyname(0)
    else:
        # A background agent must never launch pinentry or read a password from stdin.
        args += ["--batch", "--no-tty", "--pinentry-mode", "error"]
    args += ["--symmetric", "--cipher-algo", "AES256"] if encrypt else ["--decrypt"]
    result = subprocess.run(args, input=data, capture_output=True, env=env)
    if result.returncode or not result.stdout:
        if not interactive and b"ERROR get_passphrase" in result.stderr:
            raise ProfileError("LOCKED: run unlock for this profile in your terminal.")
        raise ProfileError("GPG_ERROR: check gpg-agent, pinentry and the encrypted profile.")
    return result.stdout


def _check_private(path, *, folder=False):
    info = path.lstat()
    expected = stat.S_ISDIR if folder else stat.S_ISREG
    if not expected(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
        mode = "700" if folder else "600"
        raise ProfileError(f"UNSAFE_PATH: check ownership and permissions ({mode}) of {path}.")


def save(name, data, *, replace=False):
    path = profile_path(name)
    validate(data)
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    _check_private(path.parent, folder=True)
    if path.exists() and not replace:
        raise ProfileError("ALREADY_EXISTS: use edit to change an existing profile.")
    encrypted = _gpg(json.dumps(data).encode(), encrypt=True, interactive=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        temp = Path(tmp.name)
        try:
            tmp.write(encrypted)
            tmp.flush()
            if replace:
                _check_private(path)
                temp.replace(path)
            else:
                os.link(temp, path)  # Never overwrite a concurrent registration.
        finally:
            temp.unlink(missing_ok=True)


def existing_profile(name):
    path = profile_path(name)
    if not path.exists():
        raise ProfileError(f"NOT_CONFIGURED: run init {name} in your terminal.")
    _check_private(path.parent, folder=True)
    _check_private(path)
    return path


def load(name, *, interactive=False):
    plaintext = _gpg(existing_profile(name).read_bytes(), interactive=interactive)
    try:
        data = json.loads(plaintext)
    except (UnicodeError, json.JSONDecodeError):
        raise ProfileError("INVALID_PROFILE: decrypted data is not valid JSON.") from None
    validate(data)
    return data

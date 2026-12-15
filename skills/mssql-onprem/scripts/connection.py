"""Run trusted T-SQL through the ODBC edition of sqlcmd."""

import os
import re
import subprocess

from credentials import ProfileError


def batch(sql, params):
    """Build a UTF-8 batch. Never expand sqlcmd variables or accept client commands."""
    sql = sql.removeprefix("\ufeff")
    if not sql.strip() or "\0" in sql:
        raise ProfileError("INVALID_SQL: provide non-empty UTF-8 SQL.")
    if any(line.lstrip().startswith((":", "!!")) for line in sql.splitlines()):
        raise ProfileError("INVALID_SQL: sqlcmd commands are disabled. Use T-SQL and GO.")
    declarations = []
    for param in params:
        key, sep, value = param.partition("=")
        if not sep or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]{0,126}", key):
            raise ProfileError("INVALID_PARAM: use --param name=value.")
        if any(c in value for c in "\r\n\0"):
            raise ProfileError("INVALID_PARAM: only single-line text is supported.")
        literal = value.replace("'", "''")
        declarations.append(f"DECLARE @{key} nvarchar(max) = N'{literal}';")
    return "\n".join([*declarations, sql, "GO", ""]).encode("utf-8")


def execute(profile, sql, *, database=None, params=(), full=False):
    target = profile["database"] if database is None else database
    if not target.strip() or any(c in target for c in "\r\n\0"):
        raise ProfileError("INVALID_DATABASE: specify one database name.")
    args = ["sqlcmd", "-S", f"tcp:{profile['host']},{profile['port']}", "-N"]
    if profile.get("trust_server_certificate"):
        args.append("-C")
    args += ["-d", target, "-U", profile["username"], "-b", "-x", "-r1", "-w", "65535"]
    args += ["-y", "0"] if full else ["-W"]
    # Keep inherited startup scripts, alternative logins and scripting variables out.
    env = {k: v for k, v in os.environ.items() if not k.upper().startswith(("SQLCMD", "OSQL"))}
    env["SQLCMDPASSWORD"] = profile["password"]
    return subprocess.run(args, input=batch(sql, params), env=env).returncode

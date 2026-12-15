"""SQL Server profile management and query entry point."""

import argparse
import getpass
import shutil
import sys
import warnings
from pathlib import Path

import connection
import credentials
from credentials import ProfileError


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("list", help="List registered aliases without decrypting anything")
    for name, help_text in [
        ("init", "Register a login interactively"),
        ("add", "Register another login"),
        ("edit", "Change a login interactively"),
        ("remove", "Delete a profile after confirmation"),
        ("status", "Check dependencies and optionally the profile's GPG cache"),
        ("unlock", "Open pinentry to warm the GPG cache"),
        ("test", "Check the connection with SELECT 1"),
        ("query", "Run T-SQL or a UTF-8 file with GO batches"),
    ]:
        cmd = commands.add_parser(name, help=help_text)
        cmd.add_argument("profile", nargs="?" if name in ("init", "status") else None)
        if name in ("test", "query"):
            cmd.add_argument("-d", "--database", help="Use this database on the same server")
        if name == "query":
            source = cmd.add_mutually_exclusive_group()
            source.add_argument("sql", nargs="?", help="T-SQL text, defaults to stdin")
            source.add_argument("-i", "--file", type=Path, help="UTF-8 SQL file")
            cmd.add_argument("--param", action="append", default=[], metavar="NAME=VALUE",
                             help="Declare a Unicode text variable in the first batch")
            cmd.add_argument("--full", action="store_true", help="Keep long SQL definitions")
    return parser.parse_args()


def register(name, *, edit=False):
    path = credentials.profile_path(name)
    if path.exists() and not edit:
        raise ProfileError(f"ALREADY_EXISTS: run edit {name} to change it.")
    old = credentials.load(name, interactive=True) if edit else {}

    def prompt(key, label, default=""):
        value = old.get(key, default)
        suffix = f" [{value}]" if value != "" else ""
        return input(f"{label}{suffix}: ").strip() or str(value)

    host = prompt("host", "Host")
    port = prompt("port", "Port", 1433)
    if not port.isascii() or not port.isdecimal() or len(port) > 5:
        raise ProfileError("INVALID_PROFILE: expected a numeric port.")
    database = prompt("database", "Default database")
    username = prompt("username", "SQL username")
    trust = input("Skip TLS certificate verification for this server? [y/N]: ").lower()
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        password = getpass.getpass("SQL password: ")
    data = {
        "host": host, "port": int(port), "database": database, "username": username,
        "password": password, "trust_server_certificate": trust in ("y", "yes"),
    }
    credentials.save(name, data, replace=edit)
    print(f"SAVED {name}. Check the connection with test {name}.")


def main():
    args = arguments()
    command = args.command
    if command == "list":
        for alias in credentials.profiles():
            print(alias)
        return 0
    if command in ("init", "add", "edit", "remove", "unlock") and not sys.stdin.isatty():
        raise ProfileError("TERMINAL_REQUIRED: run this command in your own terminal.")
    if command in ("init", "add", "edit"):
        name = args.profile or input("Profile name: ").strip()
        register(name, edit=command == "edit")
        return 0
    if command == "remove":
        path = credentials.existing_profile(args.profile)
        if input(f"Type {args.profile} to delete this encrypted profile: ") != args.profile:
            raise ProfileError("CANCELLED")
        path.unlink()
        print(f"REMOVED {args.profile}")
        return 0
    if command == "status":
        missing = [app for app in ("gpg", "gpg-agent", "pinentry", "sqlcmd") if not shutil.which(app)]
        if missing:
            raise ProfileError("MISSING_DEPENDENCY: " + ", ".join(missing) + ". See README.md.")
        if not args.profile:
            aliases = credentials.profiles()
            if not aliases:
                raise ProfileError("NOT_CONFIGURED: run init in your terminal. See README.md.")
            print("CONFIGURED:", ", ".join(aliases))
            return 0
    profile = credentials.load(args.profile, interactive=command == "unlock")
    if command in ("status", "unlock"):
        print(f"READY {args.profile}")
        return 0
    if command == "test":
        return connection.execute(profile, "SET NOCOUNT ON; SELECT 1 AS connected;",
                                  database=args.database)
    if args.file:
        sql = args.file.read_text(encoding="utf-8-sig")
    elif args.sql is not None:
        sql = args.sql
    elif not sys.stdin.isatty():
        sql = sys.stdin.read()
    else:
        raise ProfileError("INVALID_SQL: supply a query, --file or stdin.")
    return connection.execute(profile, sql, database=args.database, params=args.param, full=args.full)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except ProfileError as exc:
        sys.exit(str(exc))
    except (EOFError, KeyboardInterrupt, getpass.GetPassWarning):
        sys.exit("CANCELLED: interactive input unavailable or cancelled.")
    except UnicodeError:
        sys.exit("INVALID_ENCODING: use a UTF-8 terminal and SQL input.")
    except OSError as exc:
        sys.exit(f"LOCAL_ERROR: {exc.strerror}. Check dependencies, file paths and permissions.")

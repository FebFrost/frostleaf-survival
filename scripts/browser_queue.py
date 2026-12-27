"""Offline browser receipts. No runner, connection or launch action in the CLI."""
import argparse
import json
import re
import sqlite3
import subprocess
from contextlib import closing
from pathlib import Path
from uuid import UUID

TESTS = ("first-night", "stairs", "works", "title")
SPECIAL = ("temporary", "recording", "replay", "preview", "failure")
NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')"


def git(*args):
    return subprocess.check_output(["git", *args], cwd=Path(__file__).resolve().parents[1],
                                   encoding="utf-8").strip()


def revision(args):
    if args.draft is not None:
        if not re.fullmatch("[a-f0-9]{64}", args.draft):
            raise ValueError("--draft requires lowercase SHA-256 of an immutable snapshot")
        return "sha256:" + args.draft
    commit = git("rev-parse", "--verify", "HEAD^{commit}")
    if not args.head and git("status", "--porcelain", "--untracked-files=normal"):
        raise ValueError("dirty tree: specify --draft SHA256 or --head for committed files only")
    return "git:" + commit


def connect(path):
    db = sqlite3.connect(path, timeout=5)
    db.row_factory = sqlite3.Row
    db.executescript(f"""
        CREATE TABLE IF NOT EXISTS requests(
            id INTEGER PRIMARY KEY, kind TEXT NOT NULL, ticket INTEGER NOT NULL,
            revision TEXT NOT NULL, previous INTEGER UNIQUE, batch INTEGER,
            status TEXT DEFAULT 'queued', queued TEXT DEFAULT ({NOW}),
            started TEXT, finished TEXT, result TEXT);
        CREATE INDEX IF NOT EXISTS identity_key ON requests(kind,ticket,revision,id);
        CREATE TABLE IF NOT EXISTS subscriptions(
            job INTEGER, agent TEXT, joined TEXT DEFAULT ({NOW}), withdrawn TEXT);
        CREATE UNIQUE INDEX IF NOT EXISTS subscribed ON subscriptions(job,agent)
            WHERE withdrawn IS NULL;
        CREATE TABLE IF NOT EXISTS batches(
            id INTEGER PRIMARY KEY, started TEXT DEFAULT ({NOW}), finished TEXT,
            active INTEGER UNIQUE, result TEXT);
    """)
    legacy = db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='jobs'").fetchone()
    if legacy and db.execute("SELECT 1 FROM jobs LIMIT 1").fetchone():
        db.close()
        raise ValueError("legacy jobs found, stop for manual migration")
    return db


def show(db, number):
    row = db.execute("SELECT * FROM requests WHERE id=?", (number,)).fetchone()
    if not row:
        raise ValueError("unknown id")
    people = db.execute("SELECT agent,joined,withdrawn FROM subscriptions WHERE job=?", (number,))
    return dict(row, subscriptions=[dict(r) for r in people])


def add(db, kind, ticket, version, agent, after=None):
    agent = str(UUID(agent))
    if not re.fullmatch(r"git:[0-9a-f]{40}|sha256:[0-9a-f]{64}", version):
        raise ValueError("invalid revision")
    if kind in TESTS:
        if ticket != 0:
            raise ValueError("fixed tests do not take a case number")
    elif kind not in SPECIAL or not 1 <= ticket <= 999999999:
        raise ValueError("use a positive --case number for special requests")
    key = kind, ticket, version
    with db:
        db.execute("BEGIN IMMEDIATE")
        last = db.execute("""SELECT * FROM requests WHERE kind=? AND ticket=? AND revision=?
                             ORDER BY id DESC LIMIT 1""", key).fetchone()
        if last and last["status"] in ("failed", "cancelled", "interrupted"):
            if after != last["id"]:
                raise ValueError(f"closed job {last['id']}, manual new request requires --after {last['id']}")
        elif after is not None:
            raise ValueError("--after must identify the latest failed, interrupted or cancelled job")
        if not last or after is not None:
            number = db.execute("""INSERT INTO requests(kind,ticket,revision,previous)
                                   VALUES(?,?,?,?)""", (*key, after)).lastrowid
        else:
            number = last["id"]
        db.execute("INSERT OR IGNORE INTO subscriptions(job,agent) VALUES(?,?)", (number, agent))
        return show(db, number)


def cancel(db, number, agent):
    with db:
        db.execute("BEGIN IMMEDIATE")
        if show(db, number)["status"] != "queued":
            raise ValueError("only queued requests can be withdrawn")
        if not db.execute(f"""UPDATE subscriptions SET withdrawn=({NOW})
                              WHERE job=? AND agent=? AND withdrawn IS NULL""",
                          (number, str(UUID(agent)))).rowcount:
            raise ValueError("no such active subscriber")
        db.execute(f"""UPDATE requests SET status='cancelled',finished=({NOW}),result='withdrawn'
                       WHERE id=? AND NOT EXISTS
                       (SELECT 1 FROM subscriptions WHERE job=? AND withdrawn IS NULL)""", (number, number))
        return show(db, number)


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    commands = parser.add_subparsers(dest="action", required=True)
    submit = commands.add_parser("add", allow_abbrev=False)
    submit.add_argument("kind", choices=TESTS + SPECIAL)
    submit.add_argument("--case", type=int, default=0)
    submit.add_argument("--after", type=int)
    version = submit.add_mutually_exclusive_group()
    version.add_argument("--draft")
    version.add_argument("--head", action="store_true")
    commands.add_parser("list")
    commands.add_parser("show").add_argument("id", type=int)
    withdraw = commands.add_parser("cancel", allow_abbrev=False)
    withdraw.add_argument("id", type=int)
    for action in submit, withdraw:
        action.add_argument("--agent", required=True, help="requesting thread/agent UUID")
    args = parser.parse_args()
    common = Path(git("rev-parse", "--path-format=absolute", "--git-common-dir"))
    with closing(connect(common / "frostleaf-browser.sqlite3")) as db:
        if args.action == "add":
            data = add(db, args.kind, args.case, revision(args), args.agent, args.after)
        elif args.action == "list":
            data = {"jobs": [show(db, r[0]) for r in db.execute("SELECT id FROM requests ORDER BY id")],
                    "batches": [dict(r) for r in db.execute("SELECT * FROM batches ORDER BY id")]}
        elif args.action == "cancel":
            data = cancel(db, args.id, args.agent)
        else:
            data = show(db, args.id)
        print(json.dumps(data, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, sqlite3.Error, subprocess.CalledProcessError, OverflowError) as exc:
        raise SystemExit(str(exc))

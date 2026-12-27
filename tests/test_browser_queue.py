"""Offline only. All writable state lives in a temporary directory."""
import ast
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tests"))
sys.path.insert(0, str(ROOT / "scripts"))
import browser_queue as q
import browser_batch as batch

V = "sha256:" + "a" * 64
A, B = str(uuid4()), str(uuid4())


class Fake:
    verified_revision = V

    def __init__(self):
        self.events = []

    @contextmanager
    def session(self, version):
        self.events.append("open")
        try:
            yield self
        finally:
            self.events.append("exit")

    def run(self, kind):
        def suite(new_page, base):
            with new_page():
                self.events.append(kind)
        return batch.run_isolated(self, suite)

    def new_context(self, **options):
        self.events.append("context")
        return self

    def new_page(self):
        return object()

    def close(self):
        self.events.append("close")


class QueueTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "queue.db"
        self.db = q.connect(self.path)
        self.addCleanup(self.db.close)
        self.provider = Fake()

    def submit(self, kind="title", agent=A, after=None, version=V):
        return q.add(self.db, kind, 0, version, agent, after)["id"]

    def test_subscriptions(self):
        self.assertEqual(self.submit(), self.submit())
        self.assertEqual(self.submit(agent=B), 1)
        with self.assertRaises(ValueError):
            q.cancel(self.db, 1, str(uuid4()))
        self.assertEqual(q.cancel(self.db, 1, A)["status"], "queued")
        r = q.cancel(self.db, 1, B)
        self.assertEqual(len(r["subscriptions"]), 2)
        self.assertEqual(r["status"], "cancelled")
        with self.assertRaises(ValueError):
            self.submit()
        self.assertEqual(self.submit(after=1), 2)
        self.assertEqual(self.submit(version="git:" + "b"*40), 3)

    def test_batch(self):
        self.submit()
        self.submit("stairs")
        with self.assertRaises(ValueError):
            batch.dispatch(self.db, [2], V, self.provider)
        batch.dispatch(self.db, [1, 2], V, self.provider)
        self.assertEqual(self.provider.events, ["open", "context", "title", "close",
                                                "context", "stairs", "close", "exit"])
        self.assertEqual(self.submit(agent=B), 1)
        for i in (1, 2):
            row = q.show(self.db, i)
            self.assertTrue(row["started"] and row["finished"])
            self.assertEqual(row["status"], "passed")
        with self.assertRaises(ValueError):
            batch.dispatch(self.db, [1], V, self.provider)

    def test_special_head(self):
        q.add(self.db, "preview", 13, V, A)
        self.submit()
        for ids in ([1], [2], [1, 2]):
            with self.assertRaises(ValueError):
                batch.dispatch(self.db, ids, V, self.provider)
        self.assertFalse(self.provider.events)
        batch.close_unsupported(self.db, 1)
        self.assertEqual(q.show(self.db, 1)["result"], "unsupported-not-run")
        self.assertEqual(q.show(self.db, 2)["status"], "queued")

    def test_no_provider_or_wrong_snapshot(self):
        self.submit()
        with self.assertRaises(ValueError):
            batch.dispatch(self.db, [1], V, None)
        self.assertEqual(q.show(self.db, 1)["status"], "queued")
        self.provider.verified_revision = "git:" + "b"*40
        with self.assertRaises(RuntimeError):
            batch.dispatch(self.db, [1], V, self.provider)
        self.assertEqual(self.provider.events, ["open", "exit"])

    def test_failure_stops(self):
        self.submit()
        self.submit("stairs")
        with patch.object(self.provider, "new_page", side_effect=RuntimeError("sensitive")):
            with self.assertRaises(RuntimeError):
                batch.dispatch(self.db, [1, 2], V, self.provider)
        self.assertEqual(self.provider.events, ["open", "context", "close", "exit"])
        self.assertNotIn("sensitive", str(q.show(self.db, 1)))
        self.assertEqual(q.show(self.db, 1)["status"], "failed")
        self.assertEqual(q.show(self.db, 2)["status"], "queued")
        with self.assertRaises(RuntimeError):
            batch.dispatch(self.db, [2], V, self.provider)
        self.assertEqual(self.submit(after=1), 3)

    def test_process_loss(self):
        self.submit()
        self.submit("stairs")
        code = """import browser_batch as b, browser_queue as q, sys
b._claim(q.connect(sys.argv[1]), 1, sys.argv[2])"""
        subprocess.run([sys.executable, "-B", "-c", code, self.path, V],
                       cwd=ROOT / "scripts", check=True)
        with self.assertRaises(RuntimeError):
            batch.dispatch(self.db, [2], V, self.provider)
        self.assertEqual(self.submit(), 1)
        self.assertFalse(self.provider.events)
        batch.confirm_stopped(self.db, 1)
        self.assertEqual(q.show(self.db, 1)["status"], "interrupted")
        self.assertEqual(q.show(self.db, 2)["status"], "queued")

    def test_shared_cli(self):
        # Two temporary Git worktree pointers, no checkout, hooks, commits or real queue.
        repo = self.path.parent / "repo"
        subprocess.run(["git", "init", "-q", repo], check=True)
        common = repo / ".git"
        processes = []
        for index, agent in enumerate((A, B)):
            tree = self.path.parent / str(index)
            private = common / "worktrees" / str(index)
            private.mkdir(parents=True)
            (private / "commondir").write_text("../..\n")
            (private / "HEAD").write_text("ref: refs/heads/test\n")
            (tree / "scripts").mkdir(parents=True)
            (tree / ".git").write_text("gitdir: " + private.as_posix() + "\n", encoding="utf-8")
            script = tree / "scripts/browser_queue.py"
            shutil.copyfile(ROOT / "scripts/browser_queue.py", script)
            processes.append(subprocess.Popen([sys.executable, "-B", script, "add", "title",
                                               "--draft", V[7:], "--agent", agent], stdout=subprocess.PIPE))
        for proc in processes:
            out, _ = proc.communicate(timeout=15)
            self.assertEqual(proc.returncode, 0)
            self.assertEqual(json.loads(out)["id"], 1)
        shared = q.connect(common / "frostleaf-browser.sqlite3")
        self.addCleanup(shared.close)
        self.assertEqual(len(q.show(shared, 1)["subscriptions"]), 2)

    def test_reject_payloads(self):
        for kind, ticket, version, agent in [("https://example.invalid", 2, V, A),
                                             ("title", 0, "cmd", A), ("title", 0, V, "secret"),
                                             ("preview", 0, V, A)]:
            with self.assertRaises(ValueError):
                q.add(self.db, kind, ticket, version, agent)

    def test_stairs_remote_dev_urls(self):
        from types import SimpleNamespace
        import first_night_stairs_browser as stairs

        urls = []
        original = stairs.climb

        class NavigationRecorded(Exception):
            pass

        def record(url):
            urls.append(url)
            raise NavigationRecorded

        def capture(page, trial, url):
            with self.assertRaises(NavigationRecorded):
                original(page, trial, url)

        page = SimpleNamespace(on=lambda *_: None, goto=record)
        with patch.object(self.provider, "new_page", return_value=page), \
                patch.object(stairs, "climb", capture), patch("builtins.print"):
            batch.run_isolated(self.provider, stairs.run)
        self.assertEqual(urls, [
            "http://127.0.0.1:5173/first-night.html?trial=cabin",
            "http://127.0.0.1:5173/first-night.html?trial=stairs",
        ])
        self.assertEqual(self.provider.events, ["context", "close"] * 2)

    def test_works_context_and_artifacts(self):
        from types import SimpleNamespace
        import browser_suites
        import first_night_works_browser as works
        calls = []

        def record(page, url):
            calls.append((page, url, os.environ["FN_SHOTS"]))

        modules = {"first_night_browser": SimpleNamespace(play=record, run=None)}
        with patch.dict(sys.modules, modules), patch.object(works, "play", record), \
                patch.dict(os.environ, FN_SHOTS=str(self.path.parent)):
            for _ in range(2):
                browser_suites.run_suite(self.provider, "works")
        for start in (0, 2):
            prepare, play = calls[start:start+2]
            self.assertIs(prepare[0], play[0])
            self.assertEqual(prepare[1], play[1] + "?seed=4")
            self.assertEqual(prepare[2], play[2])
        self.assertNotEqual(calls[0][2], calls[2][2])
        self.assertEqual(self.provider.events, ["context", "close"] * 2)

    def test_dirty_tree(self):
        from argparse import Namespace
        args = Namespace(head=False, draft=None)
        with patch.object(q, "git", side_effect=["a"*40, " M file"]):
            with self.assertRaises(ValueError):
                q.revision(args)
        args.draft = V[7:]
        self.assertEqual(q.revision(args), V)

    def test_entry_guards(self):
        scripts = list((ROOT / "tests").glob("*_browser.py"))
        self.assertEqual(len(scripts), 4)
        for p in scripts:
            source = p.read_text(encoding="utf-8")
            self.assertNotIn("playwright", source)
            self.assertNotIn(".launch(", source)
            self.assertIsInstance(ast.parse(source).body[1].body[0], ast.Raise)
            proc = subprocess.run([sys.executable, "-I", "-S", p], capture_output=True)
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn(b"browser_queue.py add", proc.stderr)
        preview = ROOT / "scripts/check_white_line_art.py"
        if preview.exists():
            fn = next(n for n in ast.parse(preview.read_bytes()).body if getattr(n, "name", "") == "preview")
            self.assertIsInstance(fn.body[0], ast.Raise)


if __name__ == "__main__":
    unittest.main()

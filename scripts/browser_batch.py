"""Dispatcher API only. No provider is configured or discovered here."""
from contextlib import contextmanager

from browser_queue import NOW, TESTS


def _claim(db, number, version, batch=None):
    with db:
        db.execute("BEGIN IMMEDIATE")
        head = db.execute("SELECT * FROM requests WHERE status='queued' ORDER BY id LIMIT 1").fetchone()
        if not head or head["id"] != number or head["revision"] != version or head["kind"] not in TESTS:
            raise ValueError("expected an approved built-in test at FIFO head for this revision")
        if batch is None:
            if db.execute("SELECT 1 FROM batches WHERE active=1").fetchone():
                raise RuntimeError("busy or interrupted batch, manual review required")
            batch = db.execute("INSERT INTO batches(active) VALUES(1)").lastrowid
        elif not db.execute("SELECT 1 FROM batches WHERE id=? AND active=1", (batch,)).fetchone():
            raise RuntimeError("lost batch lock")
        db.execute(f"UPDATE requests SET status='running',started=({NOW}),batch=? WHERE id=?",
                   (batch, number))
        return batch, head["kind"]


def _finish(db, number, batch, status, result):
    with db:
        if not db.execute(f"""UPDATE requests SET status=?,result=?,finished=({NOW})
                              WHERE id=? AND batch=? AND status='running'""",
                          (status, result, number, batch)).rowcount:
            raise RuntimeError("claim lost")


def dispatch(db, ids, version, provider):
    """Only an explicitly supplied, trusted remote adapter may own the session."""
    ids = tuple(ids)
    if provider is None or not ids or not __debug__:
        raise ValueError("remote provider, explicit approvals and enabled assertions required")
    with db:
        db.execute("BEGIN IMMEDIATE")
        rows = db.execute("SELECT * FROM requests WHERE status='queued' ORDER BY id LIMIT ?", (len(ids),))
        if tuple(r["id"] for r in rows if r["revision"] == version and r["kind"] in TESTS) != ids:
            raise ValueError("batch must be an exact trusted FIFO prefix at one revision")
    number = ids[0]
    batch, kind = _claim(db, number, version)
    completed = False
    try:
        with provider.session(version) as session:
            for i, number in enumerate(ids):
                if i:
                    _, kind = _claim(db, number, version, batch)
                if session.verified_revision != version:
                    raise RuntimeError("unverified remote snapshot")
                if session.run(kind) is not True:
                    raise RuntimeError("missing positive result")
                if i < len(ids) - 1:
                    _finish(db, number, batch, "passed", "assertions-ok")
            completed = True
        if not completed:
            raise RuntimeError("session suppressed failure")
        _finish(db, number, batch, "passed", "assertions-ok")
        with db:
            db.execute(f"""UPDATE batches SET active=NULL,finished=({NOW}),result='completed'
                           WHERE id=? AND active=1""", (batch,))
    except BaseException:
        # Never persist arbitrary exception text. Keep the durable lock until reviewed.
        with db:
            db.execute(f"""UPDATE requests SET status='failed',finished=({NOW}),result='batch-stopped'
                           WHERE batch=? AND status='running'""", (batch,))
            db.execute("UPDATE batches SET result='review-required' WHERE id=?", (batch,))
        raise


def confirm_stopped(db, batch):
    """Dispatcher only, AFTER independent confirmation of worker and session termination."""
    with db:
        if not db.execute(f"""UPDATE batches SET active=NULL,finished=({NOW}),result='stop-confirmed'
                              WHERE id=? AND active=1""", (batch,)).rowcount:
            raise ValueError("no matching active batch")
        db.execute(f"""UPDATE requests SET status='interrupted',finished=({NOW}),result='unknown'
                       WHERE batch=? AND status='running'""", (batch,))


def run_isolated(browser, suite):
    """Real execution only on an authorized isolated remote worker.
    Browser and Vite DEV must share that worker's loopback. Never invoke locally
    with a real browser, forward ports, or accept caller-provided URLs.
    """
    if not __debug__:
        raise RuntimeError("assertions disabled")

    @contextmanager
    def new_page():
        context = browser.new_context(viewport={"width": 1280, "height": 720})
        try:
            yield context.new_page()
        finally:
            context.close()

    suite(new_page, "http://127.0.0.1:5173")
    return True


def close_unsupported(db, number):
    """Only after dispatcher confirms non-execution with subscribers."""
    with db:
        db.execute("BEGIN IMMEDIATE")
        head = db.execute("SELECT * FROM requests WHERE status='queued' ORDER BY id LIMIT 1").fetchone()
        if not head or head["id"] != number or head["kind"] in TESTS:
            raise ValueError("expected unsupported head")
        db.execute(f"""UPDATE requests SET status='cancelled',finished=({NOW}),
                       result='unsupported-not-run' WHERE id=?""", (number,))

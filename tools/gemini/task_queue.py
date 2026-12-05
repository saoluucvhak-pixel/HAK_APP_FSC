"""Offline queue core; no network, no credentials, no provider authorization.
A persistent shared worker host is required before production integration.
"""
import sqlite3
import re
from contextlib import contextmanager

TASKS = {"GM-05-add", "GM-05-clamp"}

class Queue:
    def __init__(self, path):
        self.db = sqlite3.connect(path, timeout=10, isolation_level=None)
        self.db.execute("PRAGMA busy_timeout=10000")
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA synchronous=FULL")
        self.db.executescript("""
        CREATE TABLE IF NOT EXISTS task(
          id TEXT PRIMARY KEY, kind TEXT NOT NULL, status TEXT NOT NULL,
          run_id TEXT, sha TEXT, result TEXT
        );
        CREATE TABLE IF NOT EXISTS quota_reservation(
          task_id TEXT PRIMARY KEY, bucket TEXT NOT NULL, units INTEGER NOT NULL CHECK(units>0)
        );
        CREATE TABLE IF NOT EXISTS events(
          seq INTEGER PRIMARY KEY, task_id TEXT NOT NULL,
          status TEXT NOT NULL, detail TEXT NOT NULL
        );
        """)
    @contextmanager
    def tx(self):
        self.db.execute("BEGIN IMMEDIATE")
        try:
            yield
            self.db.execute("COMMIT")
        except BaseException:
            self.db.execute("ROLLBACK")
            raise
    def event(self, tid, status, detail):
        self.db.execute("INSERT INTO events(task_id,status,detail) VALUES(?,?,?)",
                        (tid,status,detail))
    def enqueue(self, tid, kind, run_id, sha):
        if not re.fullmatch(r"[A-Z0-9-]{8,64}",tid) or kind not in TASKS:
            raise ValueError("invalid task")
        with self.tx():
            cur=self.db.execute("INSERT OR IGNORE INTO task VALUES(?,?,'QUEUED',?,?,NULL)",
                                (tid,kind,run_id,sha))
            if cur.rowcount!=1:
                return False
            self.event(tid,"QUEUED","accepted")
            return True
    def block_next(self):
        # No caller-provided boolean or budget may authorize a provider request.
        # Until a trusted provider adapter exists, the only worker action is block.
        with self.tx():
            row=self.db.execute("SELECT id FROM task WHERE status='QUEUED' ORDER BY rowid LIMIT 1").fetchone()
            if not row:
                return None
            tid=row[0]
            self.db.execute("UPDATE task SET status='BLOCKED_QUOTA_UNVERIFIED',result='NOT_RUN' WHERE id=?",(tid,))
            self.event(tid,"BLOCKED_QUOTA_UNVERIFIED","zero provider calls")
            return tid
    def simulate_reservation(self, tid, bucket, limit, units=1):
        """Test-only accounting. Never authorizes a live provider request."""
        if not isinstance(limit,int) or not isinstance(units,int) or limit<0 or units<=0:
            raise ValueError("invalid quota")
        if not re.fullmatch(r"SIM-[A-Z0-9-]{1,64}",bucket):
            raise ValueError("simulation bucket required")
        with self.tx():
            row=self.db.execute("SELECT status FROM task WHERE id=?",(tid,)).fetchone()
            if not row or row[0]!="QUEUED":
                return "DENIED"
            if self.db.execute("SELECT 1 FROM quota_reservation WHERE task_id=?",(tid,)).fetchone():
                return "DUPLICATE"
            used=self.db.execute("SELECT COALESCE(SUM(units),0) FROM quota_reservation WHERE bucket=?",(bucket,)).fetchone()[0]
            if used+units>limit:
                self.event(tid,"SIM_QUOTA_EXHAUSTED","no reservation")
                return "EXHAUSTED"
            self.db.execute("INSERT INTO quota_reservation VALUES(?,?,?)",(tid,bucket,units))
            self.event(tid,"SIM_QUOTA_RESERVED","offline only")
            return "SIM_RESERVED"
    def status(self, tid):
        row=self.db.execute("SELECT status FROM task WHERE id=?",(tid,)).fetchone()
        return row[0] if row else None
    def close(self):
        self.db.close()

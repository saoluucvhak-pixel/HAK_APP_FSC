import unittest
import tempfile
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from task_queue import Queue

class QueueTests(unittest.TestCase):
    def test_persistence(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"queue.db"
            q=Queue(path)
            self.assertTrue(q.enqueue("TEST-0001","GM-05-add","1","sha"))
            q.close()
            q=Queue(path)
            self.assertEqual(q.status("TEST-0001"),"QUEUED")
            self.assertEqual(q.block_next(),"TEST-0001")
            q.close()
            q=Queue(path)
            self.assertEqual(q.status("TEST-0001"),"BLOCKED_QUOTA_UNVERIFIED")
            self.assertFalse(q.enqueue("TEST-0001","GM-05-clamp","2","sha"))
            self.assertIsNone(q.block_next())
            self.assertEqual(q.db.execute("SELECT count(*) FROM events").fetchone()[0],2)
            q.close()
    def test_concurrent(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"queue.db"
            q=Queue(path)
            q.close()
            def invoke(action):
                q=Queue(path)
                try:
                    if action=="enqueue":
                        return q.enqueue("TEST-0002","GM-05-add","1","sha")
                    return q.block_next()
                finally:
                    q.close()
            with ThreadPoolExecutor(max_workers=8) as pool:
                self.assertEqual(sum(pool.map(invoke,["enqueue"]*16)),1)
                self.assertEqual(list(pool.map(invoke,["block"]*16)).count("TEST-0002"),1)
    def test_rollback(self):
        with tempfile.TemporaryDirectory() as d:
            q=Queue(Path(d)/"queue.db")
            original=q.event
            def fail(*args):
                raise RuntimeError("fault injection")
            q.event=fail
            with self.assertRaises(RuntimeError):
                q.enqueue("TEST-0003","GM-05-add","1","sha")
            self.assertIsNone(q.status("TEST-0003"))
            q.event=original
            self.assertTrue(q.enqueue("TEST-0003","GM-05-add","1","sha"))
            q.event=fail
            with self.assertRaises(RuntimeError):
                q.block_next()
            self.assertEqual(q.status("TEST-0003"),"QUEUED")
            q.close()
    def test_invalid(self):
        with tempfile.TemporaryDirectory() as d:
            q=Queue(Path(d)/"queue.db")
            with self.assertRaises(ValueError):
                q.enqueue("../bad","GM-05-add","1","sha")
            with self.assertRaises(ValueError):
                q.enqueue("TEST-0004","UNKNOWN","1","sha")
            q.close()

    def test_quota_simulation(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"queue.db"
            q=Queue(path)
            for i in range(16):
                q.enqueue(f"QUOTA-{i:04d}","GM-05-add","1","sha")
            q.close()
            def reserve(i):
                q=Queue(path)
                try:
                    return q.simulate_reservation(f"QUOTA-{i:04d}","SIM-DAY",3)
                finally:
                    q.close()
            with ThreadPoolExecutor(max_workers=8) as pool:
                results=list(pool.map(reserve,range(16)))
            self.assertEqual(results.count("SIM_RESERVED"),3)
            self.assertEqual(results.count("EXHAUSTED"),13)
            q=Queue(path)
            winner=results.index("SIM_RESERVED")
            self.assertEqual(q.simulate_reservation(f"QUOTA-{winner:04d}","SIM-DAY",3),"DUPLICATE")
            self.assertEqual(q.db.execute("SELECT SUM(units) FROM quota_reservation").fetchone()[0],3)
            self.assertIsNotNone(q.block_next())
            self.assertEqual(q.status("QUOTA-0000"),"BLOCKED_QUOTA_UNVERIFIED")
            q.close()
    def test_quota_zero_and_invalid(self):
        with tempfile.TemporaryDirectory() as d:
            q=Queue(Path(d)/"queue.db")
            q.enqueue("QUOTA-0001","GM-05-add","1","sha")
            self.assertEqual(q.simulate_reservation("QUOTA-0001","SIM-ZERO",0),"EXHAUSTED")
            with self.assertRaises(ValueError):
                q.simulate_reservation("QUOTA-0001","LIVE",100)
            with self.assertRaises(ValueError):
                q.simulate_reservation("QUOTA-0001","SIM-ZERO",10,-1)
            q.close()

if __name__=="__main__":
    unittest.main()

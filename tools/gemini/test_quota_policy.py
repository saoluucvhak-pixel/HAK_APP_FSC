import unittest
from datetime import datetime, timedelta, timezone
from quota_policy import reserve

class Tests(unittest.TestCase):
    def test_rpm(self):
        now=datetime(2026,12,5,8,30,tzinfo=timezone.utc)
        rows=[]
        for i in range(5):
            status,rows=reserve(rows,str(i),now,1024)
            self.assertEqual(status,"LOCAL_RESERVED")
        self.assertEqual(reserve(rows,"6",now,1024)[0],"EXHAUSTED")
        self.assertEqual(reserve(rows,"6",now+timedelta(seconds=60),1024)[0],"LOCAL_RESERVED")
        self.assertEqual(reserve(rows,"1",now,1024)[0],"DUPLICATE")
    def test_tpm(self):
        now=datetime(2026,12,5,8,30,tzinfo=timezone.utc)
        _,rows=reserve([],"1",now,90000)
        self.assertEqual(reserve(rows,"2",now,10001)[0],"EXHAUSTED")
        self.assertEqual(reserve(rows,"2",now,10000)[0],"LOCAL_RESERVED")
    def test_daily(self):
        now=datetime(2026,12,5,7,59,tzinfo=timezone.utc)
        rows=[dict(id=str(i),at=(now-timedelta(minutes=2)).isoformat(),tokens=1024) for i in range(300)]
        self.assertEqual(reserve(rows,"next",now,1024)[0],"EXHAUSTED")
        self.assertEqual(reserve(rows,"next",now+timedelta(minutes=1),1024)[0],"LOCAL_RESERVED")
    def test_invalid(self):
        now=datetime(2026,12,5,8,30,tzinfo=timezone.utc)
        with self.assertRaises(ValueError): reserve([],"1",now,0)
        with self.assertRaises(ValueError): reserve([],"1",now,True)
        with self.assertRaises(ValueError): reserve([dict(id="x",at=(now+timedelta(seconds=1)).isoformat(),tokens=1)],"1",now,1)

if __name__=="__main__":
    unittest.main()

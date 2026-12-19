"""No network or live credentials. Execute with python3 ops/backup/test_recovery.py."""
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from cryptography.exceptions import InvalidTag
import recovery as r

ROOT = Path(__file__).resolve().parents[2]


class LocalAPI:
    def __init__(self):
        self.dbs = {}
        for i,name in enumerate(r.DBS):
            db = sqlite3.connect(":memory:")
            db.row_factory=sqlite3.Row
            self.dbs[str(i)*32] = db
            if i==0:
                for m in sorted((ROOT/"worker/migrations").glob("*.sql")):
                    db.executescript(m.read_text())
                db.execute("INSERT INTO users VALUES ('a','fixture','sample','sample',50,NULL)")
                db.execute("INSERT INTO sessions VALUES ('fictional','a',100,200)")
            else:
                db.executescript("""
                    CREATE TABLE imdb_ratings (id TEXT PRIMARY KEY, score REAL, votes INTEGER) WITHOUT ROWID;
                    INSERT INTO imdb_ratings VALUES ('tt1',8.7,9223372036854775806),('tt2',9.3,1);
                    CREATE TABLE staging (n INTEGER PRIMARY KEY AUTOINCREMENT, field BLOB, v TEXT);
                    INSERT INTO staging(field,v) VALUES (X'00FF','O''zbekiston'),(NULL,'film 🎬');
                    CREATE INDEX test_idx ON staging(v);
                """)
            db.commit()
        self.changed=False
        self.reads=0

    def request(self,path,sql=None,raw=False):
        if path.startswith("d1/database?"):
            return [dict(uuid=k,name=n) for k,n in zip(self.dbs,r.DBS)]
        if path.startswith("pages/"):
            return {"name":"shuhart","deployment_configs":{"production":{
                "env_vars":{"TEST":{"type":"secret_text","value":"private-placeholder"}}}}}
        if path.endswith("/settings"):
            return {"bindings":[{"name":"X","type":"plain_text","text":"private-placeholder"}]}
        if path.endswith("/schedules"):
            return {"schedules":[]}
        if raw:
            return b"export default {}", "text/javascript"
        if path.endswith("/bookmark"):
            return {"bookmark":str(self.reads) if self.changed else "same"}
        assert path.endswith("/query") and sql.startswith("SELECT ")
        self.reads+=1
        db=self.dbs[path.split("/")[2]]
        db.execute("PRAGMA query_only=ON")
        return [{"success":True,"meta":{"rows_written":0},
                 "results":[dict(row) for row in db.execute(sql)]}]


class Recovery(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root=Path(temp.name)
        self.cf=LocalAPI()
        for db in self.cf.dbs.values():
            self.addCleanup(db.close)

    def test_roundtrip(self):
        src=self.root/"src"
        r.git("init","-b","main",src)
        r.git("-C",src,"-c","user.name=test","-c","user.email=test@example.invalid",
              "commit","--allow-empty","-m","example")
        r.git("-C",src,"branch","other")
        r.git("-C",src,"tag","backup-test")
        bundle=self.root/"snapshot.bundle"
        r.backup_code(bundle,src)
        for data in r.config(self.cf).values():
            self.assertNotIn(b"private-placeholder",data)
        key=r.os.urandom(32).hex()
        blob=r.cloud_snapshot(self.cf,bundle,key)
        target=self.root/"restored"
        r.restore(blob,key,target)
        self.assertEqual(r.refs(src),r.refs(target/"cinema.git"))
        self.assertRaises(FileExistsError,r.restore,blob,key,target)
        self.assertRaises(InvalidTag,r.restore,blob[:-1]+bytes([blob[-1]^1]),key,self.root/"bad")
        self.assertRaises(InvalidTag,r.restore,blob,key+"x",self.root/"wrong")
        self.assertFalse((self.root/"bad").exists())
        with r.contextlib.closing(sqlite3.connect(target/"shuhart-imdb.sqlite")) as restored:
            for table in ("imdb_ratings","staging"):
                expected=self.cf.dbs["1"*32].execute("SELECT * FROM "+table)
                self.assertEqual(list(map(tuple,expected)),restored.execute("SELECT * FROM "+table).fetchall())

    def test_changed(self):
        self.cf.changed=True
        with self.assertRaisesRegex(ValueError,"D1 changed"):
            r.snapshot(self.cf,"0"*32,r.DBS[0])

    def test_refuse_mutations(self):
        client=r.Cloudflare("0"*32,"test")
        with patch.object(client.http,"open") as net:
            with self.assertRaises(ValueError):
                client.request("d1/database/example/query",sql="UPDATE fixture SET name=NULL")
            net.assert_not_called()


if __name__=="__main__":
    unittest.main()

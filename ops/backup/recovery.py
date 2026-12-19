"""ART TV encrypted snapshots. Restores only to a NEW local directory."""
import argparse
import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from datetime import datetime, timezone
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

MAGIC = b"ARTTV1\x00"
DBS = ("shuhart-auth", "shuhart-imdb")
WORKERS = ("vplay-api", "imdb-ratings-import")
REPO = "https://github.com/shuhratdustkobilov/cinema.git"


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def encoded(obj):
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()


def cipher(password, salt):
    require(len(password) >= 32, "Encryption key is too short")
    key = Scrypt(salt=salt, length=32, n=2**16, r=8, p=1).derive(password.encode())
    return AESGCM(key)


def seal(content, password):
    salt, nonce = os.urandom(16), os.urandom(12)
    header = MAGIC + salt + nonce
    return header + cipher(password, salt).encrypt(nonce, content, header)


def unseal(blob, password):
    pos = len(MAGIC)
    require(blob.startswith(MAGIC) and len(blob) >= pos + 44, "Invalid archive")
    header = blob[:pos+28]
    return cipher(password, header[pos:pos+16]).decrypt(header[-12:], blob[pos+28:], header)


def git(*args):
    return subprocess.run(["git", *map(str, args)], check=True, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, env={"PATH": os.environ["PATH"],
                          "GIT_TERMINAL_PROMPT": "0", "GIT_CONFIG_NOSYSTEM": "1",
                          "GIT_CONFIG_GLOBAL": os.devnull}).stdout


def refs(repo):
    return sorted(git("-C", repo, "show-ref", "--heads", "--tags").splitlines())


def check_bundle(bundle, dest):
    git("clone", "--mirror", bundle, dest)
    git("-C", dest, "bundle", "verify", Path(bundle).resolve())
    git("-C", dest, "fsck", "--full", "--no-dangling")
    return refs(dest)


def backup_code(output, source=REPO):
    with tempfile.TemporaryDirectory() as tmp:
        repo = Path(tmp) / "source.git"
        git("init", "--bare", "-b", "main", repo)
        git("-C", repo, "fetch", "--no-tags", source, "refs/heads/*:refs/heads/*",
            "refs/tags/*:refs/tags/*")
        git("-C", repo, "rev-parse", "--verify", "refs/heads/main")
        git("-C", repo, "bundle", "create", Path(output).resolve(), "--all")
        require(check_bundle(output, Path(tmp)/"restore.git") == refs(repo), "Git refs differ")
        print("Verified Git bundle by restoring branches and tags into an empty repository.")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class Cloudflare:
    def __init__(self, account, token):
        require(re.fullmatch("[0-9a-fA-F]{32}", account) and token, "Check Cloudflare configuration")
        self.root = "https://api.cloudflare.com/client/v4/accounts/" + account + "/"
        self.token = token
        self.http = urllib.request.build_opener(NoRedirect)

    def request(self, path, sql=None, raw=False):
        headers = {"Authorization": "Bearer " + self.token, "Accept": "*/*"}
        body = None
        if sql is not None:
            require(path.endswith("/query") and sql.startswith("SELECT "), "Only SELECT is allowed")
            body = encoded({"sql": sql})
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(self.root + path, data=body, headers=headers)
        for attempt in range(4):
            try:
                with self.http.open(req, timeout=45) as resp:
                    data = resp.read()
                    if raw:
                        require(data and resp.headers.get_content_type() not in
                                ("application/json", "text/html"), "Unexpected script format")
                        return data, resp.headers.get("Content-Type", "")
                    obj = json.loads(data)
                    require(obj.get("success") is True and obj.get("result") is not None, "Cloudflare API")
                    return obj["result"]
            except urllib.error.HTTPError as exc:
                if exc.code not in (429, 500, 502, 503, 504) or attempt == 3:
                    raise
            except (urllib.error.URLError, TimeoutError):
                if attempt == 3:
                    raise
            time.sleep(2**(attempt+1))


def select_fields(obj, fields):
    return {k: obj[k] for k in fields.split() if k in obj}


def config(cf):
    pages = cf.request("pages/projects/shuhart")
    require(pages.get("name") == "shuhart", "Pages project mismatch")
    result = select_fields(pages, "name production_branch subdomain domains")
    src = pages.get("source") or {}
    result["source"] = select_fields(src.get("config") or {}, "owner repo_name production_branch production_deployments_enabled preview_deployment_setting deployments_enabled path_includes path_excludes")
    result["build"] = select_fields(pages.get("build_config") or {}, "build_command destination_dir root_dir build_caching_enabled")
    result["deployments"] = {}
    for stage, block in (pages.get("deployment_configs") or {}).items():
        item = select_fields(block, "compatibility_date compatibility_flags usage_model")
        item["env_vars"] = {k: v.get("type") for k, v in (block.get("env_vars") or {}).items()}
        item["services"] = {k: select_fields(v, "service environment entrypoint")
                            for k, v in (block.get("services") or {}).items()}
        result["deployments"][stage] = item
    files = {"pages.json": encoded(result)}
    for worker in WORKERS:
        base = "workers/scripts/" + worker
        settings = cf.request(base + "/settings")
        public = select_fields(settings, "compatibility_date compatibility_flags main_module usage_model placement limits")
        public["bindings"] = [select_fields(b, "type name id namespace_id database_id service environment entrypoint")
                              for b in settings.get("bindings", [])]
        schedules = cf.request(base + "/schedules")
        public["schedules"] = [x["cron"] for x in (schedules.get("schedules", []) if isinstance(schedules,dict) else schedules)]
        files[worker+".script"], public["content_type"] = cf.request(base, raw=True)
        files[worker+".json"] = encoded(public)
    return files


def ident(s):
    return '"' + s.replace('"', '""') + '"'


def lit(v):
    if isinstance(v, str):
        return "'" + v.replace("'", "''") + "'"
    if isinstance(v, bytes):
        return "X'" + v.hex() + "'"
    require(isinstance(v, (float, int)), "Unsupported paging key")
    return str(v)


def wire(col):
    # Encode all SQLite types as text so JS/JSON cannot truncate 64-bit IDs or BLOBs.
    c = ident(col)
    return (f"CASE typeof({c}) WHEN 'null' THEN 'n' WHEN 'blob' THEN 'b'||hex({c}) "
            f"WHEN 'text' THEN 't'||hex({c}) WHEN 'integer' THEN 'i'||CAST({c} AS TEXT) "
            f"WHEN 'real' THEN 'r'||printf('%!.17g',{c}) END")


def decode(v):
    if v == "n":
        return None
    return {"i": int, "r": float, "b": bytes.fromhex,
            "t": lambda h: bytes.fromhex(h).decode()}[v[0]](v[1:])


def read_table(query, table, ddl, db):
    info = db.execute("PRAGMA table_xinfo(" + ident(table) + ")").fetchall()
    cols = [c[1] for c in info if c[6] == 0]
    has_rowid = not re.search(r"\bWITHOUT\s+ROWID\b", ddl, re.I)
    if has_rowid:
        key = next(k for k in ("_rowid_", "rowid", "oid") if k not in {c.lower() for c in cols})
        keys = [key]
        cols = keys + cols
    else:
        keys = [c[1] for c in sorted(info, key=lambda r: r[5]) if c[5]]
    require(keys and cols, "Missing key")
    columns = ",".join(map(ident, cols))
    order = ",".join(map(ident, keys))
    proj = ",".join(wire(c) + f" AS v{i}" for i,c in enumerate(cols))
    qt = ident(table)
    insert = f"INSERT INTO {qt} ({columns}) VALUES (" + ",".join("?" for _ in cols) + ")"
    expected = query(f"SELECT count(*) AS n FROM {qt}")[0]["n"]
    n, last, step = 0, None, 1
    while n < expected:
        condition = "" if last is None else " WHERE ("+order+") > (" + ",".join(map(lit,last))+")"
        sql = f"SELECT {proj} FROM {qt}{condition} ORDER BY {order} LIMIT {step}"
        require(len(sql.encode()) < 99000, "Paging key too long")
        page = query(sql)
        require(page, "Empty page")
        values = [[decode(obj[f"v{i}"]) for i in range(len(cols))] for obj in page]
        db.executemany(insert, values)
        n += len(values)
        new_last = [values[-1][cols.index(c)] for c in keys]
        require(last != new_last, "Non-advancing cursor")
        last = new_last
        step = max(1, min(4000, 1200000//max(1, max(len(encoded(row)) for row in page))))
    require(n == expected, "Table size changed")
    return n


def inspect_db(db):
    require(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)], "Integrity check failed")
    require(not db.execute("PRAGMA foreign_key_check").fetchall(), "Invalid foreign keys")
    return {t: db.execute("SELECT count(*) FROM "+ident(t)).fetchone()[0]
            for (t,) in db.execute("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'")}


def snapshot(cf, dbid, name):
    require(re.fullmatch("[a-fA-F0-9-]{32,36}", dbid), "Invalid D1 id")
    path = "d1/database/" + dbid
    def bookmark():
        b = cf.request(path+"/time_travel/bookmark")["bookmark"]
        require(isinstance(b, str) and b, "No bookmark")
        return b
    def query(sql):
        result = cf.request(path+"/query", sql=sql)
        require(len(result)==1 and result[0].get("success") and
                result[0]["meta"].get("rows_written")==0, "Read validation failed")
        return result[0]["results"]
    start = bookmark()
    schema = query("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY rowid")
    schema = [x for x in schema if not x["name"].startswith(("sqlite_", "_cf_"))
              and not x["tbl_name"].startswith("_cf_")]
    tables = {x["name"]:x["sql"] for x in schema if x["type"]=="table"}
    required = {"users","sessions"} if name == "shuhart-auth" else {"imdb_ratings"}
    require(required.issubset(tables), "Unexpected schema")
    with contextlib.closing(sqlite3.connect(":memory:")) as db:
        db.execute("PRAGMA trusted_schema=OFF")
        db.execute("PRAGMA foreign_keys=OFF")
        for ddl in tables.values():
            require(re.match(r"CREATE\s+TABLE\b", ddl, re.I), "Unsupported table")
            db.execute(ddl)
        counts = {t:read_table(query,t,ddl,db) for t,ddl in tables.items()}
        if db.execute("SELECT 1 FROM sqlite_schema WHERE name='sqlite_sequence'").fetchone():
            db.execute("DELETE FROM sqlite_sequence")
            read_table(query,"sqlite_sequence","",db)
        for obj in schema:
            if obj["type"]!="table":
                require(obj["sql"].lstrip().upper().startswith("CREATE "), "Invalid DDL")
                db.execute(obj["sql"])
        db.commit()
        require(start==bookmark(), "D1 changed while reading")
        require(inspect_db(db)==counts, "Count mismatch")
        return db.serialize(), encoded({"schema":schema,"rows":counts,"bookmark":start})


def package(files, password):
    manifest = {"format": 1, "utc": datetime.now(timezone.utc).isoformat(),
                "files": {name: hashlib.sha256(data).hexdigest() for name,data in files.items()}}
    buf = io.BytesIO()
    with zipfile.ZipFile(buf,"w",zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for name,data in files.items():
            z.writestr(name,data)
        z.writestr("manifest.json",encoded(manifest))
    return seal(buf.getvalue(),password)


def restore(archive, password, target):
    # Never resolve a D1 binding, call Cloudflare, or accept a pre-existing output.
    required = {"pages.json", "cinema.bundle"}
    for n in DBS:
        required.update((n+".sqlite",n+".schema.json"))
    for n in WORKERS:
        required.update((n+".json",n+".script"))
    with zipfile.ZipFile(io.BytesIO(unseal(archive, password))) as z:
        manifest = json.loads(z.read("manifest.json"))
        require(manifest["format"]==1 and set(manifest["files"])==required, "Invalid manifest")
        require(len(z.namelist())==len(required)+1 and set(z.namelist())==required|{"manifest.json"},
                "Invalid paths")
        target.mkdir(mode=0o700, parents=False, exist_ok=False)
        for name in sorted(required):
            data = z.read(name)
            require(hashlib.sha256(data).hexdigest()==manifest["files"][name],"Invalid file")
            (target/name).write_bytes(data)
        (target/"manifest.json").write_bytes(encoded(manifest))
    for n in DBS:
        info=json.loads((target/(n+".schema.json")).read_bytes())
        with contextlib.closing(sqlite3.connect((target/(n+".sqlite")).resolve().as_uri()+"?mode=ro",uri=True)) as db:
            db.execute("PRAGMA trusted_schema=OFF")
            require(inspect_db(db)==info["rows"],"Restored counts differ")
            objects = set(db.execute("SELECT type,name FROM sqlite_schema"))
            require(all((o["type"],o["name"]) in objects for o in info["schema"]), "Object missing")
            # Prove a second new, independent SQL database can be rebuilt.
            with contextlib.closing(sqlite3.connect(":memory:")) as copy:
                copy.execute("PRAGMA trusted_schema=OFF")
                copy.executescript("\n".join(db.iterdump()))
                require(inspect_db(copy)==info["rows"], "SQL replay mismatch")
                for t in info["rows"]:
                    # Compare multisets, independent of insertion order or implicit rowid.
                    def rows(c):
                        q = "SELECT * FROM "+ident(t)
                        return sorted(hashlib.sha256(repr(row).encode()).digest() for row in c.execute(q))
                    require(rows(db)==rows(copy), "Restored data differs")
        print(n + " verified in isolated SQLite, including SQL import and foreign keys.")
    check_bundle(target/"cinema.bundle",target/"cinema.git")
    print("Git archive and both database restores verified.")


def cloud_snapshot(cf, bundle, password):
    inventory = cf.request("d1/database?per_page=100")
    ids = {d["name"]: d["uuid"] for d in inventory if d["name"] in DBS}
    require(set(ids)==set(DBS),"D1 inventory incomplete")
    files = {"cinema.bundle":bundle.read_bytes(), **config(cf)}
    for n in DBS:
        print("Reading "+n+" with read-only queries.",flush=True)
        files[n+".sqlite"], files[n+".schema.json"] = snapshot(cf, ids[n], n)
    return package(files,password)


def main():
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    commands=parser.add_subparsers(dest="cmd",required=True)
    commands.add_parser("code").add_argument("bundle",type=Path)
    b=commands.add_parser("backup")
    b.add_argument("bundle",type=Path)
    b.add_argument("archive",type=Path)
    r=commands.add_parser("restore")
    r.add_argument("archive",type=Path)
    r.add_argument("target",type=Path)
    args=parser.parse_args()
    if args.cmd=="code":
        backup_code(args.bundle)
        return
    key=os.environ.pop("BACKUP_ENCRYPTION_KEY","")
    if args.cmd=="restore":
        restore(args.archive.read_bytes(),key,args.target)
        return
    require(len(key)>=32,"Missing or short archive key")
    api=Cloudflare(os.environ.pop("CLOUDFLARE_ACCOUNT_ID",""),os.environ.pop("CLOUDFLARE_API_TOKEN",""))
    blob=cloud_snapshot(api,args.bundle,key)
    with tempfile.TemporaryDirectory() as td:
        restore(blob,key,Path(td)/"probe")
    with args.archive.open("xb") as f:
        f.write(blob)


if __name__=="__main__":
    try:
        main()
    except Exception as exc:
        # Never print Cloudflare payloads, URLs, session rows or secret values in CI.
        label = "HTTP "+str(exc.code) if isinstance(exc, urllib.error.HTTPError) else type(exc).__name__
        print("Recovery task stopped ("+label+"). No production writes.",file=sys.stderr)
        sys.exit(1)

"""SQLite local workspace. Every write is transactional; secrets are never stored here."""
import json, sqlite3, uuid
from pathlib import Path
from datetime import datetime, timezone
from contextlib import contextmanager

class Store:
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            db.execute('CREATE TABLE IF NOT EXISTS records (kind TEXT, id TEXT, body TEXT, updated TEXT, PRIMARY KEY(kind,id))')
    @contextmanager
    def connect(self):
        db=sqlite3.connect(self.path, timeout=10)
        try:
            with db:yield db
        finally:db.close()
    def put(self, kind, obj, id=None):
        id = id or uuid.uuid4().hex
        stamp = datetime.now(timezone.utc).isoformat()
        with self.connect() as db:
            db.execute('INSERT OR REPLACE INTO records VALUES (?,?,?,?)', (kind,id,json.dumps(obj,allow_nan=False),stamp))
        return id
    def get(self, kind, id):
        with self.connect() as db:
            row = db.execute('SELECT body FROM records WHERE kind=? AND id=?', (kind,id)).fetchone()
        return json.loads(row[0]) if row else None
    def sessions(self):
        with self.connect() as db:
            rows = db.execute("SELECT id,body,updated FROM records WHERE kind='session' ORDER BY updated DESC LIMIT 50").fetchall()
        return [{'id':id,'question':json.loads(body)['adaptive']['question'],'mode':json.loads(body)['adaptive']['mode'],'updated':updated} for id,body,updated in rows]
    def records(self,kind):
        with self.connect() as db:
            rows=db.execute('SELECT id,body,updated FROM records WHERE kind=? ORDER BY updated DESC LIMIT 50',(kind,)).fetchall()
        return [{'id':id,'body':json.loads(body),'updated':updated} for id,body,updated in rows]

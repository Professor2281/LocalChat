from datetime import datetime, timedelta, timezone
from pathlib import Path
import sqlite3

from flask import Flask, jsonify, render_template, request

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "localchat.db"

app = Flask(__name__)
app.config["JSON_AS_ASCII"] = False

def get_db():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    with get_db() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL,
                body TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)
        db.execute("""
            CREATE TABLE IF NOT EXISTS users (
                username TEXT PRIMARY KEY,
                last_seen TEXT NOT NULL
            )
        """)
        db.commit()

def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")

def clean_username(value):
    if not isinstance(value, str):
        return ""
    return " ".join(value.strip().split())[:24]

@app.get("/")
def index():
    return render_template("index.html")

@app.get("/api/messages")
def get_messages():
    try:
        after_id = max(0, int(request.args.get("after", "0")))
    except ValueError:
        return jsonify(error="Некорректный параметр after"), 400

    with get_db() as db:
        rows = db.execute(
            "SELECT id, username, body, created_at FROM messages WHERE id > ? ORDER BY id ASC LIMIT 200",
            (after_id,)
        ).fetchall()
    return jsonify([dict(row) for row in rows])

@app.post("/api/messages")
def send_message():
    data = request.get_json(silent=True) or {}
    username = clean_username(data.get("username"))
    body = data.get("body", "")
    if not username:
        return jsonify(error="Укажите имя пользователя"), 400
    if not isinstance(body, str):
        return jsonify(error="Сообщение должно быть текстом"), 400

    body = body.strip()
    if not body:
        return jsonify(error="Пустое сообщение отправить нельзя"), 400
    if len(body) > 2000:
        return jsonify(error="Сообщение слишком длинное (максимум 2000 символов)"), 400

    created_at = now_iso()
    with get_db() as db:
        cursor = db.execute(
            "INSERT INTO messages (username, body, created_at) VALUES (?, ?, ?)",
            (username, body, created_at)
        )
        message_id = cursor.lastrowid
        db.execute(
            "INSERT INTO users (username, last_seen) VALUES (?, ?) "
            "ON CONFLICT(username) DO UPDATE SET last_seen=excluded.last_seen",
            (username, created_at)
        )
        db.commit()

    return jsonify(id=message_id, username=username, body=body, created_at=created_at), 201

@app.post("/api/heartbeat")
def heartbeat():
    data = request.get_json(silent=True) or {}
    username = clean_username(data.get("username"))
    if not username:
        return jsonify(error="Укажите имя пользователя"), 400

    seen = now_iso()
    with get_db() as db:
        db.execute(
            "INSERT INTO users (username, last_seen) VALUES (?, ?) "
            "ON CONFLICT(username) DO UPDATE SET last_seen=excluded.last_seen",
            (username, seen)
        )
        db.commit()
    return jsonify(ok=True)

@app.get("/api/users")
def get_users():
    cutoff = (datetime.now(timezone.utc) - timedelta(seconds=35)).isoformat(timespec="seconds")
    with get_db() as db:
        rows = db.execute(
            "SELECT username FROM users WHERE last_seen >= ? ORDER BY username COLLATE NOCASE",
            (cutoff,)
        ).fetchall()
    return jsonify([row["username"] for row in rows])

@app.get("/health")
def health():
    return jsonify(status="ok")

if __name__ == "__main__":
    init_db()
    print("\\nLocalChat запущен!")
    print("На этом компьютере: http://127.0.0.1:5000")
    print("Для друзей в локальной сети: http://ВАШ_IP:5000")
    app.run(host="0.0.0.0", port=5000, debug=False, threaded=True)
